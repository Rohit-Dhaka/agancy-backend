import { z } from "zod";

const slugParam = z
  .string()
  .max(100)
  .regex(/^[a-z0-9-]+$/, "Invalid slug");

export const publicPostsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  search: z.string().trim().max(100).optional(),
  category: slugParam.optional(),
  tag: slugParam.optional(),
});

export const publicSlugParamSchema = z.object({ slug: slugParam });

export type PublicPostsQuery = z.infer<typeof publicPostsQuerySchema>;