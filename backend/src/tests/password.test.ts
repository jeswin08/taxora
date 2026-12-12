import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPassword, isLegacyPasswordHash, verifyPassword } from "../utils/password.js";

function legacyHash(password: string) {
  const salt = Buffer.from("passlib-salt");
  const saltPart = salt.toString("base64url");
  const checksum = pbkdf2Sync(password, salt, 29000, 32, "sha256").toString("base64url");
  return `$pbkdf2-sha256$29000$${saltPart}$${checksum}`;
}

describe("password migration", () => {
  it("verifies the existing PBKDF2-SHA256 format and distinguishes wrong passwords", async () => {
    const oldHash = legacyHash("StrongPassword123");
    expect(isLegacyPasswordHash(oldHash)).toBe(true);
    expect(await verifyPassword("StrongPassword123", oldHash)).toBe(true);
    expect(await verifyPassword("WrongPassword", oldHash)).toBe(false);
  });

  it("hashes new passwords with bcrypt", async () => {
    const hash = await hashPassword("StrongPassword123");
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword("StrongPassword123", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });
});
