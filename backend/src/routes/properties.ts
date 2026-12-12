import { Router } from "express";
import { create, get, list, remove, update } from "../controllers/properties.js";
import { run } from "../controllers/analysis.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { propertyCreateSchema, propertyPatchSchema } from "../validators/schemas.js";
import { asyncHandler } from "../utils/errors.js";

const router = Router();
router.use(authenticate);
router.get("/", asyncHandler(list));
router.post("/", validateBody(propertyCreateSchema), asyncHandler(create));
router.get("/:propertyId", asyncHandler(get));
router.patch("/:propertyId", validateBody(propertyPatchSchema), asyncHandler(update));
router.delete("/:propertyId", asyncHandler(remove));
router.post("/:propertyId/analyses", asyncHandler(run));

export default router;
