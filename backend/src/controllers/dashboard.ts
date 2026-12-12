import type { Request, Response } from "express";
import { getAdminDashboard, getDashboard } from "../services/properties.js";

export async function customerDashboard(request: Request, response: Response) {
  response.json(await getDashboard(request.user!._id));
}

export async function adminDashboard(_request: Request, response: Response) {
  response.json(await getAdminDashboard());
}
