import { createTaxonomyController } from "../blog-shared/taxonomy.controller";
import { createTaxonomyService } from "../blog-shared/taxonomy.service";
import { buildTaxonomyRouter } from "../blog-shared/taxonomy.routes";
import { BlogCategory } from "./blog-categories.model";

const service = createTaxonomyService({ model: BlogCategory, label: "Category", postField: "category" });

export const blogCategoryRoutes = buildTaxonomyRouter(createTaxonomyController(service, "Category"));

// import { Router } from "express";
// import { authenticate } from "../../middlewares/auth";
// import { requirePermission } from "../../middlewares/permission";
// import { validate } from "../../middlewares/validate";
// import * as categoryController from "./blog-categories.controller";
// import {
//   blogCategoryIdParamSchema,
//   createBlogCategorySchema,
//   listBlogCategoriesQuerySchema,
//   updateBlogCategorySchema,
// } from "./blog-categories.validation";

// export const blogCategoryRoutes = Router();

// blogCategoryRoutes.use(authenticate);

// blogCategoryRoutes.get("/", requirePermission("blog_posts", "view"), validate({ query: listBlogCategoriesQuerySchema }), categoryController.list);
// blogCategoryRoutes.get("/:id", requirePermission("blog_posts", "view"), validate({ params: blogCategoryIdParamSchema }), categoryController.getOne);
// blogCategoryRoutes.post("/", requirePermission("blog_posts", "create"), validate({ body: createBlogCategorySchema }), categoryController.create);
// blogCategoryRoutes.patch("/:id", requirePermission("blog_posts", "edit"), validate({ params: blogCategoryIdParamSchema, body: updateBlogCategorySchema }), categoryController.update);
// blogCategoryRoutes.delete("/:id", requirePermission("blog_posts", "delete"), validate({ params: blogCategoryIdParamSchema }), categoryController.remove);