import { z } from "zod";

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a color like #7c3aed")
  .transform((value) => value.toLowerCase());

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// An empty value removes the link
const linkUrl = z
  .string()
  .trim()
  .max(300, "Link is too long")
  .refine((value) => value === "" || isHttpUrl(value), "Enter a full link starting with https://");

export const saveAnnouncementSchema = z.object({
  // May be empty only while the bar is off (checked in the service)
  text: z.string().trim().max(200, "Message is too long (max 200 characters)"),
  linkUrl: linkUrl.optional(),
  linkLabel: z.string().trim().max(40, "Button text is too long (max 40 characters)").optional(),
  backgroundColor: hexColor,
  textColor: hexColor,
  isActive: z.boolean(),
  dismissible: z.boolean(),
});

export type SaveAnnouncementInput = z.infer<typeof saveAnnouncementSchema>;