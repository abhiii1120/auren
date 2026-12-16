import { useState } from "react";
import { Check, Code2, Eye, PanelLeft, PanelRight, Pencil, X } from "lucide-react";
import { Link } from "react-router";
import { Brand } from "@/components/ui/Brand.jsx";

export function WorkspaceHeader({
  project,
  onRenameProject,
  showLeftPanel = true,
  onToggleLeftPanel,
  showRightPanel = true,
  onToggleRightPanel,
  mode = "code",
  onToggleMode,
}) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  function beginRename() {
    if (!onRenameProject) return;
    setDraftTitle(project?.title || "");
    setIsEditingTitle(true);
  }

  async function commitRename() {
    const trimmed = draftTitle.trim();
    if (!trimmed || trimmed === project?.title) {
      setIsEditingTitle(false);
      return;
    }

    setIsRenaming(true);
    try {
      await onRenameProject(trimmed);
      setIsEditingTitle(false);
    } finally {
      setIsRenaming(false);
    }
  }

  return (
    <header className="flex h-ide-header items-center justify-between border-b border-ide-header-border bg-ide-header px-2 text-zinc-300 select-none">
      {/* Left side: Logo in 2/3 size */}
      <div className="flex items-center gap-2 pl-1">
        <Brand showText={false} size="size-[21px]" />
      </div>

      {/* Middle: Project title with website name (click pencil or double-click to rename) */}
      <div className="flex min-w-0 flex-1 items-center justify-center px-1.5 sm:px-4 text-center">
        {isEditingTitle ? (
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={draftTitle}
              disabled={isRenaming}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === "Escape") {
                  setIsEditingTitle(false);
                }
              }}
              className="w-56 rounded border border-white/15 bg-black/40 px-2 py-0.5 text-center text-[12px] text-white outline-none focus:border-cyan-500"
              maxLength={120}
            />
            <button
              type="button"
              disabled={isRenaming}
              onClick={commitRename}
              className="grid size-5 place-items-center rounded text-emerald-400 hover:bg-white/10 cursor-pointer"
              title="Save project name"
              aria-label="Save project name"
            >
              <Check className="size-3" />
            </button>
            <button
              type="button"
              disabled={isRenaming}
              onClick={() => setIsEditingTitle(false)}
              className="grid size-5 place-items-center rounded text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              title="Cancel rename"
              aria-label="Cancel rename"
            >
              <X className="size-3" />
            </button>
          </div>
        ) : (
          <div className="group inline-flex min-w-0 items-center gap-1.5">
            <span
              onDoubleClick={beginRename}
              className="truncate text-[12px] font-normal text-ide-text-primary tracking-normal font-sans"
              title={onRenameProject ? "Double-click to rename project" : undefined}
            >
              {project?.title || "Untitled Project"} - Auren
            </span>
            {onRenameProject && (
              <button
                type="button"
                onClick={beginRename}
                className="grid size-5 shrink-0 place-items-center rounded text-zinc-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white/10 hover:text-zinc-200 cursor-pointer"
                title="Rename project"
                aria-label="Rename project"
              >
                <Pencil className="size-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right side: Panel toggles + Preview/Code toggle + Close project (X) button */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleLeftPanel}
          className={`grid size-5.5 place-items-center rounded transition-colors ${
            showLeftPanel
              ? "text-zinc-200 bg-white/10"
              : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
          }`}
          title={showLeftPanel ? "Hide Primary Side Bar (File Explorer)" : "Show Primary Side Bar (File Explorer)"}
          aria-label="Toggle Left Panel"
        >
          <PanelLeft className="size-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          className={`grid size-5.5 place-items-center rounded transition-colors ${
            showRightPanel
              ? "text-zinc-200 bg-white/10"
              : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
          }`}
          title={showRightPanel ? "Hide Secondary Side Bar (Chat Panel)" : "Show Secondary Side Bar (Chat Panel)"}
          aria-label="Toggle Right Panel"
        >
          <PanelRight className="size-3.5" />
        </button>

        {onToggleMode && (
          <button
            type="button"
            onClick={onToggleMode}
            className={`grid size-6.5 place-items-center rounded transition-colors ${
              mode === "preview"
                ? "text-cyan-400 bg-white/10"
                : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
            }`}
            title={mode === "code" ? "Show Preview" : "Show Code Editor"}
            aria-label={mode === "code" ? "Show Preview" : "Show Code Editor"}
          >
            {mode === "code" ? (
              <Eye className="size-3.5" />
            ) : (
              <Code2 className="size-3.5" />
            )}
          </button>
        )}

        <Link
          to="/projects"
          className="grid size-6.5 place-items-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          title="Close project (Back to projects)"
          aria-label="Close project"
        >
          <X className="size-3.5" />
        </Link>
      </div>
    </header>
  );
}

export default WorkspaceHeader;
