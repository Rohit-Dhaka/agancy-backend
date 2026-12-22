import type { Request, Response } from "express";
import type { ZodTypeAny, z } from "zod";
import { Announcement } from "./announcement.model";
import { Logo } from "./logo.model";
import { SiteInfo } from "./siteInfo.model";
import { Subscriber } from "./subscriber.model";
import { getCurrentLogo, shapeLogo } from "./assets.service";
import {
  announcementSchema, logoSchema, siteInfoSchema, subscribeSchema, statusSchema,
} from "./assets.validation";
import { absUrl, fileUrl, removeFile } from "../../middlewares/upload";

// const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, data });
// const fail = (res: Response, status: number, message: string, errors?: unknown) =>
//   res.status(status).json({ success: false, message, errors });

const ok = (res: Response, data: unknown, status = 200): void => {
  res.status(status).json({ success: true, data });
};
const fail = (res: Response, status: number, message: string, errors?: unknown): void => {
  res.status(status).json({ success: false, message, errors });
};

function parse<S extends ZodTypeAny>(schema: S, input: unknown, res: Response): z.infer<S> | null {
  const r = schema.safeParse(input);
  if (!r.success) {
    fail(res, 400, "Validation failed", r.error.flatten().fieldErrors);
    return null;
  }
  return r.data;
}

const files = (req: Request) => (req.files ?? {}) as Record<string, Express.Multer.File[]>;

/* ================= ANNOUNCEMENT ================= */

export async function getAnnouncementAdmin(_req: Request, res: Response) {
  ok(res, await Announcement.findOne().lean());
}

export async function saveAnnouncement(req: Request, res: Response) {
  const data = parse(announcementSchema, req.body, res);
  if (!data) return;
  if (data.startDate && data.endDate && data.endDate <= data.startDate)
    return fail(res, 400, "End date must be after start date");

  const doc = await Announcement.findOneAndUpdate({}, data, {
    upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true,
  });
  ok(res, doc);
}

export async function getAnnouncementPublic(_req: Request, res: Response) {
  const now = new Date();
  const doc = await Announcement.findOne({
    isActive: true,
    $and: [
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
    ],
  }).lean();
  ok(res, doc && {
    text: doc.text, linkText: doc.linkText, linkUrl: doc.linkUrl, openInNewTab: doc.openInNewTab,
    dismissible: doc.dismissible, bgColor: doc.bgColor, textColor: doc.textColor,
    updatedAt: (doc as any).updatedAt, // frontend dismiss ko naye message par reset karne ke liye
  });
}

/* ================= LOGOS ================= */

export async function listLogos(_req: Request, res: Response) {
  const items = await Logo.find().sort({ isDefault: -1, startDate: 1 }).lean();
  ok(res, items.map((l: any) => ({ ...l, logo: absUrl(l.logo), logoIcon: absUrl(l.logoIcon) })));
}

export async function previewLogo(req: Request, res: Response) {
  // admin preview: ?date=2026-10-25 de kar kisi bhi din ka logo dekh sakte ho
  const d = req.query.date ? new Date(String(req.query.date)) : new Date();
  if (Number.isNaN(+d)) return fail(res, 400, "Invalid date");
  ok(res, await getCurrentLogo(d));
}

function checkDates(d: { isDefault?: boolean; startDate?: Date | null; endDate?: Date | null }, res: Response) {
  if (d.isDefault) return true;
  if (!d.startDate || !d.endDate) return fail(res, 400, "Scheduled logo needs start and end date"), false;
  if (d.endDate <= d.startDate) return fail(res, 400, "End date must be after start date"), false;
  return true;
}

export async function createLogo(req: Request, res: Response) {
  const f = files(req);
  const cleanup = () => [...(f.logo ?? []), ...(f.logoIcon ?? [])].forEach((x) => removeFile(fileUrl(x)));

  const data = parse(logoSchema, req.body, res);
  if (!data || !checkDates(data, res)) return cleanup();
  if (!f.logo?.[0]) {
    cleanup();
    return fail(res, 400, "Logo image is required");
  }

  if (data.isDefault) await Logo.updateMany({}, { isDefault: false });
  const doc = await Logo.create({
    ...data,
    ...(data.isDefault ? { startDate: undefined, endDate: undefined, repeatYearly: false } : {}),
    startDate: data.isDefault ? undefined : data.startDate,
    endDate: data.isDefault ? undefined : data.endDate,
    logo: fileUrl(f.logo[0]),
    logoIcon: fileUrl(f.logoIcon?.[0]),
  });
  ok(res, doc, 201);
}

export async function updateLogo(req: Request, res: Response) {
  const f = files(req);
  const cleanup = () => [...(f.logo ?? []), ...(f.logoIcon ?? [])].forEach((x) => removeFile(fileUrl(x)));

  const doc = await Logo.findById(req.params.id);
  if (!doc) return cleanup(), fail(res, 404, "Logo not found");

  const data = parse(logoSchema, req.body, res);
  if (!data) return cleanup();
  if (doc.isDefault && data.isDefault === false)
    return cleanup(), fail(res, 400, "Make another logo default instead");

  const merged = { isDefault: data.isDefault ?? doc.isDefault, startDate: data.startDate ?? doc.startDate, endDate: data.endDate ?? doc.endDate };
  if (!checkDates(merged, res)) return cleanup();

  if (data.isDefault && !doc.isDefault) await Logo.updateMany({ _id: { $ne: doc._id } }, { isDefault: false });

  if (f.logo?.[0]) { removeFile(doc.logo); doc.logo = fileUrl(f.logo[0])!; }
  if (f.logoIcon?.[0]) { removeFile(doc.logoIcon); doc.logoIcon = fileUrl(f.logoIcon[0]); }

  Object.assign(doc, {
    name: data.name, alt: data.alt ?? doc.alt, isActive: data.isActive ?? doc.isActive,
    isDefault: merged.isDefault, repeatYearly: data.repeatYearly ?? doc.repeatYearly,
    priority: data.priority ?? doc.priority,
    startDate: merged.isDefault ? undefined : merged.startDate,
    endDate: merged.isDefault ? undefined : merged.endDate,
  });
  await doc.save();
  ok(res, doc);
}

export async function toggleLogo(req: Request, res: Response) {
  const doc = await Logo.findById(req.params.id);
  if (!doc) return fail(res, 404, "Logo not found");
  if (doc.isDefault) return fail(res, 400, "Default logo cannot be disabled");
  doc.isActive = !doc.isActive;
  await doc.save();
  ok(res, doc);
}

export async function deleteLogo(req: Request, res: Response) {
  const doc = await Logo.findById(req.params.id);
  if (!doc) return fail(res, 404, "Logo not found");
  if (doc.isDefault) return fail(res, 400, "Default logo cannot be deleted");
  removeFile(doc.logo);
  removeFile(doc.logoIcon);
  await doc.deleteOne();
  ok(res, { deleted: true });
}

export async function getLogoPublic(_req: Request, res: Response) {
  res.set("Cache-Control", "public, max-age=300"); // 5 min
  ok(res, await getCurrentLogo());
}

/* ================= SITE INFO ================= */

const shapeSite = (s: any) => s && { ...s, favicon: absUrl(s.favicon) };

export async function getSiteInfoAdmin(_req: Request, res: Response) {
  ok(res, shapeSite(await SiteInfo.findOne().lean()));
}

export async function saveSiteInfo(req: Request, res: Response) {
  const f = files(req);
  const newFav = f.favicon?.[0];

  // multipart me social ya to JSON string aata hai ya social[instagram] style
  const body = { ...req.body };
  if (typeof body.social === "string") {
    try { body.social = JSON.parse(body.social); } catch { body.social = undefined; }
  }

  const data = parse(siteInfoSchema, body, res);
  if (!data) return removeFile(fileUrl(newFav));

  const existing = await SiteInfo.findOne();
  const doc = await SiteInfo.findOneAndUpdate(
    {},
    { ...data, ...(newFav ? { favicon: fileUrl(newFav) } : {}) },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  );
  if (newFav) removeFile(existing?.favicon);
  ok(res, shapeSite(doc.toObject()));
}

export async function getSiteInfoPublic(_req: Request, res: Response) {
  res.set("Cache-Control", "public, max-age=300");
  ok(res, shapeSite(await SiteInfo.findOne().select("-createdAt -updatedAt -__v").lean()));
}

/* ================= NEWSLETTER ================= */

export async function subscribe(req: Request, res: Response) {
  const data = parse(subscribeSchema, req.body, res);
  if (!data) return;

  await Subscriber.findOneAndUpdate(
    { email: data.email },
    {
      $set: { status: "subscribed" },
      $unset: { unsubscribedAt: "" },
      $setOnInsert: { source: data.source ?? "website", subscribedAt: new Date() },
    },
    { upsert: true }
  );
  // naya ho ya purana, same reply (email enumeration se bachne ke liye)
  ok(res, { subscribed: true }, 201);
}

export async function unsubscribe(req: Request, res: Response) {
  const data = parse(subscribeSchema.pick({ email: true }), req.body, res);
  if (!data) return;
  await Subscriber.updateOne({ email: data.email }, { status: "unsubscribed", unsubscribedAt: new Date() });
  ok(res, { unsubscribed: true });
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listSubscribers(req: Request, res: Response) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter: Record<string, unknown> = {};
  if (req.query.status === "subscribed" || req.query.status === "unsubscribed") filter.status = req.query.status;
  if (req.query.search) filter.email = { $regex: escapeRegex(String(req.query.search)), $options: "i" };

  const [items, total, active] = await Promise.all([
    Subscriber.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Subscriber.countDocuments(filter),
    Subscriber.countDocuments({ status: "subscribed" }),
  ]);
  ok(res, { items, total, activeCount: active, page, pages: Math.ceil(total / limit) });
}

export async function setSubscriberStatus(req: Request, res: Response) {
  const data = parse(statusSchema, req.body, res);
  if (!data) return;
  const doc = await Subscriber.findByIdAndUpdate(
    req.params.id,
    { status: data.status, unsubscribedAt: data.status === "unsubscribed" ? new Date() : undefined },
    { new: true }
  );
  if (!doc) return fail(res, 404, "Subscriber not found");
  ok(res, doc);
}

export async function deleteSubscriber(req: Request, res: Response) {
  const doc = await Subscriber.findByIdAndDelete(req.params.id);
  if (!doc) return fail(res, 404, "Subscriber not found");
  ok(res, { deleted: true });
}

export async function exportSubscribers(_req: Request, res: Response) {
  const rows = await Subscriber.find({ status: "subscribed" }).sort({ createdAt: -1 }).lean();
  // CSV injection se bachne ke liye = + - @ se shuru hone par ' laga dete hain
  const safe = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = ["email,status,source,subscribedAt"]
    .concat(rows.map((r) => [r.email, r.status, r.source, r.subscribedAt?.toISOString()].map(safe).join(",")))
    .join("\n");
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="subscribers.csv"',
  });
  res.send(csv);
}
