import { MessageModel } from "../models/message.model.js";
import { ConversationModel } from "../models/conversation.model.js";
import { projectModel } from "../models/project.model.js";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../middlewares/error.middleware.js";
import { getConversationTitle } from "../service/ai/ai.service.js";
import { handleUserMessage } from "../service/ai/ai.service.js";
import {
  HumanMessage,
  AIMessage,
  ToolMessage,
  AIMessageChunk,
} from "langchain";

export async function handleMessageController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = req.user;
    let conversation = null;

    if (!user) {
      throw new AppError(401, "Unauthorized");
    }

    if (!req.body.content) {
      throw new AppError(400, "Content is required");
    }

    const project = await projectModel.findOne({
      projectId: req.body.projectId,
      userId: user.id,
    });

    if (!project) {
      throw new AppError(404, "Project not found");
    }

    const hasValidConversationId =
      req.body.conversationId &&
      !req.body.conversationId.startsWith("local-");

    if (hasValidConversationId) {
      conversation = await ConversationModel.findOne({
        _id: req.body.conversationId,
      });
      if (!conversation) {
        throw new AppError(404, "Conversation not found");
      }
      if (conversation.project?.toString() !== project.id) {
        throw new AppError(403, "Conversation does not belong to the project");
      }
      if (conversation.user?.toString() !== user.id) {
        throw new AppError(403, "Conversation does not belong to the user");
      }
    } else {
      const title = await getConversationTitle(req.body.content);

      conversation = await ConversationModel.create({
        title,
        project: project.id,
        user: user.id,
      });
    }

    // ---- Set Headers ----
    res.setHeader("X-Conversation-Id", conversation.id);
    res.setHeader("X-Conversation-Title", conversation.title);
    res.setHeader(
      "Access-Control-Expose-Headers",
      "X-Conversation-Id, X-Conversation-Title",
    );

    // ---- SSE Headers ----
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    // Save user's incoming message
    await MessageModel.create({
      conversationId: conversation.id,
      content: req.body.content,
      author: "user",
    });

    const messages = await MessageModel.find({
      conversationId: conversation.id,
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .then((msgs) => msgs.reverse());

    const stream = await handleUserMessage(
      messages.map((message) => {
        if (message.author === "user") {
          return new HumanMessage(message.content || "");
        }

        if (message.author === "ai") {
          return new AIMessage({
            content: message.content || "",
            tool_calls: message.toolCalls?.map((toolcall) => {
              return {
                id: toolcall.id || "",
                name: toolcall.name || "",
                args: toolcall.arguments || {},
              };
            }),
          });
        }

        return new ToolMessage({
          content: message.content || "",
          tool_call_id: message.toolCallId || "",
          name: message.toolCalls?.[0]?.name || "",
        });
      }),
      project.projectId?.toString() || "",
    );

    for await (const [mode, data] of stream) {
      if (mode === "messages") {
        const [token, metadata] = data;
        res.write(`data: ${token.text}\n\n`);
      } else if (mode === "values") {
        const currentStateMessages = data.messages;

        const newMessage = currentStateMessages.at(-1);

        if (newMessage instanceof AIMessageChunk) {
          await MessageModel.create({
            conversationId: conversation.id,
            author: "ai",
            content: newMessage.text,
            toolCalls:
              newMessage.tool_calls?.map((toolCall) => {
                return {
                  id: toolCall.id || "",
                  name: toolCall.name || "",
                  arguments: toolCall.args || {},
                };
              }) || [],
          });
        } else if (newMessage instanceof ToolMessage) {
          await MessageModel.create({
            conversationId: conversation.id,
            author: "tool",
            content: String(newMessage.content) || "",
            toolCallId: newMessage.tool_call_id || "",
          });
        }
      }
    }
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    next(error);
  }
}

export async function getConversationsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = req.user;
    if (!user) {
      throw new AppError(401, "Unauthorized");
    }

    const { projectId } = req.params;
    const project = await projectModel.findOne({
      projectId: projectId as any,
      userId: user.id as any,
    });

    if (!project) {
      throw new AppError(404, "Project not found");
    }

    const conversations = await ConversationModel.find({
      $or: [
        { project: project._id },
        { project: project.projectId as any },
      ],
      user: user.id as any,
    }).sort({ updatedAt: -1 });

    // Filter to conversations that have at least one message, and clean up empty ones
    const conversationIds = conversations.map((c) => c._id.toString());
    const existingMessages = await MessageModel.find({
      conversationId: { $in: conversationIds },
    }).select("conversationId");

    const validIdSet = new Set(existingMessages.map((m) => m.conversationId));

    const emptyIds = conversations
      .filter((c) => !validIdSet.has(c._id.toString()))
      .map((c) => c._id);

    if (emptyIds.length > 0) {
      await ConversationModel.deleteMany({ _id: { $in: emptyIds } });
    }

    const validConversations = conversations.filter((c) =>
      validIdSet.has(c._id.toString()),
    );

    res.status(200).json({ conversations: validConversations });
  } catch (error) {
    next(error);
  }
}

export async function createConversationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = req.user;
    if (!user) {
      throw new AppError(401, "Unauthorized");
    }

    const { projectId } = req.params;
    const project = await projectModel.findOne({
      projectId: projectId as any,
      userId: user.id as any,
    });

    if (!project) {
      throw new AppError(404, "Project not found");
    }

    const title = req.body?.title?.trim() || "New conversation";
    const conversation = await ConversationModel.create({
      title,
      project: project._id,
      user: user.id as any,
    });

    res.status(201).json({ conversation });
  } catch (error) {
    next(error);
  }
}

export async function getMessagesController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = req.user;
    if (!user) {
      throw new AppError(401, "Unauthorized");
    }

    const { conversationId } = req.params;
    const conversation = await ConversationModel.findOne({
      _id: conversationId as any,
      user: user.id as any,
    });

    if (!conversation) {
      throw new AppError(404, "Conversation not found");
    }

    const messages = await MessageModel.find({
      conversationId: conversation.id,
      author: { $in: ["user", "ai"] },
      content: { $exists: true, $ne: "" },
    }).sort({ createdAt: 1 });

    res.status(200).json({ messages });
  } catch (error) {
    next(error);
  }
}
