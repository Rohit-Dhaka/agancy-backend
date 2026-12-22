import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "../../config/cookies";
import { getAuthUser } from "../../middlewares/auth";
import { sendSuccess } from "../../utils/api-response";
import { asyncHandler } from "../../utils/async-handler";
import * as authService from "./auth.service";
import type { LoginInput } from "./auth.validation";

function readRefreshCookie(cookies: unknown): string | undefined {
  if (typeof cookies !== "object" || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export const login = asyncHandler(async (req, res) => {
  // req.body was already validated and cleaned by the validate() middleware
  const input = req.body as LoginInput;
  const result = await authService.login(req, input);

  // Tokens go only in httpOnly cookies, never in the response body
  setAuthCookies(res, result.accessToken, result.refreshToken);
  sendSuccess(res, { message: "Login successful", data: { user: result.profile } });
});

export const refresh = asyncHandler(async (req, res) => {
  try {
    const result = await authService.refresh(req, readRefreshCookie(req.cookies));
    setAuthCookies(res, result.accessToken, result.refreshToken);
    sendSuccess(res, { message: "Session refreshed" });
  } catch (err) {
    // A failed refresh means the session is dead, so stale cookies are removed
    clearAuthCookies(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(req, readRefreshCookie(req.cookies));
  clearAuthCookies(res);
  sendSuccess(res, { message: "Logged out successfully" });
});

export const me = asyncHandler(async (req, res) => {
  const user = getAuthUser(req);
  const profile = await authService.getProfile(user.id);
  sendSuccess(res, { data: { user: profile } });
});