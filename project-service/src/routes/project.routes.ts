import { Router } from "express";
import {
  createProjectController,
  deleteProjectController,
  launchProjectController,
  listProjectsController,
  renameProjectController,
} from "../controllers/project.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const projectRouter = Router();

projectRouter.use(authenticate);
projectRouter.get("/", listProjectsController);
projectRouter.post("/", createProjectController);
projectRouter.patch("/:projectId", renameProjectController);
projectRouter.delete("/:projectId", deleteProjectController);
projectRouter.post("/:projectId/launch", launchProjectController);

export default projectRouter;