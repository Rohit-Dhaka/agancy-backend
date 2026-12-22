import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as roleController from "./roles.controller";
import {
  createRoleSchema,
  listRolesQuerySchema,
  roleIdParamsSchema,
  updateRoleSchema,
} from "./roles.validation";

export const roleRoutes = Router();

roleRoutes.use(authenticate);

roleRoutes.get(
  "/",
  requirePermission("roles", "view"),
  validate({ query: listRolesQuerySchema }),
  roleController.list
);

roleRoutes.get(
  "/:id",
  requirePermission("roles", "view"),
  validate({ params: roleIdParamsSchema }),
  roleController.getOne
);

roleRoutes.post(
  "/",
  requirePermission("roles", "create"),
  validate({ body: createRoleSchema }),
  roleController.create
);

roleRoutes.patch(
  "/:id",
  requirePermission("roles", "edit"),
  validate({ params: roleIdParamsSchema, body: updateRoleSchema }),
  roleController.update
);

roleRoutes.delete(
  "/:id",
  requirePermission("roles", "delete"),
  validate({ params: roleIdParamsSchema }),
  roleController.remove
);