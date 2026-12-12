import type { ErrorRequestHandler, RequestHandler } from "express";
import multer from "multer";
import { ApiError } from "../utils/errors.js";

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(new ApiError(404, "Not found"));
};

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  let status = error instanceof ApiError ? error.status : 500;
  let message = error instanceof Error ? error.message : "Internal server error";
  if (error?.code === 11000) {
    status = 409;
    message = "A record with these unique values already exists";
  } else if (error?.name === "ValidationError") {
    status = 422;
  } else if (error?.type === "entity.too.large") {
    status = 413;
    message = "Request body exceeds the allowed size";
  } else if (error?.code === "LIMIT_FILE_SIZE") {
    status = 413;
    message = "CSV exceeds the 10 MB upload limit";
  } else if (error instanceof multer.MulterError) {
    status = 400;
    message = "Invalid file upload";
  } else if (error instanceof SyntaxError && "body" in error) {
    status = 400;
    message = "Request body contains invalid JSON";
  } else if (status === 500) {
    console.error("Unhandled API error:", error);
    message = "Internal server error";
  }

  response.status(status).json({
    error: { code: error instanceof ApiError ? error.errorCode : status, message, request_id: request.requestId },
  });
};
