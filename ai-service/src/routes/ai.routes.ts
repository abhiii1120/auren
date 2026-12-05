import { Router } from "express";
import {
  handleMessageController,
  getConversationsController,
  createConversationController,
  getMessagesController,
  renameConversationController,
  deleteConversationController,
} from "../controller/ai.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/projects/:projectId/conversations", getConversationsController);
router.post("/projects/:projectId/conversations", createConversationController);
router.get("/conversations/:conversationId/messages", getMessagesController);
router.patch("/conversations/:conversationId", renameConversationController);
router.delete("/conversations/:conversationId", deleteConversationController);

/**
 * POST /api/ai/message
 * req.body = {
 *  content: string,
 *  conversationId?: string,
 *  projectId: string
 * }
 */
router.post("/message", handleMessageController);

export default router;