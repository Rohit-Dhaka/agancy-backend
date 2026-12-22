import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface ISession {
  user: Types.ObjectId;
  // SHA-256 hash of the CURRENT refresh token. Plain token is never stored.
  refreshTokenHash: string;
  ip?: string;
  userAgent?: string;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SessionDocument = HydratedDocument<ISession>;

const sessionSchema = new Schema<ISession>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    refreshTokenHash: { type: String, required: true, select: false },
    ip: { type: String, trim: true, maxlength: 64 },
    userAgent: { type: String, trim: true, maxlength: 300 },
    lastUsedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

// MongoDB removes expired sessions automatically (cleanup runs about every minute)
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// "Active sessions of this user" list
sessionSchema.index({ user: 1, revokedAt: 1 });

export const Session = model<ISession>("Session", sessionSchema);