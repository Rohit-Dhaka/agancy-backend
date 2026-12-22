import { createTaxonomyController } from "../blog-shared/taxonomy.controller";
import { createTaxonomyService } from "../blog-shared/taxonomy.service";
import { buildTaxonomyRouter } from "../blog-shared/taxonomy.routes";
import { BlogTag } from "./blog-tags.model";

const service = createTaxonomyService({ model: BlogTag, label: "Tag", postField: "tags" });

export const blogTagRoutes = buildTaxonomyRouter(createTaxonomyController(service, "Tag"));

// import { Router } from "express";
// import { authenticate } from "../../middlewares/auth";
// import { requirePermission } from "../../middlewares/permission";
// import { validate } from "../../middlewares/validate";
// import * as tagController from "./blog-tags.controller";
// import {
//   blogTagIdParamSchema,
//   createBlogTagSchema,
//   listBlogTagsQuerySchema,
//   updateBlogTagSchema,
// } from "./blog-tags.validation";

// export const blogTagRoutes = Router();

// blogTagRoutes.use(authenticate);

// blogTagRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listBlogTagsQuerySchema }), tagController.list);
// blogTagRoutes.get("/:id", requirePermission("blog_posts", "view"), validate({ params: blogTagIdParamSchema }), tagController.getOne);
// blogTagRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createBlogTagSchema }), tagController.create);
// blogTagRoutes.patch("/:id", requirePermission("blog_posts", "edit"), validate({ params: blogTagIdParamSchema, body: updateBlogTagSchema }), tagController.update);
// blogTagRoutes.delete("/:id", requirePermission("blog_posts", "delete"), validate({ params: blogTagIdParamSchema }), tagController.remove);