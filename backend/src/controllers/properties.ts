import type { Request, Response } from "express";
import { createProperty, deactivateProperty, getOwnedProperty, listProperties, propertyPayload, updateProperty } from "../services/properties.js";

export async function list(request: Request, response: Response) {
  response.json(await listProperties(request.user!._id, {
    search: String(request.query.search || ""),
    city: String(request.query.city || ""),
    page: Number(request.query.page) || 1,
    size: Number(request.query.size) || 20,
  }));
}

export async function create(request: Request, response: Response) {
  response.status(201).json(await createProperty(request.user!._id, request.body, request.requestId));
}

export async function get(request: Request, response: Response) {
  const record = await getOwnedProperty(request.params.propertyId, request.user!._id, request.user!.role);
  response.json(propertyPayload(record));
}

export async function update(request: Request, response: Response) {
  const record = await getOwnedProperty(request.params.propertyId, request.user!._id, request.user!.role);
  response.json(await updateProperty(record, request.body, request.user!._id, request.requestId));
}

export async function remove(request: Request, response: Response) {
  const record = await getOwnedProperty(request.params.propertyId, request.user!._id, request.user!.role);
  await deactivateProperty(record, request.user!._id, request.requestId);
  response.status(204).end();
}
