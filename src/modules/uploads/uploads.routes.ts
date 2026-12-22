import { Router, type RequestHandler } from "express";
import type { PermissionModule } from "../../config/permission-modules";
import { authenticate } from "../../middlewares/auth";
import { hasPermission } from "../../middlewares/permission";
import { uploadLimiter } from "../../middlewares/rate-limiter";
import { uploadSingleImage } from "../../middlewares/upload";
import { validate } from "../../middlewares/validate";
import { ForbiddenError, UnauthorizedError } from "../../utils/app-error";
import * as uploadController from "./uploads.controller";
import { uploadQuerySchema, type UploadFolder, type UploadQuery } from "./uploads.validation";

export const uploadRoutes = Router();

uploadRoutes.use(authenticate);

// Who may upload into which folder (the check runs before the file is read)
const MODULE_FOR_FOLDER: Record<UploadFolder, PermissionModule> = {
  blog: "blog_posts",
  authors: "blog_posts",
    logos: "logos",

};

const canUpload: RequestHandler = (req, _res, next) => {
  if (!req.user) throw new UnauthorizedError();

  const { folder } = req.query as unknown as UploadQuery;
  const module = MODULE_FOR_FOLDER[folder];

  if (!hasPermission(req.user, module, "create") && !hasPermission(req.user, module, "edit")) {
    throw new ForbiddenError("You do not have permission to upload images here");
  }
  next();
};

console.log({
  uploadLimiter: typeof uploadLimiter,
  uploadSingleImage: typeof uploadSingleImage,
  uploadImage: typeof uploadController.uploadImage,
  controllerKeys: Object.keys(uploadController),
});

uploadRoutes.post(
  "/image",
  uploadLimiter,
  validate({ query: uploadQuerySchema }),
  canUpload,
  uploadSingleImage,
  uploadController.uploadImage
);