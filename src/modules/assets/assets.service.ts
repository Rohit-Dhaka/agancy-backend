import { Logo } from "./logo.model";
import { absUrl } from "../../middlewares/upload";

type LogoDoc = {
  _id: unknown;
  name: string;
  logo: string;
  logoIcon?: string | null;
  alt?: string | null;
  isDefault: boolean;
  repeatYearly: boolean;
  priority: number;
  startDate?: Date | null;
  endDate?: Date | null;
};

function inWindow(l: LogoDoc, now: Date) {
  if (!l.startDate || !l.endDate) return false;
  if (!l.repeatYearly) return l.startDate <= now && now <= l.endDate;

  // har saal repeat: Dec 20 se Jan 5 jaise (saal paar karne wale) window bhi chalte hain
  const span = l.endDate.getFullYear() - l.startDate.getFullYear();
  for (const y of [now.getFullYear() - 1, now.getFullYear()]) {
    const s = new Date(l.startDate);
    s.setFullYear(y);
    const e = new Date(l.endDate);
    e.setFullYear(y + span);
    if (s <= now && now <= e) return true;
  }
  return false;
}

export const shapeLogo = (l: LogoDoc, fallback?: LogoDoc | null) => ({
  id: String(l._id),
  name: l.name,
  alt: l.alt || l.name,
  isDefault: l.isDefault,
  logo: absUrl(l.logo),
  // icon na ho to default ka icon, wo bhi na ho to main logo
  logoIcon: absUrl(l.logoIcon || fallback?.logoIcon || l.logo),
});

export async function getCurrentLogo(now = new Date()) {
  const [def, scheduled] = await Promise.all([
    Logo.findOne({ isDefault: true }).lean<LogoDoc>(),
    Logo.find({ isDefault: false, isActive: true }).lean<LogoDoc[]>(),
  ]);

  const match = scheduled
    .filter((l) => inWindow(l, now))
    .sort((a, b) => b.priority - a.priority || +(b.startDate ?? 0) - +(a.startDate ?? 0))[0];

  const current = match ?? def;
  return current ? shapeLogo(current, def) : null;
}
