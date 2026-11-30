import { Code2, Eye, PanelLeft, PanelRight, X } from "lucide-react";
import { Link } from "react-router";
import { Brand } from "@/components/ui/Brand.jsx";

export function WorkspaceHeader({
  project,
  showLeftPanel = true,
  onToggleLeftPanel,
  showRightPanel = true,
  onToggleRightPanel,
  mode = "code",
  onToggleMode,
}) {
  return (
    <header className="flex h-ide-header items-center justify-between border-b border-ide-header-border bg-ide-header px-2 text-zinc-300 select-none">
      {/* Left side: Logo in 2/3 size */}
      <div className="flex items-center gap-2 pl-1">
        <Brand showText={false} size="size-[21px]" />
      </div>

      {/* Middle: Project title with website name */}
      <div className="pointer-events-none min-w-0 flex-1 px-4 text-center">
        <span className="truncate text-[12px] font-normal text-ide-text-primary tracking-normal font-sans">
          {project?.title || "Untitled Project"} - Auren
        </span>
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
