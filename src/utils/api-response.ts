import type { Response } from "express";
import type { ErrorDetail } from "./app-error";

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
};

type SuccessOptions<T> = {
  message?: string;
  data?: T;
  meta?: PaginationMeta;
  statusCode?: number;
};

export function sendSuccess<T>(res: Response, options: SuccessOptions<T> = {}): Response {
  const { message = "Success", data = {} as T, meta, statusCode = 200 } = options;

  return res.status(statusCode).json({
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  });
}

export function sendCreated<T>(res: Response, options: Omit<SuccessOptions<T>, "statusCode"> = {}): Response {
  return sendSuccess(res, { message: "Created successfully", ...options, statusCode: 201 });
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: ErrorDetail[] = []
): Response {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, details },
  });
}