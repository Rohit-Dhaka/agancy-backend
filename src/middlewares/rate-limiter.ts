import { rateLimit } from "express-rate-limit";
import { TooManyRequestsError } from "../utils/app-error";

type LimiterOptions = {
  windowMs: number;
  limit: number;
  message: string;
};

function createLimiter({ windowMs, limit, message }: LimiterOptions) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new TooManyRequestsError(message)),
  });
}

const MINUTE = 60 * 1000;

// Whole private API (per IP)
export const apiLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 1000,
  message: "Too many requests, please try again later",
});

// Login (per IP)
export const loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  message: "Too many login attempts, please try again after 15 minutes",
});

// OTP send / verify
export const otpLimiter = createLimiter({
  windowMs: 10 * MINUTE,
  limit: 5,
  message: "Too many OTP attempts, please try again after 10 minutes",
});

// Forgot password
export const forgotPasswordLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 5,
  message: "Too many reset requests, please try again after an hour",
});

// Public read API (website and blog)
export const publicLimiter = createLimiter({
  windowMs: MINUTE,
  limit: 120,
  message: "Too many requests, please slow down",
});

// Public write endpoints (contact form, newsletter subscribe)
export const publicFormLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 10,
  message: "Too many submissions, please try again later",
});

// Image uploads
export const uploadLimiter = createLimiter({
  windowMs: 10 * MINUTE,
  limit: 40,
  message: "Too many uploads, please try again later",
});

// View counter (public). One person reading many posts stays well below this.
export const viewLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 120,
  message: "Too many requests, please slow down",
});

export const subscribeLimiter = createLimiter({
    windowMs: 60 * MINUTE,
  limit: 120,
  message: "Too many requests, please slow down",
});