import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { imageRefSchema, type IImageRef } from "../uploads/uploads.model";

export interface IBlogAuthor {
  name: string;
  slug: string;
  bio?: string;
  role?: string;
  photo?: IImageRef;
  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type BlogAuthorDocument = HydratedDocument<IBlogAuthor>;

const authorSchema = new Schema<IBlogAuthor>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    bio: { type: String, trim: true, maxlength: 500 },
    role: { type: String, trim: true, maxlength: 60 },
    photo: { type: imageRefSchema },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

authorSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
authorSchema.index({ name: 1 });

export const BlogAuthor = model<IBlogAuthor>("BlogAuthor", authorSchema);
