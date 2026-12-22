import type { Request, RequestHandler } from "express";
import { Types } from "mongoose";
import { ACCESS_COOKIE } from "../config/cookies";
import { Role } from "../modules/roles/roles.model";
import { Session } from "../modules/auth/session.model";
import { User } from "../modules/users/users.model";
import { UnauthorizedError } from "../utils/app-error";
import { verifyAccessToken } from "../utils/jwt";

export const authenticate: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[ACCESS_COOKIE];
  if (typeof token !== "string" || token.length === 0) {
    throw new UnauthorizedError();
  }

  // Throws for invalid/expired tokens (handled by the central error handler)
  const payload = verifyAccessToken(token);

  if (!Types.ObjectId.isValid(payload.sub) || !Types.ObjectId.isValid(payload.sid)) {
    throw new UnauthorizedError("Invalid authentication token");
  }

  // The session must still be alive (logout / logout-everywhere revokes it)
  const sessionAlive = await Session.exists({
    _id: payload.sid,
    user: payload.sub,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  });
  if (!sessionAlive) {
    throw new UnauthorizedError("Session expired, please login again");
  }

  const user = await User.findOne({ _id: payload.sub, isDeleted: false })
    .select("name email isSuperAdmin role status")
    .lean();
  if (!user || user.status !== "active") {
    throw new UnauthorizedError("Your account is not active");
  }

  let roleName: string | undefined;
  let permissions: Express.AuthUser["permissions"] = {};

  // The Super Admin has no role and bypasses all permission checks
  if (!user.isSuperAdmin && user.role) {
    const role = await Role.findOne({ _id: user.role, isDeleted: false, isActive: true })
      .select("name permissions")
      .lean();

    // A missing or inactive role means no access at all
    if (role) {
      roleName = role.name;
      permissions = role.permissions ?? {};
    }
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    isSuperAdmin: user.isSuperAdmin,
    roleId: user.role?.toString(),
    roleName,
    permissions,
    sessionId: payload.sid,
  };

  next();
};

// Use inside controllers instead of req.user!
export function getAuthUser(req: Request): Express.AuthUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}