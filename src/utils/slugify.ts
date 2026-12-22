import { randomBytes } from "node:crypto";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// "Hello, World!" -> "hello-world". Non-latin titles give "" (see uniqueSlug).
export function slugify(input: string, maxLength = 80): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

// Adds -2, -3 ... until the slug is free
export async function uniqueSlug(
  base: string,
  isTaken: (slug: string) => Promise<boolean>,
  fallbackPrefix = "item"
): Promise<string> {
  const root = base || `${fallbackPrefix}-${randomBytes(3).toString("hex")}`;
  let candidate = root;

  for (let n = 2; await isTaken(candidate); n++) {
    if (n > 200) return `${root}-${randomBytes(3).toString("hex")}`;
    candidate = `${root}-${n}`;
  }
  return candidate;
}