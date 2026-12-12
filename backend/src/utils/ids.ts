import { randomUUID } from "node:crypto";

export function createId(): string {
  return randomUUID();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
