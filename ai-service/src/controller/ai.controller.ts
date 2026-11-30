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
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    // Save user's incoming message
    await MessageModel.create({
      conversationId: conversation.id,
      content: req.body.content,
      author: "user",
    });

    // Clean up any orphaned ToolMessages in DB that have no matching AIMessage
    const allAiMessages = await MessageModel.find({
      conversationId: conversation.id,
      author: "ai",
    }).select("toolCalls");

    const allAiToolCallIds = new Set<string>();
    for (const msg of allAiMessages) {
      if (Array.isArray(msg.toolCalls)) {
        for (const tc of msg.toolCalls) {
          if (tc.id) allAiToolCallIds.add(tc.id);
        }
      }
    }

    // Delete orphaned tool messages from DB
    await MessageModel.deleteMany({
      conversationId: conversation.id,
      author: "tool",
      toolCallId: { $nin: Array.from(allAiToolCallIds) },
    });

    const rawMessages = await MessageModel.find({
      conversationId: conversation.id,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .then((msgs) => msgs.reverse());

    // Collect all tool call IDs declared by AI messages in this window
    const windowAiToolCallIds = new Set<string>();
    for (const msg of rawMessages) {
      if (msg.author === "ai" && Array.isArray(msg.toolCalls)) {
        for (const tc of msg.toolCalls) {
          if (tc.id) windowAiToolCallIds.add(tc.id);
        }
      }
    }

    // Collect all tool messages in this window that match an AI tool call
    const toolCallIdsWithResponse = new Set<string>();
    for (const msg of rawMessages) {
      if (
        msg.author === "tool" &&
        msg.toolCallId &&
        windowAiToolCallIds.has(msg.toolCallId)
      ) {
        toolCallIdsWithResponse.add(msg.toolCallId);
      }
    }

    const sanitizedMessages: (HumanMessage | AIMessage | ToolMessage)[] = [];
    const validAiToolCallIds = new Set<string>();

    for (const message of rawMessages) {
      if (message.author === "user") {
        sanitizedMessages.push(new HumanMessage(message.content || ""));
      } else if (message.author === "ai") {
        // Only keep tool calls that actually have matching ToolMessages
        const matchedToolCalls = (message.toolCalls || [])
          .filter((tc: any) => tc.id && toolCallIdsWithResponse.has(tc.id))
          .map((tc: any) => ({
            id: tc.id || "",
            name: tc.name || "",
            args: tc.arguments || {},
          }));

        for (const tc of matchedToolCalls) {
          validAiToolCallIds.add(tc.id);
        }

        sanitizedMessages.push(
          new AIMessage({
            content: message.content || "",
            tool_calls: matchedToolCalls,
          }),
        );
      } else if (message.author === "tool") {
        // Only include ToolMessage if its tool_call_id was declared by a preceding AIMessage
        if (message.toolCallId && validAiToolCallIds.has(message.toolCallId)) {
          sanitizedMessages.push(
            new ToolMessage({
              content: message.content || "",
              tool_call_id: message.toolCallId,
              name: message.toolCalls?.[0]?.name || "tool",
            }),
          );
        }
      }
    }

    const stream = await handleUserMessage(
      sanitizedMessages,
      project.projectId?.toString() || "",
    );

    for await (const [mode, data] of stream) {
      if (mode === "messages") {
        const [token, metadata] = data;

        if (token.text && !(token instanceof ToolMessage)) {
          // Break token.text into individual words while preserving all whitespace and markdown newlines
          const tokens = token.text.split(/(\s+)/);
          for (let i = 0; i < tokens.length; i += 2) {
            const word = tokens[i] || "";
            const space = tokens[i + 1] || "";
            const chunk = word + space;
            if (!chunk) continue;

            res.write(
              `data: ${JSON.stringify({ type: "token", text: chunk })}\n\n`,
            );
            if (word.trim()) {
              await new Promise((resolve) => setTimeout(resolve, 20));
            }
          }
        }
      } else if (mode === "values") {
        const currentStateMessages = data.messages;

        const newMessage = currentStateMessages.at(-1);

        if (
          newMessage instanceof AIMessageChunk ||
          newMessage instanceof AIMessage
        ) {
          await MessageModel.create({
            conversationId: conversation.id,
            author: "ai",
            content:
              typeof newMessage.content === "string"
                ? newMessage.content
                : newMessage.text || "",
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

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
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

    const rawDbMessages = await MessageModel.find({
      conversationId: conversation.id,
      author: { $in: ["user", "ai"] },
      content: { $exists: true, $ne: "" },
    }).sort({ createdAt: 1 });

    // Filter out intermediate tool-invocation messages and raw file dumps
    const messages = rawDbMessages.filter((msg) => {
      if (msg.author === "user") return true;
      if (msg.author === "ai") {
        if (Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0) {
          return false;
        }
        const text = (msg.content || "").trim();
        if (
          text.startsWith("/AGENTS.md") ||
          (text.startsWith("{") && text.includes("package.json")) ||
          (text.startsWith("[") && text.includes("package.json"))
        ) {
          return false;
        }
        return true;
      }
      return false;
    });

    res.status(200).json({ messages });
  } catch (error) {
    next(error);
  }
}
