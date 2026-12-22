import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as authorController from "./blog-authors.controller";
import {
  authorIdParamsSchema,
  createAuthorSchema,
  listAuthorsQuerySchema,
  updateAuthorSchema,
} from "./blog-authors.validation";

export const blogAuthorRoutes = Router();

blogAuthorRoutes.use(authenticate);

const withId = validate({ params: authorIdParamsSchema });

blogAuthorRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listAuthorsQuerySchema }), authorController.list);
blogAuthorRoutes.get("/:id", requirePermission("blog_posts", "view"), withId, authorController.getOne);
blogAuthorRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createAuthorSchema }), authorController.create);
blogAuthorRoutes.patch(
  "/:id",
  requirePermission("blog_posts", "edit"),
  validate({ params: authorIdParamsSchema, body: updateAuthorSchema }),
  authorController.update
);
blogAuthorRoutes.delete("/:id", requirePermission("blog_posts", "delete"), withId, authorController.remove);


// import { Router } from "express";
// import { authenticate } from "../../middlewares/auth";
// import { requirePermission } from "../../middlewares/permission";
// import { validate } from "../../middlewares/validate";
// import * as authorController from "./blog-authors.controller";
// import {
//   blogAuthorIdParamSchema,
//   createBlogAuthorSchema,
//   listBlogAuthorsQuerySchema,
//   updateBlogAuthorSchema,
// } from "./blog-authors.validation";

// export const blogAuthorRoutes = Router();

// blogAuthorRoutes.use(authenticate);

// blogAuthorRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listBlogAuthorsQuerySchema }), authorController.list);
// blogAuthorRoutes.get("/:id", requirePermission("blog_posts", "view"), validate({ params: blogAuthorIdParamSchema }), authorController.getOne);
// blogAuthorRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createBlogAuthorSchema }), authorController.create);
// blogAuthorRoutes.patch("/:id", requirePermission("blog_posts", "edit"), validate({ params: blogAuthorIdParamSchema, body: updateBlogAuthorSchema }), authorController.update);
// blogAuthorRoutes.delete("/:id", requirePermission("blog_posts", "delete"), validate({ params: blogAuthorIdParamSchema }), authorController.remove);