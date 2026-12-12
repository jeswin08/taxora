import { AuditEvent } from "../models/index.js";

export async function writeAudit(
  actorId: string | null,
  action: string,
  target: string,
  requestId: string | undefined,
  result = "success",
): Promise<void> {
  await AuditEvent.create({ actor_id: actorId, action, target, result, request_id: requestId || null });
}
