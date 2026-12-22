import type { Response } from "express";
import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as siteService from "./site.public.service";

// Short cache: the sites also get a revalidate webhook when something changes
function cacheable(res: Response): void {
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
}

export const logo = asyncHandler(async (_req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await siteService.getPublicLogo() });
});

export const announcement = asyncHandler(async (_req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await siteService.getPublicAnnouncement() });
});