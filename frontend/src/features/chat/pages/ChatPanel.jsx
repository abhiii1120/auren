import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useChat, formatTime } from "../hooks/useChat";
import {
  ArrowRight,
  Bot,
  Folder,
  ListFilter,
  MoreVertical,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  UserRound,
  X,
} from "lucide-react";

function entityId(entity) {
  return entity?._id || entity?.id;
}

function formatRelativeTime(date) {
  if (!date) return "";
  const now = new Date();
  const d = new Date(date);
  const diffSec = Math.max(0, Math.floor((now - d) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}d`;
  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth}mo`;
}

export function ChatPanel({ projectId, project }) {
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const [draft, setDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const authUser = useSelector((state) => state.auth?.user);
  const firstName = authUser?.name
    ? authUser.name.trim().split(" ")[0]
    : authUser?.username || "there";

  const projectName = project?.title || project?.name || "loveable";

  const {
    activeId,
    conversations,
    createConversation,
    error,
    isSending,
    messages,
    selectConversation,
    sendMessage,
  } = useChat(projectId);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isSending]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        140,
      )}px`;
    }
  }, [draft]);

  function handleSubmit(event) {
    event?.preventDefault();
    if (!draft.trim() || isSending) return;
    if (sendMessage(draft)) {
      setDraft("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
  }

  // Filter out any empty local placeholders from history list display
  const realConversations = conversations.filter(
    (c) =>
      c.title &&
      (!entityId(c)?.startsWith("local-") || c.title !== "New conversation"),
  );

  const filteredConversations = realConversations.filter((c) =>
    (c.title || "").toLowerCase().includes(historySearch.toLowerCase()),
  );

  const activeConversation = conversations.find(
    (c) => entityId(c) === activeId,
  );

  // Filter messages to only show human-readable conversational messages
  const displayMessages = messages.filter((item) => {
    if (item.author !== "user" && item.author !== "ai") return false;
    const content =
      typeof item.content === "string"
        ? item.content
        : item.content
          ? JSON.stringify(item.content)
          : "";
    const trimmed = content.trim();
    if (!trimmed) return false;
    // Suppress raw tool execution dumps, file trees, or package json dumps
    if (
      trimmed.startsWith("/AGENTS.md") ||
      (trimmed.startsWith("{") && trimmed.includes("package.json")) ||
      (trimmed.startsWith("[") && trimmed.includes("package.json"))
    ) {
      return false;
    }
    return true;
  });

  return (
    <aside className="relative flex h-full min-h-0 flex-col bg-[#141416] text-zinc-300 select-none border-l border-white/5">
      {/* Top Header */}
      <div className="flex h-11 shrink-0 items-center justify-between px-3 text-zinc-400">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className={`grid size-7 place-items-center rounded transition-colors cursor-pointer ${
              showHistory
                ? "bg-white/10 text-zinc-200"
                : "hover:bg-white/5 hover:text-zinc-200"
            }`}
            title="Open conversation history panel"
          >
            <PanelLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowHistory(true);
              setShowSearch(true);
            }}
            className="grid size-7 place-items-center rounded hover:bg-white/5 hover:text-zinc-200 transition-colors cursor-pointer"
            title="Search conversation history"
          >
            <Search className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((prev) => !prev)}
              className="grid size-7 place-items-center rounded hover:bg-white/5 hover:text-zinc-200 transition-colors cursor-pointer"
              title="More options"
            >
              <MoreVertical className="size-4" />
            </button>
            {showMoreMenu && (
              <div
                className="absolute right-0 top-8 z-30 w-44 rounded-lg border border-white/10 bg-[#1c1c20] p-1 shadow-2xl text-xs"
                onMouseLeave={() => setShowMoreMenu(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    createConversation();
                    setShowMoreMenu(false);
                    setShowHistory(false);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  <Plus className="size-3.5 text-zinc-400" />
                  <span>New Conversation</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHistory(true);
                    setShowMoreMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  <PanelLeft className="size-3.5 text-zinc-400" />
                  <span>History Panel</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              createConversation();
              setShowHistory(false);
            }}
            className="grid size-7 place-items-center rounded hover:bg-white/5 hover:text-zinc-200 transition-colors cursor-pointer"
            title="New conversation"
          >
            <Plus className="size-4.5" />
          </button>
        </div>
      </div>

      {/* History Sidebar Panel Drawer (Matching Screenshot) */}
      {showHistory && (
        <div className="absolute inset-0 z-40 flex flex-col bg-[#141416] p-3 border-r border-white/8 shadow-2xl animate-in fade-in duration-150">
          {/* Close button */}
          <div className="flex items-center pb-2">
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="grid size-7 place-items-center rounded text-zinc-400 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
              title="Close history"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* + New Conversation Button */}
          <button
            type="button"
            onClick={() => {
              createConversation();
              setShowHistory(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#1c1c22] px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 hover:bg-[#24242c] hover:border-white/20 transition-all cursor-pointer shadow-sm"
          >
            <Plus className="size-4 text-zinc-300" />
            <span>New Conversation</span>
          </button>

          {/* Customizations Link */}
          <div className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors cursor-pointer">
            <Settings2 className="size-4 text-zinc-400" />
            <span>Customizations</span>
          </div>

          {/* Section: Conversations Header */}
          <div className="mt-3 flex items-center justify-between px-2 pt-2 pb-1.5 text-zinc-400">
            <span className="text-xs font-semibold tracking-normal text-zinc-400">
              Conversations
            </span>
            <div className="flex items-center gap-2 text-zinc-500">
              <button
                type="button"
                onClick={() => setShowSearch((prev) => !prev)}
                className="grid size-6 place-items-center rounded hover:bg-white/5 hover:text-zinc-300 transition-colors cursor-pointer"
                title="Filter conversations"
              >
                <ListFilter className="size-3.5" />
              </button>
              <button
                type="button"
                className="grid size-6 place-items-center rounded hover:bg-white/5 hover:text-zinc-300 transition-colors cursor-pointer"
                title="Projects"
              >
                <Folder className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Optional Search Input */}
          {showSearch && (
            <div className="relative mb-2 px-1">
              <Search className="absolute left-3 top-2.5 size-3.5 text-zinc-500" />
              <input
                type="text"
                autoFocus
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-lg border border-white/10 bg-[#1a1a20] py-1.5 pr-3 pl-8 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-cyan-500/50"
              />
            </div>
          )}

          {/* Conversation List */}
          <div className="ide-scroll mt-1 flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredConversations.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                {historySearch ? "No matching conversations" : "No past conversations"}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const id = entityId(conv);
                const isActive = id === activeId;
                const timeStr = formatRelativeTime(conv.updatedAt || conv.createdAt);

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      selectConversation(id);
                      setShowHistory(false);
                    }}
                    className={`group flex w-full flex-col rounded-xl p-2.5 text-left transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#22222a] text-white shadow-sm"
                        : "hover:bg-white/5 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-zinc-200">
                        {conv.title || "Untitled Conversation"}
                      </span>
                      {timeStr && (
                        <span className="shrink-0 text-[11px] text-zinc-500 font-normal">
                          {timeStr}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Folder className="size-3 shrink-0 text-zinc-500" />
                      <span className="truncate">{projectName}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Main Chat Area */}
      <div
        ref={scrollRef}
        className="ide-scroll relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4"
      >
        {displayMessages.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center text-center select-none py-12">
            {/* Watermark Arch Icon */}
            <div className="mb-8 opacity-25">
              <svg
                width="68"
                height="68"
                viewBox="0 0 68 68"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="text-zinc-400"
              >
                <path
                  d="M18 52C22.5 39 27.5 22 34 16C40.5 22 45.5 39 50 52C43.5 47 38.5 44 34 44C29.5 44 24.5 47 18 52Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            {/* Greeting */}
            <h2 className="max-w-[280px] text-xl font-normal leading-snug tracking-normal text-zinc-200">
              Hey {firstName}, what should we build today?
            </h2>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            {activeConversation?.title && activeConversation.title !== "New conversation" && (
              <div className="pb-2 text-center">
                <span className="text-[11px] font-medium text-zinc-600 uppercase tracking-wider">
                  {activeConversation.title}
                </span>
              </div>
            )}

            {displayMessages.map((item) => {
              const isUser = item.author === "user";
              const content =
                typeof item.content === "string"
                  ? item.content
                  : item.content
                    ? JSON.stringify(item.content)
                    : "";

              if (!content.trim()) return null;

              return (
                <article
                  key={entityId(item)}
                  className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}
                >
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-full text-xs ${
                      isUser
                        ? "bg-zinc-800 text-zinc-300"
                        : "bg-cyan-500/10 text-cyan-400"
                    }`}
                  >
                    {isUser ? (
                      <UserRound className="size-3.5" />
                    ) : (
                      <Bot className="size-3.5" />
                    )}
                  </span>
                  <div
                    className={`max-w-[85%] ${isUser ? "text-right" : "text-left"}`}
                  >
                    <div
                      className={`inline-block rounded-xl px-3.5 py-2.5 text-xs leading-5 font-normal ${
                        isUser
                          ? "bg-zinc-800 text-zinc-100 text-left"
                          : "border border-white/6 bg-[#1a1a1f] text-zinc-200"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{content}</p>
                    </div>
                    <time className="mt-1 block text-[9px] font-medium text-zinc-600">
                      {formatTime(item.createdAt)}
                    </time>
                  </div>
                </article>
              );
            })}

            {isSending && (
              <div className="flex items-center gap-2 text-zinc-500 text-xs py-2 pl-2">
                <span className="grid size-6 place-items-center rounded-full bg-cyan-500/10 text-cyan-400">
                  <Bot className="size-3 animate-pulse" />
                </span>
                <span className="animate-pulse text-[11px]">Thinking...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Clean Bottom Input Box (No website name, username, or model name chips) */}
      <div className="p-3">
        {Boolean(error) && (
          <p className="mb-2 px-1 text-[11px] font-medium text-red-400">
            {typeof error === "string" ? error : error?.message || ""}
          </p>
        )}

        <div className="rounded-2xl border border-white/[0.08] bg-[#1a1a1e] p-2 shadow-2xl">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-white/[0.04] bg-[#121215] p-2 focus-within:border-white/10 transition-colors"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              className="w-full resize-none bg-transparent px-1.5 pt-1 text-xs leading-5 font-normal text-zinc-200 outline-none placeholder:text-zinc-500 min-h-[46px] max-h-[140px]"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ask anything, @ to mention, / for actions"
              aria-label="Message prompt"
            />

            {/* Bottom Row inside Input Box */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors cursor-pointer"
                title="Add attachment"
              >
                <Plus className="size-3.5" />
              </button>

              <button
                type="submit"
                disabled={!draft.trim() || isSending}
                className={`grid size-7 place-items-center rounded-full transition-all cursor-pointer ${
                  draft.trim() && !isSending
                    ? "bg-zinc-700 text-white hover:bg-zinc-600"
                    : "bg-zinc-800/80 text-zinc-500 cursor-not-allowed opacity-50"
                }`}
                title="Send message"
                aria-label="Send message"
              >
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </aside>
  );
}

export default ChatPanel;
