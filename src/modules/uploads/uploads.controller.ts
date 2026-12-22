import { getAuthUser } from "../../middlewares/auth";
import { sendCreated } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as uploadService from "./uploads.service";
import type { UploadQuery } from "./uploads.validation";

export const uploadImage = asyncHandler(async (req, res) => {
  const { folder } = req.query as unknown as UploadQuery;
  const image = await uploadService.uploadImage(getAuthUser(req), req.file, folder);
  sendCreated(res, { message: "Image uploaded", data: image });
});