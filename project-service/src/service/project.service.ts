import { isValidObjectId } from "mongoose";
import { v4 as uuid } from "uuid";
import { Project } from "../models/project.model.js";
import { AppError } from "../middlewares/error.middleware.js";
import {
  createPod,
  createService,
  deletePod,
  deleteService,
  isPodAlive,
  isPodRunning,
} from "./kubernetes.service.js";
import { recordActivity, stopTracking } from "./activity.service.js";

export function createProject(userId: string, title: string) {
  return Project.create({ user: userId, title });
}

export async function launchProject(projectId: string, userId: string) {
  if (!isValidObjectId(projectId)) {
    throw new AppError(404, "Project not found");
  }

  let project = await Project.findOneAndUpdate(
    {
      _id: projectId,
      user: userId,
      status: {
        $in: ["created", "failed"],
      },
    },
    {
      $set: { status: "launching" },
    },
    {
      new: true,
    },
  );

  if (!project) {
    const ownedProject = await Project.findOne({
      _id: projectId,
      user: userId,
    });

    if (!ownedProject) {
      throw new AppError(404, "Project not found");
    }

    const podName = `nextjs-pod-${ownedProject._id.toString()}`;
    const alive = await isPodAlive(podName);

    if (alive) {
      await recordActivity(ownedProject._id.toString());
      if (ownedProject.status !== "running") {
        ownedProject.status = "running";
        ownedProject.runtimeId = ownedProject._id.toString();
        ownedProject.previewUrl = `http://${ownedProject._id.toString()}.preview.localhost`;
        await ownedProject.save();
      }
      return ownedProject;
    }

    // Pod was killed or missing: relaunch it
    ownedProject.status = "launching";
    await ownedProject.save();
    project = ownedProject;
  }

  const runtimeId = project._id.toString();
  const podName = `nextjs-pod-${runtimeId}`;
  const serviceName = `nextjs-service-${runtimeId}`;

  try {
    await Promise.allSettled([deleteService(serviceName), deletePod(podName)]);

    await createPod(podName, project.id);
    await createService(serviceName, podName);
    await recordActivity(runtimeId);

    project.status = "running";
    project.runtimeId = runtimeId;
    project.previewUrl = `http://${runtimeId}.preview.localhost`;
    await project.save();
    
    return project;
  } catch (error) {
    await Promise.allSettled([deleteService(serviceName), deletePod(podName)]);
    project.status = "failed";
    await project.save();
    throw error;
  }
}

export async function renameProject(
  projectId: string,
  userId: string,
  title: string,
) {
  if (!isValidObjectId(projectId)) {
    throw new AppError(404, "Project not found");
  }

  const project = await Project.findOneAndUpdate(
    { _id: projectId, user: userId },
    { $set: { title } },
    { new: true },
  );

  if (!project) {
    throw new AppError(404, "Project not found");
  }

  return project;
}

export async function deleteProject(projectId: string, userId: string) {
  if (!isValidObjectId(projectId)) {
    throw new AppError(404, "Project not found");
  }

  const project = await Project.findOneAndDelete({
    _id: projectId,
    user: userId,
  });

  if (!project) {
    throw new AppError(404, "Project not found");
  }

  const runtimeId = project.runtimeId || project._id.toString();

  await Promise.allSettled([
    deleteService(`nextjs-service-${runtimeId}`),
    deletePod(`nextjs-pod-${runtimeId}`),
    stopTracking(runtimeId),
  ]);

  return project;
}
