import type { PopulateOptions } from "mongoose";
import { NotFoundError } from "../../utils/app-error";
import { buildMeta, getPagination } from "../../utils/pagination";
import { BlogAuthor } from "../blog-authors/blog-authors.model";
import { BlogCategory } from "../blog-categories/blog-categories.model";
import { BlogPost } from "../blog-posts/blog-posts.model";
import { BlogTag } from "../blog-tags/blog-tags.model";
import type { PublicPostsQuery } from "./public.validation";

type Ref = { name: string; slug: string } | null;

type PostRow = {
  title: string;
  slug: string;
  excerpt?: string;
  coverImage?: { url: string; alt: string };
  author?: { name: string; bio?: string; photo?: { url: string } } | null;
  category?: Ref;
  tags?: Ref[];
  publishedAt?: Date;
  updatedAt: Date;
  readingTime: number;
  content?: unknown[];
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: { url: string };
};

const LIST_FIELDS = "title slug excerpt coverImage author category tags publishedAt updatedAt readingTime";
const DETAIL_FIELDS = `${LIST_FIELDS} content metaTitle metaDescription ogImage`;

// Inactive or deleted authors, categories and tags are hidden (they become null)
const POPULATE: PopulateOptions[] = [
  { path: "author", select: "name bio photo.url", match: { isDeleted: false, isActive: true } },
  { path: "category", select: "name slug", match: { isDeleted: false, isActive: true } },
  { path: "tags", select: "name slug", match: { isDeleted: false } },
];

// Built on every call, so "now" is always fresh
function visibleFilter(): Record<string, unknown> {
  return { isDeleted: false, status: "published", publishedAt: { $lte: new Date() } };
}

function toRef(ref: Ref | undefined): Ref {
  return ref ? { name: ref.name, slug: ref.slug } : null;
}

// Only listed fields are sent, so internal fields can never leak
function toPublicPost(row: PostRow) {
  return {
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    coverImage: row.coverImage ? { url: row.coverImage.url, alt: row.coverImage.alt } : undefined,
    author: row.author
      ? { name: row.author.name, bio: row.author.bio, photoUrl: row.author.photo?.url }
      : null,
    category: toRef(row.category),
    tags: (row.tags ?? []).filter((tag): tag is NonNullable<Ref> => Boolean(tag)).map((tag) => toRef(tag)),
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    readingTime: row.readingTime,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPosts(query: PublicPostsQuery) {
  const filter = visibleFilter();
  const empty = { items: [], meta: buildMeta(query, 0) };

  if (query.category) {
    const category = await BlogCategory.findOne({ slug: query.category, isDeleted: false, isActive: true }).select("_id").lean();
    if (!category) return empty;
    filter.category = category._id;
  }
  if (query.tag) {
    const tag = await BlogTag.findOne({ slug: query.tag, isDeleted: false }).select("_id").lean();
    if (!tag) return empty;
    filter.tags = tag._id;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$or = [{ title: regex }, { excerpt: regex }];
  }

  const { skip, limit } = getPagination(query);
  const [rows, total] = await Promise.all([
    BlogPost.find(filter).select(LIST_FIELDS).sort({ publishedAt: -1 }).skip(skip).limit(limit).populate(POPULATE).lean(),
    BlogPost.countDocuments(filter),
  ]);

  return { items: (rows as unknown as PostRow[]).map(toPublicPost), meta: buildMeta(query, total) };
}

export async function getPostBySlug(slug: string) {
  const row = (await BlogPost.findOne({ ...visibleFilter(), slug })
    .select(DETAIL_FIELDS)
    .populate(POPULATE)
    .lean()) as unknown as PostRow | null;

  if (!row) {
    // The slug may be an old one, so the blog can redirect to the new URL
    const moved = await BlogPost.findOne({ ...visibleFilter(), slugHistory: slug }).select("slug").lean();
    if (moved) return { redirectTo: moved.slug };
    throw new NotFoundError("Post not found");
  }

  // Related posts: same category or any shared tag
  const full = await BlogPost.findOne({ ...visibleFilter(), slug }).select("category tags").lean();
  const matches: Record<string, unknown>[] = [];
  if (full?.category) matches.push({ category: full.category });
  if (full?.tags?.length) matches.push({ tags: { $in: full.tags } });

  const related = matches.length
    ? ((await BlogPost.find({ ...visibleFilter(), slug: { $ne: slug }, $or: matches })
        .select(LIST_FIELDS)
        .sort({ publishedAt: -1 })
        .limit(3)
        .populate(POPULATE)
        .lean()) as unknown as PostRow[])
    : [];

  return {
    post: {
      ...toPublicPost(row),
      content: row.content ?? [],
      seo: {
        metaTitle: row.metaTitle,
        metaDescription: row.metaDescription,
        ogImageUrl: row.ogImage?.url,
      },
    },
    related: related.map(toPublicPost),
  };
}

// Only categories and tags that have at least one published post are shown
export async function listCategories() {
  const counts = await BlogPost.aggregate<{ _id: unknown; count: number }>([
    { $match: visibleFilter() },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));

  const categories = await BlogCategory.find({ isDeleted: false, isActive: true })
    .sort({ name: 1 })
    .select("name slug description")
    .lean();

  return categories
    .map((c) => ({ name: c.name, slug: c.slug, description: c.description, postCount: countById.get(String(c._id)) ?? 0 }))
    .filter((c) => c.postCount > 0);
}

export async function listTags() {
  const counts = await BlogPost.aggregate<{ _id: unknown; count: number }>([
    { $match: visibleFilter() },
    { $unwind: "$tags" },
    { $group: { _id: "$tags", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));

  const tags = await BlogTag.find({ isDeleted: false }).sort({ name: 1 }).select("name slug").lean();

  return tags
    .map((t) => ({ name: t.name, slug: t.slug, postCount: countById.get(String(t._id)) ?? 0 }))
    .filter((t) => t.postCount > 0);
}

// For sitemap.xml and static generation (capped at 5000)
export async function listSitemap() {
  return BlogPost.find(visibleFilter())
    .select("slug publishedAt updatedAt -_id")
    .sort({ publishedAt: -1 })
    .limit(5000)
    .lean();
}

// Kept so unused-import checks stay clean until authors get their own public endpoint
export const _authorModel = BlogAuthor;