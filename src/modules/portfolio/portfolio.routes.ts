import { Router, Request, Response, NextFunction } from "express";
import { authenticate } from "../../middlewares/auth";
import { requirePermission } from "../../middlewares/permission";
import { uploadSingleImage } from "../../middlewares/upload";
import { validate } from "../../middlewares/validate";
import * as portfolioController from "./portfolio.controller";
import {
  bulkActionSchema,
  createPortfolioSchema,
  listPortfolioQuerySchema,
  portfolioIdParamsSchema,
  portfolioSlugParamsSchema,
  reorderPortfolioSchema,
  restoreRevisionSchema,
  schedulePortfolioSchema,
  togglePublishSchema,
  updatePortfolioSchema,
} from "./portfolio.validation";

export const portfolioRoutes = Router();

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

// Public routes
portfolioRoutes.get(
  "/showcase",
  validate({ query: listPortfolioQuerySchema }),
  asyncHandler(portfolioController.getShowcase)
);
portfolioRoutes.get(
  "/",
  validate({ query: listPortfolioQuerySchema }),
  asyncHandler(portfolioController.listPublic)
);
portfolioRoutes.get(
  "/:slug",
  validate({ params: portfolioSlugParamsSchema }),
  asyncHandler(portfolioController.getBySlug)
);
portfolioRoutes.post(
  "/:id/click",
  validate({ params: portfolioIdParamsSchema }),
  asyncHandler(portfolioController.trackClick)
);

// Protected / CMS routes
portfolioRoutes.use(authenticate);

portfolioRoutes.post(
  "/admin/upload",
  requirePermission("portfolio", "create"),
  uploadSingleImage,
  asyncHandler(portfolioController.uploadMedia)
);

portfolioRoutes.get(
  "/admin/list",
  requirePermission("portfolio", "view"),
  validate({ query: listPortfolioQuerySchema }),
  asyncHandler(portfolioController.listAdmin)
);
portfolioRoutes.get(
  "/admin/analytics",
  requirePermission("portfolio", "view"),
  asyncHandler(portfolioController.analyticsOverview)
);
portfolioRoutes.post(
  "/admin",
  requirePermission("portfolio", "create"),
  validate({ body: createPortfolioSchema }),
  asyncHandler(portfolioController.create)
);
portfolioRoutes.patch(
  "/admin/reorder",
  requirePermission("portfolio", "edit"),
  validate({ body: reorderPortfolioSchema }),
  asyncHandler(portfolioController.reorder)
);
portfolioRoutes.post(
  "/admin/bulk",
  requirePermission("portfolio", "edit"),
  validate({ body: bulkActionSchema }),
  asyncHandler(portfolioController.bulkAction)
);

portfolioRoutes.patch(
  "/admin/:id",
  requirePermission("portfolio", "edit"),
  validate({ params: portfolioIdParamsSchema, body: updatePortfolioSchema }),
  asyncHandler(portfolioController.update)
);
portfolioRoutes.post(
  "/admin/:id/schedule",
  requirePermission("portfolio", "edit"),
  validate({ params: portfolioIdParamsSchema, body: schedulePortfolioSchema }),
  asyncHandler(portfolioController.schedule)
);
portfolioRoutes.post(
  "/admin/:id/publish",
  requirePermission("portfolio", "edit"),
  validate({ params: portfolioIdParamsSchema, body: togglePublishSchema }),
  asyncHandler(portfolioController.togglePublish)
);
portfolioRoutes.post(
  "/admin/:id/duplicate",
  requirePermission("portfolio", "create"),
  validate({ params: portfolioIdParamsSchema }),
  asyncHandler(portfolioController.duplicate)
);
portfolioRoutes.delete(
  "/admin/:id",
  requirePermission("portfolio", "delete"),
  validate({ params: portfolioIdParamsSchema }),
  asyncHandler(portfolioController.softDelete)
);
portfolioRoutes.post(
  "/admin/:id/restore",
  requirePermission("portfolio", "edit"),
  validate({ params: portfolioIdParamsSchema }),
  asyncHandler(portfolioController.restore)
);

portfolioRoutes.get(
  "/admin/:id/revisions",
  requirePermission("portfolio", "view"),
  validate({ params: portfolioIdParamsSchema }),
  asyncHandler(portfolioController.getRevisions)
);
portfolioRoutes.post(
  "/admin/:id/revisions/restore",
  requirePermission("portfolio", "edit"),
  validate({ params: portfolioIdParamsSchema, body: restoreRevisionSchema }),
  asyncHandler(portfolioController.restoreRevision)
);