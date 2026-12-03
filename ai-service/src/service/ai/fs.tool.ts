import axios from "axios";
import { tool } from "langchain";
import * as z from "zod";
import type { ToolRuntime } from "langchain";

interface FileTreeResponse {
  tree: string;
}

interface FilesResponse {
  files: Record<string, string> | string[];
}

function cleanPath(p: string): string {
  return p.trim().replace(/^[/\\]+/, "");
}

function findClosingOnSameLine(
  text: string,
  start: number,
  delimiter: string,
): number {
  let i = start;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n" || ch === "\r") return -1;
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (delimiter === "/" && ch === "[") {
      i += 1;
      while (i < text.length && text[i] !== "\n" && text[i] !== "\r") {
        if (text[i] === "\\") {
          i += 2;
          continue;
        }
        if (text[i] === "]") break;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === delimiter) return i;
    i += 1;
  }
  return -1;
}

function isRegexStart(text: string, slashIndex: number): boolean {
  if (slashIndex > 0 && text[slashIndex - 1] === "<") return false;
  let j = slashIndex - 1;
  while (j >= 0 && (text[j] === " " || text[j] === "\t")) j -= 1;
  if (j < 0) return true;
  const prev = text[j] ?? "";
  return Boolean(prev) && "([{,;=:!&|?+-*%~^\n\r".includes(prev);
}

function unescapeDoubleEscapedQuotes(text: string): string {
  let unescapedDouble = 0;
  let escapedDouble = 0;
  let unescapedSingle = 0;
  let escapedSingle = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== '"' && ch !== "'") continue;
    let bs = 0;
    let j = i - 1;
    while (j >= 0 && text[j] === "\\") {
      bs++;
      j--;
    }
    if (ch === '"') {
      if (bs % 2 === 0) unescapedDouble++;
      else escapedDouble++;
    } else {
      if (bs % 2 === 0) unescapedSingle++;
      else escapedSingle++;
    }
  }

  let result = text;

  const doubleQuotesLookEscaped =
    (escapedDouble >= 2 && unescapedDouble === 0) ||
    (escapedDouble >= 4 &&
      (/^\s*\\"(?:use client|use server)\\"/.test(result) ||
        /\b(?:import|from)\s+\\"/.test(result)));

  if (doubleQuotesLookEscaped) {
    result = result.replace(/(\\+)"/g, (_, backslashes: string) => {
      if (backslashes.length % 2 === 1) {
        return "\\".repeat(Math.floor(backslashes.length / 2)) + '"';
      }
      return backslashes + '"';
    });
  }

  const singleQuotesLookEscaped =
    escapedSingle >= 2 &&
    unescapedSingle === 0 &&
    (/^\s*\\'(?:use client|use server)\\'/.test(result) ||
      /\b(?:import|from)\s+\\'/.test(result));

  if (singleQuotesLookEscaped) {
    result = result.replace(/(\\+)'/g, (_, backslashes: string) => {
      if (backslashes.length % 2 === 1) {
        return "\\".repeat(Math.floor(backslashes.length / 2)) + "'";
      }
      return backslashes + "'";
    });
  }

  return result;
}

/**
 * Repairs accidental LLM double-escaping (e.g. `\\"use client\\"` and
 * `return (\\n    <div`) in code/config files while preserving valid escapes
 * inside string literals, templates, regexes, and comments.
 */
export function sanitizeCodeContent(filepath: string, content: string): string {
  if (!/\.(tsx?|jsx?|mjs|cjs|css|scss|json)$/i.test(filepath)) {
    return content;
  }

  const normalizedQuotes = unescapeDoubleEscapedQuotes(content);

  if (!normalizedQuotes.includes("\\n")) {
    return normalizedQuotes;
  }

  const singleLineFile = !normalizedQuotes.includes("\n");
  let out = "";
  let i = 0;

  while (i < normalizedQuotes.length) {
    const ch = normalizedQuotes[i];

    // Line comment
    if (ch === "/" && normalizedQuotes[i + 1] === "/") {
      const end = normalizedQuotes.indexOf("\n", i);
      if (end === -1) {
        out += normalizedQuotes.slice(i);
        break;
      }
      out += normalizedQuotes.slice(i, end + 1);
      i = end + 1;
      continue;
    }

    // Block comment
    if (ch === "/" && normalizedQuotes[i + 1] === "*") {
      const end = normalizedQuotes.indexOf("*/", i + 2);
      if (end === -1) {
        out += normalizedQuotes.slice(i);
        break;
      }
      out += normalizedQuotes.slice(i, end + 2);
      i = end + 2;
      continue;
    }

    // Template literal
    if (ch === "`") {
      let j = i + 1;
      while (j < normalizedQuotes.length) {
        if (normalizedQuotes[j] === "\\") {
          j += 2;
          continue;
        }
        if (normalizedQuotes[j] === "`") {
          j += 1;
          break;
        }
        j += 1;
      }
      out += normalizedQuotes.slice(i, j);
      i = j;
      continue;
    }

    // Same-line string literals (ignores unmatched JSX apostrophes like Don't)
    if (ch === '"' || ch === "'") {
      const end = findClosingOnSameLine(normalizedQuotes, i + 1, ch);
      if (end !== -1) {
        out += normalizedQuotes.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }

    // Regex literal
    if (ch === "/" && isRegexStart(normalizedQuotes, i)) {
      const end = findClosingOnSameLine(normalizedQuotes, i + 1, "/");
      if (end !== -1) {
        out += normalizedQuotes.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }

    // Accidental literal `\n` in code position
    if (ch === "\\" && normalizedQuotes[i + 1] === "n") {
      const before = out.trimEnd();
      const lastChar = before.at(-1) || "";
      const after = normalizedQuotes.slice(i + 2);
      const structuralBefore =
        before.length === 0 ||
        "({[});,>?:=".includes(lastChar) ||
        before.endsWith("=>") ||
        before.endsWith("return") ||
        before.endsWith("*/");
      const structuralAfter =
        /^[ \t]{2,}/.test(after) ||
        /^[ \t]*(?:<|[})\]]|\b(?:import|export|return|const|let|var|function|default|if|else|for|while|type|interface)\b|\r?\n|$)/.test(
          after,
        );

      if (singleLineFile || structuralBefore || structuralAfter) {
        out += "\n";
        i += 2;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Normalizes any format the LLM might send into a clean Record<string, string> of { [filepath]: content }
 */
export function normalizeFilesPayload(raw: unknown): Record<string, string> {
  const result: Record<string, string> = {};

  if (!raw) return result;

  function addEntry(pathVal: unknown, contentVal: unknown) {
    if (typeof pathVal === "string" && typeof contentVal === "string") {
      const p = cleanPath(pathVal);
      // Ensure we don't save files named "path", "content", "filename", or "lang"
      if (
        p &&
        p.toLowerCase() !== "path" &&
        p.toLowerCase() !== "content" &&
        p.toLowerCase() !== "filename" &&
        p.toLowerCase() !== "lang"
      ) {
        result[p] = sanitizeCodeContent(p, contentVal);
      }
    }
  }

  // Case 1: Array of file objects [ { path: "...", content: "..." }, ... ]
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object") {
        const itemObj = item as Record<string, unknown>;
        const p =
          itemObj.path ?? itemObj.filename ?? itemObj.filePath ?? itemObj.file;
        const c =
          itemObj.content ?? itemObj.code ?? itemObj.body ?? itemObj.text;
        addEntry(p, c);
      }
    }
    return result;
  }

  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;

    // Case 2: Object has an embedded array: { files: [ ... ] } or { list: [ ... ] }
    if (Array.isArray(obj.files)) {
      return normalizeFilesPayload(obj.files);
    }
    if (Array.isArray(obj.list)) {
      return normalizeFilesPayload(obj.list);
    }

    // Case 3: Single file object passed directly: { path: "...", content: "..." }
    const directPath =
      obj.path ?? obj.filename ?? obj.filePath ?? obj.file;
    const directContent =
      obj.content ?? obj.code ?? obj.body ?? obj.text;

    if (
      typeof directPath === "string" &&
      typeof directContent === "string" &&
      directPath.toLowerCase() !== "path" &&
      directPath.toLowerCase() !== "content"
    ) {
      addEntry(directPath, directContent);
      return result;
    }

    // Case 4: Record of { "components/Hero.tsx": "...", ... }
    for (const [key, val] of Object.entries(obj)) {
      if (typeof val === "string") {
        // Guard against LLMs passing { path: "some/file.tsx", content: "..." } as dictionary keys
        if (
          (key.toLowerCase() === "path" || key.toLowerCase() === "filename") &&
          typeof obj.content === "string"
        ) {
          addEntry(val, obj.content);
        } else if (
          key.toLowerCase() !== "path" &&
          key.toLowerCase() !== "content" &&
          key.toLowerCase() !== "lang" &&
          key.toLowerCase() !== "filename"
        ) {
          addEntry(key, val);
        }
      } else if (val && typeof val === "object") {
        // Nested: { "components/Hero.tsx": { content: "..." } }
        const nested = val as Record<string, unknown>;
        const c = nested.content ?? nested.code ?? nested.text;
        if (typeof c === "string") {
          addEntry(key, c);
        }
      }
    }
  }

  return result;
}

/**
 * Normalizes filenames into a clean string array with stripped leading slashes.
 */
export function normalizeFilenamesPayload(raw: unknown): string[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === "string"
          ? cleanPath(item)
          : item && typeof item === "object"
            ? cleanPath(String((item as any).path || (item as any).filename || ""))
            : "",
      )
      .filter((p) => Boolean(p) && p !== "path" && p !== "content");
  }

  if (typeof raw === "string") {
    const cleaned = cleanPath(raw);
    return cleaned ? [cleaned] : [];
  }

  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const list =
      obj.filenames ?? obj.files ?? obj.paths ?? obj.path ?? obj.filename;
    return normalizeFilenamesPayload(list);
  }

  return [];
}

function getFileServer(config: ToolRuntime) {
  const podId = config.configurable?.podId;
  if (typeof podId !== "string" || !podId) {
    throw new Error("Pod ID is not configured");
  }

  return axios.create({
    baseURL: `http://nextjs-service-${podId}:8000`,
  });
}

async function getFilesTree(
  _input: Record<string, never>,
  config: ToolRuntime,
): Promise<string> {
  const response =
    await getFileServer(config).get<FileTreeResponse>("/file-tree");
  return response.data.tree;
}

export const getFilesTreeTool = tool(getFilesTree, {
  name: "get_file_tree",
  description:
    "List all files in the current project. Use this before reading files when their paths are unknown.",
  schema: z.object({}),
});

export const getFilesTool = tool(
  async (input: any, config: ToolRuntime): Promise<string> => {
    const filenames = normalizeFilenamesPayload(input?.filenames ?? input?.files ?? input);
    if (filenames.length === 0) {
      return "Error: No valid filenames provided.";
    }
    const response = await getFileServer(config).get<FilesResponse>("/files", {
      params: { filenames: filenames.join(",") },
    });
    const filesMap = response.data.files;
    if (filesMap && typeof filesMap === "object" && !Array.isArray(filesMap)) {
      const entries = Object.entries(filesMap);
      if (entries.length === 0) return "No files found.";
      return entries
        .map(([filename, fileContent]) => `=== FILE: ${filename} ===\n${fileContent}`)
        .join("\n\n");
    }
    return JSON.stringify(filesMap);
  },
  {
    name: "get_files",
    description:
      "Read the UTF-8 contents of one or more files in the current project. Provide an array of file paths in filenames.",
    schema: z.object({
      filenames: z
        .union([
          z.array(z.string()).describe("List of file paths to read"),
          z.string().describe("Single file path to read"),
          z.any(),
        ])
        .describe("File path(s) to read"),
    }),
  },
);

export const createFilesTool = tool(
  async (input: any, config: ToolRuntime): Promise<string> => {
    const files = normalizeFilesPayload(input?.files ?? input);
    if (Object.keys(files).length === 0) {
      return JSON.stringify({
        error:
          "No valid files provided. Please pass files as an array of { path: string, content: string } objects.",
      });
    }
    const response = await getFileServer(config).post<FilesResponse>(
      "/files",
      files,
    );
    return JSON.stringify(response.data.files);
  },
  {
    name: "create_files",
    description:
      "Create one or more files, including parent directories, in the current project. Provide files as an array of { path: string, content: string } objects or a dictionary mapping file path to content.",
    schema: z.object({
      files: z
        .union([
          z
            .array(
              z.object({
                path: z
                  .string()
                  .describe("Relative file path, e.g. components/Spotlight.tsx"),
                content: z.string().describe("Complete UTF-8 file content"),
              }),
            )
            .describe("List of files to create"),
          z
            .object({
              path: z.string().describe("Relative file path"),
              content: z.string().describe("Complete UTF-8 file content"),
            })
            .describe("Single file to create"),
          z
            .record(z.string(), z.string())
            .describe("Map of relative file paths to file contents"),
          z.any(),
        ])
        .describe("The files to create"),
    }),
  },
);

export const updateFileTool = tool(
  async (input: any, config: ToolRuntime): Promise<string> => {
    const files = normalizeFilesPayload(input?.files ?? input);
    if (Object.keys(files).length === 0) {
      return JSON.stringify({
        error:
          "No valid files provided. Please pass files as an array of { path: string, content: string } objects.",
      });
    }
    const response = await getFileServer(config).patch<FilesResponse>(
      "/files",
      files,
    );
    return JSON.stringify(response.data.files);
  },
  {
    name: "update_files",
    description:
      "Replace the complete contents of one or more existing files in the current project. Provide files as an array of { path: string, content: string } objects or a dictionary mapping file path to content.",
    schema: z.object({
      files: z
        .union([
          z
            .array(
              z.object({
                path: z
                  .string()
                  .describe("Relative file path to overwrite, e.g. app/page.tsx"),
                content: z.string().describe("Complete replacement file content"),
              }),
            )
            .describe("List of files to update"),
          z
            .object({
              path: z.string().describe("Relative file path"),
              content: z.string().describe("Complete replacement file content"),
            })
            .describe("Single file to update"),
          z
            .record(z.string(), z.string())
            .describe("Map of relative file paths to replacement file contents"),
          z.any(),
        ])
        .describe("The files to update"),
    }),
  },
);

export const removeFilesTool = tool(
  async (input: any, config: ToolRuntime): Promise<string> => {
    const filenames = normalizeFilenamesPayload(
      input?.filenames ?? input?.files ?? input,
    );
    if (filenames.length === 0) {
      return JSON.stringify({ error: "No valid filenames provided." });
    }
    const response = await getFileServer(config).delete<FilesResponse>(
      "/files",
      {
        params: { filenames: filenames.join(",") },
      },
    );
    return JSON.stringify(response.data.files);
  },
  {
    name: "remove_files",
    description:
      "Permanently delete one or more files or directories from the current project.",
    schema: z.object({
      filenames: z
        .union([
          z.array(z.string()).describe("List of file paths to delete"),
          z.string().describe("Single file path to delete"),
          z.any(),
        ])
        .describe("File path(s) to delete"),
    }),
  },
);

export const fileTools = [
  getFilesTreeTool,
  getFilesTool,
  createFilesTool,
  updateFileTool,
  removeFilesTool,
];
