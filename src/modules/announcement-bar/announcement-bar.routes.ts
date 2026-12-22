import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as announcementController from "./announcement-bar.controller";
import { saveAnnouncementSchema } from "./announcement-bar.validation";

export const announcementBarRoutes = Router();

announcementBarRoutes.use(authenticate);

announcementBarRoutes.get("/", requirePermission("announcement_bar", "view"), announcementController.get);
announcementBarRoutes.put(
  "/",
  requirePermission("announcement_bar", "edit"),
  validate({ body: saveAnnouncementSchema }),
  announcementController.save
);