import { z } from "zod";

// multipart form me sab kuch string aata hai, isliye preprocess
const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());
const date = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : new Date(v as string)),
  z.date().nullable()
);
const color = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i, "Use hex color like #7c3aed");
// sirf /path ya http(s) link, "javascript:" jaise links block
const link = z.string().trim().max(500).regex(/^(https?:\/\/|\/)/, "Link must start with http(s):// or /");
const emptyToUndef = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), s.optional());

export const announcementSchema = z.object({
  text: z.string().trim().min(1).max(200),
  linkText: emptyToUndef(z.string().trim().max(40)),
  linkUrl: emptyToUndef(link),
  openInNewTab: bool.optional(),
  isActive: bool.optional(),
  dismissible: bool.optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  bgColor: emptyToUndef(color),
  textColor: emptyToUndef(color),
});

export const logoSchema = z.object({
  name: z.string().trim().min(1).max(80),
  alt: emptyToUndef(z.string().trim().max(120)),
  isDefault: bool.optional(),
  isActive: bool.optional(),
  repeatYearly: bool.optional(),
  priority: z.coerce.number().int().min(0).max(100).optional(),
  startDate: date.optional(),
  endDate: date.optional(),
});

const url = emptyToUndef(z.string().trim().max(300));
export const siteInfoSchema = z.object({
  siteName: z.string().trim().min(1).max(80),
  tagline: emptyToUndef(z.string().trim().max(200)),
  email: emptyToUndef(z.string().trim().email()),
  phone: emptyToUndef(z.string().trim().max(30)),
  address: emptyToUndef(z.string().trim().max(300)),
  seoTitle: emptyToUndef(z.string().trim().max(70)),
  seoDescription: emptyToUndef(z.string().trim().max(170)),
  social: z
    .object({ facebook: url, instagram: url, linkedin: url, x: url, youtube: url })
    .optional(),
});

export const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  source: z.string().trim().max(40).optional(),
});

export const statusSchema = z.object({ status: z.enum(["subscribed", "unsubscribed"]) });
