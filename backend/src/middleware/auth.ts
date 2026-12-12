import type { Request, Response, NextFunction } from "express";
import { User, type Role } from "../models/index.js";
import { ApiError } from "../utils/errors.js";
import { decodeAccessToken } from "../utils/tokens.js";

export async function authenticate(request: Request, _response: Response, next: NextFunction) {
  const authorization = request.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    next(new ApiError(401, "Authentication required"));
    return;
  }
  try {
    const payload = decodeAccessToken(authorization.slice(7));
    const user = await User.findById(payload.sub);
    if (!user || !user.is_active) throw new ApiError(401, "Account is inactive or unavailable");
    request.user = user;
    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError(401, "Invalid or expired access token"));
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (!request.user) {
      next(new ApiError(401, "Authentication required"));
      return;
    }
    if (!allowedRoles.includes(request.user.role)) {
      next(new ApiError(403, "Insufficient permissions"));
      return;
    }
    next();
  };
}
