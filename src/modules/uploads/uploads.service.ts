import type { UploadApiResponse } from "cloudinary";
import { Types } from "mongoose";
import { cloudinary, isCloudinaryConfigured } from "../../config/cloudinary";
import { AppError, BadRequestError, ValidationError, type ErrorDetail } from "../../utils/app-error";
import { Media } from "./uploads.model";
import type { ImageRefInput, UploadFolder } from "./uploads.validation";

const FOLDER_PATHS: Record<UploadFolder, string> = {
  blog: "agency/blog",
  authors: "agency/authors",
   logos: "agency/logos",
};

export type UploadedImage = {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
};

// The real file type is read from the first bytes. The file name and the type the browser claims are not trusted.
// SVG is not allowed on purpose, because it can carry scripts.
export function detectImageKind(buffer: Buffer): "jpeg" | "png" | "gif" | "webp" | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";

  const head = buffer.subarray(0, 6).toString("ascii");
  if (head === "GIF87a" || head === "GIF89a") return "gif";

  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "webp";
  }
  return null;
}

function uploadBuffer(buffer: Buffer, folder: string): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image", use_filename: false, unique_filename: true, overwrite: false },
      (error, result) => {
        if (error || !result) {
          reject(error instanceof Error ? error : new Error(error?.message ?? "Upload failed"));
          return;
        }
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export async function uploadImage(
  actor: Express.AuthUser,
  file: Express.Multer.File | undefined,
  folder: UploadFolder
): Promise<UploadedImage> {
  if (!isCloudinaryConfigured) {
    throw new AppError(
      503,
      "UPLOADS_NOT_CONFIGURED",
      "Image uploads are not set up yet. Add the Cloudinary keys to the server .env file."
    );
  }
  if (!file) throw new BadRequestError("Choose an image to upload");

  if (!detectImageKind(file.buffer)) {
    throw new ValidationError("Invalid image", [
      { field: "file", message: "Only JPG, PNG, WebP and GIF images are allowed" },
    ]);
  }

  let result: UploadApiResponse;
  try {
    result = await uploadBuffer(file.buffer, FOLDER_PATHS[folder]);
  } catch (err) {
    console.error("Cloudinary upload failed:", err);
    throw new AppError(502, "UPLOAD_FAILED", "Image upload failed. Please try again.");
  }

  await Media.create({
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
    format: result.format,
    folder,
    originalName: file.originalname.slice(0, 200),
    createdBy: new Types.ObjectId(actor.id),
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    width: result.width,
    height: result.height,
    bytes: result.bytes,
    format: result.format,
  };
}

// An image can be attached only if it was uploaded through this app
export async function assertUploadedImages(
  entries: { field: string; image?: ImageRefInput | null }[]
): Promise<void> {
  const details: ErrorDetail[] = [];

  for (const { field, image } of entries) {
    if (!image) continue;
    const found = await Media.exists({ publicId: image.publicId, url: image.url, isDeleted: false });
    if (!found) details.push({ field, message: "This image was not uploaded through the app" });
  }

  if (details.length > 0) throw new ValidationError("Invalid image", details);
}