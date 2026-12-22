import { z } from "zod";
import { isCloudinaryUrl } from "../../config/cloudinary";


export const UPLOAD_FOLDERS = ["blog", "authors", "logos"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const uploadQuerySchema = z.object({
  folder: z.enum(UPLOAD_FOLDERS).default("blog"),
});
export type UploadQuery = z.infer<typeof uploadQuerySchema>;

// An image reference sent by the frontend (the data it got back from the upload)
export const imageRefInputSchema = z.object({
  url: z.url("Enter a valid image URL").refine(isCloudinaryUrl, "Image must be uploaded through the app"),
  publicId: z.string().trim().min(1).max(200),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  alt: z.string().trim().max(200, "Alt text is too long").optional(),
});
export type ImageRefInput = z.infer<typeof imageRefInputSchema>;