import { model } from "mongoose";
import { buildTaxonomySchema, type ITaxonomy } from "../blog-shared/taxonomy.model";

export const BlogTag = model<ITaxonomy>("BlogTag", buildTaxonomySchema());

// import { Schema, model, type HydratedDocument, type Types } from "mongoose";

// export interface IBlogTag {
//   name: string;
//   slug: string;
//   createdBy?: Types.ObjectId;
//   isDeleted: boolean;
//   deletedAt?: Date;
//   createdAt: Date;
//   updatedAt: Date;
// }

// export type BlogTagDocument = HydratedDocument<IBlogTag>;

// const blogTagSchema = new Schema<IBlogTag>(
//   {
//     name: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
//     slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
//     createdBy: { type: Schema.Types.ObjectId, ref: "User" },
//     isDeleted: { type: Boolean, default: false },
//     deletedAt: { type: Date },
//   },
//   { timestamps: true }
// );

// blogTagSchema.index(
//   { name: 1 },
//   { unique: true, partialFilterExpression: { isDeleted: false }, collation: { locale: "en", strength: 2 } }
// );
// blogTagSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

// export const BlogTag = model<IBlogTag>("BlogTag", blogTagSchema);