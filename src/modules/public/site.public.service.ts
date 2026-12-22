import { AnnouncementBar } from "../announcement-bar/announcement-bar.model";
import { getActiveLogos, type LogoImage } from "../logos/logos.service";

// The public API never exposes publicId and other internal fields
const toPublicImage = (image: LogoImage | null) =>
  image ? { url: image.url, width: image.width, height: image.height, alt: image.alt } : null;

export async function getPublicLogo() {
  const active = await getActiveLogos();

  return {
    // Name of the running occasion (for example "Diwali 2026"), or null
    occasion: active.occasion ? { name: active.occasion.name } : null,
    light: toPublicImage(active.light),
    dark: toPublicImage(active.dark),
    favicon: toPublicImage(active.iconLight),
  };
}

// null = no bar to show
export async function getPublicAnnouncement() {
  const bar = await AnnouncementBar.findOne({ key: "main", isActive: true }).lean();
  if (!bar || !bar.text) return null;

  return {
    text: bar.text,
    linkUrl: bar.linkUrl,
    linkLabel: bar.linkLabel,
    backgroundColor: bar.backgroundColor,
    textColor: bar.textColor,
    dismissible: bar.dismissible,
    version: bar.version,
  };
}