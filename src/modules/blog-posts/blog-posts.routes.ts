import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as postController from "./blog-posts.controller";
import { createPostSchema, listPostsQuerySchema, postIdParamsSchema, updatePostSchema } from "./blog-posts.validation";

export const blogPostRoutes = Router();

blogPostRoutes.use(authenticate);

const withId = validate({ params: postIdParamsSchema });

blogPostRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listPostsQuerySchema }), postController.list);
blogPostRoutes.get("/:id", requirePermission("blog_posts", "view"), withId, postController.getOne);
blogPostRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createPostSchema }), postController.create);
blogPostRoutes.patch(
  "/:id",
  requirePermission("blog_posts", "edit"),
  validate({ params: postIdParamsSchema, body: updatePostSchema }),
  postController.update
);
blogPostRoutes.delete("/:id", requirePermission("blog_posts", "delete"), withId, postController.remove);

// import { Router } from "express";
// import { authenticate } from "../../middlewares/auth";
// import { requirePermission } from "../../middlewares/permission";
// import { validate } from "../../middlewares/validate";
// import * as postController from "./blog-posts.controller";
// import {
//   blogPostIdParamSchema,
//   createBlogPostSchema,
//   listBlogPostsQuerySchema,
//   updateBlogPostSchema,
// } from "./blog-posts.validation";

// export const blogPostRoutes = Router();

// blogPostRoutes.use(authenticate);

// blogPostRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listBlogPostsQuerySchema }), postController.list);
// blogPostRoutes.get("/:id", requirePermission("blog_posts", "view"), validate({ params: blogPostIdParamSchema }), postController.getOne);
// blogPostRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createBlogPostSchema }), postController.create);
// blogPostRoutes.patch("/:id", requirePermission("blog_posts", "edit"), validate({ params: blogPostIdParamSchema, body: updateBlogPostSchema }), postController.update);
// blogPostRoutes.delete("/:id", requirePermission("blog_posts", "delete"), validate({ params: blogPostIdParamSchema }), postController.remove);