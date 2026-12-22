import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import type { TaxonomyController } from "./taxonomy.controller";
import {
  createTaxonomySchema,
  listTaxonomyQuerySchema,
  taxonomyIdParamsSchema,
  updateTaxonomySchema,
} from "./taxonomy.validation";

// Categories, tags and authors are managed with the "blog_posts" permission
export function buildTaxonomyRouter(controller: TaxonomyController): Router {
  const router = Router();
  const withId = validate({ params: taxonomyIdParamsSchema });

  router.use(authenticate);

  router.get("/", requirePermission("blog_posts", "view"), validate({ query: listTaxonomyQuerySchema }), controller.list);
  router.get("/:id", requirePermission("blog_posts", "view"), withId, controller.getOne);
  router.post("/", requirePermission("blog_posts", "create"), validate({ body: createTaxonomySchema }), controller.create);
  router.patch(
    "/:id",
    requirePermission("blog_posts", "edit"),
    validate({ params: taxonomyIdParamsSchema, body: updateTaxonomySchema }),
    controller.update
  );
  router.delete("/:id", requirePermission("blog_posts", "delete"), withId, controller.remove);

  return router;
}