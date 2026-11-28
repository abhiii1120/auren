import { Router } from "express";
import { handleMessageController } from "../controller/ai.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

/**
 * POST /api/ai/message
 * req.body = {
 *  content: string,
 *  conversationId?: string,
 *  projectId:string
 * }
 */
router.post('/message',authenticate,handleMessageController)

export default router;