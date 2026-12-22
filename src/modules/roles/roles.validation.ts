import { z } from "zod";
import { PERMISSION_MODULES } from "../../config/permission-modules";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const roleIdParamsSchema = z.object({ id: objectId });

const modulePermissionSchema = z.object({
  view: z.boolean().default(false),
  create: z.boolean().default(false),
  edit: z.boolean().default(false),
  delete: z.boolean().default(false),
});

// Only known module keys are accepted. Unknown keys fail validation.
const permissionsSchema = z.partialRecord(z.enum(PERMISSION_MODULES), modulePermissionSchema);

const name = z.string().trim().min(2, "Name must be at least 2 characters").max(50, "Name is too long");
// An empty string clears the description
const description = z.string().trim().max(200, "Description is too long");

export const createRoleSchema = z.object({
  name,
  description: description.optional(),
  permissions: permissionsSchema.optional(),
  isActive: z.boolean().optional(),
});

export const updateRoleSchema = z
  .object({
    name: name.optional(),
    description: description.optional(),
    permissions: permissionsSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "Nothing to update" });

export const listRolesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(50).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sort: z.enum(["name", "-name", "createdAt", "-createdAt"]).default("name"),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type ListRolesQuery = z.infer<typeof listRolesQuerySchema>;