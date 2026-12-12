import type { Request, Response } from "express";
import { User } from "../models/index.js";
import { userPayload } from "../services/auth.js";
import { listAdminProperties, listAdminUsers, updateAdminUser } from "../services/properties.js";
import { adminUserUpdateSchema } from "../validators/schemas.js";
import { ApiError } from "../utils/errors.js";

export async function users(request: Request, response: Response) {
  response.json(await listAdminUsers({
    search: String(request.query.search || ""),
    role: String(request.query.role || ""),
    page: Number(request.query.page) || 1,
    size: Number(request.query.size) || 20,
  }));
}

export async function userDetail(request: Request, response: Response) {
  const user = await User.findById(request.params.userId);
  if (!user) throw new ApiError(404, "User not found");
  response.json(userPayload(user));
}

export async function updateUser(request: Request, response: Response) {
  const parsed = adminUserUpdateSchema.safeParse(request.query);
  if (!parsed.success) throw new ApiError(400, "Invalid role or active status");
  const user = await updateAdminUser(
    request.params.userId,
    request.user!._id,
    request.user!.role,
    parsed.data,
    request.requestId,
  );
  response.json(userPayload(user));
}

export async function properties(request: Request, response: Response) {
  response.json(await listAdminProperties({
    search: String(request.query.search || ""),
    page: Number(request.query.page) || 1,
    size: Number(request.query.size) || 20,
  }));
}

