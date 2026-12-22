import { z } from "zod";
import { SLUG_PATTERN } from "../../utils/slugify";

const slug = z.string().trim().toLowerCase().max(120).regex(SLUG_PATTERN, "Invalid slug");

export const publicSlugParamsSchema = z.object({ slug });

export const publicListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(60).optional(),
  // These are slugs, not ids
  category: slug.optional(),
  tag: slug.optional(),
  author: slug.optional(),
});

export type PublicListQuery = z.infer<typeof publicListQuerySchema>;