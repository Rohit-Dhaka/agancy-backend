import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { validate } from "../../middlewares/validate";
import * as userController from "./users.controller";
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  upsertCompensationSchema,
  userIdParamsSchema,
} from "./users.validation";

export const userRoutes = Router();

userRoutes.use(authenticate);

const withId = validate({ params: userIdParamsSchema });

userRoutes.get("/", requirePermission("users", "view"), validate({ query: listUsersQuerySchema }), userController.list);
userRoutes.post("/", requirePermission("users", "create"), validate({ body: createUserSchema }), userController.create);

userRoutes.get("/:id", requirePermission("users", "view"), withId, userController.getOne);
userRoutes.patch(
  "/:id",
  requirePermission("users", "edit"),
  validate({ params: userIdParamsSchema, body: updateUserSchema }),
  userController.update
);
userRoutes.delete("/:id", requirePermission("users", "delete"), withId, userController.remove);

userRoutes.post("/:id/approve", requirePermission("users", "edit"), withId, userController.approve);
userRoutes.post("/:id/deactivate", requirePermission("users", "edit"), withId, userController.deactivate);
userRoutes.post("/:id/activate", requirePermission("users", "edit"), withId, userController.activate);
userRoutes.post("/:id/resend-invite", requirePermission("users", "edit"), withId, userController.resendInvite);

// Salary and bank details need the payroll permission, not just users
userRoutes.get("/:id/compensation", requirePermission("payroll", "view"), withId, userController.getCompensation);
userRoutes.put(
  "/:id/compensation",
  requirePermission("payroll", "edit"),
  validate({ params: userIdParamsSchema, body: upsertCompensationSchema }),
  userController.upsertCompensation
);