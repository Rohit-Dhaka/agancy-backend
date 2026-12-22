import type { Request } from "express";
import { Types } from "mongoose";
import { ValidationError, type ErrorDetail } from "../../utils/app-error";
import { logAudit } from "../audit-logs/audit-logs.service";
import { revalidateSites } from "../revalidate/revalidate.service";
import { AnnouncementBar } from "./announcement-bar.model";
import type { SaveAnnouncementInput } from "./announcement-bar.validation";

export type AnnouncementDto = {
  text: string;
  linkUrl?: string;
  linkLabel?: string;
  backgroundColor: string;
  textColor: string;
  isActive: boolean;
  dismissible: boolean;
  version: number;
  updatedAt?: Date;
};

// Shown in the software before anything is saved
const DEFAULTS: AnnouncementDto = {
  text: "",
  backgroundColor: "#7c3aed",
  textColor: "#ffffff",
  isActive: false,
  dismissible: true,
  version: 0,
};

const MIN_CONTRAST = 4.5;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG contrast ratio, from 1 (same color) to 21 (black on white)
function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const toDto = (bar: {
  text: string;
  linkUrl?: string;
  linkLabel?: string;
  backgroundColor: string;
  textColor: string;
  isActive: boolean;
  dismissible: boolean;
  version: number;
  updatedAt: Date;
}): AnnouncementDto => ({
  text: bar.text,
  linkUrl: bar.linkUrl,
  linkLabel: bar.linkLabel,
  backgroundColor: bar.backgroundColor,
  textColor: bar.textColor,
  isActive: bar.isActive,
  dismissible: bar.dismissible,
  version: bar.version,
  updatedAt: bar.updatedAt,
});

function assertValid(input: SaveAnnouncementInput): void {
  const details: ErrorDetail[] = [];

  if (input.isActive && input.text === "") {
    details.push({ field: "text", message: "Write the message before turning the bar on" });
  }

  const hasUrl = Boolean(input.linkUrl);
  const hasLabel = Boolean(input.linkLabel);
  if (hasUrl && !hasLabel) details.push({ field: "linkLabel", message: "Add the button text for the link" });
  if (hasLabel && !hasUrl) details.push({ field: "linkUrl", message: "Add the link for the button" });

  const ratio = contrastRatio(input.backgroundColor, input.textColor);
  if (ratio < MIN_CONTRAST) {
    details.push({
      field: "textColor",
      message: `These colors are hard to read together (contrast ${ratio.toFixed(1)}:1). It must be at least ${MIN_CONTRAST}:1.`,
    });
  }

  if (details.length > 0) throw new ValidationError("The announcement bar cannot be saved yet", details);
}

export async function getAnnouncement(): Promise<AnnouncementDto> {
  const bar = await AnnouncementBar.findOne({ key: "main" }).lean();
  return bar ? toDto(bar) : { ...DEFAULTS };
}

export async function saveAnnouncement(req: Request, actor: Express.AuthUser, input: SaveAnnouncementInput): Promise<AnnouncementDto> {
  assertValid(input);

  const next = {
    text: input.text,
    linkUrl: input.linkUrl || "",
    linkLabel: input.linkLabel || "",
    backgroundColor: input.backgroundColor,
    textColor: input.textColor,
    isActive: input.isActive,
    dismissible: input.dismissible,
  };

  const existing = await AnnouncementBar.findOne({ key: "main" });
  const before = existing
    ? {
        text: existing.text,
        linkUrl: existing.linkUrl ?? "",
        linkLabel: existing.linkLabel ?? "",
        backgroundColor: existing.backgroundColor,
        textColor: existing.textColor,
        isActive: existing.isActive,
        dismissible: existing.dismissible,
      }
    : undefined;

  // Nothing changed: nothing is saved, so visitors who closed the bar do not see it again for no reason
  if (existing && before && JSON.stringify(before) === JSON.stringify(next)) return toDto(existing);

  const bar = existing ?? new AnnouncementBar({ key: "main", createdBy: new Types.ObjectId(actor.id) });
  bar.text = next.text;
  bar.linkUrl = next.linkUrl || undefined;
  bar.linkLabel = next.linkLabel || undefined;
  bar.backgroundColor = next.backgroundColor;
  bar.textColor = next.textColor;
  bar.isActive = next.isActive;
  bar.dismissible = next.dismissible;
  bar.version = (bar.version ?? 0) + 1;
  bar.updatedBy = new Types.ObjectId(actor.id);
  await bar.save();

  await logAudit({
    req,
    actor,
    action: existing ? "update" : "create",
    module: "announcement_bar",
    entityId: bar.id,
    entityLabel: "Announcement bar",
    before,
    after: next,
  });
  revalidateSites();

  return toDto(bar);
}