import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { imageRefSchema, type IImageRef } from "../uploads/uploads.model";

// light / dark = logo (dono mode), iconLight / iconDark = icon (dono mode)
export const LOGO_VARIANTS = ["light", "dark", "iconLight", "iconDark"] as const;
export type LogoVariant = (typeof LOGO_VARIANTS)[number];

// One "default" set always exists. "occasion" sets (Diwali, New Year...) replace it on their dates.
export interface ILogoSet {
  kind: "default" | "occasion";
  name: string;
  // Calendar dates in IST, as YYYY-MM-DD. Both days are included.
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  light?: IImageRef;
  dark?: IImageRef;
  iconLight?: IImageRef;
  iconDark?: IImageRef;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type LogoSetDocument = HydratedDocument<ILogoSet>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const logoSetSchema = new Schema<ILogoSet>(
  {
    kind: { type: String, enum: ["default", "occasion"], required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    startDate: { type: String, match: DATE },
    endDate: { type: String, match: DATE },
    isActive: { type: Boolean, default: true },
    light: { type: imageRefSchema },
    dark: { type: imageRefSchema },
    iconLight: { type: imageRefSchema },
    iconDark: { type: imageRefSchema },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

// Only ONE default set can exist (enforced by the database)
logoSetSchema.index({ kind: 1 }, { unique: true, partialFilterExpression: { kind: "default", isDeleted: false } });
logoSetSchema.index({ kind: 1, isDeleted: 1, startDate: 1, endDate: 1 });

export const LogoSet = model<ILogoSet>("LogoSet", logoSetSchema);