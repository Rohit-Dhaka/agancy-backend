import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ValidationError, type ErrorDetail } from "../utils/app-error";

type Schemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const details: ErrorDetail[] = [];

    function check(part: "body" | "query" | "params", schema: ZodType | undefined) {
      if (!schema) return undefined;

      const result = schema.safeParse(req[part]);
      if (result.success) return result.data;

      for (const issue of result.error.issues) {
        const path = issue.path.map(String).join(".");
        details.push({
          field: part === "body" ? path : [part, path].filter(Boolean).join("."),
          message: issue.message,
        });
      }
      return undefined;
    }

    const body = check("body", schemas.body);
    const query = check("query", schemas.query);
    const params = check("params", schemas.params);

    if (details.length > 0) {
      next(new ValidationError("Validation failed", details));
      return;
    }

    if (schemas.body) req.body = body;
    if (schemas.params) req.params = params as typeof req.params;
    // In Express 5, req.query is read-only, so it is redefined
    if (schemas.query) {
      Object.defineProperty(req, "query", {
        value: query,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    next();
  };
}