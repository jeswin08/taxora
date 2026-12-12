import { Router } from "express";
import rateLimit from "express-rate-limit";
import { currentUser, login, logout, refresh, register } from "../controllers/auth.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { loginSchema, refreshSchema, registerSchema } from "../validators/schemas.js";
import { asyncHandler } from "../utils/errors.js";

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

router.post("/register", validateBody(registerSchema), asyncHandler(register));
router.post("/login", loginLimiter, validateBody(loginSchema), asyncHandler(login));
router.post("/refresh", validateBody(refreshSchema), asyncHandler(refresh));
router.post("/logout", authenticate, validateBody(refreshSchema), asyncHandler(logout));
router.get("/me", authenticate, currentUser);

export default router;
