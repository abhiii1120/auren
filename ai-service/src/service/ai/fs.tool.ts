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
        result[p] = contentVal;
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
      return JSON.stringify({ error: "No valid filenames provided." });
    }
    const response = await getFileServer(config).get<FilesResponse>("/files", {
      params: { filenames: filenames.join(",") },
    });
    return JSON.stringify(response.data.files);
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
