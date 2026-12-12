import type { Request, Response } from "express";
import { confirmCsvImport, listCsvImports, previewCsvImport } from "../services/imports.js";
import { ApiError } from "../utils/errors.js";

export async function preview(request: Request, response: Response) {
  if (!request.file) throw new ApiError(400, "CSV file is required");
  response.json(await previewCsvImport(
    request.user!,
    request.requestId,
    request.file.originalname,
    request.file.buffer,
    String(request.body.source_name || ""),
  ));
}

export async function confirm(request: Request, response: Response) {
  response.json(await confirmCsvImport(request.params.batchId, request.user!._id, request.requestId));
}

export async function list(_request: Request, response: Response) {
  response.json(await listCsvImports());
}
