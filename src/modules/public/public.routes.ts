import { Router } from "express";
import { publicBlogRoutes } from "./blog.public.routes";
import { publicSiteRoutes } from "./site.public.routes";

export const publicModuleRoutes = Router();

publicModuleRoutes.use("/blog", publicBlogRoutes);
publicModuleRoutes.use("/site", publicSiteRoutes);


// import { Router } from "express";
// import { validate } from "../../middlewares/validate";
// import * as publicController from "./public.controller";
// import { publicPostsQuerySchema, publicSlugParamSchema } from "./public.validation";

// // Read only, no login. The rate limiter is applied on the public router itself
// export const publicBlogRoutes = Router();

// publicBlogRoutes.get("/posts", validate({ query: publicPostsQuerySchema }), publicController.listPosts);
// publicBlogRoutes.get("/posts/:slug", validate({ params: publicSlugParamSchema }), publicController.getPost);
// publicBlogRoutes.get("/categories", publicController.listCategories);
// publicBlogRoutes.get("/tags", publicController.listTags);
// publicBlogRoutes.get("/sitemap", publicController.sitemap);