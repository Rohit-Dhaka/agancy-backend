import { z } from "zod";

const mediaAssetSchema = z.object({
  url: z.string().url("Valid media URL is required"),
  publicId: z.string().trim().optional(),
  kind: z.enum(["image", "video"]).default("image"),
  alt: z.string().trim().max(200).optional().default(""),
  caption: z.string().trim().max(300).optional().default(""),
  durationSec: z.number().nonnegative().optional(),
  order: z.number().int().min(0).default(0),
});

const contributorSchema = z.object({
  name: z.string().trim().min(1, "Contributor name is required"),
  role: z.string().trim().min(1, "Contributor role is required"),
  avatarUrl: z.string().url().optional().or(z.literal("")),
});

const caseStudySchema = z
  .object({
    overview: z.string().optional().default(""),
    problem: z.string().optional().default(""),
    solution: z.string().optional().default(""),
    architecture: z.string().optional().default(""),
    challenges: z.array(z.string().trim()).optional().default([]),
    outcomes: z.array(z.string().trim()).optional().default([]),
    metrics: z
      .array(z.object({ label: z.string().trim().min(1), value: z.string().trim().min(1) }))
      .optional()
      .default([]),
    toolsUsed: z.array(z.string().trim()).optional().default([]),
  })
  .optional()
  .default({});

const seoSchema = z
  .object({
    metaTitle: z.string().trim().max(120).optional(),
    metaDescription: z.string().trim().max(320).optional(),
    keywords: z.array(z.string().trim()).optional().default([]),
    canonicalUrl: z.string().url().optional().or(z.literal("")),
    ogImage: z.string().url().optional().or(z.literal("")),
    noIndex: z.boolean().optional().default(false),
  })
  .optional()
  .default({});

export const createPortfolioSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(180).optional(),
  shortDescription: z.string().trim().min(10).max(400),
  fullDescription: z.string().min(10),
  clientName: z.string().trim().max(140).optional(),
  category: z.string().trim().min(1),
  tags: z.array(z.string().trim().toLowerCase()).optional().default([]),
  technologies: z.array(z.string().trim()).optional().default([]),
  projectType: z.string().trim().min(1),
  industry: z.string().trim().min(1),
  projectUrl: z.string().url().optional().or(z.literal("")),
  repoUrl: z.string().url().optional().or(z.literal("")),
  coverImage: mediaAssetSchema,
  gallery: z.array(mediaAssetSchema).optional().default([]),
  caseStudy: caseStudySchema,
  contributors: z.array(contributorSchema).optional().default([]),
  status: z.enum(["draft", "scheduled", "published", "archived"]).optional().default("draft"),
  scheduledAt: z.string().datetime().optional(),
  isFeatured: z.boolean().optional().default(false),
  isPinned: z.boolean().optional().default(false),
  displayOrder: z.number().int().optional().default(0),
  seo: seoSchema,
  revisionNote: z.string().trim().max(200).optional(),
});

export const updatePortfolioSchema = createPortfolioSchema.partial();

export const schedulePortfolioSchema = z.object({
  scheduledAt: z.string().datetime({ message: "scheduledAt must be a valid ISO datetime" }),
});

export const togglePublishSchema = z.object({
  publish: z.boolean(),
});

export const bulkActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  action: z.enum(["delete", "archive", "restore", "publish", "unpublish"]),
});

export const reorderPortfolioSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        displayOrder: z.number().int(),
        isPinned: z.boolean().optional(),
      })
    )
    .min(1),
});

export const restoreRevisionSchema = z.object({
  version: z.number().int().min(1),
});

export const listPortfolioQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  projectType: z.string().trim().optional(),
  industry: z.string().trim().optional(),
  technology: z.string().trim().optional(),
  tag: z.string().trim().optional(),
  status: z.enum(["draft", "scheduled", "published", "archived", "all"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
  pinned: z.enum(["true", "false"]).optional(),
  includeDeleted: z.enum(["true", "false"]).optional(),
  sort: z.enum(["order", "newest", "oldest", "views", "clicks", "title"]).optional().default("order"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});