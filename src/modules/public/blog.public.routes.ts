import { Router } from "express";
import { validate } from "../../middlewares/validate";
import * as blogController from "./blog.public.controller";
import { publicListQuerySchema, publicSlugParamsSchema } from "./blog.public.validation";
import { viewLimiter } from "../../middlewares/rate-limiter";

export const publicBlogRoutes = Router();

publicBlogRoutes.get("/posts", validate({ query: publicListQuerySchema }), blogController.listPosts);
publicBlogRoutes.get("/posts/:slug", validate({ params: publicSlugParamsSchema }), blogController.getPost);
publicBlogRoutes.post("/posts/:slug/view", viewLimiter, validate({ params: publicSlugParamsSchema }), blogController.recordView);
publicBlogRoutes.get("/categories", blogController.listCategories);
publicBlogRoutes.get("/tags", blogController.listTags);
publicBlogRoutes.get("/authors/:slug", validate({ params: publicSlugParamsSchema }), blogController.getAuthor);
publicBlogRoutes.get("/slugs", blogController.listSlugs);




