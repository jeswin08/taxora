import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { ApiError } from "../utils/errors.js";

export function validateBody<T>(schema: ZodType<T>) {
  return (request: Request, _response: Response, next: NextFunction) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const message = result.error.issues.map(issue => `${issue.path.join(".") || "request"}: ${issue.message}`).join("; ");
      next(new ApiError(422, message));
      return;
    }
    request.body = result.data;
    next();
  };
}
