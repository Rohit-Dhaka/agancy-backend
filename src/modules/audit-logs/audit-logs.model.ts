import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const AUDIT_ACTIONS = [
  "create",
  "update",
  "delete",
  "restore",
  "login",
  "login_failed",
  "logout",
  "view",
  "password_change",
  "approve",
  "export",
  "import",
  "permission_change",
  "backup",
  "restore_backup",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface IAuditLog {
  actor?: Types.ObjectId;
  // Snapshot, so the log stays readable even if the user is deleted later
  actorName?: string;
  actorEmail?: string;
  action: AuditAction;
  module: string;
  entityId?: string;
  entityLabel?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

export type AuditLogDocument = HydratedDocument<IAuditLog>;

const auditLogSchema = new Schema<IAuditLog>(
  {
    actor: { type: Schema.Types.ObjectId, ref: "User" },
    actorName: { type: String, trim: true, maxlength: 80 },
    actorEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    module: { type: String, required: true, trim: true, maxlength: 50 },
    entityId: { type: String, trim: true, maxlength: 64 },
    entityLabel: { type: String, trim: true, maxlength: 200 },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    ip: { type: String, trim: true, maxlength: 64 },
    userAgent: { type: String, trim: true, maxlength: 300 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    minimize: false,
  }
);

// Append-only: block every update and delete operation
auditLogSchema.pre(/^(update|delete|replace|findOneAnd)/, function () {
  throw new Error("Audit logs are append-only");
});

// Common filters in the audit log screen (newest first)
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, entityId: 1, createdAt: -1 });

export const AuditLog = model<IAuditLog>("AuditLog", auditLogSchema);