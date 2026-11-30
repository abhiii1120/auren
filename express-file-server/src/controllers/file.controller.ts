import type { NextFunction, Request, Response } from "express";
import { HttpError, parseFilenamesQuery } from "../utils/path.util.js";
import * as fileService from "../service/file.servicce.js";

function asFilePayload(body: unknown): Record<string, string> {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(
      400,
      "Request body must be a JSON object of filename -> content",
    );
  }

  function clean(p: string): string {
    return p.trim().replace(/^[/\\]+/, "");
  }

  // Handle array: [ { path: "...", content: "..." }, ... ]
  if (Array.isArray(body)) {
    const res: Record<string, string> = {};
    for (const item of body) {
      if (item && typeof item === "object") {
        const p = (item as any).path ?? (item as any).filename;
        const c = (item as any).content ?? (item as any).code;
        if (typeof p === "string" && typeof c === "string") {
          const cp = clean(p);
          if (cp) res[cp] = c;
        }
      }
    }
    return res;
  }

  const obj = body as Record<string, any>;

  // Handle single file object: { path: "...", content: "..." }
  const directPath = obj.path ?? obj.filename;
  const directContent = obj.content ?? obj.code;
  if (
    typeof directPath === "string" &&
    typeof directContent === "string" &&
    directPath.toLowerCase() !== "path" &&
    directPath.toLowerCase() !== "content"
  ) {
    const cp = clean(directPath);
    return cp ? { [cp]: directContent } : {};
  }

  // Handle object with misordered keys or array inside:
  if (Array.isArray(obj.files)) {
    return asFilePayload(obj.files);
  }

  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === "string") {
      if ((key.toLowerCase() === "path" || key.toLowerCase() === "filename") && typeof obj.content === "string") {
        const cp = clean(val);
        if (cp) result[cp] = obj.content;
      } else if (
        key.toLowerCase() !== "path" &&
        key.toLowerCase() !== "content" &&
        key.toLowerCase() !== "lang"
      ) {
        const cp = clean(key);
        if (cp) result[cp] = val;
      }
    }
  }

  return result;
}

export async function getFileTree(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const tree = await fileService.getFileTree();
    res.status(200).json({
      success: true,
      message: "File tree retrieved successfully",
      tree: tree.join("\n"),
    });
  } catch (error) {
    next(error);
  }
}

export async function getFiles(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const filenamesQuery = req.query.filenames;

    if (typeof filenamesQuery !== "string") {
      throw new HttpError(400, "Invalid filenames query parameter");
    }
    const filenames = parseFilenamesQuery(filenamesQuery);
    const files = await fileService.readFiles(filenames);
    res.json({
      success: true,
      message: "File read successfully",
      files,
    });
  } catch (error) {
    next(error);
  }
}

export async function createFiles(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const files = await fileService.writeFiles(asFilePayload(req.body));
    res.status(201).json({
      success: true,
      message: "File created successfully",
      files,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateFiles(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const files = await fileService.writeFiles(asFilePayload(req.body));
    res.json({
      success: true,
      message: "File updated successfully",
      files,
    });
  } catch (error) {
    next(error);
  }
}

export async function removeFiles(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const filenamesQuery = req.query.filenames;

    if (typeof filenamesQuery !== "string") {
      throw new HttpError(400, "Invalid filenames query parameter");
    }
    const filenames = parseFilenamesQuery(filenamesQuery);
    const files = await fileService.deleteFiles(filenames);
    res.json({
        success:true,
        message:"Files deleted successfully",
        files
    })
  } catch (error) {
    next(error);
  }
}
