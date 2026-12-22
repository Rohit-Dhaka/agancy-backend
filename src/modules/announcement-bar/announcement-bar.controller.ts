import { getAuthUser } from "../../middlewares/auth";
import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as announcementService from "./announcement-bar.service";
import type { SaveAnnouncementInput } from "./announcement-bar.validation";

export const get = asyncHandler(async (_req, res) => {
  sendSuccess(res, { data: await announcementService.getAnnouncement() });
});

export const save = asyncHandler(async (req, res) => {
  const data = await announcementService.saveAnnouncement(req, getAuthUser(req), req.body as SaveAnnouncementInput);
  sendSuccess(res, { message: "Announcement bar saved", data });
});


export const getPublic = asyncHandler(async (_req, res) => {
  // Same function the admin "get" uses
  const bar = await announcementService.getAnnouncement();
  const visible = bar && bar.isActive && bar.text;

  // Only the fields the website needs. Bar off means null
  res.set("Cache-Control", "public, max-age=30");
  sendSuccess(res, {
    data: visible
      ? {
          text: bar.text,
          linkUrl: bar.linkUrl ?? null,
          linkLabel: bar.linkLabel ?? null,
          backgroundColor: bar.backgroundColor,
          textColor: bar.textColor,
          dismissible: bar.dismissible,
          version: bar.version,
        }
      : null,
  });
});