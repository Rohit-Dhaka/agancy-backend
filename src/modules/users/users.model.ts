import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const USER_STATUSES = ["pending", "active", "inactive"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "intern", "contract"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export interface IEmergencyContact {
  name?: string;
  phone?: string;
  relation?: string;
}

export interface IUser {
  // Account
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role?: Types.ObjectId;
  isSuperAdmin: boolean;
  // pending = created by admin, waiting for approval. Only "active" users can log in.
  status: UserStatus;
  tempPasswordExpiresAt?: Date;
  passwordChangedAt?: Date;
  twoFactorEnabled: boolean;
  lastLoginAt?: Date;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;

  // Job details
  employeeId?: string;
  designation?: string;
  department?: string;
  employmentType?: EmploymentType;
  joiningDate?: Date;
  reportingManager?: Types.ObjectId;
  workLocation?: string;
  lastWorkingDate?: Date;

  // Personal
  dateOfBirth?: Date;
  address?: string;
  personalEmail?: string;
  emergencyContact?: IEmergencyContact;

  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const emergencyContactSchema = new Schema<IEmergencyContact>(
  {
    name: { type: String, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, maxlength: 20 },
    relation: { type: String, trim: true, maxlength: 40 },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 20 },
    // Never returned by default. Login explicitly asks for it with .select("+passwordHash")
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      required: [
        function (this: IUser) {
          return !this.isSuperAdmin;
        },
        "Role is required",
      ],
    },
    isSuperAdmin: { type: Boolean, default: false },
    status: { type: String, enum: USER_STATUSES, default: "pending" },
    tempPasswordExpiresAt: { type: Date },
    passwordChangedAt: { type: Date },
    twoFactorEnabled: { type: Boolean, default: false },
    lastLoginAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: { type: Date },

    employeeId: { type: String, trim: true, maxlength: 20 },
    designation: { type: String, trim: true, maxlength: 80 },
    department: { type: String, trim: true, maxlength: 80 },
    employmentType: { type: String, enum: EMPLOYMENT_TYPES },
    joiningDate: { type: Date },
    reportingManager: { type: Schema.Types.ObjectId, ref: "User" },
    workLocation: { type: String, trim: true, maxlength: 80 },
    lastWorkingDate: { type: Date },

    dateOfBirth: { type: Date },
    address: { type: String, trim: true, maxlength: 300 },
    personalEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    emergencyContact: { type: emergencyContactSchema },

    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      // Extra safety: the hash never leaves the server even if a document is sent by mistake
      transform(_doc, ret) {
        Reflect.deleteProperty(ret, "passwordHash");
        Reflect.deleteProperty(ret, "__v");
        return ret;
      },
    },
  }
);

// Email is unique among non-deleted users
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

// Only ONE Super Admin can exist (enforced by the database)
userSchema.index({ isSuperAdmin: 1 }, { unique: true, partialFilterExpression: { isSuperAdmin: true } });

// Employee ID is unique among non-deleted users that have one
userSchema.index(
  { employeeId: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false, employeeId: { $type: "string" } } }
);

// Common list filters
userSchema.index({ role: 1, status: 1, isDeleted: 1 });

export const User = model<IUser>("User", userSchema);
// import { Schema, model, type HydratedDocument, type Types } from "mongoose";

// export const USER_STATUSES = ["pending", "active", "inactive"] as const;
// export type UserStatus = (typeof USER_STATUSES)[number];

// export interface IUser {
//   name: string;
//   email: string;
//   phone?: string;
//   passwordHash: string;
//   role?: Types.ObjectId;
//   isSuperAdmin: boolean;
//   // pending = created by admin, waiting for approval. Only "active" users can log in.
//   status: UserStatus;
//   tempPasswordExpiresAt?: Date;
//   passwordChangedAt?: Date;
//   twoFactorEnabled: boolean;
//   lastLoginAt?: Date;
//   approvedBy?: Types.ObjectId;
//   approvedAt?: Date;
//   createdBy?: Types.ObjectId;
//   isDeleted: boolean;
//   deletedAt?: Date;
//   createdAt: Date;
//   updatedAt: Date;
// }

// export type UserDocument = HydratedDocument<IUser>;

// const userSchema = new Schema<IUser>(
//   {
//     name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
//     email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
//     phone: { type: String, trim: true, maxlength: 20 },
//     // Never returned by default. Login explicitly asks for it with .select("+passwordHash")
//     passwordHash: { type: String, required: true, select: false },
//     role: {
//       type: Schema.Types.ObjectId,
//       ref: "Role",
//       required: [
//         function (this: IUser) {
//           return !this.isSuperAdmin;
//         },
//         "Role is required",
//       ],
//     },
//     isSuperAdmin: { type: Boolean, default: false },
//     status: { type: String, enum: USER_STATUSES, default: "pending" },
//     tempPasswordExpiresAt: { type: Date },
//     passwordChangedAt: { type: Date },
//     twoFactorEnabled: { type: Boolean, default: false },
//     lastLoginAt: { type: Date },
//     approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
//     approvedAt: { type: Date },
//     createdBy: { type: Schema.Types.ObjectId, ref: "User" },
//     isDeleted: { type: Boolean, default: false },
//     deletedAt: { type: Date },
//   },
//   {
//     timestamps: true,
//     toJSON: {
//       // Extra safety: the hash never leaves the server even if a document is sent by mistake
//       transform(_doc, ret) {
//         Reflect.deleteProperty(ret, "passwordHash");
//         Reflect.deleteProperty(ret, "__v");
//         return ret;
//       },
//     },
//   }
// );

// // Email is unique among non-deleted users
// userSchema.index(
//   { email: 1 },
//   { unique: true, partialFilterExpression: { isDeleted: false } }
// );

// // Only ONE Super Admin can exist (enforced by the database)
// userSchema.index(
//   { isSuperAdmin: 1 },
//   { unique: true, partialFilterExpression: { isSuperAdmin: true } }
// );

// // Common list filters
// userSchema.index({ role: 1, status: 1, isDeleted: 1 });

// export const User = model<IUser>("User", userSchema);