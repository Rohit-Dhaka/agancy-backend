import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { JsonWebTokenError, TokenExpiredError } from "jsonwebtoken";
import { ZodError } from "zod";
import { AppError, type ErrorDetail } from "../utils/app-error";
import { sendError } from "../utils/api-response";

type HandledError = {
  statusCode: number;
  code: string;
  message: string;
  details: ErrorDetail[];
};

function hasProp<K extends string>(value: unknown, key: K): value is Record<K, unknown> {
  return typeof value === "object" && value !== null && key in value;
}

// Converts known error types into a safe response. Returns null for unknown errors.
function normalizeError(err: unknown): HandledError | null {
  // Our own expected errors
  if (err instanceof AppError && err.isOperational) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    };
  }

  // Zod validation (when parse() is called directly)
  if (err instanceof ZodError) {
    return {
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: err.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message,
      })),
    };
  }

  // Mongoose schema validation
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: Object.values(err.errors).map((e) => ({
        field: e.path,
        message: e.message,
      })),
    };
  }

  // Invalid ObjectId etc.
  if (err instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      code: "BAD_REQUEST",
      message: `Invalid value for "${err.path}"`,
      details: [],
    };
  }

  // MongoDB duplicate key (unique index)
  if (hasProp(err, "code") && err.code === 11000) {
    const keyValue = hasProp(err, "keyValue") ? err.keyValue : undefined;
    const fields =
      typeof keyValue === "object" && keyValue !== null ? Object.keys(keyValue) : [];
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: fields.length ? `${fields.join(", ")} already exists` : "Resource already exists",
      details: fields.map((field) => ({ field, message: "Must be unique" })),
    };
  }

  // JWT
  if (err instanceof TokenExpiredError) {
    return { statusCode: 401, code: "TOKEN_EXPIRED", message: "Session expired, please login again", details: [] };
  }
  if (err instanceof JsonWebTokenError) {
    return { statusCode: 401, code: "UNAUTHORIZED", message: "Invalid authentication token", details: [] };
  }

  // Body parser errors (bad JSON, payload too large)
  if (hasProp(err, "type") && err.type === "entity.parse.failed") {
    return { statusCode: 400, code: "BAD_REQUEST", message: "Invalid JSON in request body", details: [] };
  }
  if (hasProp(err, "type") && err.type === "entity.too.large") {
    return { statusCode: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large", details: [] };
  }

  return null;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const handled = normalizeError(err);

  if (handled) {
    sendError(res, handled.statusCode, handled.code, handled.message, handled.details);
    return;
  }

  // Unknown error = bug. Log it on the server, hide details from the client.
  console.error("Unhandled error:", err);
  sendError(res, 500, "INTERNAL_ERROR", "Something went wrong. Please try again later.");
};