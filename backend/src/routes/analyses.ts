import { Router } from "express";
import { get } from "../controllers/analysis.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/errors.js";

const router = Router();
router.get("/:analysisId", authenticate, asyncHandler(get));
export default router;
