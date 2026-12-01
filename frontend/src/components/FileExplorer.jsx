import { useEffect, useRef, useState } from "react";
import { Tree } from "react-arborist";
import { filesApi } from "@/shared/service/filesService";
import {
  buildFileTree,
  joinFilePath,
  parentPath,
} from "@/shared/utils/fileTree";
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";

function getFolderIcon(name, isOpen) {
  const lower = name.toLowerCase();

  if (lower === "src") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-orange-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[7px] font-mono font-black text-orange-400 pt-0.5">
          &lt;/&gt;
        </span>
      </span>
    );
  }

  if (lower === "dist" || lower === "build" || lower === "out") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-purple-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[7px] text-purple-300 font-bold pt-0.5">
          o-o
        </span>
      </span>
    );
  }

  if (lower === "node_modules") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-zinc-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute size-1.5 rounded-full bg-emerald-500 top-2.5 right-1" />
      </span>
    );
  }

  if (lower === "app") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-rose-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[6px] text-rose-300 pt-0.5 font-bold">
          :::
        </span>
      </span>
    );
  }

  if (lower === "config") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-sky-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[8px] text-sky-300 pt-0.5">
          ⚙
        </span>
      </span>
    );
  }

  if (lower === "controller" || lower === "controllers") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-blue-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
      </span>
    );
  }

  if (lower === "middlewares" || lower === "middleware") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-teal-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[9px] text-teal-300 pt-0.5">
          ✦
        </span>
      </span>
    );
  }

  if (lower === "models" || lower === "model") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-rose-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[7px] text-rose-300 pt-0.5">
          ▤
        </span>
      </span>
    );
  }

  if (lower === "routes" || lower === "router") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-emerald-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[8px] text-emerald-300 pt-0.5 font-bold">
          ψ
        </span>
      </span>
    );
  }

  if (lower === "service" || lower === "services") {
    return (
      <span className="relative inline-flex items-center justify-center size-4 shrink-0 text-amber-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
          <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[8px] text-amber-300 pt-0.5">
          ⚙
        </span>
      </span>
    );
  }

  // Default folder
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 shrink-0 text-zinc-400">
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
    </svg>
  );
}

function getFileIcon(name) {
  const lower = name.toLowerCase();

  // Special services (ai.service.ts, broker.service.ts in screenshot)
  if (lower.endsWith(".service.ts") || lower.endsWith(".service.js")) {
    return (
      <svg className="size-3.5 shrink-0 text-amber-400" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2L2 7l1.7 10.3L12 22l8.3-4.7L22 7l-10-5zm0 3.2l5.7 12.8h-2.1l-1.2-3H9.6l-1.2 3H6.3L12 5.2zm-1.6 7.6h3.2L12 7.7l-1.6 5.1z" />
      </svg>
    );
  }

  // Docker
  if (lower.startsWith("dockerfile") || lower.includes("dockerignore")) {
    return (
      <svg className="size-3.5 shrink-0 text-tech-docker" viewBox="0 0 24 24" fill="currentColor">
        <path d="M13 3h2v2h-2V3zm-3 3h2v2h-2V6zm3 0h2v2h-2V6zm3 0h2v2h-2V6zm-9 3h2v2H7V9zm3 0h2v2h-2V9zm3 0h2v2h-2V9zm3 0h2v2h-2V9zm3 0h2v2h-2V9zm1 3c-.5 0-.9.2-1.3.5-.8-.5-1.9-.8-3-.8-1.5 0-2.8.5-3.8 1.4-.4-.3-.9-.4-1.4-.4-1.4 0-2.5 1-2.5 2.3 0 .4.1.8.3 1.2C3.1 16.9 2 18.3 2 20c0 .6.4 1 1 1 5.5 0 10-1.8 13.5-5 .7.1 1.4.1 2.1-.2 1.4-.5 2.4-1.6 2.4-3 0-.5-.4-.8-.9-.8h-.1z" />
      </svg>
    );
  }

  // tsconfig
  if (lower.startsWith("tsconfig")) {
    return (
      <span className="relative inline-flex items-center justify-center size-3.5 shrink-0 select-none">
        <span className="font-bold text-[9px] text-tech-typescript tracking-tighter">TS</span>
        <span className="absolute -bottom-1 -right-1 text-[7px] text-zinc-400">⚙</span>
      </span>
    );
  }

  // package.json / package-lock.json
  if (lower.startsWith("package")) {
    return (
      <svg className="size-3.5 shrink-0 text-tech-npm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" />
        <text x="12" y="14" fontSize="7" fontWeight="bold" fill="currentColor" stroke="none" textAnchor="middle">JS</text>
      </svg>
    );
  }

  // TypeScript
  if (lower.endsWith(".ts")) {
    return (
      <span className="font-bold text-[10px] text-tech-typescript tracking-tighter w-3.5 shrink-0 text-center select-none">
        TS
      </span>
    );
  }

  // TypeScript React
  if (lower.endsWith(".tsx")) {
    return (
      <span className="font-bold text-[9px] text-tech-nextjs tracking-tighter w-3.5 shrink-0 text-center select-none">
        TSX
      </span>
    );
  }

  // JavaScript React
  if (lower.endsWith(".jsx")) {
    return (
      <span className="font-bold text-[9px] text-tech-react tracking-tighter w-3.5 shrink-0 text-center select-none">
        JSX
      </span>
    );
  }

  // JavaScript
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return (
      <span className="font-bold text-[10px] text-tech-javascript tracking-tighter w-3.5 shrink-0 text-center select-none">
        JS
      </span>
    );
  }

  // JSON
  if (lower.endsWith(".json")) {
    return <span className="font-bold text-[10px] text-amber-400 tracking-tighter w-3.5 shrink-0 text-center">{"{}"}</span>;
  }

  // CSS / SCSS
  if (lower.endsWith(".css") || lower.endsWith(".scss")) {
    return <span className="font-bold text-[11px] text-pink-400 tracking-tighter w-3.5 shrink-0 text-center">#</span>;
  }

  // HTML
  if (lower.endsWith(".html")) {
    return <span className="font-bold text-[10px] text-orange-400 tracking-tighter w-3.5 shrink-0 text-center">&lt;&gt;</span>;
  }

  // Markdown
  if (lower.endsWith(".md")) {
    return <span className="font-bold text-[9px] text-sky-400 tracking-tighter w-3.5 shrink-0 text-center">MD</span>;
  }

  // Default file
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5 shrink-0 text-zinc-500">
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function CreatingRowNode({ node, style, onSubmit, onCancel }) {
  const [currentName, setCurrentName] = useState("");
  const inputRef = useRef(null);
  const isFolder = node.data.type === "folder";
  const trimmed = currentName.trim();
  const isTaken = trimmed ? node.data.checkCreateTaken?.(trimmed) : false;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const val = inputRef.current?.value.trim();
      if (!val) {
        onCancel();
        return;
      }
      if (isTaken) return;
      onSubmit(val);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }

  return (
    <div
      style={style}
      className="relative flex items-center gap-1.5 pr-2 py-0.5 text-[12.5px] font-normal select-none bg-white/[0.04]"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Indentation guide lines */}
      {node.level > 0 && (
        <span
          className="absolute top-0 bottom-0 border-l border-white/[0.04]"
          style={{ left: `${(node.level - 1) * 14 + 10}px` }}
        />
      )}

      {/* Chevron spacer */}
      <span className="grid size-4 shrink-0 place-items-center text-zinc-500">
        {isFolder ? (
          <ChevronDown className="size-3 text-zinc-400" />
        ) : (
          <span className="size-3" />
        )}
      </span>

      {/* Dynamic icon updating instantly as you type */}
      {isFolder
        ? getFolderIcon(currentName || "folder", true)
        : getFileIcon(currentName || "file")}

      <div className="relative flex-1 min-w-0">
        <input
          ref={inputRef}
          type="text"
          value={currentName}
          onChange={(e) => setCurrentName(e.target.value)}
          className={`h-5 w-full bg-ide-menu text-white text-[12px] px-1.5 py-0 border outline-none rounded-[2px] font-sans selection:bg-ide-selection shadow-inner ${
            isTaken
              ? "border-red-500 focus:border-red-500"
              : "border-ide-accent-blue focus:border-ide-accent-blue"
          }`}
          placeholder=""
          onKeyDown={handleKeyDown}
          onBlur={() => {
            const val = inputRef.current?.value.trim();
            if (val && !isTaken) onSubmit(val);
            else onCancel();
          }}
          onClick={(e) => e.stopPropagation()}
        />
        {isTaken && (
          <div className="absolute left-0 top-full z-50 mt-1 max-w-xs rounded border border-red-500/60 bg-ide-error-banner px-2 py-1 text-[11px] font-medium text-red-100 shadow-2xl pointer-events-none whitespace-normal leading-tight">
            A file or folder &apos;{trimmed}&apos; already exists at this location.
          </div>
        )}
      </div>
    </div>
  );
}

function InlineRenameInput({ defaultValue, isFolder, checkTaken, onSubmit, onCancel }) {
  const [currentVal, setCurrentVal] = useState(defaultValue);
  const inputRef = useRef(null);
  const trimmed = currentVal.trim();
  const isTaken =
    trimmed && trimmed.toLowerCase() !== defaultValue.toLowerCase()
      ? checkTaken?.(trimmed)
      : false;

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (!isFolder) {
      const lastDot = defaultValue.lastIndexOf(".");
      if (lastDot > 0) {
        el.setSelectionRange(0, lastDot);
        return;
      }
    }
    el.select();
  }, [defaultValue, isFolder]);

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const val = inputRef.current?.value.trim();
      if (!val || val === defaultValue) {
        onCancel();
        return;
      }
      if (isTaken) return;
      onSubmit(val);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }

  return (
    <div className="relative flex-1 min-w-0">
      <input
        ref={inputRef}
        value={currentVal}
        onChange={(e) => setCurrentVal(e.target.value)}
        type="text"
        className={`h-5 w-full bg-ide-menu text-white text-[12.5px] px-1.5 py-0 border outline-none rounded-[2px] font-sans selection:bg-ide-selection shadow-inner ${
          isTaken
            ? "border-red-500 focus:border-red-500"
            : "border-ide-accent-blue focus:border-ide-accent-blue"
        }`}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          const val = inputRef.current?.value.trim();
          if (val && val !== defaultValue && !isTaken) {
            onSubmit(val);
          } else {
            onCancel();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      />
      {isTaken && (
        <div className="absolute left-0 top-full z-50 mt-1 max-w-xs rounded border border-red-500/60 bg-ide-error-banner px-2 py-1 text-[11px] font-medium text-red-100 shadow-2xl pointer-events-none whitespace-normal leading-tight">
          A file or folder &apos;{trimmed}&apos; already exists at this location.
        </div>
      )}
    </div>
  );
}

function FileNode({ node, style, dragHandle }) {
  const isCreating = Boolean(node.data.isCreating);

  if (isCreating) {
    return (
      <CreatingRowNode
        node={node}
        style={style}
        onSubmit={node.data.onCreatingSubmit}
        onCancel={node.data.onCreatingCancel}
      />
    );
  }

  const isFolder = node.isInternal;
  const isSelected = node.isSelected;
  const isEditing = Boolean(node.data.isEditing);

  return (
    <div
      ref={dragHandle}
      style={style}
      className={`group relative flex items-center gap-1.5 pr-2 py-0.5 text-[12.5px] font-normal cursor-pointer select-none transition-colors ${
        isSelected
          ? "bg-ide-item-active text-white"
          : "text-zinc-300 hover:bg-white/[0.04] hover:text-white"
      }`}
      onClick={(event) => {
        event.stopPropagation();
        if (isEditing) return;
        if (isFolder) {
          node.toggle();
        } else {
          node.select();
          node.data.onOpen(node.id);
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (isEditing) return;
        node.select();
        node.data.onContextMenu?.(event, node);
      }}
    >
      {/* Indentation guide lines */}
      {node.level > 0 && (
        <span
          className="absolute top-0 bottom-0 border-l border-white/[0.04]"
          style={{ left: `${(node.level - 1) * 14 + 10}px` }}
        />
      )}

      {/* Chevron for folder or spacer for file */}
      <span className="grid size-4 shrink-0 place-items-center text-zinc-500">
        {isFolder ? (
          node.isOpen ? (
            <ChevronDown className="size-3 text-zinc-400" />
          ) : (
            <ChevronRight className="size-3 text-zinc-500" />
          )
        ) : (
          <span className="size-3" />
        )}
      </span>

      {/* Folder or File Icon */}
      {isFolder ? (
        getFolderIcon(node.data.name, node.isOpen)
      ) : (
        getFileIcon(node.data.name)
      )}

      {/* Label or Inline Rename Input */}
      {isEditing ? (
        <InlineRenameInput
          defaultValue={node.data.name}
          isFolder={isFolder}
          checkTaken={node.data.checkRenameTaken}
          onSubmit={node.data.onRenameSubmit}
          onCancel={node.data.onRenameCancel}
        />
      ) : (
        <span className="min-w-0 flex-1 truncate tracking-normal font-sans pl-0.5">
          {node.data.name}
        </span>
      )}

      {/* Action buttons (Rename, Delete) - hidden when editing */}
      {!isEditing && (
        <span className="hidden items-center gap-0.5 group-hover:flex pl-1">
          <button
            type="button"
            className="grid size-5 place-items-center rounded text-zinc-500 hover:bg-white/10 hover:text-white cursor-pointer"
            onClick={(event) => {
              event.stopPropagation();
              node.data.onRename(node.data);
            }}
            aria-label={`Rename ${node.data.name}`}
            title="Rename"
          >
            <Pencil className="size-2.5" />
          </button>
          <button
            type="button"
            className="grid size-5 place-items-center rounded text-zinc-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
            onClick={(event) => {
              event.stopPropagation();
              node.data.onDelete(node.data);
            }}
            aria-label={`Delete ${node.data.name}`}
            title="Delete"
          >
            <Trash2 className="size-2.5" />
          </button>
        </span>
      )}
    </div>
  );
}

export function FileExplorer({
  runtimeId,
  filePaths,
  activePath,
  onOpen,
  onRefresh,
  onRelocate,
  onRemove,
  projectName = "Auren",
}) {
  const containerRef = useRef(null);
  const treeRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 260, height: 400 });
  const [searchTerm, setSearchTerm] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const filterInputRef = useRef(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [creatingItem, setCreatingItem] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const contextMenuRef = useRef(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [error, setError] = useState("");
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(""), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    function handleClickOutside(event) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setMoreMenuOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setMoreMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!contextMenu) return;

    function handleClickOutside(event) {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target)) {
        setContextMenu(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu]);

  useEffect(() => {
    function handleGlobalKeyDown(event) {
      if (pendingDelete) {
        if (event.key === "Escape" && !isMutating) {
          event.preventDefault();
          setPendingDelete(null);
        }
        return;
      }

      if (["INPUT", "TEXTAREA"].includes(event.target?.tagName)) return;

      if (event.key === "F2" && selectedNode) {
        event.preventDefault();
        startRename(selectedNode);
      } else if (event.key === "Delete" && selectedNode) {
        event.preventDefault();
        deleteNode(selectedNode);
      }
    }

    document.addEventListener("keydown", handleGlobalKeyDown);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown);
  }, [selectedNode, filePaths, pendingDelete, isMutating]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      setDimensions({
        width: Math.max(180, Math.floor(entry.contentRect.width)),
        height: Math.max(160, Math.floor(entry.contentRect.height)),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function selectedParent(customParent) {
    if (customParent) return customParent;
    if (!selectedNode) return "/";
    return selectedNode.type === "folder"
      ? selectedNode.id
      : parentPath(selectedNode.id);
  }

  function startCreate(type, parentDir) {
    const targetParent = parentDir ?? selectedParent();
    setCreatingItem({ type, parent: targetParent });
    if (targetParent && targetParent !== "/") {
      treeRef.current?.open(targetParent);
    }
  }

  function isPathTaken(targetPath) {
    const normalized = targetPath.toLowerCase().replace(/\/+$/, "");
    return filePaths.some((path) => {
      const lower = path.toLowerCase();
      return lower === normalized || lower.startsWith(`${normalized}/`);
    });
  }

  async function handleCreatingSubmit(name) {
    if (!creatingItem) return;
    const cleanName = name.trim();
    if (!cleanName || cleanName.includes("/") || cleanName === "." || cleanName === "..") {
      setError("Please enter a valid name without slashes.");
      setCreatingItem(null);
      return;
    }

    const parentDir = creatingItem.parent || "/";
    const newPath = joinFilePath(parentDir, cleanName);

    if (isPathTaken(newPath)) {
      setError(`A file or folder "${cleanName}" already exists at this location.`);
      setCreatingItem(null);
      return;
    }

    setError("");
    setIsMutating(true);
    const itemType = creatingItem.type;
    setCreatingItem(null);

    try {
      if (itemType === "file") {
        await filesApi.create(runtimeId, {
          [newPath]: "",
        });
        await onRefresh();
        onOpen(newPath);
      } else {
        await filesApi.createFolder(runtimeId, newPath);
        await onRefresh();
        setTimeout(() => {
          treeRef.current?.open(newPath);
        }, 50);
      }
    } catch (requestError) {
      const msg =
        requestError?.response?.data?.message ||
        requestError?.message ||
        "Failed to create item.";
      setError(msg);
    } finally {
      setIsMutating(false);
    }
  }

  function handleCreatingCancel() {
    setCreatingItem(null);
  }

  function startRename(nodeData) {
    if (!nodeData) return;
    setEditingNodeId(nodeData.id);
  }

  async function handleRenameSubmit(nodeData, newName) {
    setEditingNodeId(null);
    const cleanName = newName.trim();
    if (!cleanName || cleanName === nodeData.name) return;

    if (cleanName.includes("/") || cleanName === "." || cleanName === "..") {
      setError("Please enter a valid name without slashes.");
      return;
    }

    const destination = joinFilePath(parentPath(nodeData.id), cleanName);
    if (destination === nodeData.id) return;

    if (
      destination.toLowerCase() !== nodeData.id.toLowerCase() &&
      isPathTaken(destination)
    ) {
      setError(`A file or folder "${cleanName}" already exists at this location.`);
      return;
    }

    setError("");
    setIsMutating(true);
    try {
      await filesApi.relocate(runtimeId, nodeData.id, destination, filePaths);
      onRelocate(nodeData.id, destination);
      await onRefresh();
    } catch (requestError) {
      const msg =
        requestError?.response?.data?.message ||
        requestError?.message ||
        "Failed to rename item.";
      setError(msg);
    } finally {
      setIsMutating(false);
    }
  }

  function deleteNode(node) {
    const affectedPaths = filePaths.filter(
      (path) => path === node.id || path.startsWith(`${node.id}/`),
    );
    if (!affectedPaths.length) return;
    setPendingDelete({ node, affectedPaths });
  }

  async function confirmDeleteNode() {
    if (!pendingDelete || isMutating) return;
    const { node, affectedPaths } = pendingDelete;

    setError("");
    setIsMutating(true);
    try {
      await filesApi.remove(runtimeId, affectedPaths);
      onRemove(node.id);
      setPendingDelete(null);
      await onRefresh();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          "Failed to delete item.",
      );
      setPendingDelete(null);
    } finally {
      setIsMutating(false);
    }
  }

  function handleContextMenu(event, node) {
    event.preventDefault();
    event.stopPropagation();
    setSelectedNode(node.data);
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      node,
    });
  }

  function insertCreatingNode(nodes, creating) {
    if (!creating) return nodes;

    const virtualNode = {
      id: "__creating_node__",
      name: "",
      type: creating.type,
      isCreating: true,
      ...(creating.type === "folder" ? { children: [] } : {}),
    };

    const parent = creating.parent;
    if (!parent || parent === "/") {
      return [virtualNode, ...nodes];
    }

    function insertRecursive(items) {
      return items.map((item) => {
        if (item.id === parent) {
          return {
            ...item,
            children: [virtualNode, ...(item.children || [])],
          };
        }
        if (item.children) {
          return {
            ...item,
            children: insertRecursive(item.children),
          };
        }
        return item;
      });
    }

    return insertRecursive(nodes);
  }

  const baseTreeData = buildFileTree(filePaths);
  const displayTreeData = insertCreatingNode(baseTreeData, creatingItem);

  function decorateNodes(nodes) {
    return nodes.map((node) => ({
      ...node,
      isEditing: editingNodeId === node.id,
      onOpen,
      onRename: startRename,
      onRenameSubmit: (newName) => handleRenameSubmit(node, newName),
      onRenameCancel: () => setEditingNodeId(null),
      checkRenameTaken: (newName) => {
        const dest = joinFilePath(parentPath(node.id), newName);
        return isPathTaken(dest);
      },
      checkCreateTaken: (newName) => {
        const parentDir = creatingItem?.parent || "/";
        const dest = joinFilePath(parentDir, newName);
        return isPathTaken(dest);
      },
      onDelete: deleteNode,
      onContextMenu: handleContextMenu,
      onCreatingSubmit: handleCreatingSubmit,
      onCreatingCancel: handleCreatingCancel,
      ...(node.children ? { children: decorateNodes(node.children) } : {}),
    }));
  }

  async function moveNode({ dragNodes, parentId }) {
    const node = dragNodes[0]?.data;
    if (!node) return;
    const destination = joinFilePath(parentId || "/", node.name);
    if (destination === node.id || destination.startsWith(`${node.id}/`))
      return;

    setError("");
    setIsMutating(true);
    try {
      await filesApi.relocate(runtimeId, node.id, destination, filePaths);
      onRelocate(node.id, destination);
      await onRefresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <aside className="flex min-h-0 flex-col border-r border-ide-border-subtle bg-ide-sidebar">
      {/* Explorer Top Header with Title and Three-Dots Menu */}
      <div className="relative flex h-9 shrink-0 items-center justify-between border-b border-ide-border-subtle px-3 select-none">
        <span className="text-[11px] font-semibold text-zinc-300 tracking-normal">
          Explorer
        </span>
        <div ref={moreMenuRef} className="relative">
          <button
            className="grid size-6 place-items-center rounded text-zinc-400 hover:bg-white/8 hover:text-white cursor-pointer transition-colors"
            type="button"
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            aria-label="More actions"
            title="More actions"
          >
            <MoreHorizontal className="size-3.5" />
          </button>

          {moreMenuOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 min-w-[140px] rounded-[4px] border border-ide-menu-border bg-ide-menu p-1 text-[12px] text-ide-text-primary shadow-ide-menu select-none">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-[3px] px-2.5 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  setMoreMenuOpen(false);
                  startCreate("file", "/");
                }}
              >
                <span>New File</span>
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-[3px] px-2.5 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  setMoreMenuOpen(false);
                  startCreate("folder", "/");
                }}
              >
                <span>New Folder</span>
              </button>
              <div className="my-1 border-b border-ide-menu-border" />
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 rounded-[3px] px-2.5 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setShowFilter(true);
                  setTimeout(() => filterInputRef.current?.focus(), 50);
                }}
              >
                <span>Filter Files</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {(showFilter || Boolean(searchTerm)) && (
        <label className="relative mx-2.5 my-2 block shrink-0 animate-in fade-in duration-150">
          <Search className="absolute top-2 left-2 size-3.5 text-zinc-500" />
          <input
            ref={filterInputRef}
            className="h-8 w-full rounded border border-ide-border-subtle bg-ide-input pr-8 pl-7 text-xs font-semibold text-zinc-300 outline-none placeholder:text-zinc-500 focus:border-cyan-500/70"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSearchTerm("");
                setShowFilter(false);
              }
            }}
            placeholder="Filter files"
            aria-label="Filter files"
          />
          <button
            type="button"
            className="absolute top-1.5 right-1.5 grid size-5 place-items-center text-zinc-500 hover:text-white cursor-pointer"
            onClick={() => {
              setSearchTerm("");
              setShowFilter(false);
            }}
            aria-label="Close filter"
            title="Close filter"
          >
            <X className="size-3" />
          </button>
        </label>
      )}

      {error && (
        <div className="mx-2.5 mb-2 flex items-start justify-between rounded bg-red-500/10 p-2 text-[11px] font-medium text-red-300 border border-red-500/20 animate-in fade-in duration-100">
          <span className="flex-1 leading-snug">{error}</span>
          <button
            type="button"
            className="ml-2 text-red-400 hover:text-white cursor-pointer shrink-0"
            onClick={() => setError("")}
            title="Dismiss"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 overflow-hidden p-2"
      >
        <Tree
          ref={treeRef}
          data={decorateNodes(displayTreeData)}
          width={dimensions.width}
          height={Math.max(100, dimensions.height)}
          rowHeight={23}
          indent={14}
          openByDefault
          disableMultiSelection
          selection={activePath}
          searchTerm={searchTerm}
          onActivate={(node) => {
            if (node.data.type === "file" && !node.data.isCreating) onOpen(node.id);
          }}
          onSelect={(nodes) => setSelectedNode(nodes[0]?.data || null)}
          onMove={moveNode}
          aria-label="Project files"
        >
          {FileNode}
        </Tree>
        {isMutating && (
          <div
            className="absolute inset-0 bg-ide-sidebar/45"
            aria-label="Updating files"
          />
        )}
      </div>

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 min-w-[200px] rounded-[4px] border border-ide-menu-border bg-ide-menu p-1 text-[12px] text-ide-text-primary shadow-ide-menu select-none"
          style={{
            top: Math.min(
              contextMenu.y,
              window.innerHeight -
                (contextMenu.node.isInternal ||
                contextMenu.node.data?.type === "folder"
                  ? 140
                  : 80) -
                10,
            ),
            left: Math.min(contextMenu.x, window.innerWidth - 210 - 10),
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {contextMenu.node.isInternal ||
          contextMenu.node.data?.type === "folder" ? (
            <>
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  startCreate("file", contextMenu.node.data.id);
                  setContextMenu(null);
                }}
              >
                <span>New File...</span>
              </button>
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  startCreate("folder", contextMenu.node.data.id);
                  setContextMenu(null);
                }}
              >
                <span>New Folder...</span>
              </button>
              <div className="my-1 border-b border-ide-menu-border" />
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  startRename(contextMenu.node.data);
                  setContextMenu(null);
                }}
              >
                <span>Rename...</span>
                <span className="text-[11px] text-ide-text-muted group-hover:text-zinc-200">
                  F2
                </span>
              </button>
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  deleteNode(contextMenu.node.data);
                  setContextMenu(null);
                }}
              >
                <span>Delete</span>
                <span className="text-[11px] text-ide-text-muted group-hover:text-zinc-200">
                  Delete
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  startRename(contextMenu.node.data);
                  setContextMenu(null);
                }}
              >
                <span>Rename...</span>
                <span className="text-[11px] text-ide-text-muted group-hover:text-zinc-200">
                  F2
                </span>
              </button>
              <button
                type="button"
                className="group flex w-full items-center justify-between rounded-[3px] px-3 py-1.5 text-left transition-colors hover:bg-ide-menu-hover hover:text-white cursor-pointer"
                onClick={() => {
                  deleteNode(contextMenu.node.data);
                  setContextMenu(null);
                }}
              >
                <span>Delete</span>
                <span className="text-[11px] text-ide-text-muted group-hover:text-zinc-200">
                  Delete
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px] animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          onClick={() => {
            if (!isMutating) setPendingDelete(null);
          }}
        >
          <div
            className="w-full max-w-[380px] overflow-hidden rounded-md border border-ide-menu-border bg-ide-menu text-ide-text-primary shadow-ide-menu animate-in zoom-in-95 duration-150"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3 px-4 pt-4 pb-3">
              <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded border border-red-500/25 bg-red-500/10 text-red-400">
                <Trash2 className="size-4" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="delete-dialog-title"
                    className="text-[13px] font-semibold text-ide-text-title"
                  >
                    Delete{" "}
                    {pendingDelete.node.type === "folder" ? "Folder" : "File"}
                  </h2>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setPendingDelete(null)}
                    className="grid size-5 place-items-center rounded text-ide-text-muted transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
                    aria-label="Close delete dialog"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <p className="mt-1.5 text-[12px] leading-relaxed text-ide-text-secondary">
                  Are you sure you want to delete{" "}
                  <span className="inline-block max-w-full truncate rounded border border-ide-border-hairline bg-ide-input px-1.5 py-0.5 align-bottom font-mono text-[11px] text-white">
                    {pendingDelete.node.name}
                  </span>
                  ?
                </p>

                <p className="mt-1.5 text-[11px] text-ide-text-muted">
                  {(() => {
                    if (pendingDelete.node.type !== "folder") {
                      return "This action cannot be undone.";
                    }
                    const visibleCount = pendingDelete.affectedPaths.filter(
                      (path) => !path.endsWith("/.gitkeep"),
                    ).length;
                    return visibleCount > 0
                      ? `This folder and its ${visibleCount} ${
                          visibleCount === 1 ? "file" : "files"
                        } will be permanently deleted.`
                      : "This empty folder will be permanently deleted.";
                  })()}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-ide-border-hairline bg-ide-sidebar/60 px-4 py-2.5">
              <button
                type="button"
                autoFocus
                disabled={isMutating}
                onClick={() => setPendingDelete(null)}
                className="h-7 rounded-[4px] border border-ide-menu-border bg-transparent px-3 text-[12px] font-medium text-ide-text-primary transition-colors hover:bg-white/8 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={confirmDeleteNode}
                className="h-7 rounded-[4px] bg-red-600 px-3 text-[12px] font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                {isMutating ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

export default FileExplorer;
