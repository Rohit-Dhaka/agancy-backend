import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as compensationService from "./compensation.service";
import * as userService from "./users.service";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UpsertCompensationInput,
} from "./users.validation";

const idOf = (value: unknown) => String(value);

export const list = asyncHandler(async (req, res) => {
  const query = req.query as unknown as ListUsersQuery;
  const { items, total } = await userService.listUsers(query);
  sendSuccess(res, { data: items, meta: { page: query.page, limit: query.limit, total } });
});

export const getOne = asyncHandler(async (req, res) => {
  sendSuccess(res, { data: await userService.getUser(idOf(req.params.id)) });
});

export const create = asyncHandler(async (req, res) => {
  const result = await userService.createUser(req, getAuthUser(req), req.body as CreateUserInput);
  // Contains the temporary password, so it must never be cached
  res.setHeader("Cache-Control", "no-store");
  sendCreated(res, { message: "User created. Share the temporary password with them.", data: result });
});

export const update = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req, getAuthUser(req), idOf(req.params.id), req.body as UpdateUserInput);
  sendSuccess(res, { message: "User updated successfully", data: user });
});

export const approve = asyncHandler(async (req, res) => {
  const user = await userService.approveUser(req, getAuthUser(req), idOf(req.params.id));
  sendSuccess(res, { message: "User approved", data: user });
});

export const deactivate = asyncHandler(async (req, res) => {
  const user = await userService.deactivateUser(req, getAuthUser(req), idOf(req.params.id));
  sendSuccess(res, { message: "User deactivated", data: user });
});

export const activate = asyncHandler(async (req, res) => {
  const user = await userService.activateUser(req, getAuthUser(req), idOf(req.params.id));
  sendSuccess(res, { message: "User activated", data: user });
});

export const resendInvite = asyncHandler(async (req, res) => {
  const result = await userService.resendInvite(req, getAuthUser(req), idOf(req.params.id));
  res.setHeader("Cache-Control", "no-store");
  sendSuccess(res, { message: "New temporary password created", data: result });
});

export const remove = asyncHandler(async (req, res) => {
  await userService.deleteUser(req, getAuthUser(req), idOf(req.params.id));
  sendSuccess(res, { message: "User deleted successfully" });
});

export const getCompensation = asyncHandler(async (req, res) => {
  const data = await compensationService.getCompensation(req, getAuthUser(req), idOf(req.params.id));
  res.setHeader("Cache-Control", "no-store");
  sendSuccess(res, { data });
});

export const upsertCompensation = asyncHandler(async (req, res) => {
  const data = await compensationService.upsertCompensation(
    req,
    getAuthUser(req),
    idOf(req.params.id),
    req.body as UpsertCompensationInput
  );
  res.setHeader("Cache-Control", "no-store");
  sendSuccess(res, { message: "Salary details saved", data });
});