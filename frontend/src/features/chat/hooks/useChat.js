import { AiService } from "@/shared/service/aiService";
import { useEffect, useCallback, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  addLocalConversation,
  addLocalMessage,
  updateStreamingMessage,
  renameLocalConversation,
  removeLocalConversation,
  reset,
  setActive,
} from "../state/chatSlice";
import {
  fetchConversations,
  fetchMessages,
  createConversation as createConversationThunk,
  renameConversation as renameConversationThunk,
  deleteConversation as deleteConversationThunk,
  sendMessage as sendMessageThunk,
} from "../state/chatThunk";

const emptyMessages = [];

function localConversation() {
  return {
    _id: `local-${crypto.randomUUID()}`,
    title: "New conversation",
    createdAt: new Date().toISOString(),
  };
}

function localMessage(author, content) {
  return {
    _id: `local-${crypto.randomUUID()}`,
    author,
    content,
    createdAt: new Date().toISOString(),
  };
}

export function formatTime(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export const useChat = (projectId, options = {}) => {
  const { onAiComplete } = options;
  const onAiCompleteRef = useRef(onAiComplete);
  useEffect(() => {
    onAiCompleteRef.current = onAiComplete;
  }, [onAiComplete]);
  const dispatch = useDispatch();

  const {
    conversations,
    activeId: rawActiveId,
    error,
    isSending,
    messagesByConversation,
    currentProjectId,
  } = useSelector((state) => state.chat);

  // Guard against stale state from a previously viewed project
  const isCorrectProject = currentProjectId === projectId;
  const activeId = isCorrectProject ? rawActiveId : null;
  const safeConversations = isCorrectProject ? conversations : [];

  const messages =
    (activeId && messagesByConversation[activeId]) || emptyMessages;

  useEffect(() => {
    dispatch(reset(projectId));
    dispatch(
      addLocalConversation({
        _id: `local-${projectId}-initial`,
        title: "New conversation",
        createdAt: new Date().toISOString(),
      }),
    );
    if (AiService.enabled) dispatch(fetchConversations(projectId));
  }, [dispatch, projectId]);

  useEffect(() => {
    if (
      AiService.enabled &&
      activeId &&
      !activeId.startsWith("local-") &&
      !messagesByConversation[activeId]
    ) {
      dispatch(fetchMessages(activeId));
    }
  }, [activeId, dispatch, messagesByConversation]);

  const createConversation = useCallback(() => {
    // If the active conversation already has 0 messages, keep it instead of stacking blanks
    if (
      activeId &&
      (!messagesByConversation[activeId] ||
        messagesByConversation[activeId].length === 0)
    ) {
      return;
    }

    // Only create a local draft - never create an entry in the backend until a message is sent
    const newDraft = localConversation();
    dispatch(addLocalConversation(newDraft));
  }, [activeId, dispatch, messagesByConversation]);

  const selectConversation = useCallback(
    (conversationId) => {
      dispatch(setActive(conversationId));
      // Only fetch if we haven't loaded this conversation yet.
      if (
        AiService.enabled &&
        !conversationId.startsWith("local-") &&
        !messagesByConversation[conversationId]
      ) {
        dispatch(fetchMessages(conversationId));
      }
    },
    [dispatch, messagesByConversation],
  );

  const renameConversation = useCallback(
    async (conversationId, rawTitle) => {
      const title = rawTitle?.trim();
      if (!conversationId || !title) return false;

      if (conversationId.startsWith("local-") || !AiService.enabled) {
        dispatch(renameLocalConversation({ conversationId, title }));
        return true;
      }

      const result = await dispatch(
        renameConversationThunk({ conversationId, title }),
      );
      return result.meta?.requestStatus === "fulfilled";
    },
    [dispatch],
  );

  const deleteConversation = useCallback(
    async (conversationId) => {
      if (!conversationId) return false;

      const remainingCount = safeConversations.filter(
        (c) => (c._id || c.id) !== conversationId,
      ).length;

      let ok = true;
      if (conversationId.startsWith("local-") || !AiService.enabled) {
        dispatch(removeLocalConversation(conversationId));
      } else {
        const result = await dispatch(deleteConversationThunk(conversationId));
        ok = result.meta?.requestStatus === "fulfilled";
      }

      if (ok && remainingCount === 0) {
        dispatch(addLocalConversation(localConversation()));
      }
      return ok;
    },
    [dispatch, safeConversations],
  );

  // Returns true if the messsage was sent, so the component knows to clear its draft.
  const sendMessage = useCallback(
    (rawContent) => {
      const content = rawContent.trim();
      if (!content || isSending || !activeId) return false;

      dispatch(
        addLocalMessage({
          conversationId: activeId,
          message: localMessage("user", content),
        }),
      );

      const streamingAiId = `streaming-${Date.now()}`;
      dispatch(
        addLocalMessage({
          conversationId: activeId,
          message: {
            _id: streamingAiId,
            author: "ai",
            content: "",
            createdAt: new Date().toISOString(),
            isStreaming: true,
          },
        }),
      );

      if (AiService.enabled) {
        dispatch(
          sendMessageThunk({
            conversationId: activeId,
            content,
            projectId,
            onToken: (token, fullText) => {
              dispatch(
                updateStreamingMessage({
                  conversationId: activeId,
                  messageId: streamingAiId,
                  content: fullText,
                }),
              );
            },
          }),
        ).then((action) => {
          const finalConvId =
            action.payload?.conversationId || action.meta?.arg?.conversationId;
          if (finalConvId && !finalConvId.startsWith("local-")) {
            dispatch(fetchMessages(finalConvId));
          }
          if (action.meta?.requestStatus === "fulfilled") {
            onAiCompleteRef.current?.({
              filesModified: Boolean(action.payload?.filesModified),
            });
          }
        });
      } else {
        dispatch(
          updateStreamingMessage({
            conversationId: activeId,
            messageId: streamingAiId,
            content: "The AI service is not available in this environment yet.",
          }),
        );
      }
      return true;
    },
    [dispatch, activeId, isSending, projectId],
  );

  return {
    conversations: safeConversations,
    activeId,
    messages,
    error,
    isSending,
    enabled: AiService.enabled,
    createConversation,
    selectConversation,
    renameConversation,
    deleteConversation,
    sendMessage,
  };
};
