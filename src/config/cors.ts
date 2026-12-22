import type { CorsOptions } from "cors";
import { allowedOrigins } from "./env";

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // No origin = server-to-server call (Next.js SSR, health checks, curl). Allowed.
    if (!origin) {
      callback(null, true);
      return;
    }

    callback(null, allowedOrigins.includes(origin));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
};