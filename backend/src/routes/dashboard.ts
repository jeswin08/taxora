import { Router } from "express";
import { customerDashboard } from "../controllers/dashboard.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/errors.js";

const router = Router();
router.get("/", authenticate, asyncHandler(customerDashboard));
export default router;
