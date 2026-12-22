import type { CookieOptions, Response } from "express";
import { env, isProd } from "./env";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

const UNITS_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

// "15m" -> 900000, "7d" -> 604800000
export function parseDurationMs(value: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid duration "${value}". Use formats like 15m, 12h, 7d`);
  }
  return Number(match[1]) * UNITS_MS[match[2]];
}

export const ACCESS_TTL_MS = parseDurationMs(env.JWT_ACCESS_EXPIRES_IN);
export const REFRESH_TTL_MS = parseDurationMs(env.JWT_REFRESH_EXPIRES_IN);

// Refresh cookie is only sent to the auth endpoints, never to other API routes
const REFRESH_COOKIE_PATH = "/api/v1/auth";

function baseOptions(path: string): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path,
    // The domain is set only in production (e.g. ".abc.com" so app and api share it).
    // On localhost a Domain attribute can make browsers reject the cookie.
    domain: isProd ? env.COOKIE_DOMAIN : undefined,
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseOptions("/"), maxAge: ACCESS_TTL_MS });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseOptions(REFRESH_COOKIE_PATH),
    maxAge: REFRESH_TTL_MS,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, baseOptions("/"));
  res.clearCookie(REFRESH_COOKIE, baseOptions(REFRESH_COOKIE_PATH));
}