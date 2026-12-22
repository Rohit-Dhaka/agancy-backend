import { z } from "zod";
import { hasChanges, objectId, slugSchema } from "./blog-schemas";

export const taxonomyIdParamsSchema = z.object({ id: objectId });

const name = z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long");
const description = z.string().trim().max(300, "Description is too long");

export const createTaxonomySchema = z.object({
  name,
  slug: slugSchema.optional(),
  description: description.optional(),
});

export const updateTaxonomySchema = createTaxonomySchema.partial().refine(hasChanges, { message: "Nothing to update" });

export const listTaxonomyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(60).optional(),
  sort: z.enum(["name", "-name", "createdAt", "-createdAt"]).default("name"),
});

export type CreateTaxonomyInput = z.infer<typeof createTaxonomySchema>;
export type UpdateTaxonomyInput = z.infer<typeof updateTaxonomySchema>;
export type ListTaxonomyQuery = z.infer<typeof listTaxonomyQuerySchema>;