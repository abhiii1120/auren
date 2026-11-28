import { Router } from "express";
import aiRoutes from "./ai.routes.js"
let router = Router();

router.use("/",aiRoutes)

export default router;