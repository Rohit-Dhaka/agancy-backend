import { Router } from "express";
import mongoose from "mongoose";
import { publicLimiter } from "../middlewares/rate-limiter";
import { authRoutes } from "../modules/auth/auth.routes";
import { blogAuthorRoutes } from "../modules/blog-authors/blog-authors.routes";
import { blogCategoryRoutes } from "../modules/blog-categories/blog-categories.routes";
import { blogPostRoutes } from "../modules/blog-posts/blog-posts.routes";
import { blogTagRoutes } from "../modules/blog-tags/blog-tags.routes";
import { publicModuleRoutes } from "../modules/public/public.routes";
import { roleRoutes } from "../modules/roles/roles.routes";
import { uploadRoutes } from "../modules/uploads/uploads.routes";
import { userRoutes } from "../modules/users/users.routes";
import { sendSuccess } from "../utils/api-response";
import { announcementBarRoutes } from "../modules/announcement-bar/announcement-bar.routes";
import { logoRoutes } from "../modules/logos/logos.routes";
import { publicAnnouncementRoutes } from "../modules/announcement-bar/announcement-bar.public.routes";

// Private API: /api/v1/*  (login + permission needed, used only by the software)
export const privateRouter = Router();

// Public API: /api/v1/public/*  (no login, read-only, used by website and blog)
export const publicRouter = Router();

publicRouter.use(publicLimiter);
publicRouter.use(publicModuleRoutes);

// Health check (no secrets, no internal details)
privateRouter.get("/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;

  sendSuccess(res, {
    message: dbReady ? "OK" : "Service degraded",
    data: {
      status: dbReady ? "ok" : "degraded",
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    statusCode: dbReady ? 200 : 503,
  });
});

privateRouter.use("/auth", authRoutes);
privateRouter.use("/roles", roleRoutes);
privateRouter.use("/users", userRoutes);

privateRouter.use("/uploads", uploadRoutes);
privateRouter.use("/blog/categories", blogCategoryRoutes);
privateRouter.use("/blog/tags", blogTagRoutes);
privateRouter.use("/blog/authors", blogAuthorRoutes);
privateRouter.use("/blog/posts", blogPostRoutes);

privateRouter.use("/logos", logoRoutes);
privateRouter.use("/announcement-bar", announcementBarRoutes);
publicRouter.use("/announcement", publicAnnouncementRoutes);


// import { Router } from "express";
// import mongoose from "mongoose";
// import { sendSuccess } from "../utils/api-response";
// import { publicLimiter } from "../middlewares/rate-limiter";
// import { authRoutes } from "../modules/auth/auth.routes";
// import { roleRoutes } from "../modules/roles/roles.routes";
// import { userRoutes } from "../modules/users/users.routes";
// import { blogCategoryRoutes } from "../modules/blog-categories/blog-categories.routes";
// import { blogTagRoutes } from "../modules/blog-tags/blog-tags.routes";
// import { uploadRoutes } from "../modules/uploads/uploads.routes";
// import { blogAuthorRoutes } from "../modules/blog-authors/blog-authors.routes";
// import { blogPostRoutes } from "../modules/blog-posts/blog-posts.routes";
// import { publicBlogRoutes } from "../modules/public/public.routes";






// // Private API: /api/v1/*  (login + permission needed, used only by the software)
// export const privateRouter = Router();

// // Public API: /api/v1/public/*  (no login, read-only, used by website and blog)
// export const publicRouter = Router();

// publicRouter.use(publicLimiter);

// // Health check (no secrets, no internal details)
// privateRouter.get("/health", (_req, res) => {
//   const dbReady = mongoose.connection.readyState === 1;

//   sendSuccess(res, {
//     message: dbReady ? "OK" : "Service degraded",
//     data: {
//       status: dbReady ? "ok" : "degraded",
//       uptime: Math.round(process.uptime()),
//       timestamp: new Date().toISOString(),
//     },
//     statusCode: dbReady ? 200 : 503,
//   });
// });



// // Modules will be mounted below as they are built, for example:
// privateRouter.use("/auth", authRoutes);
// privateRouter.use("/roles", roleRoutes);
// privateRouter.use("/users", userRoutes);
// privateRouter.use("/blog-categories", blogCategoryRoutes);
// privateRouter.use("/blog-tags", blogTagRoutes);
// privateRouter.use("/uploads", uploadRoutes);
// privateRouter.use("/blog-authors", blogAuthorRoutes);
// privateRouter.use("/blog-posts", blogPostRoutes);
// publicRouter.use("/blog", publicBlogRoutes);