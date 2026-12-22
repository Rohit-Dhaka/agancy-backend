import type { Request } from "express";
import type { Types } from "mongoose";
import type { PermissionModule } from "../../config/permission-modules";
import { AuditLog, type AuditAction } from "./audit-logs.model";

export type AuditModule = PermissionModule | "auth" | "backup";

type AuditActor = {
  id: Types.ObjectId | string;
  name?: string;
  email?: string;
};

export type LogAuditInput = {
  req?: Request;
  actor?: AuditActor;
  action: AuditAction;
  module: AuditModule;
  entityId?: Types.ObjectId | string;
  entityLabel?: string;
  before?: unknown;
  after?: unknown;
};

type PlainObject = Record<string, unknown>;

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "newpassword",
  "oldpassword",
  "currentpassword",
  "temppassword",
  "token",
  "accesstoken",
  "refreshtoken",
  "refreshtokenhash",
  "otp",
  "otphash",
  "secret",
  "encryptionkey",
  "credentials",
]);

// Fields that change on every save and are not worth logging
const IGNORED_DIFF_KEYS = new Set(["updatedAt", "createdAt", "__v"]);

const MAX_DEPTH = 6;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Mongoose documents, ObjectIds and Dates become plain JSON values
function toPlain(value: unknown): unknown {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return undefined;
  }
}

function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return "[truncated]";

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }

  if (isPlainObject(value)) {
    const out: PlainObject = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[redacted]" : redact(val, depth + 1);
    }
    return out;
  }

  return value;
}

function toSafeObject(value: unknown): PlainObject | undefined {
  const plain = toPlain(value);
  if (!isPlainObject(plain)) return undefined;
  const safe = redact(plain);
  return isPlainObject(safe) ? safe : undefined;
}

// Keeps only the fields that really changed
export function buildChanges(before: unknown, after: unknown): { before: PlainObject; after: PlainObject } {
  const b = toSafeObject(before) ?? {};
  const a = toSafeObject(after) ?? {};
  const changedBefore: PlainObject = {};
  const changedAfter: PlainObject = {};

  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  for (const key of keys) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    if (JSON.stringify(b[key]) !== JSON.stringify(a[key])) {
      changedBefore[key] = b[key];
      changedAfter[key] = a[key];
    }
  }

  return { before: changedBefore, after: changedAfter };
}

function getRequestContext(req?: Request): { ip?: string; userAgent?: string } {
  if (!req) return {};
  return {
    ip: req.ip,
    userAgent: req.get("user-agent")?.slice(0, 300),
  };
}

export async function logAudit(input: LogAuditInput): Promise<void> {
  try {
    let before = toSafeObject(input.before);
    let after = toSafeObject(input.after);

    if (input.action === "update" && input.before !== undefined && input.after !== undefined) {
      const changes = buildChanges(input.before, input.after);
      // Nothing really changed, so nothing to log
      if (Object.keys(changes.after).length === 0) return;
      before = changes.before;
      after = changes.after;
    }

    await AuditLog.create({
      actor: input.actor?.id,
      actorName: input.actor?.name,
      actorEmail: input.actor?.email,
      action: input.action,
      module: input.module,
      entityId: input.entityId?.toString(),
      entityLabel: input.entityLabel,
      before,
      after,
      ...getRequestContext(input.req),
    });
  } catch (err) {
    // An audit failure must never break the real action
    console.error("Audit log write failed:", err);
  }
}