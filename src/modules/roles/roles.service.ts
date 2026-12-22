

import type { Request } from "express";
import { Types } from "mongoose";
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type ModulePermission,
  type PermissionMap,
  type PermissionModule,
} from "../../config/permission-modules";
import { hasPermission } from "../../middlewares/permission";
import { ConflictError, ForbiddenError, NotFoundError } from "../../utils/app-error";
import { buildChanges, logAudit } from "../audit-logs/audit-logs.service";
import { User } from "../users/users.model";
import type { CreateRoleInput, ListRolesQuery, UpdateRoleInput } from "./roles.validation";
import { Role } from "./roles.model";

export type FullPermissions = Record<PermissionModule, ModulePermission>;

export type RoleDto = {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  permissions: FullPermissions;
  userCount: number;
  createdAt: Date;
  updatedAt: Date;
};

type RoleLike = {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  isActive: boolean;
  permissions?: PermissionMap;
  createdAt: Date;
  updatedAt: Date;
};

const SORTS: Record<ListRolesQuery["sort"], Record<string, 1 | -1>> = {
  name: { name: 1 },
  "-name": { name: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
};

// Every module is always present. Create/edit/delete without view is not allowed,
// so view is switched on automatically.
export function normalizePermissions(input: PermissionMap = {}): FullPermissions {
  const full = {} as FullPermissions;

  for (const moduleKey of PERMISSION_MODULES) {
    const p = input[moduleKey];
    const create = p?.create === true;
    const edit = p?.edit === true;
    const del = p?.delete === true;
    full[moduleKey] = { view: p?.view === true || create || edit || del, create, edit, delete: del };
  }
  return full;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toDto(role: RoleLike, userCount: number): RoleDto {
  return {
    id: role._id.toString(),
    name: role.name,
    description: role.description,
    isActive: role.isActive,
    permissions: normalizePermissions(role.permissions),
    userCount,
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  };
}

function snapshot(role: RoleLike) {
  return {
    name: role.name,
    description: role.description ?? "",
    isActive: role.isActive,
    permissions: normalizePermissions(role.permissions),
  };
}

async function countUsersByRole(roleIds: Types.ObjectId[]): Promise<Map<string, number>> {
  if (roleIds.length === 0) return new Map();

  const rows = await User.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { role: { $in: roleIds }, isDeleted: false } },
    { $group: { _id: "$role", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}

async function assertNameFree(name: string, excludeId?: string): Promise<void> {
  const filter: { name: string; isDeleted: false; _id?: { $ne: string } } = { name, isDeleted: false };
  if (excludeId) filter._id = { $ne: excludeId };

  const existing = await Role.findOne(filter)
    .collation({ locale: "en", strength: 2 })
    .select("_id")
    .lean();
  if (existing) throw new ConflictError("A role with this name already exists");
}

// Nobody can give a role more power than they have themselves (Super Admin can give anything)
export  function assertCanGrant(actor: Express.AuthUser, next: FullPermissions, previous?: FullPermissions): void {
  if (actor.isSuperAdmin) return;

  for (const moduleKey of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      const newlyGranted = next[moduleKey][action] && !previous?.[moduleKey][action];
      if (newlyGranted && !hasPermission(actor, moduleKey, action)) {
        throw new ForbiddenError(
          `You cannot give "${action}" access on ${moduleKey.replace(/_/g, " ")} because you do not have it`
        );
      }
    }
  }
}

// Module-level diff, so the audit log shows only the modules that changed
function diffPermissions(before: FullPermissions, after: FullPermissions) {
  const changedBefore: Partial<FullPermissions> = {};
  const changedAfter: Partial<FullPermissions> = {};

  for (const moduleKey of PERMISSION_MODULES) {
    if (JSON.stringify(before[moduleKey]) !== JSON.stringify(after[moduleKey])) {
      changedBefore[moduleKey] = before[moduleKey];
      changedAfter[moduleKey] = after[moduleKey];
    }
  }
  return { before: changedBefore, after: changedAfter };
}

export async function listRoles(query: ListRolesQuery): Promise<{ items: RoleDto[]; total: number }> {
  const filter: { isDeleted: false; name?: RegExp; isActive?: boolean } = { isDeleted: false };
  if (query.search) filter.name = new RegExp(escapeRegex(query.search), "i");
  if (query.status) filter.isActive = query.status === "active";

  const [roles, total] = await Promise.all([
    Role.find(filter)
      .collation({ locale: "en", strength: 2 })
      .sort(SORTS[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    Role.countDocuments(filter),
  ]);

  const counts = await countUsersByRole(roles.map((role) => role._id));
  const items = roles.map((role) => toDto(role, counts.get(role._id.toString()) ?? 0));

  return { items, total };
}

export async function getRole(id: string): Promise<RoleDto> {
  const role = await Role.findOne({ _id: id, isDeleted: false }).lean();
  if (!role) throw new NotFoundError("Role not found");

  const counts = await countUsersByRole([role._id]);
  return toDto(role, counts.get(id) ?? 0);
}

export async function createRole(
  req: Request,
  actor: Express.AuthUser,
  input: CreateRoleInput
): Promise<RoleDto> {
  await assertNameFree(input.name);

  const permissions = normalizePermissions(input.permissions);
  assertCanGrant(actor, permissions);

  const role = await Role.create({
    name: input.name,
    description: input.description || undefined,
    permissions,
    isActive: input.isActive ?? true,
    createdBy: new Types.ObjectId(actor.id),
  });

  await logAudit({
    req,
    actor,
    action: "create",
    module: "roles",
    entityId: role.id,
    entityLabel: role.name,
    after: snapshot(role),
  });

  return toDto(role, 0);
}

export async function updateRole(
  req: Request,
  actor: Express.AuthUser,
  id: string,
  input: UpdateRoleInput
): Promise<RoleDto> {
  const role = await Role.findOne({ _id: id, isDeleted: false });
  if (!role) throw new NotFoundError("Role not found");

  // Stops someone from raising their own access
  if (!actor.isSuperAdmin && actor.roleId === role.id) {
    throw new ForbiddenError("You cannot edit your own role");
  }

  const before = snapshot(role);

  if (input.name !== undefined && input.name !== role.name) {
    await assertNameFree(input.name, role.id);
    role.name = input.name;
  }
  if (input.description !== undefined) role.description = input.description || undefined;
  if (input.isActive !== undefined) role.isActive = input.isActive;

  if (input.permissions !== undefined) {
    const next = normalizePermissions(input.permissions);
    assertCanGrant(actor, next, before.permissions);
    role.permissions = next;
  }

  await role.save();

  const after = snapshot(role);
  const changes = buildChanges(before, after);

  if (Object.keys(changes.after).length > 0) {
    const permissionsChanged = "permissions" in changes.after;

    if (permissionsChanged) {
      const diff = diffPermissions(before.permissions, after.permissions);
      changes.before.permissions = diff.before;
      changes.after.permissions = diff.after;

      await logAudit({
        req,
        actor,
        action: "permission_change",
        module: "roles",
        entityId: role.id,
        entityLabel: role.name,
        before: changes.before,
        after: changes.after,
      });
    } else {
      await logAudit({
        req,
        actor,
        action: "update",
        module: "roles",
        entityId: role.id,
        entityLabel: role.name,
        before,
        after,
      });
    }
  }

  const counts = await countUsersByRole([role._id]);
  return toDto(role, counts.get(role.id) ?? 0);
}

export async function deleteRole(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
  const role = await Role.findOne({ _id: id, isDeleted: false });
  if (!role) throw new NotFoundError("Role not found");

  const inUse = await User.countDocuments({ role: role._id, isDeleted: false });
  if (inUse > 0) {
    throw new ConflictError(`This role is assigned to ${inUse} user(s). Change their role first.`);
  }

  const before = snapshot(role);

  // Soft delete: it goes to Trash and is removed for good after 30 days
  role.isDeleted = true;
  role.deletedAt = new Date();
  await role.save();

  await logAudit({
    req,
    actor,
    action: "delete",
    module: "roles",
    entityId: role.id,
    entityLabel: role.name,
    before,
  });
}