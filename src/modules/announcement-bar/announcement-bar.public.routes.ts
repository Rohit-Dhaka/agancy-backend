import { Router } from "express";
import * as announcementController from "./announcement-bar.controller";

// Read only, no login. The rate limiter is applied on the public router itself
export const publicAnnouncementRoutes = Router();

publicAnnouncementRoutes.get("/", announcementController.getPublic);