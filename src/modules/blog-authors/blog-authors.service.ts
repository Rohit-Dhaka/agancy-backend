import type { Request } from "express";
import type { Types } from "mongoose";
import { ConflictError, NotFoundError } from "../../utils/app-error";
import { escapeRegex } from "../../utils/pagination";
import { slugify, uniqueSlug } from "../../utils/slugify";
import { logAudit } from "../audit-logs/audit-logs.service";
import { countPostsBy } from "../blog-shared/post-counts";
import { BlogPost } from "../blog-posts/blog-posts.model";
import { triggerRevalidate } from "../revalidate/revalidate.service";
import type { IImageRef } from "../uploads/uploads.model";
import { assertUploadedImages } from "../uploads/uploads.service";
import { BlogAuthor } from "./blog-authors.model";
import type { CreateAuthorInput, ListAuthorsQuery, UpdateAuthorInput } from "./blog-authors.validation";

type Row = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  bio?: string;
  role?: string;
  photo?: IImageRef;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthorDto = {
  id: string;
  name: string;
  slug: string;
  bio?: string;
  role?: string;
  photo?: IImageRef;
  postCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const SORTS: Record<ListAuthorsQuery["sort"], Record<string, 1 | -1>> = {
  name: { name: 1 },
  "-name": { name: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
};

const toDto = (row: Row, postCount: number): AuthorDto => ({
  id: row._id.toString(),
  name: row.name,
  slug: row.slug,
  bio: row.bio,
  role: row.role,
  photo: row.photo
    ? { url: row.photo.url, publicId: row.photo.publicId, width: row.photo.width, height: row.photo.height, alt: row.photo.alt }
    : undefined,
  postCount,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const snapshot = (row: Row) => ({
  name: row.name,
  slug: row.slug,
  bio: row.bio ?? "",
  role: row.role ?? "",
  photo: row.photo?.url ?? "",
});

async function slugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const filter: { slug: string; isDeleted: false; _id?: { $ne: string } } = { slug, isDeleted: false };
  if (excludeId) filter._id = { $ne: excludeId };

  return (await BlogAuthor.findOne(filter).select("_id").lean()) !== null;
}

export async function listAuthors(query: ListAuthorsQuery): Promise<{ items: AuthorDto[]; total: number }> {
  const filter: { isDeleted: false; name?: RegExp } = { isDeleted: false };
  if (query.search) filter.name = new RegExp(escapeRegex(query.search), "i");

  const [rows, total] = await Promise.all([
    BlogAuthor.find(filter)
      .collation({ locale: "en", strength: 2 })
      .sort(SORTS[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<Row[]>(),
    BlogAuthor.countDocuments(filter),
  ]);

  const counts = await countPostsBy("authors", rows.map((row) => row._id));
  return { items: rows.map((row) => toDto(row, counts.get(row._id.toString()) ?? 0)), total };
}

export async function getAuthor(id: string): Promise<AuthorDto> {
  const row = await BlogAuthor.findOne({ _id: id, isDeleted: false }).lean<Row>();
  if (!row) throw new NotFoundError("Author not found");

  const counts = await countPostsBy("authors", [row._id]);
  return toDto(row, counts.get(id) ?? 0);
}

export async function createAuthor(req: Request, actor: Express.AuthUser, input: CreateAuthorInput): Promise<AuthorDto> {
  await assertUploadedImages([{ field: "photo", image: input.photo }]);

  let slug: string;
  if (input.slug) {
    if (await slugTaken(input.slug)) throw new ConflictError("This slug is already used");
    slug = input.slug;
  } else {
    slug = await uniqueSlug(slugify(input.name), slugTaken, "author");
  }

  const author = await BlogAuthor.create({
    name: input.name,
    slug,
    bio: input.bio || undefined,
    role: input.role || undefined,
    photo: input.photo ?? undefined,
    createdBy: actor.id,
  });

  await logAudit({
    req,
    actor,
    action: "create",
    module: "blog_posts",
    entityId: author.id,
    entityLabel: `Author: ${author.name}`,
    after: snapshot(author),
  });
  triggerRevalidate("blog", { scope: "all" });

  return toDto(author, 0);
}

export async function updateAuthor(
  req: Request,
  actor: Express.AuthUser,
  id: string,
  input: UpdateAuthorInput
): Promise<AuthorDto> {
  const author = await BlogAuthor.findOne({ _id: id, isDeleted: false });
  if (!author) throw new NotFoundError("Author not found");

  const before = snapshot(author);

  if (input.name !== undefined) author.name = input.name;
  if (input.bio !== undefined) author.bio = input.bio || undefined;
  if (input.role !== undefined) author.role = input.role || undefined;
  if (input.slug !== undefined && input.slug !== author.slug) {
    if (await slugTaken(input.slug, id)) throw new ConflictError("This slug is already used");
    author.slug = input.slug;
  }

  if (input.photo !== undefined) {
    await assertUploadedImages([{ field: "photo", image: input.photo }]);
    author.photo = input.photo ?? undefined;
  }

  await author.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "blog_posts",
    entityId: author.id,
    entityLabel: `Author: ${author.name}`,
    before,
    after: snapshot(author),
  });
  triggerRevalidate("blog", { scope: "all" });

  const counts = await countPostsBy("authors", [author._id]);
  return toDto(author, counts.get(id) ?? 0);
}

export async function deleteAuthor(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
  const author = await BlogAuthor.findOne({ _id: id, isDeleted: false });
  if (!author) throw new NotFoundError("Author not found");

  const inUse = await BlogPost.countDocuments({ author: author._id, isDeleted: false });
  if (inUse > 0) throw new ConflictError(`This author has ${inUse} post(s). Change those posts first.`);

  const before = snapshot(author);

  author.isDeleted = true;
  author.deletedAt = new Date();
  await author.save();

  await logAudit({
    req,
    actor,
    action: "delete",
    module: "blog_posts",
    entityId: author.id,
    entityLabel: `Author: ${author.name}`,
    before,
  });
  triggerRevalidate("blog", { scope: "all" });
}

// import type { Request } from "express";
// import { getAuthUser } from "../../middlewares/auth";
// import { NotFoundError } from "../../utils/app-error";
// import { buildMeta, getPagination } from "../../utils/pagination";
// import { logAudit } from "../audit-logs/audit-logs.service";
// import { BlogAuthor } from "./blog-authors.model";
// import type {
//   CreateBlogAuthorInput,
//   ListBlogAuthorsQuery,
//   UpdateBlogAuthorInput,
// } from "./blog-authors.validation";

// function escapeRegex(value: string): string {
//   return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// }

// function actorOf(req: Request) {
//   const user = getAuthUser(req);
//   return { id: user.id, name: user.name, email: user.email };
// }

// async function findOrThrow(id: string) {
//   const author = await BlogAuthor.findOne({ _id: id, isDeleted: false });
//   if (!author) throw new NotFoundError("Author not found");
//   return author;
// }

// export async function listAuthors(query: ListBlogAuthorsQuery) {
//   const filter: Record<string, unknown> = { isDeleted: false };
//   if (query.search) filter.name = { $regex: escapeRegex(query.search), $options: "i" };

//   const { skip, limit } = getPagination(query);
//   const [items, total] = await Promise.all([
//     BlogAuthor.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
//     BlogAuthor.countDocuments(filter),
//   ]);

//   return { items, meta: buildMeta(query, total) };
// }

// export async function getAuthor(id: string) {
//   return (await findOrThrow(id)).toObject();
// }

// export async function createAuthor(req: Request, input: CreateBlogAuthorInput) {
//   const actor = actorOf(req);
//   const author = await BlogAuthor.create({ ...input, createdBy: actor.id });

//   await logAudit({ req, actor, action: "create", module: "blog_posts", entityId: author._id, entityLabel: author.name, after: author.toObject() });
//   return author.toObject();
// }

// export async function updateAuthor(req: Request, id: string, input: UpdateBlogAuthorInput) {
//   const author = await findOrThrow(id);
//   const before = author.toObject();

//   if (input.name !== undefined) author.name = input.name;
//   if (input.bio !== undefined) author.bio = input.bio;
//   if (input.isActive !== undefined) author.isActive = input.isActive;
//   if (input.photo !== undefined) author.photo = input.photo ?? undefined;

//   await author.save();

//   const after = author.toObject();
//   await logAudit({ req, actor: actorOf(req), action: "update", module: "blog_posts", entityId: author._id, entityLabel: author.name, before, after });
//   return after;
// }

// // TODO: once blog posts exist, block deleting an author who still has posts
// export async function deleteAuthor(req: Request, id: string) {
//   const author = await findOrThrow(id);
//   const before = author.toObject();

//   author.isDeleted = true;
//   author.deletedAt = new Date();
//   await author.save();

//   await logAudit({ req, actor: actorOf(req), action: "delete", module: "blog_posts", entityId: author._id, entityLabel: author.name, before });
// }