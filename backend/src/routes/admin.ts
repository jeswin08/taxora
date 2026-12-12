import { Router } from "express";
import { adminDashboard } from "../controllers/dashboard.js";
import { properties, updateUser, userDetail, users } from "../controllers/admin.js";
import { confirm, list, preview } from "../controllers/imports.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { importFormSchema } from "../validators/schemas.js";
import { asyncHandler } from "../utils/errors.js";
import multer from "multer";

const router = Router();
const adminOnly = [authenticate, authorize("Admin", "Super Admin")];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(...adminOnly);
router.get("/dashboard", asyncHandler(adminDashboard));
router.get("/users", asyncHandler(users));
router.get("/users/:userId", asyncHandler(userDetail));
router.patch("/users/:userId", asyncHandler(updateUser));
router.get("/properties", asyncHandler(properties));
router.post("/imports/preview", upload.single("file"), validateBody(importFormSchema), asyncHandler(preview));
router.post("/imports/:batchId/confirm", asyncHandler(confirm));
router.get("/imports", asyncHandler(list));

export default router;
