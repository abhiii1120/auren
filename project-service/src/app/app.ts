import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import Jwt from "jsonwebtoken";
import { isValidObjectId } from "mongoose";
import morgan from "morgan";
import router from "../routes/index.routes.js";
import { createProxyMiddleware, fixRequestBody } from "http-proxy-middleware";
import {
  onPreviewReaped,
  recordActivity,
} from "../service/activity.service.js";
import { env } from "../config/env.js";
import { Project } from "../models/project.model.js";
import { AppError, errorHandler } from "../middlewares/error.middleware.js";

async function authorizeFileSystemRequest(
  req: Request,
  uniqueId: string,
): Promise<void> {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    throw new AppError(401, "Expected Authorization: Bearer <token>");
  }

  let payload: { sub?: string };
  try {
    payload = Jwt.verify(token, env.ACCESS_TOKEN_SECRET) as { sub?: string };
  } catch {
    throw new AppError(401, "Invalid or expired access token");
  }

  if (!payload.sub) {
    throw new AppError(401, "Invalid or expired access token");
  }

  const matchQuery = isValidObjectId(uniqueId)
    ? { $or: [{ _id: uniqueId }, { runtimeId: uniqueId }] }
    : { runtimeId: uniqueId };

  const project = await Project.findOne(matchQuery).select("user").lean();

  if (!project) {
    throw new AppError(404, "Project not found");
  }

  if (project.user !== payload.sub) {
    throw new AppError(403, "Forbidden: you do not have access to this project");
  }
}

export function createApp() {
  let app = express();

  app.use(morgan("dev"));

  /** Cached proxy middleware per preview id, keyed by `uniqueId`. */
  const proxyMap: { [key: string]: Function } = {};
  const proxyMapForFiles: { [key: string]: Function } = {};

  // A reaped preview's service no longer exists, so its cached proxy must go to.
  onPreviewReaped((uniqueId) => {
    delete proxyMap[uniqueId];
    delete proxyMapForFiles[uniqueId];
  });

  /**
   * Returns the proxy that forwards to a preview's kubernetes service, creating
   * and caching it on first use.
   *
   * @param uniqueId Preview id taken from the request subdomain.
   */
  function getProxy(uniqueId: string) {
    if (proxyMap[uniqueId]) {
      return proxyMap[uniqueId];
    }

    const targetUrl = `http://nextjs-service-${uniqueId}`;

    const proxyMiddleware = createProxyMiddleware({
      target: targetUrl,
      changeOrigin: true,
      pathRewrite: {
        "^/": "/",
      },
      on: {
        proxyReq: fixRequestBody,
        error(err, _req, res) {
          console.error(`[proxy] preview error (${targetUrl}):`, err.message);
          if ("headersSent" in res && !res.headersSent && "writeHead" in res) {
            res.writeHead(502, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                message: "Preview environment is starting or unavailable",
              }),
            );
          }
        },
      },
    });

    proxyMap[uniqueId] = proxyMiddleware;

    return proxyMiddleware;
  }

  function getProxyForFiles(uniqueId: string) {
    if (proxyMapForFiles[uniqueId]) {
      return proxyMapForFiles[uniqueId];
    }

    const targetUrl = `http://nextjs-service-${uniqueId}:8000`;

    const proxyMiddleware = createProxyMiddleware({
      target: targetUrl,
      changeOrigin: true,
      pathRewrite: {
        "^/": "/",
      },
      on: {
        proxyReq: fixRequestBody,
        error(err, _req, res) {
          console.error(
            `[proxy] file-system error (${targetUrl}):`,
            err.message,
          );
          if ("headersSent" in res && !res.headersSent && "writeHead" in res) {
            res.writeHead(502, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                message: "File server is starting or unavailable",
              }),
            );
          }
        },
      },
    });

    proxyMapForFiles[uniqueId] = proxyMiddleware;

    return proxyMiddleware;
  }

  /**
   * Routes preview and file-system traffic to the project's pod.
   *
   * `*.file-system.*` requests are authenticated via Bearer JWT and authorized
   * against project ownership before proxying to the pod's file server.
   */
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    const host = req.headers.host || "";

    if (!host.includes("preview") && !host.includes("file-system")) {
      return next();
    }

    const subdomain = host.split(".");
    const uniqueId = subdomain[0];

    if (!uniqueId) {
      return res.status(400).json({
        message: "Invalid preview URL",
      });
    }

    if (host.includes("file-system")) {
      try {
        await authorizeFileSystemRequest(req, uniqueId);
      } catch (error) {
        return next(error);
      }
      void recordActivity(uniqueId);
      return getProxyForFiles(uniqueId)(req, res, next);
    }

    void recordActivity(uniqueId);
    return getProxy(uniqueId)(req, res, next);
  });

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use("/api/projects", router);

  app.get("/_status/healthz", (req: Request, res: Response) => {
    res.status(200).json({
      message: "Server is Healthy",
    });
  });

  app.get("/_status/readyz", (req: Request, res: Response) => {
    res.status(200).json({
      message: "Server is Healthy",
    });
  });

  app.use(errorHandler);

  return app;
}
