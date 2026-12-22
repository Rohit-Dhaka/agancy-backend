import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as logoController from "./logos.controller";
import {
  createOccasionSchema,
  occasionIdParamsSchema,
  updateDefaultSchema,
  updateOccasionSchema,
} from "./logos.validation";

export const logoRoutes = Router();

logoRoutes.get("/active", logoController.active);
logoRoutes.use(authenticate);



logoRoutes.get("/", requirePermission("logos", "view"), logoController.list);

logoRoutes.put("/default", requirePermission("logos", "edit"), validate({ body: updateDefaultSchema }), logoController.updateDefault);

logoRoutes.post("/occasions", requirePermission("logos", "create"), validate({ body: createOccasionSchema }), logoController.createOccasion);
logoRoutes.patch(
  "/occasions/:id",
  requirePermission("logos", "edit"),
  validate({ params: occasionIdParamsSchema, body: updateOccasionSchema }),
  logoController.updateOccasion
);
logoRoutes.delete(
  "/occasions/:id",
  requirePermission("logos", "delete"),
  validate({ params: occasionIdParamsSchema }),
  logoController.removeOccasion
);