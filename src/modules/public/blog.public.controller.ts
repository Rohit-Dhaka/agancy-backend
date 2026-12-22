import type { Response } from "express";
import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as blogService from "./blog.public.service";
import type { PublicListQuery } from "./blog.public.validation";

// The blog site and CDNs may keep a copy for a short time. Revalidate webhooks refresh it sooner.
function cacheable(res: Response): void {
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
}

export const listPosts = asyncHandler(async (req, res) => {
  const query = req.query as unknown as PublicListQuery;
  const { items, total } = await blogService.listPublicPosts(query);
  cacheable(res);
  sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
});

export const getPost = asyncHandler(async (req, res) => {
  const result = await blogService.getPublicPost(String(req.params.slug));
  cacheable(res);
  sendSuccess(res, { data: result });
});

export const listCategories = asyncHandler(async (_req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await blogService.listPublicCategories() });
});

export const listTags = asyncHandler(async (_req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await blogService.listPublicTags() });
});

export const getAuthor = asyncHandler(async (req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await blogService.getPublicAuthor(String(req.params.slug)) });
});

export const listSlugs = asyncHandler(async (_req, res) => {
  cacheable(res);
  sendSuccess(res, { data: await blogService.listPublicSlugs() });
});


export const recordView = asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  sendSuccess(res, { data: await blogService.recordView(String(req.params.slug)) });
});