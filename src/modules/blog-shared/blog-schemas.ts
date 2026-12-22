import { z } from "zod";
import { SLUG_PATTERN } from "../../utils/slugify";

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required")
  .max(120, "Slug is too long")
  .regex(SLUG_PATTERN, "Use lowercase letters, numbers and hyphens only");

export const hasChanges = (value: object): boolean => Object.keys(value).length > 0;