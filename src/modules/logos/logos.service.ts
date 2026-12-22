import type { Request } from "express";
import { Types } from "mongoose";
import { NotFoundError, ValidationError, type ErrorDetail } from "../../utils/app-error";
import { logAudit } from "../audit-logs/audit-logs.service";
import { revalidateSites } from "../revalidate/revalidate.service";
import type { IImageRef } from "../uploads/uploads.model";
import { assertUploadedImages } from "../uploads/uploads.service";
import type { ImageRefInput } from "../uploads/uploads.validation";
import { LOGO_VARIANTS, LogoSet, type ILogoSet, type LogoSetDocument, type LogoVariant } from "./logos.model";
import type { CreateOccasionInput, UpdateDefaultInput, UpdateOccasionInput } from "./logos.validation";

type SetLike = ILogoSet & { _id: Types.ObjectId };
type ImageInputs = Partial<Record<LogoVariant, ImageRefInput | null | undefined>>;

export type LogoImage = { url: string; publicId: string; width?: number; height?: number; alt?: string };

export type LogoSetDto = {
  id: string;
  kind: ILogoSet["kind"];
  name: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  status: "default" | "upcoming" | "active" | "ended" | "paused";
  light: LogoImage | null;
  dark: LogoImage | null;
  iconLight: LogoImage | null;
  iconDark: LogoImage | null;
  updatedAt: Date;
};

export type ActiveLogos = {
  occasion: { id: string; name: string; startDate: string; endDate: string } | null;
  light: LogoImage | null;
  dark: LogoImage | null;
  iconLight: LogoImage | null;
  iconDark: LogoImage | null;
  // Where each image comes from right now
  source: Record<LogoVariant, "occasion" | "default" | null>;
};

const MAX_OCCASION_DAYS = 366;

// Today's calendar date in India (the dates of occasions are IST dates)
export function todayInIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

const toImage = (value?: IImageRef): LogoImage | null =>
  value
    ? { url: value.url, publicId: value.publicId, width: value.width, height: value.height, alt: value.alt }
    : null;

const toImageRef = (value: ImageRefInput): IImageRef => ({
  url: value.url,
  publicId: value.publicId,
  width: value.width,
  height: value.height,
  alt: value.alt || undefined,
});

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function statusOf(set: SetLike, today: string): LogoSetDto["status"] {
  if (set.kind === "default") return "default";
  if (!set.isActive) return "paused";
  if (today < (set.startDate ?? "")) return "upcoming";
  if (today > (set.endDate ?? "")) return "ended";
  return "active";
}

function toDto(set: SetLike, today: string): LogoSetDto {
  return {
    id: set._id.toString(),
    kind: set.kind,
    name: set.name,
    startDate: set.startDate,
    endDate: set.endDate,
    isActive: set.isActive,
    status: statusOf(set, today),
    light: toImage(set.light),
    dark: toImage(set.dark),
    iconLight: toImage(set.iconLight),
    iconDark: toImage(set.iconDark),
    updatedAt: set.updatedAt,
  };
}

// For the audit log
const snapshot = (set: SetLike) => ({
  name: set.name,
  startDate: set.startDate ?? "",
  endDate: set.endDate ?? "",
  isActive: set.isActive,
  light: set.light?.url ?? "",
  dark: set.dark?.url ?? "",
  iconLight: set.iconLight?.url ?? "",
  iconDark: set.iconDark?.url ?? "",
});

// An occasion that runs today replaces the default. Variants it does not have come from the default set.
export function resolveActive(defaultSet: SetLike | null, occasions: SetLike[], today: string): ActiveLogos {
  const occasion =
    occasions
      .filter((item) => item.isActive && item.startDate && item.endDate && item.startDate <= today && item.endDate >= today)
      .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))[0] ?? null;

  const pick = (variant: LogoVariant) => {
    const fromOccasion = occasion?.[variant];
    if (fromOccasion) return { image: toImage(fromOccasion), source: "occasion" as const };

    const fromDefault = defaultSet?.[variant];
    if (fromDefault) return { image: toImage(fromDefault), source: "default" as const };

    return { image: null, source: null };
  };

  const light = pick("light");
  const dark = pick("dark");
  const iconLight = pick("iconLight");
  const iconDark = pick("iconDark");

  return {
    occasion:
      occasion && occasion.startDate && occasion.endDate
        ? { id: occasion._id.toString(), name: occasion.name, startDate: occasion.startDate, endDate: occasion.endDate }
        : null,
    light: light.image,
    dark: dark.image,
    iconLight: iconLight.image,
    iconDark: iconDark.image,
    source: { light: light.source, dark: dark.source, iconLight: iconLight.source, iconDark: iconDark.source },
  };
}

// The logos that must be shown right now (used by the public API and the schedule job)
export async function getActiveLogos(): Promise<ActiveLogos> {
  const today = todayInIST();

  const [defaultSet, occasions] = await Promise.all([
    LogoSet.findOne({ kind: "default", isDeleted: false }).lean<SetLike>(),
    LogoSet.find({
      kind: "occasion",
      isDeleted: false,
      isActive: true,
      startDate: { $lte: today },
      endDate: { $gte: today },
    }).lean<SetLike[]>(),
  ]);

  return resolveActive(defaultSet, occasions, today);
}

// The default set is created the first time it is needed
async function ensureDefault(): Promise<LogoSetDocument> {
  const filter = { kind: "default" as const, isDeleted: false };

  try {
    const set = await LogoSet.findOneAndUpdate(
      filter,
      { $setOnInsert: { name: "Default logos", isActive: true } },
      { upsert: true, returnDocument: "after" }
    );
    if (set) return set;
  } catch (error) {
    // Two requests created it at the same moment. The other one won, so it is read.
    if (!isDuplicateKey(error)) throw error;
  }

  const existing = await LogoSet.findOne(filter);
  if (!existing) throw new NotFoundError("The default logo set could not be loaded");
  return existing;
}

async function findOccasion(id: string): Promise<LogoSetDocument> {
  const set = await LogoSet.findOne({ _id: id, kind: "occasion", isDeleted: false });
  if (!set) throw new NotFoundError("Occasion not found");
  return set;
}

function assertDates(start: string, end: string): void {
  const details: ErrorDetail[] = [];

  if (end < start) details.push({ field: "endDate", message: "End date must be on or after the start date" });
  else if (daysBetween(start, end) > MAX_OCCASION_DAYS) {
    details.push({ field: "endDate", message: "An occasion can run for at most 1 year" });
  }

  if (details.length > 0) throw new ValidationError("Invalid dates", details);
}

// Two running occasions can never share a day, so there is always one clear winner
async function assertNoOverlap(start: string, end: string, excludeId?: string): Promise<void> {
  const filter: {
    kind: "occasion";
    isDeleted: false;
    isActive: true;
    startDate: { $lte: string };
    endDate: { $gte: string };
    _id?: { $ne: string };
  } = { kind: "occasion", isDeleted: false, isActive: true, startDate: { $lte: end }, endDate: { $gte: start } };
  if (excludeId) filter._id = { $ne: excludeId };

  const clash = await LogoSet.findOne(filter).select("name startDate endDate").lean();
  if (clash) {
    throw new ValidationError("These dates overlap with another occasion", [
      { field: "startDate", message: `Overlaps with "${clash.name}" (${clash.startDate} to ${clash.endDate})` },
    ]);
  }
}

// Checks that every sent image was really uploaded
async function assertImages(images: ImageInputs): Promise<void> {
  await assertUploadedImages(LOGO_VARIANTS.map((variant) => ({ field: variant, image: images[variant] })));
}

function applyImages(set: LogoSetDocument, images: ImageInputs): void {
  for (const variant of LOGO_VARIANTS) {
    const value = images[variant];
    if (value === undefined) continue;
    set[variant] = value === null ? undefined : toImageRef(value);
  }
}

function assertHasImage(has: boolean): void {
  if (!has) {
    throw new ValidationError("This occasion has no logo", [
      { field: "light", message: "Upload at least one logo or icon for this occasion" },
    ]);
  }
}

export async function listLogos() {
  const today = todayInIST();
  const defaultSet = await ensureDefault();
  const occasions = await LogoSet.find({ kind: "occasion", isDeleted: false }).sort({ startDate: -1 }).lean<SetLike[]>();

  return {
    today,
    default: toDto(defaultSet, today),
    occasions: occasions.map((occasion) => toDto(occasion, today)),
    active: resolveActive(defaultSet, occasions, today),
  };
}

export async function updateDefaultLogos(req: Request, actor: Express.AuthUser, input: UpdateDefaultInput): Promise<LogoSetDto> {
  const set = await ensureDefault();
  const before = snapshot(set);

  await assertImages(input);
  applyImages(set, input);
  set.updatedBy = new Types.ObjectId(actor.id);
  await set.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "logos",
    entityId: set.id,
    entityLabel: "Default logos",
    before,
    after: snapshot(set),
  });
  revalidateSites();

  return toDto(set, todayInIST());
}

export async function createOccasion(req: Request, actor: Express.AuthUser, input: CreateOccasionInput): Promise<LogoSetDto> {
  const isActive = input.isActive ?? true;

  assertDates(input.startDate, input.endDate);
  assertHasImage(LOGO_VARIANTS.some((variant) => Boolean(input[variant])));
  if (isActive) await assertNoOverlap(input.startDate, input.endDate);
  await assertImages(input);

  const set = await LogoSet.create({
    kind: "occasion",
    name: input.name,
    startDate: input.startDate,
    endDate: input.endDate,
    isActive,
    light: input.light ? toImageRef(input.light) : undefined,
    dark: input.dark ? toImageRef(input.dark) : undefined,
    iconLight: input.iconLight ? toImageRef(input.iconLight) : undefined,
    iconDark: input.iconDark ? toImageRef(input.iconDark) : undefined,
    createdBy: new Types.ObjectId(actor.id),
    updatedBy: new Types.ObjectId(actor.id),
  });

  await logAudit({
    req,
    actor,
    action: "create",
    module: "logos",
    entityId: set.id,
    entityLabel: `Occasion: ${set.name}`,
    after: snapshot(set),
  });
  revalidateSites();

  return toDto(set, todayInIST());
}

export async function updateOccasion(
  req: Request,
  actor: Express.AuthUser,
  id: string,
  input: UpdateOccasionInput
): Promise<LogoSetDto> {
  const set = await findOccasion(id);
  const before = snapshot(set);

  // The rules are checked on the final state (what is saved + what changes)
  const startDate = input.startDate ?? set.startDate ?? "";
  const endDate = input.endDate ?? set.endDate ?? "";
  const isActive = input.isActive ?? set.isActive;

  assertDates(startDate, endDate);
  if (isActive) await assertNoOverlap(startDate, endDate, id);
  await assertImages(input);

  if (input.name !== undefined) set.name = input.name;
  set.startDate = startDate;
  set.endDate = endDate;
  set.isActive = isActive;
  applyImages(set, input);

  assertHasImage(LOGO_VARIANTS.some((variant) => Boolean(set[variant])));

  set.updatedBy = new Types.ObjectId(actor.id);
  await set.save();

  await logAudit({
    req,
    actor,
    action: "update",
    module: "logos",
    entityId: set.id,
    entityLabel: `Occasion: ${set.name}`,
    before,
    after: snapshot(set),
  });
  revalidateSites();

  return toDto(set, todayInIST());
}

export async function deleteOccasion(req: Request, actor: Express.AuthUser, id: string): Promise<void> {
  const set = await findOccasion(id);
  const before = snapshot(set);

  // Soft delete: it goes to Trash and is removed for good after 30 days
  set.isDeleted = true;
  set.deletedAt = new Date();
  set.updatedBy = new Types.ObjectId(actor.id);
  await set.save();

  await logAudit({
    req,
    actor,
    action: "delete",
    module: "logos",
    entityId: set.id,
    entityLabel: `Occasion: ${set.name}`,
    before,
  });
  revalidateSites();
}