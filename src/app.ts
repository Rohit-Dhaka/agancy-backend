import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { corsOptions } from "./config/cors";
import { isProd } from "./config/env";
import { errorHandler } from "./middlewares/error-handler";
import { notFound } from "./middlewares/not-found";
import { apiLimiter } from "./middlewares/rate-limiter";
import { privateRouter, publicRouter } from "./routes";
import { publicAssetsRoutes } from "./modules/assets/assets.public.routes";
import { adminAssetsRoutes } from "./modules/assets/assets.admin.routes";
import { uploadsDir } from "./middlewares/upload";

export function createApp() {
  const app = express();

  // Behind a reverse proxy (Nginx etc.) in production, so real client IPs are used for rate limits
  if (isProd) app.set("trust proxy", 1);

  // Security headers + the API must never be indexed by Google
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  });

  app.use(cors(corsOptions));

  // Body parsers with size limits (file uploads go to Cloudinary, not through JSON)
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());

  // Public API first, so it has its own limiter and is not counted in the private one
  app.use("/api/v1/public", publicRouter);
  app.use("/api/v1", apiLimiter, privateRouter);
  // uploads: images serve karo, lekin script chalne se roko (SVG ke liye zaroori)
app.use(
  "/uploads",
  (_req, res, next) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"); // frontend alag domain/port par hai
    next();
  },
  express.static(uploadsDir)
);

app.use("/public", publicAssetsRoutes);
app.use("/admin/assets", adminAssetsRoutes);

  // Order matters: 404 first, error handler always last
  app.use(notFound);
  app.use(errorHandler);

  return app;
}