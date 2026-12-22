import { getAuthUser } from "../../middlewares/auth";
import { sendCreated, sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as logoService from "./logos.service";
import type { CreateOccasionInput, UpdateDefaultInput, UpdateOccasionInput } from "./logos.validation";

export const list = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await logoService.listLogos() });
});

export const updateDefault = asyncHandler(async (req, res) => {
  const data = await logoService.updateDefaultLogos(req, getAuthUser(req), req.body as UpdateDefaultInput);
  sendSuccess(res, { message: "Default logos saved", data });
});

export const createOccasion = asyncHandler(async (req, res) => {
  const data = await logoService.createOccasion(req, getAuthUser(req), req.body as CreateOccasionInput);
  sendCreated(res, { message: "Occasion created successfully", data });
});

export const updateOccasion = asyncHandler(async (req, res) => {
  const data = await logoService.updateOccasion(req, getAuthUser(req), String(req.params.id), req.body as UpdateOccasionInput);
  sendSuccess(res, { message: "Occasion updated successfully", data });
});

export const removeOccasion = asyncHandler(async (req, res) => {
  await logoService.deleteOccasion(req, getAuthUser(req), String(req.params.id));
  sendSuccess(res, { message: "Occasion deleted successfully" });
});



export const active = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await logoService.getActiveLogos() });
});