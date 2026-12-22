import { model } from "mongoose";
import { buildTaxonomySchema, type ITaxonomy } from "../blog-shared/taxonomy.model";

export const BlogCategory = model<ITaxonomy>("BlogCategory", buildTaxonomySchema());

// import { Schema, model, type HydratedDocument, type Types } from "mongoose";

// export interface IBlogCategory {
//   name: string;
//   slug: string;
//   description?: string;
//   isActive: boolean;
//   createdBy?: Types.ObjectId;
//   isDeleted: boolean;
//   deletedAt?: Date;
//   createdAt: Date;
//   updatedAt: Date;
// }

// export type BlogCategoryDocument = HydratedDocument<IBlogCategory>;

// const blogCategorySchema = new Schema<IBlogCategory>(
//   {
//     name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
//     slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
//     description: { type: String, trim: true, maxlength: 300 },
//     isActive: { type: Boolean, default: true },
//     createdBy: { type: Schema.Types.ObjectId, ref: "User" },
//     isDeleted: { type: Boolean, default: false },
//     deletedAt: { type: Date },
//   },
//   { timestamps: true }
// );

// // Name and slug must be unique, but a deleted category does not block them
// blogCategorySchema.index(
//   { name: 1 },
//   { unique: true, partialFilterExpression: { isDeleted: false }, collation: { locale: "en", strength: 2 } }
// );
// blogCategorySchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

// export const BlogCategory = model<IBlogCategory>("BlogCategory", blogCategorySchema);