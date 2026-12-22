import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { imageRefSchema, type IImageRef } from "../uploads/uploads.model";

export const POST_STATUSES = ["draft", "scheduled", "published"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export interface IPostSeo {
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: IImageRef;
}

export interface IBlogPost {
  title: string;
  slug: string;
  // Old slugs of a post that was already published. The public API uses them to redirect.
  previousSlugs: string[];
  excerpt?: string;
  coverImage?: IImageRef;
  // Editor document: { type: "doc", content: [...] }
  content: Record<string, unknown>;
  category?: Types.ObjectId;
  tags: Types.ObjectId[];  
    authors: Types.ObjectId[];
  summary?: string;
  status: PostStatus;
  publishedAt?: Date;
  scheduledFor?: Date;
  readingTimeMinutes: number;
  views: number;
  seo: IPostSeo;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type BlogPostDocument = HydratedDocument<IBlogPost>;

const seoSchema = new Schema<IPostSeo>(
  {
    metaTitle: { type: String, trim: true, maxlength: 70 },
    metaDescription: { type: String, trim: true, maxlength: 160 },
    ogImage: { type: imageRefSchema },
  },
  { _id: false }
);

const postSchema = new Schema<IBlogPost>(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    previousSlugs: { type: [String], default: [] },
    excerpt: { type: String, trim: true, maxlength: 300 },
    coverImage: { type: imageRefSchema },
    content: { type: Schema.Types.Mixed, required: true, default: () => ({ type: "doc", content: [] }) },
    category: { type: Schema.Types.ObjectId, ref: "BlogCategory" },
    tags: { type: [Schema.Types.ObjectId], ref: "BlogTag", default: [] },
    authors: { type: [Schema.Types.ObjectId], ref: "BlogAuthor", default: [] },
    summary: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: POST_STATUSES, default: "draft" },
    publishedAt: { type: Date },
    scheduledFor: { type: Date },
    readingTimeMinutes: { type: Number, default: 1, min: 1 },
    views: { type: Number, default: 0, min: 0 },
    seo: { type: seoSchema, default: () => ({}) },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true, minimize: false }
);

postSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
postSchema.index({ previousSlugs: 1 });
// Public lists (newest published first) and the scheduler
postSchema.index({ isDeleted: 1, status: 1, publishedAt: -1 });
postSchema.index({ status: 1, scheduledFor: 1 });
postSchema.index({ category: 1 });
postSchema.index({ tags: 1 });
postSchema.index({ authors: 1 });

export const BlogPost = model<IBlogPost>("BlogPost", postSchema);
