import { pbkdf2Sync, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const LEGACY_PBKDF2_PREFIX = "$pbkdf2-sha256$";

function decodeBase64Url(value: string): Buffer {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64 + "=".repeat((4 - base64.length % 4) % 4), "base64");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (passwordHash.startsWith("$2a$") || passwordHash.startsWith("$2b$") || passwordHash.startsWith("$2y$")) {
    return bcrypt.compare(password, passwordHash);
  }
  if (!passwordHash.startsWith(LEGACY_PBKDF2_PREFIX)) return false;

  const [, , roundsValue, saltValue, checksumValue] = passwordHash.split("$");
  const rounds = Number(roundsValue);
  if (!Number.isInteger(rounds) || rounds <= 0 || !saltValue || !checksumValue) return false;
  const expected = decodeBase64Url(checksumValue);
  const actual = pbkdf2Sync(password, decodeBase64Url(saltValue), rounds, expected.length, "sha256");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function isLegacyPasswordHash(passwordHash: string): boolean {
  return passwordHash.startsWith(LEGACY_PBKDF2_PREFIX);
}
