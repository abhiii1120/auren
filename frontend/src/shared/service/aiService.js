import { httpClient } from "./httpClient";

const AI_BASE = "/api/ai";

export const AiService = {
  enabled: import.meta.env.VITE_ENABLE_AI_API !== "false",

  listConversations(projectId) {
    return httpClient.get(`${AI_BASE}/projects/${projectId}/conversations`);
  },

  createConversation(projectId, title = "New conversation") {
    return httpClient.post(`${AI_BASE}/projects/${projectId}/conversations`, {
      title,
    });
  },

  listMessages(conversationId) {
    return httpClient.get(
      `${AI_BASE}/conversations/${conversationId}/messages`,
    );
  },

  async sendMessage({ conversationId, content, projectId }) {
    const isLocal = !conversationId || conversationId.startsWith("local-");
    const payload = {
      content,
      projectId,
      conversationId: isLocal ? undefined : conversationId,
    };

    const response = await httpClient.post(`${AI_BASE}/message`, payload, {
      responseType: "text",
    });

    const newConversationId =
      response.headers?.["x-conversation-id"] || conversationId;
    const conversationTitle = response.headers?.["x-conversation-title"];

    const textChunks =
      typeof response.data === "string"
        ? response.data
            .split("\n")
            .filter((line) => line.startsWith("data: "))
            .map((line) => line.slice(6))
        : [];
    const aiText = textChunks.join("");

    return {
      conversationId: newConversationId,
      conversationTitle,
      message: {
        _id: `msg-${Date.now()}`,
        author: "ai",
        content: aiText,
        createdAt: new Date().toISOString(),
      },
    };
  },

  // Alias for backward compatibility
  sendMMessage(conversationId, content) {
    return this.sendMessage({ conversationId, content });
  },
};
