import type { Types } from "mongoose";
import { NotFoundError } from "../../utils/app-error";
import { escapeRegex } from "../../utils/pagination";
import { BlogAuthor } from "../blog-authors/blog-authors.model";
import { BlogCategory } from "../blog-categories/blog-categories.model";
import { extractText, wordCount } from "../blog-posts/blog-content";
import { BlogPost, type IBlogPost } from "../blog-posts/blog-posts.model";
import { countPostsBy } from "../blog-shared/post-counts";
import { BlogTag } from "../blog-tags/blog-tags.model";
import type { IImageRef } from "../uploads/uploads.model";
import type { PublicListQuery } from "./blog.public.validation";

type PostLike = Omit<IBlogPost, "content"> & { _id: Types.ObjectId; content?: Record<string, unknown> };
type Named = { name: string; slug: string };
type Refs = {
  categories: Map<string, Named>;
  tags: Map<string, Named>;
  authors: Map<string, Named & { role?: string; photo?: IImageRef }>;
};

type PublicImage = { url: string; width?: number; height?: number; alt?: string };

export type PublicCard = {
  title: string;
  slug: string;
  excerpt?: string;
  coverImage?: PublicImage;
  publishedAt?: Date;
  updatedAt: Date;
  readingTimeMinutes: number;
  category: Named | null;
  tags: Named[];
  authors: (Named & { role?: string; photo?: PublicImage })[];
};

export type PublicPost = PublicCard & {
  content: Record<string, unknown>;
  views: number;
  summary?: string;
  wordCount: number;
  seo: { metaTitle?: string; metaDescription?: string; ogImage?: PublicImage };
};

// Only what a visitor may see. A draft or scheduled post never matches.
const published = () => ({
  isDeleted: false as const,
  status: "published" as const,
  publishedAt: { $lte: new Date() },
});

// The public API never exposes publicId, createdBy and other internal fields
const image = (value?: IImageRef): PublicImage | undefined =>
  value ? { url: value.url, width: value.width, height: value.height, alt: value.alt } : undefined;

async function loadRefs(posts: PostLike[]): Promise<Refs> {
  const ids = (values: (Types.ObjectId | undefined)[]) => [
    ...new Set(values.flatMap((value) => (value ? [value.toString()] : []))),
  ];

  const categoryIds = ids(posts.map((post) => post.category));
  const authorIds = ids(posts.flatMap((post) => post.authors ?? []));
  const tagIds = ids(posts.flatMap((post) => post.tags));

  const [categories, tags, authors] = await Promise.all([
    categoryIds.length > 0 ? BlogCategory.find({ _id: { $in: categoryIds } }).select("name slug").lean() : [],
    tagIds.length > 0 ? BlogTag.find({ _id: { $in: tagIds } }).select("name slug").lean() : [],
    authorIds.length > 0 ? BlogAuthor.find({ _id: { $in: authorIds } }).select("name slug photo role").lean() : [],
  ]);

  return {
    categories: new Map(categories.map((row) => [row._id.toString(), { name: row.name, slug: row.slug }])),
    tags: new Map(tags.map((row) => [row._id.toString(), { name: row.name, slug: row.slug }])),
    authors: new Map(
      authors.map((row) => [row._id.toString(), { name: row.name, slug: row.slug, role: row.role, photo: row.photo }])
    ),
  };
}

function toCard(post: PostLike, refs: Refs): PublicCard {
  const category = post.category ? refs.categories.get(post.category.toString()) : undefined;

  return {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImage: image(post.coverImage),
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    readingTimeMinutes: post.readingTimeMinutes,
    category: category ?? null,
    tags: post.tags.flatMap((tag) => {
      const found = refs.tags.get(tag.toString());
      return found ? [found] : [];
    }),
    authors: (post.authors ?? []).flatMap((id) => {
      const found = refs.authors.get(id.toString());
      return found ? [{ name: found.name, slug: found.slug, role: found.role, photo: image(found.photo) }] : [];
    }),
  };
}

export async function listPublicPosts(query: PublicListQuery): Promise<{ items: PublicCard[]; total: number }> {
  const filter: {
    isDeleted: false;
    status: "published";
    publishedAt: { $lte: Date };
    category?: Types.ObjectId;
    tags?: Types.ObjectId;
    authors?: Types.ObjectId;
    $or?: ({ title: RegExp } | { excerpt: RegExp })[];
  } = { ...published() };

  // An unknown category, tag or author slug simply has no posts
  if (query.category) {
    const row = await BlogCategory.findOne({ slug: query.category, isDeleted: false }).select("_id").lean();
    if (!row) return { items: [], total: 0 };
    filter.category = row._id;
  }
  if (query.tag) {
    const row = await BlogTag.findOne({ slug: query.tag, isDeleted: false }).select("_id").lean();
    if (!row) return { items: [], total: 0 };
    filter.tags = row._id;
  }
  if (query.author) {
    const row = await BlogAuthor.findOne({ slug: query.author, isDeleted: false }).select("_id").lean();
    if (!row) return { items: [], total: 0 };
    filter.authors = row._id;
  }
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: pattern }, { excerpt: pattern }];
  }

  const [posts, total] = await Promise.all([
    BlogPost.find(filter)
      .select("-content")
      .sort({ publishedAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean<PostLike[]>(),
    BlogPost.countDocuments(filter),
  ]);

  const refs = await loadRefs(posts);
  return { items: posts.map((post) => toCard(post, refs)), total };
}

export type PublicPostResult =
  | { redirectTo: string }
  | { post: PublicPost; related: PublicCard[] };

export async function getPublicPost(slug: string): Promise<PublicPostResult> {
  const post = await BlogPost.findOne({ ...published(), slug }).lean<PostLike>();

  if (!post) {
    // The slug may be an old one. The blog site then redirects (301) to the new address.
    const moved = await BlogPost.findOne({ ...published(), previousSlugs: slug }).select("slug").lean();
    if (moved) return { redirectTo: moved.slug };
    throw new NotFoundError("Post not found");
  }

  const related: ({ category: Types.ObjectId } | { tags: { $in: Types.ObjectId[] } })[] = [];
  if (post.category) related.push({ category: post.category });
  if (post.tags.length > 0) related.push({ tags: { $in: post.tags } });

  const relatedPosts =
    related.length > 0
      ? await BlogPost.find({ ...published(), _id: { $ne: post._id }, $or: related })
          .select("-content")
          .sort({ publishedAt: -1 })
          .limit(6)
          .lean<PostLike[]>()
      : [];

  const refs = await loadRefs([post, ...relatedPosts]);
  const content = post.content ?? { type: "doc", content: [] };

  return {
    post: {
      ...toCard(post, refs),
      content,
      views: post.views ?? 0,
      summary: post.summary,
      wordCount: wordCount(extractText(content)),
      seo: {
        metaTitle: post.seo?.metaTitle,
        metaDescription: post.seo?.metaDescription,
        ogImage: image(post.seo?.ogImage),
      },
    },
    related: relatedPosts.map((item) => toCard(item, refs)),
  };
}

type PublicTerm = { name: string; slug: string; description?: string; postCount: number };

// Only categories and tags that have at least one visible post
async function listTerms(kind: "category" | "tags"): Promise<PublicTerm[]> {
  const rows =
    kind === "category"
      ? await BlogCategory.find({ isDeleted: false }).sort({ name: 1 }).lean()
      : await BlogTag.find({ isDeleted: false }).sort({ name: 1 }).lean();

  const counts = await countPostsBy(kind, rows.map((row) => row._id), true);

  return rows.flatMap((row) => {
    const postCount = counts.get(row._id.toString()) ?? 0;
    return postCount > 0 ? [{ name: row.name, slug: row.slug, description: row.description, postCount }] : [];
  });
}

export const listPublicCategories = () => listTerms("category");
export const listPublicTags = () => listTerms("tags");

export async function getPublicAuthor(slug: string) {
  const author = await BlogAuthor.findOne({ slug, isDeleted: false }).lean();
  if (!author) throw new NotFoundError("Author not found");

  const counts = await countPostsBy("authors", [author._id], true);
  return {
    name: author.name,
    slug: author.slug,
    role: author.role,
    bio: author.bio,
    photo: image(author.photo),
    postCount: counts.get(author._id.toString()) ?? 0,
  };
}

// For sitemap.xml and the RSS feed of the blog site
export async function listPublicSlugs() {
  const [posts, categories, tags, authors] = await Promise.all([
    BlogPost.find(published()).select("slug updatedAt publishedAt").sort({ publishedAt: -1 }).limit(5000).lean(),
    listPublicCategories(),
    listPublicTags(),
    BlogAuthor.find({ isDeleted: false }).select("slug").lean(),
  ]);

  return {
    posts: posts.map((post) => ({ slug: post.slug, updatedAt: post.updatedAt, publishedAt: post.publishedAt })),
    categories: categories.map((item) => item.slug),
    tags: tags.map((item) => item.slug),
    authors: authors.map((item) => item.slug),
  };
}

// +1 view. updatedAt is not touched (timestamps: false), because a view is not an edit.
export async function recordView(slug: string): Promise<{ views: number }> {
  const post = await BlogPost.findOneAndUpdate(
    { ...published(), slug },
    { $inc: { views: 1 } },
    { returnDocument: "after", timestamps: false }
  )
    .select("views")
    .lean();

  if (!post) throw new NotFoundError("Post not found");
  return { views: post.views ?? 1 };
}