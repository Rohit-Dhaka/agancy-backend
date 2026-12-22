import { Router } from "express";
import { asyncHandler as h } from "../../utils/async-handler";
import * as c from "./assets.controller";
import { subscribeLimiter } from "../../middlewares/rate-limiter";

export const publicAssetsRoutes = Router();

publicAssetsRoutes.get("/announcement", h(c.getAnnouncementPublic));
publicAssetsRoutes.get("/logo", h(c.getLogoPublic));
publicAssetsRoutes.get("/site-info", h(c.getSiteInfoPublic));
publicAssetsRoutes.post("/newsletter/subscribe", subscribeLimiter, h(c.subscribe));
publicAssetsRoutes.post("/newsletter/unsubscribe", subscribeLimiter, h(c.unsubscribe));
