import { Router } from "express";
import * as siteController from "./site.public.controller";

export const publicSiteRoutes = Router();

publicSiteRoutes.get("/logo", siteController.logo);
publicSiteRoutes.get("/announcement", siteController.announcement);