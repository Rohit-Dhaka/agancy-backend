import { z } from "zod";
import { hasChanges, objectId } from "../blog-shared/blog-schemas";
import { imageRefInputSchema } from "../uploads/uploads.validation";

export const occasionIdParamsSchema = z.object({ id: objectId });

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const date = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine(isRealDate, "Enter a valid date");

// null removes the image
const image = imageRefInputSchema.nullable().optional();

const images = {
  light: image,
  dark: image,
  iconLight: image,
  iconDark: image,
};

export const updateDefaultSchema = z.object(images).refine(hasChanges, { message: "Nothing to update" });

// The checks that compare fields (end after start, no overlap, at least one image) are in the service
const occasionBase = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
  startDate: date,
  endDate: date,
  isActive: z.boolean().optional(),
  ...images,
});

export const createOccasionSchema = occasionBase;
export const updateOccasionSchema = occasionBase.partial().refine(hasChanges, { message: "Nothing to update" });

export type UpdateDefaultInput = z.infer<typeof updateDefaultSchema>;
export type CreateOccasionInput = z.infer<typeof createOccasionSchema>;
export type UpdateOccasionInput = z.infer<typeof updateOccasionSchema>;