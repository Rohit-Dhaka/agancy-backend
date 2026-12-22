// import multer from "multer";
import type { RequestHandler } from "express";
import multer, { MulterError } from "multer";
import { BadRequestError } from "../utils/app-error";
import path from "path";
import fs from "fs";
import crypto from "crypto";

export const uploadsDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

// original file name kabhi use nahi karte, sirf mimetype se extension
const allowed: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

export const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (_req, file, cb) => cb(null, crypto.randomUUID() + allowed[file.mimetype]),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 3 }, // 2 MB
  fileFilter: (_req, file, cb) => {
    if (allowed[file.mimetype]) return cb(null, true);
    cb(new Error("Only PNG, JPG, WebP, SVG or ICO images are allowed"));
  },
});
// export const uploadSingleImage = upload.single("file");
// Cloudinary uploads: the file stays in memory and nothing is written to disk
const CLOUD_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const CLOUD_MAX_MB = 5;

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CLOUD_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (CLOUD_IMAGE_TYPES.has(file.mimetype)) cb(null, true);
    else cb(new BadRequestError("Only JPG, PNG, WebP or GIF images are allowed"));
  },
}).single("file");

export const uploadSingleImage: RequestHandler = (req, res, next) => {
  memoryUpload(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE" ? `File is too large (max ${CLOUD_MAX_MB} MB)` : "Invalid upload";
      return next(new BadRequestError(message));
    }
    next(err);
  });
};

export const fileUrl = (f?: Express.Multer.File) => (f ? `/uploads/${f.filename}` : undefined);

export function removeFile(rel?: string | null) {
  if (!rel || !rel.startsWith("/uploads/")) return;
  fs.promises.unlink(path.join(uploadsDir, path.basename(rel))).catch(() => {});
}

export function absUrl(rel?: string | null) {
  if (!rel) return null;
  if (/^https?:\/\//.test(rel)) return rel;
  return (process.env.API_PUBLIC_URL || "").replace(/\/+$/, "") + rel;
}
