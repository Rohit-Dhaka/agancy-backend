import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as roleService from "./roles.service";
import type { CreateRoleInput, ListRolesQuery, UpdateRoleInput } from "./roles.validation";

export const list = asyncHandler(async (req, res) => {
  // req.query was already validated and cleaned by validate()
  const query = req.query as unknown as ListRolesQuery;
  const { items, total } = await roleService.listRoles(query);

  sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
});

export const getOne = asyncHandler(async (req, res) => {
  const role = await roleService.getRole(String(req.params.id));
  sendSuccess(res, { data: role });
});

export const create = asyncHandler(async (req, res) => {
  const actor = getAuthUser(req);
  const role = await roleService.createRole(req, actor, req.body as CreateRoleInput);
  sendCreated(res, { message: "Role created successfully", data: role });
});

export const update = asyncHandler(async (req, res) => {
  const actor = getAuthUser(req);
  const role = await roleService.updateRole(req, actor, String(req.params.id), req.body as UpdateRoleInput);
  sendSuccess(res, { message: "Role updated successfully", data: role });
});

export const remove = asyncHandler(async (req, res) => {
  const actor = getAuthUser(req);
  await roleService.deleteRole(req, actor, String(req.params.id));
  sendSuccess(res, { message: "Role deleted successfully" });
});