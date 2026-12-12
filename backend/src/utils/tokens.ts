import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { getConfig } from "../config/env.js";

export function createAccessToken(userId: string, role: string): string {
  const config = getConfig();
  return jwt.sign({ role, type: "access" }, config.jwtSecret, {
    subject: userId,
    algorithm: config.jwtAlgorithm,
    expiresIn: `${config.accessTokenMinutes}m`,
  });
}

export function decodeAccessToken(token: string): jwt.JwtPayload {
  const config = getConfig();
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: [config.jwtAlgorithm] });
  if (typeof payload === "string" || payload.type !== "access" || !payload.sub) {
    throw new Error("Invalid or expired access token");
  }
  return payload;
}

export function createRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const config = getConfig();
  const token = randomBytes(48).toString("base64url");
  return {
    token,
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + config.refreshTokenDays * 24 * 60 * 60 * 1000),
  };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
