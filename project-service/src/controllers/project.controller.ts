import type { NextFunction, Request, Response } from "express";
import { AppError } from "../middlewares/error.middleware.js";
import {
  createProject,
  deleteProject,
  launchProject,
  renameProject,
} from "../service/project.service.js";
import { publishMessage } from "../service/broker.service.js";
import { Project } from "../models/project.model.js";

function parseProjectTitle(rawTitle: unknown): string {
  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  if (!title || title.length > 120) {
    throw new AppError(400, "Title must contain between 1 to 120 characters");
  }
  return title;
}

export async function listProjectsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const projects = await Project.find({ user: req.user!.id })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ projects });
  } catch (error) {
    next(error);
  }
}

export async function createProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const title = parseProjectTitle(req.body?.title);

    const project = await createProject(req.user!.id, title);
    await publishMessage(
      "project_created",
      JSON.stringify({ projectId: project.id, userId: req.user!.id }),
    );
    res.status(201).json({ project });
  } catch (error) {
    next(error);
  }
}

export async function renameProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const projectId = req.params.projectId;
    if (typeof projectId !== "string") {
      throw new AppError(404, "Project not found");
    }

    const title = parseProjectTitle(req.body?.title);
    const project = await renameProject(projectId, req.user!.id, title);

    res.status(200).json({ project });
  } catch (error) {
    next(error);
  }
}

export async function deleteProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const projectId = req.params.projectId;
    if (typeof projectId !== "string") {
      throw new AppError(404, "Project not found");
    }

    await deleteProject(projectId, req.user!.id);

    try {
      await publishMessage(
        "project_deleted",
        JSON.stringify({ projectId, userId: req.user!.id }),
      );
    } catch (brokerError) {
      console.error("[project] failed to publish project_deleted:", brokerError);
    }

    res.status(200).json({
      message: "Project deleted successfully",
      projectId,
    });
  } catch (error) {
    next(error);
  }
}

export async function launchProjectController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
      throw new AppError(404, "Project not found");
    }

    const project = await launchProject(projectId, req.user!.id);

    res.status(200).json({
      message: "Project launched successfully",
      project,
    });
  } catch (error) {
    next(error);
  }
}
