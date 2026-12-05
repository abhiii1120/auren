import { createSlice } from "@reduxjs/toolkit";
import {
  createConversation,
  deleteConversation,
  fetchConversations,
  fetchMessages,
  renameConversation,
  sendMessage,
} from "./chatThunk";

const entityId = (entity) => entity._id || entity.id;

let initialState = {
  conversations: [],
  activeId: null,
  messagesByConversation: {},
  error: null,
  isSending: false,
  currentProjectId: null,
};

let chatSlice = createSlice({
  name: "chat",
  initialState,
  reducers: {
    reset: (state, action) => ({
      ...initialState,
      currentProjectId: action.payload || null,
    }),
    setActive(state, action) {
      state.activeId = action.payload;
      state.error = "";
    },
    addLocalConversation(state, action) {
      state.conversations.unshift(action.payload);
      state.activeId = entityId(action.payload);
    },
    addLocalMessage(state, action) {
      const { conversationId, message } = action.payload;
      state.messagesByConversation[conversationId] ||= [];
      state.messagesByConversation[conversationId].push(message);
    },
    updateStreamingMessage(state, action) {
      const { conversationId, messageId, content } = action.payload;
      const list = state.messagesByConversation[conversationId];
      if (list) {
        const msg = list.find((m) => m._id === messageId);
        if (msg) {
          msg.content = content;
        }
      }
    },
    renameLocalConversation(state, action) {
      const { conversationId, title } = action.payload;
      const conv = state.conversations.find(
        (item) => entityId(item) === conversationId,
      );
      if (conv) {
        conv.title = title;
      }
    },
    removeLocalConversation(state, action) {
      const conversationId = action.payload;
      state.conversations = state.conversations.filter(
        (item) => entityId(item) !== conversationId,
      );
      delete state.messagesByConversation[conversationId];
      if (state.activeId === conversationId) {
        const next = state.conversations[0];
        state.activeId = next ? entityId(next) : null;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.currentProjectId = action.meta.arg;
        if (Array.isArray(action.payload) && action.payload.length) {
          state.conversations = action.payload;
          state.activeId = entityId(action.payload[0]);
        }
      })
      .addCase(createConversation.fulfilled, (state, action) => {
        state.conversations.unshift(action.payload);
        state.activeId = entityId(action.payload);
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        const { conversationId, messages } = action.payload;
        state.messagesByConversation[conversationId] = messages;
      })
      .addCase(sendMessage.pending, (state, action) => {
        const { conversationId, content } = action.meta.arg || {};
        state.isSending = true;
        state.error = "";
        const conversation = state.conversations.find(
          (item) => entityId(item) === conversationId,
        );
        if (conversation?.title === "New conversation" && content) {
          conversation.title = content.slice(0, 36);
        }
      })
      .addCase(sendMessage.fulfilled, (state, action) => {
        const {
          previousConversationId,
          conversationId,
          conversationTitle,
          messages,
        } = action.payload;
        state.isSending = false;

        const targetId = conversationId || previousConversationId;

        if (
          conversationId &&
          previousConversationId &&
          previousConversationId !== conversationId
        ) {
          const conversation = state.conversations.find(
            (item) => entityId(item) === previousConversationId,
          );
          if (conversation) {
            conversation._id = conversationId;
            if (conversationTitle) conversation.title = conversationTitle;
          }
          if (state.activeId === previousConversationId) {
            state.activeId = conversationId;
          }

          const existingMessages =
            state.messagesByConversation[previousConversationId] || [];
          const filtered = existingMessages.filter((m) => !m.isStreaming);
          state.messagesByConversation[conversationId] = [
            ...filtered,
            ...(messages || []),
          ];
          delete state.messagesByConversation[previousConversationId];
        } else if (targetId) {
          state.messagesByConversation[targetId] ||= [];
          const filtered = state.messagesByConversation[targetId].filter(
            (m) => !m.isStreaming,
          );
          state.messagesByConversation[targetId] = [
            ...filtered,
            ...(messages || []),
          ];
        }
      })
      .addCase(sendMessage.rejected, (state, action) => {
        state.isSending = false;
        state.error =
          action.payload?.message ||
          (typeof action.payload === "string" ? action.payload : null) ||
          action.error?.message ||
          "Failed to send message";
        for (const convId in state.messagesByConversation) {
          state.messagesByConversation[convId] = state.messagesByConversation[
            convId
          ].filter((m) => !m.isStreaming || m.content);
        }
      })
      .addCase(renameConversation.fulfilled, (state, action) => {
        const updated = action.payload;
        const targetId = entityId(updated);
        const conv = state.conversations.find(
          (item) => entityId(item) === targetId,
        );
        if (conv) {
          conv.title = updated.title;
        }
      })
      .addCase(deleteConversation.fulfilled, (state, action) => {
        const { conversationId } = action.payload;
        state.conversations = state.conversations.filter(
          (item) => entityId(item) !== conversationId,
        );
        delete state.messagesByConversation[conversationId];
        if (state.activeId === conversationId) {
          const next = state.conversations[0];
          state.activeId = next ? entityId(next) : null;
        }
      })
      .addMatcher(
        (action) =>
          action.type.startsWith("chat/") && action.type.endsWith("/rejected"),
        (state, action) => {
          state.error =
            action.payload?.message ||
            (typeof action.payload === "string" ? action.payload : null) ||
            action.error?.message ||
            "An error occurred";
        },
      );
  },
});

export const {
  reset,
  setActive,
  addLocalConversation,
  addLocalMessage,
  updateStreamingMessage,
  renameLocalConversation,
  removeLocalConversation,
} = chatSlice.actions;
export default chatSlice.reducer;
