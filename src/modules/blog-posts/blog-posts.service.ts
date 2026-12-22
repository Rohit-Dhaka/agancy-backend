import type { Request } from "express";
import { Types } from "mongoose";
import { ConflictError, NotFoundError, ValidationError, type ErrorDetail } from "../../utils/app-error";
import { escapeRegex } from "../../utils/pagination";
import { slugify, uniqueSlug } from "../../utils/slugify";
import { logAudit } from "../audit-logs/audit-logs.service";
import { BlogAuthor } from "../blog-authors/blog-authors.model";
import { BlogCategory } from "../blog-categories/blog-categories.model";
import { BlogTag } from "../blog-tags/blog-tags.model";
import { triggerRevalidate } from "../revalidate/revalidate.service";
import type { IImageRef } from "../uploads/uploads.model";
import { assertUploadedImages } from "../uploads/uploads.service";
import { assertSafeContent, emptyDoc, extractText, hasContent, readingTimeMinutes, wordCount } from "./blog-content";
import { BlogPost, type IBlogPost, type PostStatus } from "./blog-posts.model";
import type { CreatePostInput, ListPostsQuery, UpdatePostInput } from "./blog-posts.validation";

type PostLike = IBlogPost & { _id: Types.ObjectId };
type Ref = { id: string; name: string } | null;
type Refs = { categories: Map<string, string>; tags: Map<string, string>; authors: Map<string, string> };

export type PostListItem = {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  coverImage?: IImageRef;
  status: PostStatus;
  publishedAt?: Date;
  scheduledFor?: Date;
  readingTimeMinutes: number;
  category: Ref;
  tags: { id: string; name: string }[];
  summary?: string;
  views: number;
  authors: { id: string; name: string }[];
  createdAt: Date;
  updatedAt: Date;
};

export type PostDetail = PostListItem & {
  content: Record<string, unknown>;
  previousSlugs: string[];
  seo: { metaTitle?: string; metaDescription?: string; ogImage?: IImageRef };
};

const SORTS: Record<ListPostsQuery["sort"], Record<string, 1 | -1>> = {
  title: { title: 1 },
  "-title": { title: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
  updatedAt: { updatedAt: 1 },
  "-updatedAt": { updatedAt: -1 },
  publishedAt: { publishedAt: 1 },
  "-publishedAt": { publishedAt: -1 },
};

const unique = (values: string[]) => [...new Set(values)];
const toId = (value?: string | null) => (value ? new Types.ObjectId(value) : undefined);
const authorsOf = (post: PostLike) => post.authors ?? [];

async function namesOf(
  ids: string[],
  load: (ids: string[]) => Promise<{ _id: Types.ObjectId; name: string }[]>
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await load(ids);
  return new Map(rows.map((row) => [row._id.toString(), row.name]));
}

async function loadRefs(posts: PostLike[]): Promise<Refs> {
  const categoryIds = unique(posts.flatMap((post) => (post.category ? [post.category.toString()] : [])));
  const tagIds = unique(posts.flatMap((post) => post.tags.map((tag) => tag.toString())));  
  const authorIds = unique(posts.flatMap((post) => authorsOf(post).map((id) => id.toString())));

  const [categories, tags, authors] = await Promise.all([
    namesOf(categoryIds, (ids) => BlogCategory.find({ _id: { $in: ids } }).select("name").lean()),
    namesOf(tagIds, (ids) => BlogTag.find({ _id: { $in: ids } }).select("name").lean()),
    namesOf(authorIds, (ids) => BlogAuthor.find({ _id: { $in: ids } }).select("name").lean()),
  ]);

  return { categories, tags, authors };
}

function ref(map: Map<string, string>, id?: Types.ObjectId): Ref {
  if (!id) return null;
  const key = id.toString();
  return { id: key, name: map.get(key) ?? "Unknown" };
}

function toListItem(post: PostLike, refs: Refs): PostListItem {
  return {
    id: post._id.toString(),
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImage: post.coverImage,
    status: post.status,
    publishedAt: post.publishedAt,
    scheduledFor: post.scheduledFor,
    readingTimeMinutes: post.readingTimeMinutes,
    category: ref(refs.categories, post.category),
    tags: post.tags.map((tag) => ({ id: tag.toString(), name: refs.tags.get(tag.toString()) ?? "Unknown" })),    
    summary: post.summary,
    views: post.views ?? 0,
    authors: authorsOf(post).map((id) => ({ id: id.toString(), name: refs.authors.get(id.toString()) ?? "Unknown" })),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

async function toDetail(post: PostLike): Promise<PostDetail> {
  const refs = await loadRefs([post]);
  return {
    ...toListItem(post, refs),
    content: post.content,
    previousSlugs: [...post.previousSlugs],
    seo: {
      metaTitle: post.seo?.metaTitle,
      metaDescription: post.seo?.metaDescription,
      ogImage: post.seo?.ogImage,
    },
  };
}

// For the audit log. The full content is not stored there, only its size.
function snapshot(post: PostLike) {
  return {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt ?? "",
    status: post.status,
    publishedAt: post.publishedAt?.toISOString() ?? "",
    scheduledFor: post.scheduledFor?.toISOString() ?? "",
    category: post.category?.toString() ?? "",
    tags: post.tags.map((tag) => tag.toString()),
    authors: authorsOf(post).map((id) => id.toString()),
    summary: post.summary ?? "",
    coverImage: post.coverImage?.url ?? "",
    coverAlt: post.coverImage?.alt ?? "",
    metaTitle: post.seo?.metaTitle ?? "",
    metaDescription: post.seo?.metaDescription ?? "",
    ogImage: post.seo?.ogImage?.url ?? "",
    contentWords: wordCount(extractText(post.content)),
  };
}

async function slugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const filter: {
    isDeleted: false;
    $or: ({ slug: string } | { previousSlugs: string })[];
    _id?: { $ne: string };
  } = { isDeleted: false, $or: [{ slug }, { previousSlugs: slug }] };
  if (excludeId) filter._id = { $ne: excludeId };

  return (await BlogPost.findOne(filter).select("_id").lean()) !== null;
}

async function assertRefs(category?: string | null, tags?: string[], authors?: string[]): Promise<void> {
  const details: ErrorDetail[] = [];

  if (category && !(await BlogCategory.exists({ _id: category, isDeleted: false }))) {
    details.push({ field: "category", message: "Category not found" });
  }
  if (authors && authors.length > 0) {
    const ids = unique(authors);
    const found = await BlogAuthor.countDocuments({ _id: { $in: ids }, isDeleted: false });
    if (found !== ids.length) details.push({ field: "authors", message: "One or more authors were not found" });
  }
  if (tags && tags.length > 0) {
    const ids = unique(tags);
    const found = await BlogTag.countDocuments({ _id: { $in: ids }, isDeleted: false });
    if (found !== ids.length) details.push({ field: "tags", message: "One or more tags were not found" });
  }

  if (details.length > 0) throw new ValidationError("Invalid selection", details);
}

// A post can go live (or be scheduled) only when it is complete
function assertPublishable(state: {
  content: unknown;
  category?: Types.ObjectId;
  authors: Types.ObjectId[];
  coverImage?: IImageRef;
}): void {
  const details: ErrorDetail[] = [];

  if (!hasContent(state.content)) details.push({ field: "content", message: "Write some content before publishing" });
  if (!state.category) details.push({ field: "category", message: "Select a category before publishing" });
  if (state.authors.length === 0) details.push({ field: "authors", message: "Select at least one author before publishing" });
  if (state.coverImage && !state.coverImage.alt?.trim()) {
    details.push({ field: "coverImage.alt", message: "Add alt text for the cover image" });
  }

  if (details.length > 0) throw new ValidationError("This post cannot be published yet", details);
}

function resolveSchedule(value: string | undefined, existing: Date | undefined, now: Date): Date {
  const date = value ? new Date(value) : existing;
  if (!date) {
    throw new ValidationError("Choose when to publish", [{ field: "scheduledFor", message: "Pick a date and time" }]);
  }
  if (date.getTime() <= now.getTime()) {
    throw new ValidationError("Invalid schedule", [{ field: "scheduledFor", message: "The time must be in the future" }]);
  }
  return date;
}

export async function listPosts(query: ListPostsQuery): Promise<{ items: PostListItem[]; total: number }> {
  const filter: {
    isDeleted: false;
    status?: PostStatus;
    category?: string;
    tags?: string;
    author?: string;
    $or?: ({ title: RegExp } | { slug: RegExp })[];
  } = { isDeleted: false };

  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.tag) filter.tags = query.tag;  
  if (query.author) Object.assign(filter, { authors: query.author });
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: pattern }, { slug: pattern }];
  }

  const [posts, total] = await Promise.all([
    BlogPost.find(filter)
      // The long content is not needed in a list
      .select("-content")
      .sort(SORTS[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<PostLike[]>(),
    BlogPost.countDocuments(filter),
  ]);

  const refs = await loadRefs(posts);
  return { items: posts.map((post) => toListItem(post, refs)), total };
}

export async function getPost(id: string): Promise<PostDetail> {
  const post = await BlogPost.findOne({ _id: id, isDeleted: false }).lean<PostLike>();
  if (!post) throw new NotFoundError("Post not found");
  return toDetail(post);
}

export async function createPost(req: Request, actor: Express.AuthUser, input: CreatePostInput): Promise<PostDetail> {
  const status: PostStatus = input.status ?? "draft";
  const content = input.content ?? emptyDoc();
  const now = new Date();

  assertSafeContent(content);
  await assertRefs(input.category, input.tags, input.authors);
  await assertUploadedImages([
    { field: "coverImage", image: input.coverImage },
    { field: "seo.ogImage", image: input.seo?.ogImage },
  ]);

  let slug: string;
  if (input.slug) {
    if (await slugTaken(input.slug)) throw new ConflictError("This slug is already used by another post");
    slug = input.slug;
  } else {
    slug = await uniqueSlug(slugify(input.title), (candidate) => slugTaken(candidate), "post");
  }

  const category = toId(input.category);  
  const authors = unique(input.authors ?? []).map((id) => new Types.ObjectId(id));
  const coverImage = input.coverImage ?? undefined;

  if (status !== "draft") assertPublishable({ content, category, authors, coverImage });
  const scheduledFor = status === "scheduled" ? resolveSchedule(input.scheduledFor, undefined, now) : undefined;

  
  const post = await BlogPost.create({
    title: input.title,
    slug,
    previousSlugs: [],
    excerpt: input.excerpt || undefined,
    summary: input.summary || undefined,
    coverImage,
    content,
    category,
    tags: unique(input.tags ?? []).map((id) => new Types.ObjectId(id)),
    authors,
    status,
    publishedAt: status === "published" ? now : undefined,
    scheduledFor,
    readingTimeMinutes: readingTimeMinutes(extractText(content)),
    seo: {
      metaTitle: input.seo?.metaTitle || undefined,
      metaDescription: input.seo?.metaDescription || undefined,
      ogImage: input.seo?.ogImage ?? undefined,
    },
    createdBy: new Types.ObjectId(actor.id),
    updatedBy: new Types.ObjectId(actor.id),
  });

  await logAudit({
    req,
    actor,
    action: "create",
    module: "blog_posts",
    entityId: post.id,
    entityLabel: post.title,
    after: snapshot(post),
  });

  if (post.status === "published") triggerRevalidate("blog", { scope: "post", slug: post.slug });

  return toDetail(post);
}

export async function updatePost(
  req: Request,
  actor: Express.AuthUser,
  id: string,
  input: UpdatePostInput
): Promise<PostDetail> {
  const post = await BlogPost.findOne({ _id: id, isDeleted: false });
  if (!post) throw new NotFoundError("Post not found");

  const before = snapshot(post);
  const wasPublished = post.status === "published";
  const previousSlug = post.slug;
  const now = new Date();

  if (input.title !== undefined) post.title = input.title;
  if (input.excerpt !== undefined) post.excerpt = input.excerpt || undefined;

  if (input.content !== undefined) {
    assertSafeContent(input.content);
    post.content = input.content;
    post.readingTimeMinutes = readingTimeMinutes(extractText(input.content));
    post.markModified("content");
  }

  await assertRefs(input.category, input.tags, input.authors);
  if (input.category !== undefined) post.category = toId(input.category);
  if (input.authors !== undefined) post.authors = unique(input.authors).map((authorId) => new Types.ObjectId(authorId));
  if (input.summary !== undefined) post.summary = input.summary || undefined;
  if (input.tags !== undefined) post.tags = unique(input.tags).map((tagId) => new Types.ObjectId(tagId));

  if (input.coverImage !== undefined || input.seo?.ogImage !== undefined) {
    await assertUploadedImages([
      { field: "coverImage", image: input.coverImage },
      { field: "seo.ogImage", image: input.seo?.ogImage },
    ]);
  }
  if (input.coverImage !== undefined) post.coverImage = input.coverImage ?? undefined;

  if (input.seo !== undefined) {
    const seo = post.seo;
    if (input.seo.metaTitle !== undefined) seo.metaTitle = input.seo.metaTitle || undefined;
    if (input.seo.metaDescription !== undefined) seo.metaDescription = input.seo.metaDescription || undefined;
    if (input.seo.ogImage !== undefined) seo.ogImage = input.seo.ogImage ?? undefined;
    post.seo = seo;
  }

  // Changing the slug of a post that was ever published keeps the old one, so old links redirect
  if (input.slug !== undefined && input.slug !== post.slug) {
    if (await slugTaken(input.slug, id)) throw new ConflictError("This slug is already used by another post");
    const history = post.publishedAt ? [...post.previousSlugs, post.slug] : [...post.previousSlugs];
    post.previousSlugs = unique(history).filter((old) => old !== input.slug);
    post.slug = input.slug;
  }

  const nextStatus: PostStatus = input.status ?? post.status;

  if (nextStatus !== "draft") {
    assertPublishable({
      content: post.content,
      category: post.category,
      authors: post.authors,
      coverImage: post.coverImage,
    });
  }

  if (nextStatus === "published") {
    post.publishedAt ??= now;
    post.scheduledFor = undefined;
  } else if (nextStatus === "scheduled") {
    // An unchanged schedule that is already due is left for the scheduler to publish
    if (input.scheduledFor !== undefined || post.status !== "scheduled") {
      post.scheduledFor = resolveSchedule(input.scheduledFor, post.scheduledFor, now);
    }
  } else {
    post.scheduledFor = undefined;
  }
  post.status = nextStatus;
  post.updatedBy = new Types.ObjectId(actor.id);

  await post.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "blog_posts",
    entityId: post.id,
    entityLabel: post.title,
    before,
    after: snapshot(post),
  });

  if (wasPublished || post.status === "published") {
    triggerRevalidate("blog", {
      scope: "post",
      slug: post.slug,
      previousSlugs: previousSlug === post.slug ? [] : [previousSlug],
    });
  }

  return toDetail(post);
}

export async function deletePost(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
  const post = await BlogPost.findOne({ _id: id, isDeleted: false });
  if (!post) throw new NotFoundError("Post not found");

  const before = snapshot(post);
  const wasPublished = post.status === "published";

  // Soft delete: it goes to Trash and is removed for good after 30 days
  post.isDeleted = true;
  post.deletedAt = new Date();
  post.updatedBy = new Types.ObjectId(actor.id);
  await post.save();

  await logAudit({
    req,
    actor,
    action: "delete",
    module: "blog_posts",
    entityId: post.id,
    entityLabel: post.title,
    before,
  });

  if (wasPublished) triggerRevalidate("blog", { scope: "post", slug: post.slug });
}

// import { createHash } from "node:crypto";
// import type { Request } from "express";
// import { Types } from "mongoose";
// import { getAuthUser } from "../../middlewares/auth";
// import { calculateReadingTime } from "../../utils/blocks";
// import { ConflictError, NotFoundError, ValidationError, type ErrorDetail } from "../../utils/app-error";
// import { buildMeta, getPagination } from "../../utils/pagination";
// import { slugify } from "../../utils/slugify";
// import { logAudit } from "../audit-logs/audit-logs.service";
// import { BlogAuthor } from "../blog-authors/blog-authors.model";
// import { BlogCategory } from "../blog-categories/blog-categories.model";
// import { BlogTag } from "../blog-tags/blog-tags.model";
// import { BlogPost, type BlogPostDocument } from "./blog-posts.model";
// import type { CreateBlogPostInput, ListBlogPostsQuery, UpdateBlogPostInput } from "./blog-posts.validation";

// const SLUG_TAKEN = "A post with this slug already exists";

// function isDuplicateKey(err: unknown): boolean {
//   return typeof err === "object" && err !== null && (err as { code?: unknown }).code === 11000;
// }

// function escapeRegex(value: string): string {
//   return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// }

// function actorOf(req: Request) {
//   const user = getAuthUser(req);
//   return { id: user.id, name: user.name, email: user.email };
// }

// function toSlug(value: string): string {
//   const slug = slugify(value);
//   if (!slug) {
//     throw new ValidationError("Invalid slug", [
//       { field: "slug", message: "Use English letters or numbers, or enter a slug manually" },
//     ]);
//   }
//   return slug;
// }

// // The full content would bloat the audit log, so only a block count and a hash are stored
// function auditSnapshot(post: BlogPostDocument) {
//   const { content, ...rest } = post.toObject();
//   const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 16);
//   return { ...rest, contentBlocks: content.length, contentHash: hash };
// }

// async function findOrThrow(id: string) {
//   const post = await BlogPost.findOne({ _id: id, isDeleted: false });
//   if (!post) throw new NotFoundError("Post not found");
//   return post;
// }

// async function assertReferences(refs: { author?: string | null; category?: string | null; tags?: string[] }) {
//   const details: ErrorDetail[] = [];

//   if (refs.author && !(await BlogAuthor.exists({ _id: refs.author, isDeleted: false }))) {
//     details.push({ field: "author", message: "Author not found" });
//   }
//   if (refs.category && !(await BlogCategory.exists({ _id: refs.category, isDeleted: false }))) {
//     details.push({ field: "category", message: "Category not found" });
//   }
//   if (refs.tags && refs.tags.length > 0) {
//     const count = await BlogTag.countDocuments({ _id: { $in: refs.tags }, isDeleted: false });
//     if (count !== refs.tags.length) details.push({ field: "tags", message: "One or more tags were not found" });
//   }

//   if (details.length > 0) throw new ValidationError("Validation failed", details);
// }

// // A new slug must not be an old slug of another post, or that post's redirect would break
// async function assertSlugFree(slug: string, ownId?: string) {
//   const taken = await BlogPost.exists({
//     isDeleted: false,
//     ...(ownId ? { _id: { $ne: ownId } } : {}),
//     $or: [{ slug }, { slugHistory: slug }],
//   });
//   if (taken) throw new ConflictError(SLUG_TAKEN);
// }

// export async function listPosts(query: ListBlogPostsQuery) {
//   const filter: Record<string, unknown> = { isDeleted: false };
//   if (query.search) filter.title = { $regex: escapeRegex(query.search), $options: "i" };
//   if (query.status) filter.status = query.status;
//   if (query.category) filter.category = query.category;
//   if (query.author) filter.author = query.author;
//   if (query.tag) filter.tags = query.tag;

//   const sort = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, title: { title: 1 } } as const;
//   const { skip, limit } = getPagination(query);

//   const [items, total] = await Promise.all([
//     BlogPost.find(filter)
//       .select("-content")
//       .sort(sort[query.sort])
//       .skip(skip)
//       .limit(limit)
//       .populate("author", "name photo")
//       .populate("category", "name slug")
//       .populate("tags", "name slug")
//       .lean(),
//     BlogPost.countDocuments(filter),
//   ]);

//   return { items, meta: buildMeta(query, total) };
// }

// export async function getPost(id: string) {
//   const post = await BlogPost.findOne({ _id: id, isDeleted: false })
//     .populate("author", "name photo bio")
//     .populate("category", "name slug")
//     .populate("tags", "name slug")
//     .lean();
//   if (!post) throw new NotFoundError("Post not found");
//   return post;
// }

// export async function createPost(req: Request, input: CreateBlogPostInput) {
//   const actor = actorOf(req);
//   const tags = [...new Set(input.tags)];
//   await assertReferences({ author: input.author, category: input.category, tags });

//   const slug = toSlug(input.slug ?? input.title);
//   await assertSlugFree(slug);

//   const now = new Date();
//   if (input.status === "published" && input.publishedAt && input.publishedAt > now) {
//     throw new ValidationError("Validation failed", [
//       { field: "publishedAt", message: "A published post cannot have a future date. Use scheduled instead" },
//     ]);
//   }

//   try {
//     const post = await BlogPost.create({
//       title: input.title,
//       slug,
//       excerpt: input.excerpt,
//       content: input.content,
//       coverImage: input.coverImage,
//       author: input.author ? new Types.ObjectId(input.author) : undefined,
//       category: input.category ? new Types.ObjectId(input.category) : undefined,
//       tags: tags.map((id) => new Types.ObjectId(id)),
//       metaTitle: input.metaTitle,
//       metaDescription: input.metaDescription,
//       ogImage: input.ogImage,
//       status: input.status,
//       publishedAt: input.status === "published" ? (input.publishedAt ?? now) : input.publishedAt,
//       readingTime: calculateReadingTime(input.content),
//       createdBy: new Types.ObjectId(actor.id),
//       updatedBy: new Types.ObjectId(actor.id),
//     });

//     await logAudit({ req, actor, action: "create", module: "blog_posts", entityId: post._id, entityLabel: post.title, after: auditSnapshot(post) });
//     // TODO: when status is published, call the blog revalidate webhook
//     return post.toObject();
//   } catch (err) {
//     if (isDuplicateKey(err)) throw new ConflictError(SLUG_TAKEN);
//     throw err;
//   }
// }

// export async function updatePost(req: Request, id: string, input: UpdateBlogPostInput) {
//   const actor = actorOf(req);
//   const post = await findOrThrow(id);
//   const before = auditSnapshot(post);

//   const tags = input.tags ? [...new Set(input.tags)] : undefined;
//   await assertReferences({ author: input.author, category: input.category, tags });

//   // Final values after this update (null means "remove")
//   const wasStatus = post.status;
//   const nextStatus = input.status ?? wasStatus;
//   const nextAuthor = input.author === undefined ? post.author : input.author;
//   const nextCategory = input.category === undefined ? post.category : input.category;
//   const nextExcerpt = input.excerpt ?? post.excerpt;

//   let publishedAt = input.publishedAt ?? post.publishedAt;
//   if (nextStatus === "published" && wasStatus !== "published") publishedAt = input.publishedAt ?? new Date();
//   if (nextStatus === "draft" && wasStatus === "scheduled" && !input.publishedAt) publishedAt = undefined;

//   const details: ErrorDetail[] = [];
//   if (nextStatus !== "draft") {
//     if (!nextAuthor) details.push({ field: "author", message: "author is required to publish" });
//     if (!nextCategory) details.push({ field: "category", message: "category is required to publish" });
//     if (!nextExcerpt) details.push({ field: "excerpt", message: "excerpt is required to publish" });
//   }
//   if (nextStatus === "scheduled" && (input.status === "scheduled" || input.publishedAt)) {
//     if (!publishedAt || publishedAt <= new Date()) {
//       details.push({ field: "publishedAt", message: "Scheduled date must be in the future" });
//     }
//   }
//   if (nextStatus === "published" && publishedAt && publishedAt > new Date()) {
//     details.push({ field: "publishedAt", message: "A published post cannot have a future date" });
//   }
//   if (details.length > 0) throw new ValidationError("Validation failed", details);

//   if (input.slug !== undefined) {
//     const newSlug = toSlug(input.slug);
//     if (newSlug !== post.slug) {
//       await assertSlugFree(newSlug, id);
//       // The old slug is kept, so the blog can redirect old URLs
//       post.slugHistory = [...new Set([...post.slugHistory.filter((s) => s !== newSlug), post.slug])];
//       post.slug = newSlug;
//     }
//   }

//   if (input.title !== undefined) post.title = input.title;
//   if (input.excerpt !== undefined) post.excerpt = input.excerpt;
//   if (input.content !== undefined) {
//     post.content = input.content;
//     post.readingTime = calculateReadingTime(input.content);
//   }
//   if (input.coverImage !== undefined) post.coverImage = input.coverImage ?? undefined;
//   if (input.author !== undefined) post.author = input.author ? new Types.ObjectId(input.author) : undefined;
//   if (input.category !== undefined) post.category = input.category ? new Types.ObjectId(input.category) : undefined;
//   if (tags) post.tags = tags.map((tagId) => new Types.ObjectId(tagId));
//   if (input.metaTitle !== undefined) post.metaTitle = input.metaTitle;
//   if (input.metaDescription !== undefined) post.metaDescription = input.metaDescription;
//   if (input.ogImage !== undefined) post.ogImage = input.ogImage ?? undefined;
//   post.status = nextStatus;
//   post.publishedAt = publishedAt;
//   post.updatedBy = new Types.ObjectId(actor.id);

//   try {
//     await post.save();
//   } catch (err) {
//     if (isDuplicateKey(err)) throw new ConflictError(SLUG_TAKEN);
//     throw err;
//   }

//   await logAudit({ req, actor, action: "update", module: "blog_posts", entityId: post._id, entityLabel: post.title, before, after: auditSnapshot(post) });
//   // TODO: if the post is or was published, call the blog revalidate webhook
//   return post.toObject();
// }

// export async function deletePost(req: Request, id: string) {
//   const actor = actorOf(req);
//   const post = await findOrThrow(id);
//   const before = auditSnapshot(post);

//   post.isDeleted = true;
//   post.deletedAt = new Date();
//   post.updatedBy = new Types.ObjectId(actor.id);
//   await post.save();

//   await logAudit({ req, actor, action: "delete", module: "blog_posts", entityId: post._id, entityLabel: post.title, before });
//   // TODO: if the post was published, call the blog revalidate webhook
// }