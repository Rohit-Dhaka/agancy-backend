import { z } from "zod";
import { hasChanges, objectId, slugSchema } from "../blog-shared/blog-schemas";
import { imageRefInputSchema } from "../uploads/uploads.validation";

export const authorIdParamsSchema = z.object({ id: objectId });

export const createAuthorSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
  slug: slugSchema.optional(),
  bio: z.string().trim().max(500, "Bio is too long").optional(),
  role: z.string().trim().max(60, "Role is too long (max 60)").optional(),
  // null removes the photo
  photo: imageRefInputSchema.nullable().optional(),
});

export const updateAuthorSchema = createAuthorSchema.partial().refine(hasChanges, { message: "Nothing to update" });

export const listAuthorsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(80).optional(),
  sort: z.enum(["name", "-name", "createdAt", "-createdAt"]).default("name"),
});

export type CreateAuthorInput = z.infer<typeof createAuthorSchema>;
export type UpdateAuthorInput = z.infer<typeof updateAuthorSchema>;
export type ListAuthorsQuery = z.infer<typeof listAuthorsQuerySchema>;

// import { z } from "zod";

// const nameSchema = z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long");
// const bioSchema = z.string().trim().max(500, "Bio is too long");

// // Only images uploaded to our own Cloudinary folders are accepted
// const photoSchema = z.strictObject({
//   url: z
//     .url("Invalid photo URL")
//     .refine((value) => value.startsWith("https://res.cloudinary.com/"), "Photo must be uploaded through the upload API"),
//   publicId: z.string().trim().min(1).max(200).startsWith("agency/", "Invalid photo id"),
// });

// export const createBlogAuthorSchema = z.strictObject({
//   name: nameSchema,
//   bio: bioSchema.optional(),
//   photo: photoSchema.optional(),
//   isActive: z.boolean().default(true),
// });

// export const updateBlogAuthorSchema = z
//   .strictObject({
//     name: nameSchema.optional(),
//     bio: bioSchema.optional(),
//     // null removes the photo
//     photo: photoSchema.nullable().optional(),
//     isActive: z.boolean().optional(),
//   })
//   .refine((data) => Object.keys(data).length > 0, "Nothing to update");

// export const blogAuthorIdParamSchema = z.object({
//   id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid author id"),
// });

// export const listBlogAuthorsQuerySchema = z.object({
//   page: z.coerce.number().int().min(1).default(1),
//   limit: z.coerce.number().int().min(1).max(100).default(20),
//   search: z.string().trim().max(80).optional(),
// });

// export type CreateBlogAuthorInput = z.infer<typeof createBlogAuthorSchema>;
// export type UpdateBlogAuthorInput = z.infer<typeof updateBlogAuthorSchema>;
// export type ListBlogAuthorsQuery = z.infer<typeof listBlogAuthorsQuerySchema>;