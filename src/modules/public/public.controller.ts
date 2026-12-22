import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as publicService from "./public.service";
import type { PublicPostsQuery } from "./public.validation";

export const listPosts = asyncHandler(async (req, res) => {
  const { items, meta } = await publicService.listPosts(req.query as unknown as PublicPostsQuery);
  sendSuccess(res, { data: items, meta });
});

export const getPost = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await publicService.getPostBySlug(req.params.slug as string) });
});

export const listCategories = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await publicService.listCategories() });
});

export const listTags = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await publicService.listTags() });
});

export const sitemap = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await publicService.listSitemap() });
});