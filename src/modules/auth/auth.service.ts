import type { Request } from "express";
import { Types } from "mongoose";
import { REFRESH_TTL_MS } from "../../config/cookies";
import type { PermissionMap } from "../../config/permission-modules";
import { ForbiddenError, UnauthorizedError } from "../../utils/app-error";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type RefreshTokenPayload,
} from "../../utils/jwt";
import { fakePasswordCheck, verifyPassword } from "../../utils/password";
import { logAudit } from "../audit-logs/audit-logs.service";
import { Role } from "../roles/roles.model";
import { User } from "../users/users.model";
import type { LoginInput } from "./auth.validation";
import { Session } from "./session.model";

const INVALID_CREDENTIALS = "Invalid email or password";
const SESSION_EXPIRED = "Session expired, please login again";

export type Profile = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
  role: { id: string; name: string } | null;
  // Empty for the Super Admin. The frontend treats isSuperAdmin as "all access".
  permissions: PermissionMap;
  lastLoginAt?: Date;
};

export type LoginResult = {
  accessToken: string;
  refreshToken: string;
  profile: Profile;
};

export type RefreshResult = {
  accessToken: string;
  refreshToken: string;
};

function userAgentOf(req: Request): string | undefined {
  return req.get("user-agent")?.slice(0, 300);
}

function tryVerifyRefresh(token?: string): RefreshTokenPayload | null {
  if (!token) return null;
  try {
    return verifyRefreshToken(token);
  } catch {
    // Invalid or expired token: treated as "no session"
    return null;
  }
}

export async function getProfile(userId: string): Promise<Profile> {
  const user = await User.findOne({ _id: userId, isDeleted: false }).lean();
  if (!user) throw new UnauthorizedError(SESSION_EXPIRED);

  let role: Profile["role"] = null;
  let permissions: PermissionMap = {};

  if (!user.isSuperAdmin && user.role) {
    const roleDoc = await Role.findOne({ _id: user.role, isDeleted: false, isActive: true })
      .select("name permissions")
      .lean();
    if (roleDoc) {
      role = { id: roleDoc._id.toString(), name: roleDoc.name };
      permissions = roleDoc.permissions ?? {};
    }
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    isSuperAdmin: user.isSuperAdmin,
    twoFactorEnabled: user.twoFactorEnabled,
    role,
    permissions,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function login(req: Request, input: LoginInput): Promise<LoginResult> {
  const user = await User.findOne({ email: input.email, isDeleted: false }).select("+passwordHash");

  // Same time and same message whether the email exists or not
  if (!user) {
    await fakePasswordCheck(input.password);
    await logAudit({
      req,
      action: "login_failed",
      module: "auth",
      entityLabel: input.email,
    });
    throw new UnauthorizedError(INVALID_CREDENTIALS);
  }

  const actor = { id: user.id, name: user.name, email: user.email };

  const passwordOk = await verifyPassword(input.password, user.passwordHash);
  if (!passwordOk) {
    await logAudit({ req, actor, action: "login_failed", module: "auth", entityLabel: "Wrong password" });
    throw new UnauthorizedError(INVALID_CREDENTIALS);
  }

  if (user.status !== "active") {
    await logAudit({ req, actor, action: "login_failed", module: "auth", entityLabel: `Account ${user.status}` });
    throw new ForbiddenError(
      user.status === "pending"
        ? "Your account is waiting for admin approval"
        : "Your account is inactive. Please contact the admin"
    );
  }

  // Temporary password (from the invite email) stops working after it expires
  const tempExpired =
    user.tempPasswordExpiresAt !== undefined &&
    user.tempPasswordExpiresAt < new Date() &&
    user.passwordChangedAt === undefined;
  if (tempExpired) {
    await logAudit({ req, actor, action: "login_failed", module: "auth", entityLabel: "Temporary password expired" });
    throw new UnauthorizedError("Temporary password has expired. Please ask the admin for a new invite");
  }

  // One login = one session (one device)
  const sessionId = new Types.ObjectId();
  const refreshToken = signRefreshToken({ sub: user.id, sid: sessionId.toString() });
  const accessToken = signAccessToken({ sub: user.id, sid: sessionId.toString() });

  await Session.create({
    _id: sessionId,
    user: user._id,
    refreshTokenHash: hashToken(refreshToken),
    ip: req.ip,
    userAgent: userAgentOf(req),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  await logAudit({ req, actor, action: "login", module: "auth" });

  return { accessToken, refreshToken, profile: await getProfile(user.id) };
}

// Every refresh gives a NEW refresh token. The old one stops working immediately.
export async function refresh(req: Request, token: string | undefined): Promise<RefreshResult> {
  if (!token) throw new UnauthorizedError(SESSION_EXPIRED);

  // Throws for invalid or expired tokens
  const payload = verifyRefreshToken(token);

  if (!Types.ObjectId.isValid(payload.sub) || !Types.ObjectId.isValid(payload.sid)) {
    throw new UnauthorizedError(SESSION_EXPIRED);
  }

  const session = await Session.findOne({
    _id: payload.sid,
    user: payload.sub,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).select("+refreshTokenHash");

  if (!session) throw new UnauthorizedError(SESSION_EXPIRED);

  const oldHash = hashToken(token);

  // An old (already rotated) token is being used again: it may be stolen. Kill the session.
  if (session.refreshTokenHash !== oldHash) {
    session.revokedAt = new Date();
    await session.save();
    await logAudit({
      req,
      actor: { id: payload.sub },
      action: "logout",
      module: "auth",
      entityLabel: "Refresh token reuse detected, session revoked",
    });
    throw new UnauthorizedError(SESSION_EXPIRED);
  }

  const user = await User.findOne({ _id: payload.sub, isDeleted: false }).select("status").lean();
  if (!user || user.status !== "active") {
    throw new UnauthorizedError("Your account is not active");
  }

  const newRefreshToken = signRefreshToken({ sub: payload.sub, sid: payload.sid });
  const newAccessToken = signAccessToken({ sub: payload.sub, sid: payload.sid });

  // Atomic swap: only one of two parallel refresh calls can win
  const rotated = await Session.findOneAndUpdate(
    { _id: session._id, refreshTokenHash: oldHash, revokedAt: { $exists: false } },
    {
      $set: {
        refreshTokenHash: hashToken(newRefreshToken),
        lastUsedAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        ip: req.ip,
        userAgent: userAgentOf(req),
      },
    }
  );
  if (!rotated) throw new UnauthorizedError(SESSION_EXPIRED);

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}

// Works even when the access token has already expired (uses the refresh cookie)
export async function logout(req: Request, refreshToken: string | undefined): Promise<void> {
  const payload = tryVerifyRefresh(refreshToken);
  if (!payload || !Types.ObjectId.isValid(payload.sid) || !Types.ObjectId.isValid(payload.sub)) return;

  const revoked = await Session.findOneAndUpdate(
    { _id: payload.sid, user: payload.sub, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );
  if (!revoked) return;

  const user = await User.findById(payload.sub).select("name email").lean();
  await logAudit({
    req,
    actor: { id: payload.sub, name: user?.name, email: user?.email },
    action: "logout",
    module: "auth",
  });
}