import { createHash, randomUUID } from "node:crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";
import { UnauthorizedError } from "./app-error";

export type AccessTokenPayload = {
  sub: string; // user id
  sid: string; // session id
};

export type RefreshTokenPayload = {
  sub: string; // user id
  sid: string; // session id
  jti: string; // unique id of this refresh token (changes on every rotation)
};

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, "jti">): string {
  return jwt.sign({ ...payload, jti: randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

function isTokenPayload(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Throws JsonWebTokenError / TokenExpiredError (handled by the central error handler)
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);

  if (!isTokenPayload(decoded) || typeof decoded.sub !== "string" || typeof decoded.sid !== "string") {
    throw new UnauthorizedError("Invalid authentication token");
  }
  return { sub: decoded.sub, sid: decoded.sid };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);

  if (
    !isTokenPayload(decoded) ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string" ||
    typeof decoded.jti !== "string"
  ) {
    throw new UnauthorizedError("Invalid authentication token");
  }
  return { sub: decoded.sub, sid: decoded.sid, jti: decoded.jti };
}

// Refresh tokens are stored hashed (SHA-256), never in plain text
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}