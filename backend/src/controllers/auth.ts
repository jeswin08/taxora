import type { Request, Response } from "express";
import { loginUser, logoutUser, refreshUserToken, registerUser, userPayload } from "../services/auth.js";

export async function register(request: Request, response: Response) {
  const result = await registerUser(request.body, request.requestId);
  response.status(201).json(result);
}

export async function login(request: Request, response: Response) {
  response.json(await loginUser(request.body, request.requestId));
}

export async function refresh(request: Request, response: Response) {
  response.json(await refreshUserToken(request.body.refresh_token, request.requestId));
}

export async function logout(request: Request, response: Response) {
  response.json(await logoutUser(request.user!._id, request.body.refresh_token, request.requestId));
}

export function currentUser(request: Request, response: Response) {
  response.json(userPayload(request.user!));
}
