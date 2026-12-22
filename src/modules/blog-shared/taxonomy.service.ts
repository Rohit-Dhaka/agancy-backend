import type { Request } from "express";
import type { Model, Types } from "mongoose";
import { ConflictError, NotFoundError } from "../../utils/app-error";
import { escapeRegex } from "../../utils/pagination";
import { slugify, uniqueSlug } from "../../utils/slugify";
import { logAudit } from "../audit-logs/audit-logs.service";
import { BlogPost } from "../blog-posts/blog-posts.model";
import { triggerRevalidate } from "../revalidate/revalidate.service";
import { countPostsBy } from "./post-counts";
import type { ITaxonomy } from "./taxonomy.model";
import type { CreateTaxonomyInput, ListTaxonomyQuery, UpdateTaxonomyInput } from "./taxonomy.validation";

type Row = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type TaxonomyDto = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  postCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const SORTS: Record<ListTaxonomyQuery["sort"], Record<string, 1 | -1>> = {
  name: { name: 1 },
  "-name": { name: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
};

interface TaxonomyConfig {
  model: Model<ITaxonomy>;
  label: string;
  // Which field of a post points to this kind of item
  postField: "category" | "tags";
}

export function createTaxonomyService({ model, label, postField }: TaxonomyConfig) {
  const toDto = (row: Row, postCount: number): TaxonomyDto => ({
    id: row._id.toString(),
    name: row.name,
    slug: row.slug,
    description: row.description,
    postCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });

  const snapshot = (row: Row) => ({ name: row.name, slug: row.slug, description: row.description ?? "" });

  async function nameTaken(name: string, excludeId?: string): Promise<boolean> {
    const filter: { name: string; isDeleted: false; _id?: { $ne: string } } = { name, isDeleted: false };
    if (excludeId) filter._id = { $ne: excludeId };

    const found = await model.findOne(filter).collation({ locale: "en", strength: 2 }).select("_id").lean();
    return found !== null;
  }

  async function slugTaken(slug: string, excludeId?: string): Promise<boolean> {
    const filter: { slug: string; isDeleted: false; _id?: { $ne: string } } = { slug, isDeleted: false };
    if (excludeId) filter._id = { $ne: excludeId };

    return (await model.findOne(filter).select("_id").lean()) !== null;
  }

  async function list(query: ListTaxonomyQuery): Promise<{ items: TaxonomyDto[]; total: number }> {
    const filter: { isDeleted: false; name?: RegExp } = { isDeleted: false };
    if (query.search) filter.name = new RegExp(escapeRegex(query.search), "i");

    const [rows, total] = await Promise.all([
      model
        .find(filter)
        .collation({ locale: "en", strength: 2 })
        .sort(SORTS[query.sort])
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean<Row[]>(),
      model.countDocuments(filter),
    ]);

    const counts = await countPostsBy(postField, rows.map((row) => row._id));
    return { items: rows.map((row) => toDto(row, counts.get(row._id.toString()) ?? 0)), total };
  }

  async function get(id: string): Promise<TaxonomyDto> {
    const row = await model.findOne({ _id: id, isDeleted: false }).lean<Row>();
    if (!row) throw new NotFoundError(`${label} not found`);

    const counts = await countPostsBy(postField, [row._id]);
    return toDto(row, counts.get(id) ?? 0);
  }

  async function create(req: Request, actor: Express.AuthUser, input: CreateTaxonomyInput): Promise<TaxonomyDto> {
    if (await nameTaken(input.name)) throw new ConflictError(`A ${label.toLowerCase()} with this name already exists`);

    let slug: string;
    if (input.slug) {
      if (await slugTaken(input.slug)) throw new ConflictError("This slug is already used");
      slug = input.slug;
    } else {
      slug = await uniqueSlug(slugify(input.name), slugTaken, label.toLowerCase());
    }

    const doc = await model.create({
      name: input.name,
      slug,
      description: input.description || undefined,
      createdBy: actor.id,
    });

    await logAudit({
      req,
      actor,
      action: "create",
      module: "blog_posts",
      entityId: doc.id,
      entityLabel: `${label}: ${doc.name}`,
      after: snapshot(doc),
    });
    triggerRevalidate("blog", { scope: "all" });

    return toDto(doc, 0);
  }

  async function update(
    req: Request,
    actor: Express.AuthUser,
    id: string,
    input: UpdateTaxonomyInput
  ): Promise<TaxonomyDto> {
    const doc = await model.findOne({ _id: id, isDeleted: false });
    if (!doc) throw new NotFoundError(`${label} not found`);

    const before = snapshot(doc);

    if (input.name !== undefined && input.name !== doc.name) {
      if (await nameTaken(input.name, id)) {
        throw new ConflictError(`A ${label.toLowerCase()} with this name already exists`);
      }
      doc.name = input.name;
    }
    if (input.slug !== undefined && input.slug !== doc.slug) {
      if (await slugTaken(input.slug, id)) throw new ConflictError("This slug is already used");
      doc.slug = input.slug;
    }
    if (input.description !== undefined) doc.description = input.description || undefined;

    await doc.save();

    await logAudit({
      req,
      actor,
      action: "update",
      module: "blog_posts",
      entityId: doc.id,
      entityLabel: `${label}: ${doc.name}`,
      before,
      after: snapshot(doc),
    });
    triggerRevalidate("blog", { scope: "all" });

    const counts = await countPostsBy(postField, [doc._id]);
    return toDto(doc, counts.get(id) ?? 0);
  }

  async function remove(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
    const doc = await model.findOne({ _id: id, isDeleted: false });
    if (!doc) throw new NotFoundError(`${label} not found`);

    const inUse = await BlogPost.countDocuments({ [postField]: doc._id, isDeleted: false });
    if (inUse > 0) {
      throw new ConflictError(`This ${label.toLowerCase()} is used by ${inUse} post(s). Change those posts first.`);
    }

    const before = snapshot(doc);

    // Soft delete: it goes to Trash and is removed for good after 30 days
    doc.isDeleted = true;
    doc.deletedAt = new Date();
    await doc.save();

    await logAudit({
      req,
      actor,
      action: "delete",
      module: "blog_posts",
      entityId: doc.id,
      entityLabel: `${label}: ${doc.name}`,
      before,
    });
    triggerRevalidate("blog", { scope: "all" });
  }

  return { list, get, create, update, remove };
}

export type TaxonomyService = ReturnType<typeof createTaxonomyService>;