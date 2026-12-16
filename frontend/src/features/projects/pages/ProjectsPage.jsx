import { useEffect, useRef, useState } from "react";
import {
  AppWindow,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Clock3,
  Compass,
  FolderCode,
  GitFork,
  Image as ImageIcon,
  Layers,
  Layout,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Mic,
  PanelLeft,
  PenSquare,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { projectsApi } from "@/shared/service/projectService.js";
import { useAuth } from "@/features/auth/hooks/useAuth.js";
import { logout } from "@/features/auth/state/authThunk.js";
import { reset as resetChat } from "@/features/chat/state/chatSlice.js";
import { ArchLogo } from "@/components/ui/Brand.jsx";

function entityId(entity) {
  return entity?._id || entity?.id;
}

const PLACEHOLDER_PROMPTS = [
  "Ask Auren to create a blog about...",
  "Ask Auren to build a portfolio...",
  "Ask Auren to create a dashboard...",
  "Ask Auren to design an e-commerce store...",
  "Ask Auren to build a SaaS landing page...",
];

function useTypewriter(
  phrases = PLACEHOLDER_PROMPTS,
  { typingSpeed = 50, deletingSpeed = 25, pauseDuration = 2200 } = {},
) {
  const [displayText, setDisplayText] = useState(phrases[0] || "");
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(phrases[0]?.length || 0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!phrases || phrases.length === 0) return;

    const currentPhrase = phrases[phraseIndex];
    let timeout;

    if (!isDeleting) {
      if (charIndex < currentPhrase.length) {
        timeout = setTimeout(() => {
          setDisplayText(currentPhrase.slice(0, charIndex + 1));
          setCharIndex((prev) => prev + 1);
        }, typingSpeed);
      } else {
        timeout = setTimeout(() => {
          setIsDeleting(true);
        }, pauseDuration);
      }
    } else {
      const commonPrefix = "Ask Auren to ";
      const stopIndex = currentPhrase.startsWith(commonPrefix)
        ? commonPrefix.length
        : 0;

      if (charIndex > stopIndex) {
        timeout = setTimeout(() => {
          setDisplayText(currentPhrase.slice(0, charIndex - 1));
          setCharIndex((prev) => prev - 1);
        }, deletingSpeed);
      } else {
        setIsDeleting(false);
        const nextIndex = (phraseIndex + 1) % phrases.length;
        setPhraseIndex(nextIndex);
        setCharIndex(stopIndex);
      }
    }

    return () => clearTimeout(timeout);
  }, [
    charIndex,
    isDeleting,
    phraseIndex,
    phrases,
    typingSpeed,
    deletingSpeed,
    pauseDuration,
  ]);

  return displayText;
}

function generateProjectTitle(prompt) {
  if (!prompt || !prompt.trim()) return "New Project";
  const text = prompt.trim();
  // Strip common leading request prefixes
  const cleaned = text
    .replace(
      /^(can you|please|i want to|i want a|create a|create|build a|build|make a|make|generate a|generate|design a|design)\s+/i,
      "",
    )
    .replace(/^(a|an|the)\s+/i, "");

  const words = cleaned.split(/\s+/).slice(0, 4).join(" ");
  const title = words.replace(/\b\w/g, (c) => c.toUpperCase());
  return title.length > 28 ? `${title.slice(0, 25)}...` : title || "New Project";
}

export function ProjectsPage() {
  const { user } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showSidebar, setShowSidebar] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [activeNav, setActiveNav] = useState("new");
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyProjectId, setBusyProjectId] = useState(null);

  const textareaRef = useRef(null);
  const dynamicPlaceholder = useTypewriter(PLACEHOLDER_PROMPTS);

  const firstName = user?.name
    ? user.name.trim().split(" ")[0]
    : user?.username || "there";

  const userInitial = (user?.name || user?.username || "A")
    .charAt(0)
    .toUpperCase();

  useEffect(() => {
    let active = true;

    projectsApi
      .list()
      .then((items) => {
        if (active) setProjects(items || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleStartProject(rawPrompt) {
    const text = (rawPrompt ?? prompt).trim();
    if (!text || isCreating) return;

    setError("");
    setIsCreating(true);

    try {
      const title = generateProjectTitle(text);
      const newProject = await projectsApi.create(title);

      if (newProject) {
        dispatch(resetChat(entityId(newProject)));
        navigate(`/projects/${entityId(newProject)}`, {
          state: {
            project: newProject,
            initialPrompt: text,
          },
        });
      }
    } catch (requestError) {
      setError(requestError.message || "Failed to create project");
      setIsCreating(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleStartProject();
    }
  }

  function handleLogout() {
    dispatch(logout());
  }

  function startRenameProject(proj) {
    setConfirmDeleteId(null);
    setEditingProjectId(entityId(proj));
    setEditingTitle(proj.title || "");
  }

  async function submitRenameProject(projectId) {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingProjectId(null);
      return;
    }

    setError("");
    setBusyProjectId(projectId);
    try {
      const updated = await projectsApi.rename(projectId, trimmed);
      setProjects((prev) =>
        prev.map((item) => (entityId(item) === projectId ? updated : item)),
      );
      setEditingProjectId(null);
    } catch (requestError) {
      setError(requestError.message || "Failed to rename project");
    } finally {
      setBusyProjectId(null);
    }
  }

  async function handleDeleteProject(projectId) {
    setError("");
    setBusyProjectId(projectId);
    try {
      await projectsApi.remove(projectId);
      setProjects((prev) => prev.filter((item) => entityId(item) !== projectId));
      setConfirmDeleteId(null);
    } catch (requestError) {
      setError(requestError.message || "Failed to delete project");
    } finally {
      setBusyProjectId(null);
    }
  }

  const filteredProjects = projects.filter((p) =>
    p.title?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="relative flex h-svh w-full overflow-hidden bg-projects-bg-primary font-sans text-white select-none">
      {/* Mobile Drawer Backdrop */}
      {showSidebar && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] md:hidden"
          onClick={() => setShowSidebar(false)}
          aria-hidden="true"
        />
      )}

      {/* 1. Left Sidebar (Collapsible on Desktop, Slide-Over Drawer on Mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[85vw] shrink-0 flex-col border-r border-white/[0.06] bg-projects-sidebar p-3 transition-transform duration-200 ease-out md:static md:w-64 md:max-w-none md:translate-x-0 ${
          showSidebar ? "translate-x-0" : "-translate-x-full md:hidden"
        }`}
      >
        {/* Top Header / Workspace Selector */}
        <div className="relative mb-2">
          {/* Project Arch Logo + Sidebar Toggle */}
          <div className="mb-4 flex items-center justify-between px-1">
            <ArchLogo className="size-6 text-white transition-opacity hover:opacity-100 opacity-90" />
            <button
              type="button"
              onClick={() => setShowSidebar(false)}
              className="grid size-7 place-items-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-200 cursor-pointer"
              title="Hide Sidebar"
              aria-label="Toggle Sidebar"
            >
              <PanelLeft className="size-4" />
            </button>
          </div>

          {/* User Workspace Button */}
          <button
            type="button"
            onClick={() => setShowUserMenu((prev) => !prev)}
            className="flex w-full items-center gap-2.5 rounded-lg border border-white/10 bg-[#14141a] px-2.5 py-1.5 text-left text-xs transition-all hover:bg-[#1b1b22] hover:border-white/15 cursor-pointer shadow-sm"
          >
            <span className="grid size-5.5 place-items-center rounded border border-white/10 bg-white/[0.08] text-[11px] font-semibold text-zinc-200 shrink-0">
              {userInitial}
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-200">
              {firstName}&apos;s Auren
            </span>
            <ChevronDown className="size-3.5 text-zinc-400 shrink-0" />
          </button>

          {/* User Dropdown Menu */}
          {showUserMenu && (
            <div className="absolute top-full left-0 z-50 mt-1.5 w-full rounded-xl border border-white/10 bg-projects-popover p-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150">
              <div className="border-b border-white/5 px-2.5 py-2">
                <p className="truncate text-xs font-semibold text-white">
                  {user?.name || user?.username}
                </p>
                <p className="truncate text-[10px] text-zinc-400">
                  {user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="size-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>

        {/* Primary Navigation */}
        <nav className="space-y-0.5 pt-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setActiveNav("new");
              if (window.innerWidth < 768) setShowSidebar(false);
              textareaRef.current?.focus();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              activeNav === "new"
                ? "bg-white/[0.08] text-white shadow-sm"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <PenSquare className="size-3.5 text-zinc-300" />
            <span>New</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveNav("search");
              setShowSearch((prev) => !prev);
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              activeNav === "search" || showSearch
                ? "bg-white/[0.08] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <Search className="size-3.5 text-zinc-400" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav("projects")}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              activeNav === "projects"
                ? "bg-white/[0.08] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <LayoutGrid className="size-3.5 text-zinc-400" />
            <span className="flex-1 text-left">Projects</span>
            {projects.length > 0 && (
              <span className="rounded bg-white/5 px-1.5 py-0.2 text-[10px] text-zinc-400">
                {projects.length}
              </span>
            )}
          </button>       
        </nav>

        {/* Search input if toggled */}
        {showSearch && (
          <div className="mt-2 px-1 animate-in fade-in duration-150">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter projects..."
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-cyan-500"
              autoFocus
            />
          </div>
        )}

        {/* Projects List Section */}
        <div className="mt-5 flex min-h-0 flex-1 flex-col">
          <span className="px-3 pb-2 text-[11px] font-medium tracking-wider text-zinc-500">
            Projects
          </span>

          <div className="ide-scroll flex-1 space-y-0.5 overflow-y-auto pr-1">
            {isLoading ? (
              <div className="space-y-1.5 px-3 py-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-white/5" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-white/5" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-white/5" />
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="px-3 py-3 text-left text-[11px] text-zinc-600">
                {searchQuery ? "No matching projects" : "No projects yet"}
              </div>
            ) : (
              filteredProjects.map((proj) => {
                const id = entityId(proj);
                const isEditing = editingProjectId === id;
                const isConfirmingDelete = confirmDeleteId === id;
                const isBusy = busyProjectId === id;

                if (isEditing) {
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2 py-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingTitle}
                        disabled={isBusy}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            submitRenameProject(id);
                          } else if (e.key === "Escape") {
                            setEditingProjectId(null);
                          }
                        }}
                        className="min-w-0 flex-1 rounded border border-white/15 bg-black/30 px-2 py-0.5 text-xs text-white outline-none focus:border-cyan-500"
                        maxLength={120}
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => submitRenameProject(id)}
                        className="grid size-6 shrink-0 place-items-center rounded text-emerald-400 hover:bg-emerald-500/15 cursor-pointer"
                        title="Save name"
                        aria-label="Save project name"
                      >
                        {isBusy ? (
                          <LoaderCircle className="size-3.5 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setEditingProjectId(null)}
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate text-[11px] font-medium text-red-200">
                        Delete &ldquo;{proj.title}&rdquo;?
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteProject(id)}
                          className="grid size-6 place-items-center rounded bg-red-500/20 text-red-300 hover:bg-red-500/35 cursor-pointer"
                          title="Confirm delete"
                          aria-label="Confirm delete project"
                        >
                          {isBusy ? (
                            <LoaderCircle className="size-3 animate-spin" />
                          ) : (
                            <Check className="size-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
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
                    className="group flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
                  >
                    <Link
                      to={`/projects/${id}`}
                      state={{ project: proj }}
                      onClick={() => {
                        if (window.innerWidth < 768) setShowSidebar(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1"
                    >
                      <AppWindow className="size-3.5 text-zinc-500 transition-colors group-hover:text-zinc-300 shrink-0" />
                      <span className="truncate">{proj.title}</span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => startRenameProject(proj)}
                        className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                        title="Rename project"
                        aria-label={`Rename ${proj.title}`}
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProjectId(null);
                          setConfirmDeleteId(id);
                        }}
                        className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                        title="Delete project"
                        aria-label={`Delete ${proj.title}`}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* 2. Main Ambient Canvas (Center) */}
      <main className="relative flex min-w-0 flex-1 flex-col justify-between overflow-y-auto overflow-x-hidden bg-projects-canvas p-4 sm:p-6 select-text">
        {/* Atmospheric Glow Mesh Backdrop (Exactly like Lovable Screenshot) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {/* Deep top subtle gradient */}
          <div className="absolute -top-[20%] left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-900/25 via-indigo-950/15 to-transparent blur-[130px]" />
          {/* Electric Neon Magenta / Pink glow bottom-left */}
          <div className="absolute -bottom-[15%] -left-[10%] h-[700px] w-[700px] rounded-full bg-gradient-to-tr from-[#ec4899]/35 via-[#c026d3]/25 to-transparent blur-[150px]" />
          {/* Cosmic Royal Blue glow bottom-right */}
          <div className="absolute -bottom-[20%] -right-[10%] h-[750px] w-[750px] rounded-full bg-gradient-to-tl from-[#2563eb]/40 via-[#3b82f6]/25 to-transparent blur-[150px]" />
          {/* Mid subtle cyan shimmer */}
          <div className="absolute top-[40%] right-[0%] h-[400px] w-[400px] rounded-full bg-cyan-500/15 blur-[140px]" />
        </div>

        {/* Top Bar with Sidebar Re-open Toggle */}
        <div className="relative z-20 flex h-8 shrink-0 items-center">
          {!showSidebar && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSidebar(true)}
                className="grid size-7 place-items-center rounded border border-white/10 bg-white/[0.04] text-zinc-300 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                title="Show Sidebar"
                aria-label="Toggle Sidebar"
              >
                <PanelLeft className="size-4" />
              </button>
              <ArchLogo className="size-5.5 text-white/90" />
            </div>
          )}
        </div>
    
        {/* Central Hero Section */}
        <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center justify-center my-auto px-1 sm:px-4">
          {/* Heading */}
          <h1 className="mb-5 text-center text-2xl font-semibold tracking-tight text-white sm:mb-8 sm:text-4xl">
            Got an idea, {firstName}?
          </h1>

          {/* Central Chat Input Box */}
          <div className="w-full rounded-2xl border border-white/10 bg-projects-card/85 p-3 sm:p-4 shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl transition-all focus-within:border-white/20 focus-within:shadow-[0_0_50px_rgba(59,130,246,0.12)]">
            <textarea
              ref={textareaRef}
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={dynamicPlaceholder}
              disabled={isCreating}
              className="w-full resize-none bg-transparent px-1 text-base sm:text-sm font-normal text-zinc-100 placeholder:text-zinc-500 outline-none leading-relaxed min-h-[52px]"
            />

            {/* Bottom Row inside Input Box */}
            <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-3">
              {/* Left action button (+) */}
              <button
                type="button"
                className="grid size-7 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                title="Add attachment or context"
              >
                <Plus className="size-4" />
              </button>

              {/* Right action controls */}
              <div className="flex items-center gap-2">
                {/* Mode Selector */}
                <button
                  type="button"
                  className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <span>Build</span>
                  <ChevronDown className="size-3 text-zinc-400" />
                </button>

                {/* Submit / Mic Button */}
                {isCreating ? (
                  <div className="grid size-7 place-items-center rounded-full bg-white/10 text-white">
                    <LoaderCircle className="size-4 animate-spin" />
                  </div>
                ) : prompt.trim() ? (
                  <button
                    type="button"
                    onClick={() => handleStartProject()}
                    className="grid size-7 place-items-center rounded-full bg-white text-zinc-950 hover:bg-zinc-200 transition-colors cursor-pointer shadow-md"
                    title="Send prompt"
                  >
                    <ArrowUp className="size-4 stroke-[2.5]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="grid size-7 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    title="Voice input"
                  >
                    <Mic className="size-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick Action Pills Below the Input Box */}
          <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const text = "Create a modern SaaS app with a dashboard, interactive charts, and dark mode";
                setPrompt(text);
                textareaRef.current?.focus();
              }}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs text-zinc-300 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.08] cursor-pointer"
            >
              <Layout className="size-3 text-zinc-400" />
              <span>Create an app</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const text = "Build an image gallery portfolio with interactive filter tags and modal viewer";
                setPrompt(text);
                textareaRef.current?.focus();
              }}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs text-zinc-300 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.08] cursor-pointer"
            >
              <ImageIcon className="size-3 text-zinc-400" />
              <span>Generate gallery portfolio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const text = "Build a video streaming platform landing page with responsive cards and media player";
                setPrompt(text);
                textareaRef.current?.focus();
              }}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs text-zinc-300 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.08] cursor-pointer"
            >
              <Video className="size-3 text-zinc-400" />
              <span>Generate video streaming platform</span>
            </button>
          </div>

          {/* Error Message if Creation Fails */}
          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* Bottom Placeholder / Spacer */}
        <div className="relative z-10 h-6" />
      </main>
    </div>
  );
}

export default ProjectsPage;
