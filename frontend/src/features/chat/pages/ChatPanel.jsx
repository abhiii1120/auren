import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useChat, formatTime } from "../hooks/useChat";
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Folder,
  ListFilter,
  MoreVertical,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import BorderGlow from "@/components/BorderGlow";
import LatticeLoader from "./LatticeLoader";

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

function CodeBlock({ children, className }) {
  const [copied, setCopied] = useState(false);
  const codeText = String(children).replace(/\n$/, "");
  const match = /language-(\w+)/.exec(className || "");
  const language = match ? match[1] : "";

  function handleCopy() {
    navigator.clipboard.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-white/10 bg-ide-tabbar text-xs">
      <div className="flex items-center justify-between border-b border-white/5 bg-white/[0.03] px-3 py-1.5 text-[10px] text-zinc-400">
        <span className="font-mono text-zinc-500">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-[10px] text-zinc-400 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-5 text-zinc-200">
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function ChatPanel({ projectId, project, initialPrompt, onFilesChanged }) {
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const initialSentRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [editingConvId, setEditingConvId] = useState(null);
  const [editingConvTitle, setEditingConvTitle] = useState("");
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState(null);

  const authUser = useSelector((state) => state.auth?.user);
  const firstName = authUser?.name
    ? authUser.name.trim().split(" ")[0]
    : authUser?.username || "there";

  const projectName = project?.title || project?.name || "Auren";

  const {
    activeId,
    conversations,
    createConversation,
    deleteConversation,
    error,
    isSending,
    messages,
    renameConversation,
    selectConversation,
    sendMessage,
  } = useChat(projectId, { onAiComplete: onFilesChanged });

  // Auto-send initial prompt from project creation page if present
  useEffect(() => {
    const isProjectActive =
      activeId &&
      (activeId.startsWith(`local-${projectId}`) ||
        conversations.some((c) => entityId(c) === activeId));

    if (
      initialPrompt &&
      !initialSentRef.current &&
      isProjectActive &&
      !isSending
    ) {
      initialSentRef.current = true;
      sendMessage(initialPrompt);
    }
  }, [initialPrompt, activeId, isSending, sendMessage, projectId, conversations]);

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

  function startRenameConversation(conv, e) {
    e?.stopPropagation();
    setConfirmDeleteConvId(null);
    setEditingConvId(entityId(conv));
    setEditingConvTitle(conv.title || "");
  }

  async function submitRenameConversation(convId, e) {
    e?.stopPropagation();
    const trimmed = editingConvTitle.trim();
    if (!trimmed) {
      setEditingConvId(null);
      return;
    }
    const ok = await renameConversation(convId, trimmed);
    if (ok) {
      setEditingConvId(null);
    }
  }

  async function handleDeleteConversation(convId, e) {
    e?.stopPropagation();
    const ok = await deleteConversation(convId);
    if (ok) {
      setConfirmDeleteConvId(null);
    }
  }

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

  const hasStreamingText = messages.some(
    (m) => m.isStreaming && Boolean(m.content?.trim()),
  );
  const isThinking = isSending && !hasStreamingText;

  return (
    <aside className="relative flex h-full min-h-0 flex-col bg-ide-chat text-zinc-300 select-none border-l border-white/5">
      {/* Top Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/5 px-3 text-zinc-400">
        <div className="flex items-center gap-1.5 shrink-0">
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

        {/* Center: Active Conversation Title (Fixed in Header) */}
        <div className="min-w-0 flex-1 px-3 text-center">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex max-w-full items-center justify-center truncate text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
            title={activeConversation?.title || "New conversation"}
          >
            <span className="truncate">
              {activeConversation?.title || "New conversation"}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* <div className="relative">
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
          </div> */}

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
        <div className="absolute inset-0 z-40 flex flex-col bg-ide-chat p-3 border-r border-white/8 shadow-2xl animate-in fade-in duration-150">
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
            className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-ide-menu px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 hover:bg-[#24242c] hover:border-white/20 transition-all cursor-pointer shadow-sm"
          >
            <Plus className="size-4 text-zinc-300" />
            <span>New Conversation</span>
          </button>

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
                className="w-full rounded-lg border border-white/10 bg-ide-input py-1.5 pr-3 pl-8 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-cyan-500/50"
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
                const isEditing = editingConvId === id;
                const isConfirmingDelete = confirmDeleteConvId === id;

                if (isEditing) {
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-1.5 rounded-xl bg-ide-tab-active p-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingConvTitle}
                        onChange={(e) => setEditingConvTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            submitRenameConversation(id, e);
                          } else if (e.key === "Escape") {
                            setEditingConvId(null);
                          }
                        }}
                        className="min-w-0 flex-1 rounded border border-white/15 bg-black/30 px-2 py-1 text-xs text-white outline-none focus:border-cyan-500"
                        maxLength={120}
                      />
                      <button
                        type="button"
                        onClick={(e) => submitRenameConversation(id, e)}
                        className="grid size-6 shrink-0 place-items-center rounded text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                        title="Save title"
                        aria-label="Save conversation title"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingConvId(null)}
                        className="grid size-6 shrink-0 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                        title="Cancel"
                        aria-label="Cancel rename"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                }

                if (isConfirmingDelete) {
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs"
                    >
                      <span className="truncate text-[11px] font-medium text-red-200">
                        Delete &ldquo;{conv.title || "conversation"}&rdquo;?
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleDeleteConversation(id, e)}
                          className="grid size-6 place-items-center rounded bg-red-500/20 text-red-300 hover:bg-red-500/35 cursor-pointer"
                          title="Confirm delete"
                          aria-label="Confirm delete conversation"
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteConvId(null)}
                          className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                          title="Cancel"
                          aria-label="Cancel delete"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      selectConversation(id);
                      setShowHistory(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectConversation(id);
                        setShowHistory(false);
                      }
                    }}
                    className={`group flex w-full flex-col rounded-xl p-2.5 text-left transition-all cursor-pointer ${
                      isActive
                        ? "bg-ide-tab-active text-white shadow-sm"
                        : "hover:bg-white/5 text-zinc-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-200">
                        {conv.title || "Untitled Conversation"}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => startRenameConversation(conv, e)}
                            className="grid size-5 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                            title="Rename conversation"
                            aria-label={`Rename ${conv.title || "conversation"}`}
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingConvId(null);
                              setConfirmDeleteConvId(id);
                            }}
                            className="grid size-5 place-items-center rounded text-zinc-400 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                            title="Delete conversation"
                            aria-label={`Delete ${conv.title || "conversation"}`}
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                        {timeStr && (
                          <span className="text-[11px] text-zinc-500 font-normal">
                            {timeStr}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Folder className="size-3 shrink-0 text-zinc-500" />
                      <span className="truncate">{projectName}</span>
                    </div>
                  </div>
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
                  <div
                    className={` ${isUser ? "text-right max-w-[85%]" : "text-left"}`}
                  >
                    <div
                      className={`inline-block rounded-xl px-2 py-1.5 text-[11px] leading-5 font-normal ${
                        isUser
                          ? "bg-zinc-800 text-zinc-100 text-left"
                          : " text-zinc-200 text-left"
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap">{content}</p>
                      ) : (
                        <div className="space-y-2 text-[11px] leading-relaxed text-zinc-200">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              p: ({ children }) => (
                                <p className="mb-2 last:mb-0 leading-relaxed text-zinc-200">
                                  {children}
                                </p>
                              ),
                              ul: ({ children }) => (
                                <ul className="mb-2 list-disc pl-4 space-y-1 text-zinc-300">
                                  {children}
                                </ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="mb-2 list-decimal pl-4 space-y-1 text-zinc-300">
                                  {children}
                                </ol>
                              ),
                              li: ({ children }) => (
                                <li className="leading-relaxed">{children}</li>
                              ),
                              strong: ({ children }) => (
                                <strong className="font-semibold text-white">
                                  {children}
                                </strong>
                              ),
                              em: ({ children }) => (
                                <em className="italic text-zinc-300">
                                  {children}
                                </em>
                              ),
                              code: ({ inline, className, children, ...props }) => {
                                const isMultiline = String(children).includes("\n");
                                if (!isMultiline && !className) {
                                  return (
                                    <code
                                      className="rounded bg-black/40 px-1 py-0.5 font-mono text-[11px] text-[#ebc22b] border border-white/5"
                                      {...props}
                                    >
                                      {children}
                                    </code>
                                  );
                                }
                                return (
                                  <CodeBlock className={className}>
                                    {children}
                                  </CodeBlock>
                                );
                              },
                              a: ({ href, children }) => (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-cyan-400 underline hover:text-cyan-300"
                                >
                                  {children}
                                </a>
                              ),
                              h1: ({ children }) => (
                                <h1 className="text-sm font-bold text-white mb-1.5 mt-2 first:mt-0">
                                  {children}
                                </h1>
                              ),
                              h2: ({ children }) => (
                                <h2 className="text-xs font-bold text-white mb-1 mt-2 first:mt-0">
                                  {children}
                                </h2>
                              ),
                              h3: ({ children }) => (
                                <h3 className="text-xs font-semibold text-white mb-1 mt-1.5 first:mt-0">
                                  {children}
                                </h3>
                              ),
                            }}
                          >
                            {content}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                    <time className="mt-1 block text-[9px] font-medium text-zinc-600">
                      {formatTime(item.createdAt)}
                    </time>
                  </div>
                </article>
              );
            })}

            {isThinking && (
              <div className="py-2.5 pl-2">
                <LatticeLoader
                  status="working"
                  label="Thinking"
                  doneLabel="Done in"
                  errorLabel="Failed after"
                  pattern="orbit"
                  grid={3}
                  shape="round"
                  doneColor="#22c55e"
                  errorColor="#ef4444"
                  cellSize={4}
                  gap={0}
                  fontSize={12}
                  step={90}
                  idleOpacity={0.15}
                  glow={false}
                  glowColor=""
                  showTimer
                  color="#f5f5f5"
                />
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

        <BorderGlow edgeSensitivity={30}
          glowColor="40 80 80"
          backgroundColor="#212121"
          borderRadius={15}
          glowRadius={40}
          glowIntensity={1}
          coneSpread={25}
          animated
          colors={['#c084fc', '#f472b6', '#38bdf8']}
          >
          <form
            onSubmit={handleSubmit}
            className="rounded-xl p-2 "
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
              placeholder="Ask Auren..."
              aria-label="Message prompt"
            />

            {/* Bottom Row inside Input Box */}
            <div className="flex items-center justify-end pt-1">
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
        </BorderGlow>
      </div>
    </aside>
  );
}

export default ChatPanel;
