import { httpClient, getAccessToken } from "./httpClient";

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

  renameConversation(conversationId, title) {
    return httpClient.patch(`${AI_BASE}/conversations/${conversationId}`, {
      title,
    });
  },

  deleteConversation(conversationId) {
    return httpClient.delete(`${AI_BASE}/conversations/${conversationId}`);
  },

  async sendMessage({ conversationId, content, projectId, onToken }) {
    const isLocal = !conversationId || conversationId.startsWith("local-");
    const payload = {
      content,
      projectId,
      conversationId: isLocal ? undefined : conversationId,
    };

    const token = getAccessToken();
    const headers = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${AI_BASE}/message`, {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.message || `Request failed with status ${response.status}`,
      );
    }

    const newConversationId =
      response.headers.get("x-conversation-id") || conversationId;
    const conversationTitle = response.headers.get("x-conversation-title");

    let accumulatedText = "";
    let filesModified = false;

    if (response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() || "";

        for (const block of blocks) {
          for (const line of block.split("\n")) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6);
            if (!raw) continue;

            let eventData = null;
            try {
              eventData = JSON.parse(raw);
            } catch {
              // Backward compatibility for raw plain string chunks
              accumulatedText += raw;
              onToken?.(raw, accumulatedText);
              continue;
            }

            if (eventData.type === "error") {
              throw new Error(eventData.message || "AI generation failed");
            } else if (eventData.type === "token" && eventData.text) {
              accumulatedText += eventData.text;
              onToken?.(eventData.text, accumulatedText);
            } else if (eventData.type === "done") {
              if (typeof eventData.filesModified === "boolean") {
                filesModified = eventData.filesModified;
              } else {
                filesModified = true;
              }
              if (eventData.content && !accumulatedText) {
                accumulatedText = eventData.content;
                onToken?.(eventData.content, accumulatedText);
              }
            }
          }
        }
      }
    }

    return {
      conversationId: newConversationId,
      conversationTitle,
      filesModified,
      message: {
        _id: `msg-${Date.now()}`,
        author: "ai",
        content: accumulatedText,
        createdAt: new Date().toISOString(),
      },
    };
  },

  // Alias for backward compatibility
  sendMMessage(conversationId, content) {
    return this.sendMessage({ conversationId, content });
  },
};
