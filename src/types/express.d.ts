import type { PermissionMap } from "../config/permission-modules";

declare global {
  namespace Express {
    interface AuthUser {
      id: string;
      name: string;
      email: string;
      isSuperAdmin: boolean;
      roleId?: string;
      roleName?: string;
      // Empty for the Super Admin (who bypasses permission checks)
      permissions: PermissionMap;
      sessionId: string;
    }

    interface Request {
      user?: AuthUser;
    }
  }
}

export {};