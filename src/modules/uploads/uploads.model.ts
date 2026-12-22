import { Schema, model, type HydratedDocument, type Types } from "mongoose";

// How an image is stored inside other documents (cover, author photo...)
export interface IImageRef {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  alt?: string;
}

export const imageRefSchema = new Schema<IImageRef>(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    publicId: { type: String, required: true, trim: true, maxlength: 200 },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
    alt: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false }
);

// One record per uploaded file. Only images listed here can be attached to posts and authors.
export interface IMedia {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  folder: string;
  originalName?: string;
  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type MediaDocument = HydratedDocument<IMedia>;

const mediaSchema = new Schema<IMedia>(
  {
    url: { type: String, required: true, maxlength: 500 },
    publicId: { type: String, required: true, maxlength: 200 },
    width: { type: Number },
    height: { type: Number },
    bytes: { type: Number },
    format: { type: String, maxlength: 10 },
    folder: { type: String, required: true, maxlength: 40 },
    originalName: { type: String, maxlength: 200 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

mediaSchema.index({ publicId: 1 }, { unique: true });
mediaSchema.index({ folder: 1, createdAt: -1 });

export const Media = model<IMedia>("Media", mediaSchema);