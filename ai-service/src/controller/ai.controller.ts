import { isValidObjectId } from "mongoose";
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

    // Fetch recent messages
    const rawMessages = await MessageModel.find({
      conversationId: conversation.id,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .then((msgs) => msgs.reverse());

    // Build map of toolCallId -> toolName from all AI messages in the window
    const toolCallIdToName = new Map<string, string>();
    for (const msg of rawMessages) {
      if (msg.author === "ai" && Array.isArray(msg.toolCalls)) {
        for (const tc of msg.toolCalls) {
          if (tc.id && tc.name) {
            toolCallIdToName.set(tc.id, tc.name);
          }
        }
      }
    }

    // Map tool responses in this window by toolCallId
    const toolResponseMap = new Map<string, any>();
    for (const msg of rawMessages) {
      if (msg.author === "tool" && msg.toolCallId) {
        toolResponseMap.set(msg.toolCallId, msg);
      }
    }

    const sanitizedMessages: (HumanMessage | AIMessage | ToolMessage)[] = [];

    for (const message of rawMessages) {
      if (message.author === "user") {
        sanitizedMessages.push(new HumanMessage(message.content || ""));
      } else if (message.author === "ai") {
        const tcList = message.toolCalls || [];
        if (tcList.length > 0) {
          // In Gemini API, every tool call in an AIMessage MUST have its matching ToolMessage immediately following it.
          const hasAllResponses = tcList.every(
            (tc: any) => tc.id && toolResponseMap.has(tc.id),
          );

          if (hasAllResponses) {
            sanitizedMessages.push(
              new AIMessage({
                content: message.content || "",
                tool_calls: tcList.map((tc: any) => ({
                  id: tc.id || "",
                  name: tc.name || "",
                  args: tc.arguments || {},
                })),
              }),
            );

            for (const tc of tcList) {
              const tcId = String(tc.id || "");
              const resp = toolResponseMap.get(tcId);
              sanitizedMessages.push(
                new ToolMessage({
                  content: resp?.content || "",
                  tool_call_id: tcId,
                  name: String(tc.name || toolCallIdToName.get(tcId) || "tool"),
                }),
              );
            }
          } else if (message.content) {
            // Drop unfulfilled tool calls; keep text content
            sanitizedMessages.push(new AIMessage(message.content));
          }
        } else if (message.content) {
          sanitizedMessages.push(new AIMessage(message.content));
        }
      }
      // Note: "tool" messages are emitted right after their declaring "ai" message above,
      // avoiding any orphaned, misordered, or sliced tool responses.
    }

    // Google Gemini API strictly requires the conversation to start with a user message.
    // Discard any leading non-human messages that may result from slicing.
    while (
      sanitizedMessages.length > 0 &&
      !(sanitizedMessages[0] instanceof HumanMessage)
    ) {
      sanitizedMessages.shift();
    }

    // If all historical messages were dropped, ensure the current user message is present.
    if (sanitizedMessages.length === 0) {
      sanitizedMessages.push(new HumanMessage(req.body.content));
    }

    const FILE_MUTATION_TOOLS = new Set([
      "create_files",
      "update_files",
      "remove_files",
    ]);
    let filesModified = false;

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
          if (
            newMessage.tool_calls?.some((tc) =>
              FILE_MUTATION_TOOLS.has(tc.name),
            )
          ) {
            filesModified = true;
          }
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
          if (newMessage.name && FILE_MUTATION_TOOLS.has(newMessage.name)) {
            filesModified = true;
          }
          await MessageModel.create({
            conversationId: conversation.id,
            author: "tool",
            content: String(newMessage.content) || "",
            toolCallId: newMessage.tool_call_id || "",
            toolCalls: newMessage.name ? [{ name: newMessage.name }] : [],
          });
        }
      }
    }

    res.write(
      `data: ${JSON.stringify({ type: "done", filesModified })}\n\n`,
    );
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.write(
        `data: ${JSON.stringify({ type: "error", message: (error as Error)?.message || "AI generation failed" })}\n\n`,
      );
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
    if (typeof conversationId !== "string" || !isValidObjectId(conversationId)) {
      throw new AppError(404, "Conversation not found");
    }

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

export async function renameConversationController(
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
    if (typeof conversationId !== "string" || !isValidObjectId(conversationId)) {
      throw new AppError(404, "Conversation not found");
    }

    const title =
      typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!title || title.length > 120) {
      throw new AppError(400, "Title must contain between 1 to 120 characters");
    }

    const conversation = await ConversationModel.findOneAndUpdate(
      {
        _id: conversationId as any,
        user: user.id as any,
      },
      { $set: { title } },
      { new: true },
    );

    if (!conversation) {
      throw new AppError(404, "Conversation not found");
    }

    res.status(200).json({ conversation });
  } catch (error) {
    next(error);
  }
}

export async function deleteConversationController(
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
    if (typeof conversationId !== "string" || !isValidObjectId(conversationId)) {
      throw new AppError(404, "Conversation not found");
    }

    const conversation = await ConversationModel.findOneAndDelete({
      _id: conversationId as any,
      user: user.id as any,
    });

    if (!conversation) {
      throw new AppError(404, "Conversation not found");
    }

    await MessageModel.deleteMany({ conversationId: conversation.id });

    res.status(200).json({
      message: "Conversation deleted successfully",
      conversationId: conversation.id,
    });
  } catch (error) {
    next(error);
  }
}
