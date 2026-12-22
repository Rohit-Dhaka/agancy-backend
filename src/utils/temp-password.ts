import { randomInt } from "node:crypto";

// No look-alike characters (0/O, 1/l/I) so the password is easy to read out
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "@#$%&*!?";

export const TEMP_PASSWORD_TTL_MS = 48 * 60 * 60 * 1000;

function pick(set: string): string {
  return set[randomInt(set.length)];
}

export function generateTempPassword(length = 12): string {
  const all = UPPER + LOWER + DIGITS + SYMBOLS;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(all));

  // Fisher-Yates shuffle with a secure random source
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}