import { Schema, type HydratedDocument, type Types } from "mongoose";

// Categories and tags have the same shape
export interface ITaxonomy {
  name: string;
  slug: string;
  description?: string;
  createdBy?: Types.ObjectId;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type TaxonomyDocument = HydratedDocument<ITaxonomy>;

export function buildTaxonomySchema(): Schema<ITaxonomy> {
  const schema = new Schema<ITaxonomy>(
    {
      name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
      slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
      description: { type: String, trim: true, maxlength: 300 },
      createdBy: { type: Schema.Types.ObjectId, ref: "User" },
      isDeleted: { type: Boolean, default: false },
      deletedAt: { type: Date },
    },
    { timestamps: true }
  );

  // Unique among non-deleted items (name is case-insensitive)
  schema.index(
    { name: 1 },
    { unique: true, partialFilterExpression: { isDeleted: false }, collation: { locale: "en", strength: 2 } }
  );
  schema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

  return schema;
}