import { Request, Response } from "express";
import { cloudinary, isCloudinaryConfigured, isCloudinaryUrl } from "../../config/cloudinary";
import { BadRequestError } from "../../utils/app-error";
import { portfolioService } from "./portfolio.service";
import {
  bulkActionSchema,
  createPortfolioSchema,
  listPortfolioQuerySchema,
  reorderPortfolioSchema,
  restoreRevisionSchema,
  schedulePortfolioSchema,
  togglePublishSchema,
  updatePortfolioSchema,
} from "./portfolio.validation";

export async function uploadMedia(req: Request, res: Response) {
  if (!req.file) {
    throw new BadRequestError("No file provided (use field name 'file')");
  }
  if (!isCloudinaryConfigured) {
    throw new BadRequestError("Cloudinary is not configured on the server");
  }

  const folder = typeof req.body?.folder === "string" && req.body.folder.trim()
    ? `portfolio/${req.body.folder.trim()}`
    : "portfolio/media";

  const uploaded = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        use_filename: false,
        unique_filename: true,
      },
      (error, result) => {
        if (error || !result) {
          return reject(error || new Error("Cloudinary upload failed"));
        }
        resolve({ secure_url: result.secure_url, public_id: result.public_id });
      }
    );
    stream.end(req.file!.buffer);
  });

  if (!isCloudinaryUrl(uploaded.secure_url)) {
    throw new BadRequestError("Uploaded URL is not from the configured Cloudinary account");
  }

  res.status(201).json({
    success: true,
    data: {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      kind: "image",
    },
  });
}

// Public endpoints
export async function getShowcase(req: Request, res: Response) {
  const query = listPortfolioQuerySchema.parse(req.query);
  const data = await portfolioService.getShowcaseData(query);
  res.json({ success: true, data });
}

export async function listPublic(req: Request, res: Response) {
  const query = listPortfolioQuerySchema.parse(req.query);
  const data = await portfolioService.list(query, true);
  res.json({ success: true, data });
}

export async function getBySlug(req: Request, res: Response) {
  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "";
  const userAgent = req.headers["user-agent"] || "";
  const data = await portfolioService.getBySlugOrId(req.params.slug, { ip, userAgent });
  if (!data) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data });
}

export async function trackClick(req: Request, res: Response) {
  const url = await portfolioService.recordLinkClick(req.params.id);
  if (url === null) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: { projectUrl: url } });
}

// Admin / CMS endpoints
export async function listAdmin(req: Request, res: Response) {
  const query = listPortfolioQuerySchema.parse(req.query);
  const data = await portfolioService.list(query, false);
  res.json({ success: true, data });
}

export async function create(req: Request, res: Response) {
  const parsed = createPortfolioSchema.parse(req.body);
  if (!parsed.coverImage?.url) {
    throw new BadRequestError("coverImage is required");
  }
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.create(parsed, actorId);
  res.status(201).json({ success: true, data: doc });
}

export async function update(req: Request, res: Response) {
  const parsed = updatePortfolioSchema.parse(req.body);
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.update(req.params.id, parsed, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: doc });
}

export async function schedule(req: Request, res: Response) {
  const { scheduledAt } = schedulePortfolioSchema.parse(req.body);
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.schedule(req.params.id, scheduledAt, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: doc });
}

export async function togglePublish(req: Request, res: Response) {
  const { publish } = togglePublishSchema.parse(req.body);
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.togglePublish(req.params.id, publish, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: doc });
}

export async function duplicate(req: Request, res: Response) {
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.duplicate(req.params.id, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.status(201).json({ success: true, data: doc });
}

export async function softDelete(req: Request, res: Response) {
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.softDelete(req.params.id, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: doc });
}

export async function restore(req: Request, res: Response) {
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.restore(req.params.id, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data: doc });
}

export async function bulkAction(req: Request, res: Response) {
  const { ids, action } = bulkActionSchema.parse(req.body);
  const actorId = (req as any).user?.id;
  const result = await portfolioService.bulkAction(ids, action, actorId);
  res.json({ success: true, data: result });
}

export async function reorder(req: Request, res: Response) {
  const { items } = reorderPortfolioSchema.parse(req.body);
  const result = await portfolioService.reorder(items);
  res.json({ success: true, data: result });
}

export async function getRevisions(req: Request, res: Response) {
  const data = await portfolioService.getRevisions(req.params.id);
  if (!data) {
    return res.status(404).json({ success: false, message: "Project not found" });
  }
  res.json({ success: true, data });
}

export async function restoreRevision(req: Request, res: Response) {
  const { version } = restoreRevisionSchema.parse(req.body);
  const actorId = (req as any).user?.id;
  const doc = await portfolioService.restoreRevision(req.params.id, version, actorId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Project or revision not found" });
  }
  res.json({ success: true, data: doc });
}

export async function analyticsOverview(_req: Request, res: Response) {
  const data = await portfolioService.getAnalyticsOverview();
  res.json({ success: true, data });
}