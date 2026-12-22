import type { Request } from "express";
import { Types } from "mongoose";
import { PERMISSION_ACTIONS, PERMISSION_MODULES } from "../../config/permission-modules";
import { hasPermission } from "../../middlewares/permission";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../utils/app-error";
import { hashPassword } from "../../utils/password";
import { generateTempPassword, TEMP_PASSWORD_TTL_MS } from "../../utils/temp-password";
import { logAudit } from "../audit-logs/audit-logs.service";
import { Session } from "../auth/session.model";
import { nextSequence } from "../counters/counter.model";
import { Role } from "../roles/roles.model";
import { assertCanGrant, normalizePermissions } from "../roles/roles.service";
import { User, type EmploymentType, type IEmergencyContact, type IUser, type UserStatus } from "./users.model";
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "./users.validation";

type UserLike = IUser & { _id: Types.ObjectId };
type NamedRef = { id: string; name: string } | null;
type Refs = { roles: Map<string, string>; managers: Map<string, string> };

export type UserListItem = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  employeeId?: string;
  isSuperAdmin: boolean;
  status: UserStatus;
  role: NamedRef;
  designation?: string;
  department?: string;
  employmentType?: EmploymentType;
  joiningDate?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
};

// Personal details are only in the detail view, never in the list
export type UserDetail = UserListItem & {
  reportingManager: NamedRef;
  workLocation?: string;
  lastWorkingDate?: Date;
  dateOfBirth?: Date;
  address?: string;
  personalEmail?: string;
  emergencyContact?: IEmergencyContact;
  twoFactorEnabled: boolean;
  approvedAt?: Date;
  tempPasswordExpiresAt?: Date;
  passwordChangedAt?: Date;
  updatedAt: Date;
};

export type InviteResult = {
  user: UserDetail;
  // Shown only once. Share it with the user; it is never stored in plain text.
  temporaryPassword: string;
  tempPasswordExpiresAt: Date;
};

const SORTS: Record<ListUsersQuery["sort"], Record<string, 1 | -1>> = {
  name: { name: 1 },
  "-name": { name: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
  joiningDate: { joiningDate: 1, name: 1 },
  "-joiningDate": { joiningDate: -1, name: 1 },
};

const TEXT_FIELDS = ["phone", "designation", "department", "workLocation", "address", "personalEmail"] as const;
const DATE_FIELDS = ["joiningDate", "lastWorkingDate", "dateOfBirth"] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

function named(map: Map<string, string>, id?: Types.ObjectId): NamedRef {
  if (!id) return null;
  const key = id.toString();
  return { id: key, name: map.get(key) ?? "Unknown" };
}

async function loadRefs(users: UserLike[]): Promise<Refs> {
  const roleIds = [...new Set(users.flatMap((u) => (u.role ? [u.role.toString()] : [])))];
  const managerIds = [...new Set(users.flatMap((u) => (u.reportingManager ? [u.reportingManager.toString()] : [])))];

  const roles = roleIds.length > 0 ? await Role.find({ _id: { $in: roleIds } }).select("name").lean() : [];
  const managers = managerIds.length > 0 ? await User.find({ _id: { $in: managerIds } }).select("name").lean() : [];

  return {
    roles: new Map(roles.map((r) => [r._id.toString(), r.name])),
    managers: new Map(managers.map((m) => [m._id.toString(), m.name])),
  };
}

function toListItem(user: UserLike, refs: Refs): UserListItem {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    employeeId: user.employeeId,
    isSuperAdmin: user.isSuperAdmin,
    status: user.status,
    role: named(refs.roles, user.role),
    designation: user.designation,
    department: user.department,
    employmentType: user.employmentType,
    joiningDate: user.joiningDate,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function toDetail(user: UserLike, refs: Refs): UserDetail {
  const contact = user.emergencyContact;
  return {
    ...toListItem(user, refs),
    reportingManager: named(refs.managers, user.reportingManager),
    workLocation: user.workLocation,
    lastWorkingDate: user.lastWorkingDate,
    dateOfBirth: user.dateOfBirth,
    address: user.address,
    personalEmail: user.personalEmail,
    emergencyContact: contact ? { name: contact.name, phone: contact.phone, relation: contact.relation } : undefined,
    twoFactorEnabled: user.twoFactorEnabled,
    approvedAt: user.approvedAt,
    tempPasswordExpiresAt: user.tempPasswordExpiresAt,
    passwordChangedAt: user.passwordChangedAt,
    updatedAt: user.updatedAt,
  };
}

async function detailOf(user: UserLike): Promise<UserDetail> {
  return toDetail(user, await loadRefs([user]));
}

// Plain data for the audit log. Never contains the password hash.
function snapshot(user: UserLike, refs: Refs) {
  const contact = user.emergencyContact;
  return {
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    status: user.status,
    role: named(refs.roles, user.role)?.name ?? "",
    employeeId: user.employeeId ?? "",
    designation: user.designation ?? "",
    department: user.department ?? "",
    employmentType: user.employmentType ?? "",
    joiningDate: user.joiningDate?.toISOString().slice(0, 10) ?? "",
    lastWorkingDate: user.lastWorkingDate?.toISOString().slice(0, 10) ?? "",
    reportingManager: named(refs.managers, user.reportingManager)?.name ?? "",
    workLocation: user.workLocation ?? "",
    dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) ?? "",
    address: user.address ?? "",
    personalEmail: user.personalEmail ?? "",
    emergencyContactName: contact?.name ?? "",
    emergencyContactPhone: contact?.phone ?? "",
    emergencyContactRelation: contact?.relation ?? "",
  };
}

async function findUser(id: string) {
  const user = await User.findOne({ _id: id, isDeleted: false });
  if (!user) throw new NotFoundError("User not found");
  return user;
}

// The Super Admin is never changed here. Nobody manages a user who has more access than themselves.
async function assertCanManage(actor: Express.AuthUser, target: UserLike): Promise<void> {
  if (target.isSuperAdmin) throw new ForbiddenError("The Super Admin account cannot be changed here");
  if (actor.isSuperAdmin || actor.id === target._id.toString() || !target.role) return;

  const role = await Role.findOne({ _id: target.role }).select("permissions").lean();
  if (!role) return;

  const permissions = normalizePermissions(role.permissions);
  for (const moduleKey of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      if (permissions[moduleKey][action] && !hasPermission(actor, moduleKey, action)) {
        throw new ForbiddenError("You cannot manage a user who has more access than you");
      }
    }
  }
}

function assertNotSelf(actor: Express.AuthUser, targetId: string, message: string): void {
  if (actor.id === targetId) throw new ForbiddenError(message);
}

async function getAssignableRole(actor: Express.AuthUser, roleId: string) {
  const role = await Role.findOne({ _id: roleId, isDeleted: false }).select("name isActive permissions").lean();

  if (!role) throw new ValidationError("Invalid role", [{ field: "role", message: "Role not found" }]);
  if (!role.isActive) {
    throw new ValidationError("Invalid role", [{ field: "role", message: "This role is inactive" }]);
  }

  // Nobody can hand out more access than they have
  assertCanGrant(actor, normalizePermissions(role.permissions));
  return role;
}

async function assertManager(managerId: string, selfId?: string): Promise<void> {
  if (selfId && managerId === selfId) {
    throw new ValidationError("Invalid reporting manager", [
      { field: "reportingManager", message: "A user cannot report to themselves" },
    ]);
  }
  const exists = await User.exists({ _id: managerId, isDeleted: false, status: "active" });
  if (!exists) {
    throw new ValidationError("Invalid reporting manager", [
      { field: "reportingManager", message: "Manager not found or not active" },
    ]);
  }
}

type EmergencyPatch = { name?: string; phone?: string; relation?: string };

// A key that is left out stays as it is. "" clears it.
function mergeEmergency(current: IEmergencyContact | undefined, patch: EmergencyPatch): IEmergencyContact | undefined {
  const pick = (key: keyof EmergencyPatch) => (patch[key] === undefined ? current?.[key] : patch[key] || undefined);
  const next = { name: pick("name"), phone: pick("phone"), relation: pick("relation") };
  return next.name || next.phone || next.relation ? next : undefined;
}

function revokeSessions(userId: Types.ObjectId | string) {
  return Session.updateMany({ user: userId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
}

async function nextEmployeeId(): Promise<string> {
  const seq = await nextSequence("employeeId");
  return `EMP-${String(seq).padStart(3, "0")}`;
}

export async function listUsers(query: ListUsersQuery): Promise<{ items: UserListItem[]; total: number }> {
  const filter: {
    isDeleted: false;
    role?: string;
    status?: UserStatus;
    $or?: { name?: RegExp; email?: RegExp; employeeId?: RegExp }[];
  } = { isDeleted: false };

  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }, { employeeId: pattern }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort(SORTS[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<UserLike[]>(),
    User.countDocuments(filter),
  ]);

  const refs = await loadRefs(users);
  return { items: users.map((user) => toListItem(user, refs)), total };
}

export async function getUser(id: string): Promise<UserDetail> {
  const user = await User.findOne({ _id: id, isDeleted: false }).lean<UserLike>();
  if (!user) throw new NotFoundError("User not found");
  return detailOf(user);
}

export async function createUser(req: Request, actor: Express.AuthUser, input: CreateUserInput): Promise<InviteResult> {
  if (await User.exists({ email: input.email, isDeleted: false })) {
    throw new ConflictError("A user with this email already exists");
  }

  await getAssignableRole(actor, input.role);
  if (input.reportingManager) await assertManager(input.reportingManager);

  const temporaryPassword = generateTempPassword();
  const tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
  const contact = mergeEmergency(undefined, input.emergencyContact ?? {});

  const user = await User.create({
    name: input.name,
    email: input.email,
    phone: input.phone || undefined,
    passwordHash: await hashPassword(temporaryPassword),
    role: new Types.ObjectId(input.role),
    status: "pending",
    tempPasswordExpiresAt,
    employeeId: await nextEmployeeId(),
    designation: input.designation || undefined,
    department: input.department || undefined,
    employmentType: input.employmentType ?? "full_time",
    joiningDate: input.joiningDate ? toDate(input.joiningDate) : undefined,
    reportingManager: input.reportingManager ? new Types.ObjectId(input.reportingManager) : undefined,
    workLocation: input.workLocation || undefined,
    dateOfBirth: input.dateOfBirth ? toDate(input.dateOfBirth) : undefined,
    address: input.address || undefined,
    personalEmail: input.personalEmail || undefined,
    emergencyContact: contact,
    createdBy: new Types.ObjectId(actor.id),
  });

  const refs = await loadRefs([user]);

  await logAudit({
    req,
    actor,
    action: "create",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    after: snapshot(user, refs),
  });

  return { user: toDetail(user, refs), temporaryPassword, tempPasswordExpiresAt };
}

export async function updateUser(
  req: Request,
  actor: Express.AuthUser,
  id: string,
  input: UpdateUserInput
): Promise<UserDetail> {
  const user = await findUser(id);
  await assertCanManage(actor, user);

  const before = snapshot(user, await loadRefs([user]));
  let roleChanged = false;

  if (input.name !== undefined) user.name = input.name;

  if (input.role !== undefined && input.role !== user.role?.toString()) {
    assertNotSelf(actor, id, "You cannot change your own role");
    await getAssignableRole(actor, input.role);
    user.role = new Types.ObjectId(input.role);
    roleChanged = true;
  }

  if (input.reportingManager !== undefined) {
    if (input.reportingManager === "") {
      user.reportingManager = undefined;
    } else {
      await assertManager(input.reportingManager, id);
      user.reportingManager = new Types.ObjectId(input.reportingManager);
    }
  }

  if (input.employmentType !== undefined) user.employmentType = input.employmentType;

  for (const field of TEXT_FIELDS) {
    const value = input[field];
    if (value !== undefined) user[field] = value === "" ? undefined : value;
  }

  for (const field of DATE_FIELDS) {
    const value = input[field];
    if (value !== undefined) user[field] = value === "" ? undefined : toDate(value);
  }

  if (input.emergencyContact !== undefined) {
    user.emergencyContact = mergeEmergency(user.emergencyContact, input.emergencyContact);
  }

  await user.save();

  const refs = await loadRefs([user]);
  await logAudit({
    req,
    actor,
    action: roleChanged ? "permission_change" : "update",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    before,
    after: snapshot(user, refs),
  });

  return toDetail(user, refs);
}

export async function approveUser(req: Request, actor: Express.AuthUser, id: string): Promise<UserDetail> {
  const user = await findUser(id);
  await assertCanManage(actor, user);
  assertNotSelf(actor, id, "You cannot approve your own account");

  if (user.status !== "pending") throw new ConflictError("Only pending users can be approved");

  user.status = "active";
  user.approvedBy = new Types.ObjectId(actor.id);
  user.approvedAt = new Date();
  // The 48 hours of the temporary password start from approval, so a late approval does not waste it
  if (!user.passwordChangedAt) user.tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
  await user.save();

  await logAudit({
    req,
    actor,
    action: "approve",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    before: { status: "pending" },
    after: { status: "active" },
  });

  return detailOf(user);
}

export async function deactivateUser(req: Request, actor: Express.AuthUser, id: string): Promise<UserDetail> {
  const user = await findUser(id);
  await assertCanManage(actor, user);
  assertNotSelf(actor, id, "You cannot deactivate your own account");

  if (user.status !== "active") throw new ConflictError("Only active users can be deactivated");

  user.status = "inactive";
  await user.save();
  // Logged out everywhere right away
  await revokeSessions(user._id);

  await logAudit({
    req,
    actor,
    action: "update",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    before: { status: "active" },
    after: { status: "inactive" },
  });

  return detailOf(user);
}

export async function activateUser(req: Request, actor: Express.AuthUser, id: string): Promise<UserDetail> {
  const user = await findUser(id);
  await assertCanManage(actor, user);

  if (user.status !== "inactive") throw new ConflictError("Only inactive users can be activated");

  user.status = "active";
  await user.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    before: { status: "inactive" },
    after: { status: "active" },
  });

  return detailOf(user);
}

export async function resendInvite(req: Request, actor: Express.AuthUser, id: string): Promise<InviteResult> {
  const user = await findUser(id);
  await assertCanManage(actor, user);

  if (user.status !== "pending") throw new ConflictError("Only pending users can be invited again");

  const temporaryPassword = generateTempPassword();
  const tempPasswordExpiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);

  user.passwordHash = await hashPassword(temporaryPassword);
  user.tempPasswordExpiresAt = tempPasswordExpiresAt;
  await user.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "users",
    entityId: user.id,
    entityLabel: `${user.name} (new temporary password issued)`,
  });

  return { user: await detailOf(user), temporaryPassword, tempPasswordExpiresAt };
}

export async function deleteUser(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
  const user = await findUser(id);
  await assertCanManage(actor, user);
  assertNotSelf(actor, id, "You cannot delete your own account");

  const before = snapshot(user, await loadRefs([user]));

  // Soft delete: it goes to Trash and is removed for good after 30 days
  user.isDeleted = true;
  user.deletedAt = new Date();
  await user.save();
  await revokeSessions(user._id);

  await logAudit({
    req,
    actor,
    action: "delete",
    module: "users",
    entityId: user.id,
    entityLabel: user.name,
    before,
  });
}