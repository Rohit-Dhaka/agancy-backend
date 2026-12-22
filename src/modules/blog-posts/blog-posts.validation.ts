import { z } from "zod";
import { hasChanges, objectId, slugSchema } from "../blog-shared/blog-schemas";
import { imageRefInputSchema } from "../uploads/uploads.validation";
import { POST_STATUSES } from "./blog-posts.model";

export const postIdParamsSchema = z.object({ id: objectId });

// The editor document. Its inside is checked deeper in blog-content.ts.
const contentSchema = z.looseObject({
  type: z.literal("doc"),
  content: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
});

const seoSchema = z.object({
  metaTitle: z.string().trim().max(70, "Meta title is too long (max 70)").optional(),
  metaDescription: z.string().trim().max(160, "Meta description is too long (max 160)").optional(),
  ogImage: imageRefInputSchema.nullable().optional(),
});

export const createPostSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150, "Title is too long"),
  slug: slugSchema.optional(),
  excerpt: z.string().trim().max(300, "Excerpt is too long (max 300)").optional(),
  coverImage: imageRefInputSchema.nullable().optional(),
  content: contentSchema.optional(),
  category: objectId.nullable().optional(),
  tags: z.array(objectId).max(10, "Maximum 10 tags").optional(),  
  authors: z.array(objectId).max(5, "Maximum 5 authors").optional(),
  summary: z.string().trim().max(500, "Summary is too long (max 500)").optional(),
  status: z.enum(POST_STATUSES).optional(),
  // ISO date and time, for example 2026-12-25T10:00:00+05:30
  scheduledFor: z.iso.datetime({ offset: true }).optional(),
  seo: seoSchema.optional(),
});

export const updatePostSchema = createPostSchema.partial().refine(hasChanges, { message: "Nothing to update" });

export const listPostsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(80).optional(),
  status: z.enum(POST_STATUSES).optional(),
  category: objectId.optional(),
  tag: objectId.optional(),
  author: objectId.optional(),
  sort: z
    .enum(["title", "-title", "createdAt", "-createdAt", "updatedAt", "-updatedAt", "publishedAt", "-publishedAt"])
    .default("-updatedAt"),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type ListPostsQuery = z.infer<typeof listPostsQuerySchema>;
