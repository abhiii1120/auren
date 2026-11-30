import { useEffect, useRef } from "react";
import { Editor } from "@monaco-editor/react";
import { languageForPath } from "@/shared/utils/fileTree";
import { FileCode2, FileJson2, FileText, Save, X } from "lucide-react";

function getTabFileIcon(path) {
  if (!path) return <FileCode2 className="size-3.5 shrink-0 text-sky-400" />;
  const ext = path.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "tsx":
    case "jsx":
      return <FileCode2 className="size-3.5 shrink-0 text-cyan-400" />;
    case "ts":
    case "js":
      return <FileCode2 className="size-3.5 shrink-0 text-sky-400" />;
    case "json":
      return <FileJson2 className="size-3.5 shrink-0 text-amber-400" />;
    case "css":
    case "scss":
      return <FileCode2 className="size-3.5 shrink-0 text-pink-400" />;
    case "html":
      return <FileCode2 className="size-3.5 shrink-0 text-orange-400" />;
    case "md":
      return <FileText className="size-3.5 shrink-0 text-emerald-400" />;
    default:
      return <FileText className="size-3.5 shrink-0 text-zinc-400" />;
  }
}

function handleEditorWillMount(monaco) {
  // Define custom dark theme matching the workspace palette
  monaco.editor.defineTheme("loveable-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "", background: "111116", foreground: "d4d4d8" },
      { token: "comment", foreground: "71717a", fontStyle: "italic" },
      { token: "keyword", foreground: "f43f5e" },
      { token: "string", foreground: "a5f3fc" },
      { token: "number", foreground: "fbbf24" },
      { token: "type", foreground: "38bdf8" },
      { token: "tag", foreground: "38bdf8" },
      { token: "attribute.name", foreground: "c084fc" },
    ],
    colors: {
      "editor.background": "#111116",
      "editor.foreground": "#d4d4d8",
      "editorLineNumber.foreground": "#3f3f46",
      "editorLineNumber.activeForeground": "#a1a1aa",
      "editor.lineHighlightBackground": "#171720",
      "editorCursor.foreground": "#38bdf8",
      "editorWhitespace.foreground": "#27272a",
      "editorIndentGuide.background": "#1e1e24",
      "editorIndentGuide.activeBackground": "#3f3f46",
      "editor.selectionBackground": "#264f78",
    },
  });

  const compilerOptions = {
    target: monaco.languages.typescript.ScriptTarget.ESNext,
    allowNonTextFiles: true,
    allowJs: true,
    checkJs: false,
    jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    noEmit: true,
    esModuleInterop: true,
    jsxFactory: "React.createElement",
    reactNamespace: "React",
    allowSyntheticDefaultImports: true,
    skipLibCheck: true,
  };

  monaco.languages.typescript.typescriptDefaults.setCompilerOptions(compilerOptions);
  monaco.languages.typescript.javascriptDefaults.setCompilerOptions(compilerOptions);

  // Disable semantic diagnostics: This completely eliminates the false red squiggly lines on JSX and React types!
  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: true,
  });

  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
    noSuggestionDiagnostics: true,
  });

  // Provide ambient types for React & JSX so autocompletion still works without complaining
  const reactDts = `
    declare namespace JSX {
      interface IntrinsicElements {
        [elemName: string]: any;
      }
      interface Element {
        [key: string]: any;
      }
    }
    declare namespace React {
      interface FormEvent<T = any> {
        preventDefault(): void;
        stopPropagation(): void;
        target: T;
        currentTarget: T;
      }
      interface ChangeEvent<T = any> {
        target: T;
        currentTarget: T;
      }
      interface MouseEvent<T = any> {}
      interface KeyboardEvent<T = any> {}
      interface ReactNode {}
      function useState<T>(init: T | (() => T)): [T, (val: T | ((prev: T) => T)) => void];
      function useEffect(effect: () => void | (() => void), deps?: any[]): void;
      function useRef<T>(initialValue?: T): { current: T };
      function useMemo<T>(factory: () => T, deps: any[] | undefined): T;
      function useCallback<T extends (...args: any[]) => any>(callback: T, deps: any[]): T;
      const [key: string]: any;
    }
    declare var React: any;
  `;

  monaco.languages.typescript.typescriptDefaults.addExtraLib(
    reactDts,
    "file:///node_modules/@types/react/index.d.ts",
  );
  monaco.languages.typescript.javascriptDefaults.addExtraLib(
    reactDts,
    "file:///node_modules/@types/react/index.d.ts",
  );
}

export function CodeEditorPane({
  tabs,
  activePath,
  onSelect,
  onClose,
  onChange,
  onSave,
  isSaving,
}) {
  const activeTab = tabs.find((tab) => tab.path === activePath);
  const onSaveRef = useRef(onSave);
  const activePathRef = useRef(activePath);

  useEffect(() => {
    onSaveRef.current = onSave;
    activePathRef.current = activePath;
  });

  function handleEditorDidMount(editor, monaco) {
    // Intercept Ctrl+S / Cmd+S directly within Monaco Editor
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (activePathRef.current) {
        onSaveRef.current?.(activePathRef.current);
      }
    });

    // Intercept Ctrl+L / Cmd+L directly within Monaco Editor
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => {
      const textarea = document.querySelector("textarea");
      textarea?.focus();
    });
  }

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (activePathRef.current) {
          onSaveRef.current?.(activePathRef.current);
        }
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "l") {
        event.preventDefault();
        const textarea = document.querySelector("textarea");
        textarea?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <section className="flex min-h-0 min-w-0 flex-col bg-[#111116]">
      {/* Sleek IDE Tab Bar - Only shown when tabs exist */}
      {tabs.length > 0 && (
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0c0c10] px-1">
          <div className="ide-scroll flex h-full min-w-0 flex-1 items-end overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = tab.path === activePath;
              const fileName = tab.path.split("/").pop();
              return (
                <button
                  key={tab.path}
                  className={`group relative flex h-9 min-w-32 max-w-56 shrink-0 items-center gap-2 border-r border-white/[0.06] px-3 text-xs transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#16161e] text-zinc-100 font-medium"
                      : "bg-transparent text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
                  }`}
                  type="button"
                  onClick={() => onSelect(tab.path)}
                  title={tab.path}
                >
                  {/* Active Top Accent Line */}
                  {isActive && (
                    <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500" />
                  )}

                  {/* File Icon */}
                  <span className="transition-opacity group-hover:opacity-100 opacity-90">
                    {getTabFileIcon(tab.path)}
                  </span>

                  {/* File Name */}
                  <span className="min-w-0 flex-1 truncate text-left tracking-tight">
                    {fileName}
                  </span>

                  {/* Dirty indicator */}
                  {tab.isDirty && (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)] animate-pulse"
                      title="Unsaved changes"
                    />
                  )}

                  {/* Close Button */}
                  <span
                    className="grid size-4 shrink-0 place-items-center rounded transition-all hover:bg-white/10 text-zinc-500 hover:text-zinc-200 opacity-0 group-hover:opacity-100"
                    onClick={(event) => {
                      event.stopPropagation();
                      onClose(tab.path);
                    }}
                    role="button"
                    aria-label={`Close ${tab.path}`}
                    title="Close"
                  >
                    <X className="size-3" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action Buttons Right */}
          {activeTab && (
            <div className="flex items-center gap-1.5 pl-2 pr-1">
              <button
                className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeTab.isDirty
                    ? "bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 border border-cyan-500/30"
                    : "text-zinc-500 hover:bg-white/5 hover:text-zinc-300"
                } disabled:opacity-40 disabled:cursor-not-allowed`}
                type="button"
                onClick={() => onSave(activeTab.path)}
                disabled={isSaving}
                aria-label="Save file"
                title="Save file (Ctrl+S)"
              >
                <Save className="size-3.5" />
                <span>
                  {isSaving ? "Saving..." : activeTab.isDirty ? "Save" : "Saved"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1">
        {activeTab ? (
          <Editor
            path={activeTab.path}
            language={languageForPath(activeTab.path)}
            value={activeTab.content}
            theme="loveable-dark"
            beforeMount={handleEditorWillMount}
            onMount={handleEditorDidMount}
            onChange={(value) => onChange(activeTab.path, value || "")}
            options={{
              automaticLayout: true,
              fontFamily:
                "'Cascadia Code', 'Fira Code', 'Consolas', 'Courier New', monospace",
              fontLigatures: true,
              fontSize: 13,
              lineHeight: 22,
              minimap: { enabled: false },
              padding: { top: 12, bottom: 12 },
              scrollBeyondLastLine: false,
              smoothScrolling: true,
              tabSize: 2,
              wordWrap: "on",
              cursorBlinking: "smooth",
              cursorSmoothCaretAnimation: "on",
              renderLineHighlight: "all",
              overviewRulerBorder: false,
              hideCursorInOverviewRuler: true,
            }}
            loading={
              <div className="grid h-full place-items-center text-xs font-semibold text-zinc-600">
                Loading editor...
              </div>
            }
          />
        ) : (
          <div className="grid h-full place-items-center px-8 select-none">
            <div className="flex flex-col items-center">
              {/* Antigravity Arch Logo */}
              <div className="opacity-90">
                <svg
                  width="44"
                  height="44"
                  viewBox="0 0 68 68"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="text-white"
                >
                  <path
                    d="M18 52C22.5 39 27.5 22 34 16C40.5 22 45.5 39 50 52C43.5 47 38.5 44 34 44C29.5 44 24.5 47 18 52Z"
                    fill="currentColor"
                  />
                </svg>
              </div>

              {/* Title */}
              <h2 className="mt-3 text-[14px] font-normal tracking-wide text-zinc-300">
                Antigravity IDE
              </h2>

              {/* Shortcut Row */}
              <div className="mt-10 flex min-w-[280px] items-center justify-between gap-10 text-[12px] text-zinc-500">
                <button
                  type="button"
                  onClick={() => {
                    const textarea = document.querySelector("textarea");
                    textarea?.focus();
                  }}
                  className="transition-colors hover:text-zinc-300 cursor-pointer text-left"
                >
                  Code with Agent
                </button>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 select-none">
                  <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    Ctrl
                  </kbd>
                  <span className="text-[10px] text-zinc-500">+</span>
                  <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    L
                  </kbd>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
