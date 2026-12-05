import { AiService } from "@/shared/service/aiService";
import { parseError } from "@/shared/utils/utils";
import { createAsyncThunk } from "@reduxjs/toolkit";

export const fetchConversations = createAsyncThunk(
  "chat/fetchConversations",
  async (projectId, { rejectWithValue }) => {
    try {
      const { data } = await AiService.listConversations(projectId);
      return data.conversations || data;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const createConversation = createAsyncThunk(
  "chat/createConversation",
  async (projectId, { rejectWithValue }) => {
    try {
      const { data } = await AiService.createConversation(
        projectId,
        "New conversation",
      );
      return data.conversation || data;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const fetchMessages = createAsyncThunk(
  "chat/fetchMessages",
  async (conversationId, { rejectWithValue }) => {
    try {
      const { data } = await AiService.listMessages(conversationId);
      return {
        conversationId,
        messages: data.messages || data,
      };
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const sendMessage = createAsyncThunk(
  "chat/sendMessages",
  async (
    { conversationId, content, projectId, onToken },
    { rejectWithValue },
  ) => {
    try {
      const result = await AiService.sendMessage({
        conversationId,
        content,
        projectId,
        onToken,
      });
      return {
        previousConversationId: conversationId,
        conversationId: result.conversationId || conversationId,
        conversationTitle: result.conversationTitle,
        filesModified: Boolean(result.filesModified),
        messages: result.message ? [result.message] : [],
      };
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const renameConversation = createAsyncThunk(
  "chat/renameConversation",
  async ({ conversationId, title }, { rejectWithValue }) => {
    try {
      const { data } = await AiService.renameConversation(
        conversationId,
        title,
      );
      return data.conversation || data;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const deleteConversation = createAsyncThunk(
  "chat/deleteConversation",
  async (conversationId, { rejectWithValue }) => {
    try {
      await AiService.deleteConversation(conversationId);
      return { conversationId };
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);
