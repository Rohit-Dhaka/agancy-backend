import type { RequestHandler } from "express";
import type { PermissionAction, PermissionModule } from "../config/permission-modules";
import { ForbiddenError, UnauthorizedError } from "../utils/app-error";

export function hasPermission(
  user: Express.AuthUser,
  module: PermissionModule,
  action: PermissionAction
): boolean {
  if (user.isSuperAdmin) return true;
  return user.permissions[module]?.[action] === true;
}

// Always placed AFTER authenticate
export function requirePermission(module: PermissionModule, action: PermissionAction): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError();

    if (!hasPermission(req.user, module, action)) {
      throw new ForbiddenError(`You do not have permission to ${action} ${module.replace(/_/g, " ")}`);
    }
    next();
  };
}

// Only the Super Admin (backup/restore, profile banners etc.)
export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) throw new UnauthorizedError();

  if (!req.user.isSuperAdmin) {
    throw new ForbiddenError("Only the Super Admin can do this");
  }
  next();
};