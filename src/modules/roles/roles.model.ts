import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  PERMISSION_MODULES,
  type ModulePermission,
  type PermissionMap,
} from "../../config/permission-modules";

export interface IRole {
  name: string;
  description?: string;
  permissions: PermissionMap;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type RoleDocument = HydratedDocument<IRole>;

const modulePermissionSchema = new Schema<ModulePermission>(
  {
    view: { type: Boolean, default: false },
    create: { type: Boolean, default: false },
    edit: { type: Boolean, default: false },
    delete: { type: Boolean, default: false },
  },
  { _id: false }
);

// One entry per module. Unknown module keys are dropped automatically (strict mode).
// A module that is missing means "no access".
const permissionsShape = Object.fromEntries(
  PERMISSION_MODULES.map((moduleKey) => [moduleKey, { type: modulePermissionSchema }])
);
const permissionsSchema = new Schema(permissionsShape, { _id: false });

const roleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    description: { type: String, trim: true, maxlength: 200 },
    permissions: { type: permissionsSchema, default: () => ({}) },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true, minimize: false }
);

// Role name must be unique (case-insensitive), but a deleted role does not block its name
roleSchema.index(
  { name: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false },
    collation: { locale: "en", strength: 2 },
  }
);

export const Role = model<IRole>("Role", roleSchema);