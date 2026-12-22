import mongoose, { Document, Schema, Types } from "mongoose";

export type PortfolioStatus = "draft" | "scheduled" | "published" | "archived";
export type MediaKind = "image" | "video";

export interface IMediaAsset {
  url: string;
  publicId?: string;
  kind: MediaKind;
  alt?: string;
  caption?: string;
  durationSec?: number;
  order: number;
}

export interface IContributor {
  name: string;
  role: string;
  avatarUrl?: string;
}

export interface ICaseStudy {
  overview?: string;
  problem?: string;
  solution?: string;
  architecture?: string;
  challenges?: string[];
  outcomes?: string[];
  metrics?: { label: string; value: string }[];
  toolsUsed?: string[];
}

export interface ISeoMeta {
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string[];
  canonicalUrl?: string;
  ogImage?: string;
  noIndex?: boolean;
}

export interface IDailyMetric {
  date: string; // YYYY-MM-DD
  views: number;
  uniqueVisitors: number;
  linkClicks: number;
}

export interface IMonthlyMetric {
  month: string; // YYYY-MM
  views: number;
  uniqueVisitors: number;
  linkClicks: number;
}

export interface IRevisionEntry {
  version: number;
  savedAt: Date;
  savedBy?: string;
  note?: string;
  snapshot: Record<string, unknown>;
}

export interface IPortfolio extends Document {
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  clientName?: string;
  category: string;
  tags: string[];
  technologies: string[];
  projectType: string;
  industry: string;
  projectUrl?: string;
  repoUrl?: string;
  coverImage: IMediaAsset;
  gallery: IMediaAsset[];
  caseStudy: ICaseStudy;
  contributors: IContributor[];
  status: PortfolioStatus;
  publishedAt?: Date;
  scheduledAt?: Date;
  isFeatured: boolean;
  isPinned: boolean;
  displayOrder: number;
  seo: ISeoMeta;
  analytics: {
    totalViews: number;
    uniqueVisitorsCount: number;
    visitorHashes: string[];
    linkClicks: number;
    daily: IDailyMetric[];
    monthly: IMonthlyMetric[];
  };
  revisions: IRevisionEntry[];
  revisionCount: number;
  isDeleted: boolean;
  deletedAt?: Date;
  createdBy?: Types.ObjectId | string;
  updatedBy?: Types.ObjectId | string;
  createdAt: Date;
  updatedAt: Date;
}

const MediaAssetSchema = new Schema<IMediaAsset>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, trim: true },
    kind: { type: String, enum: ["image", "video"], default: "image" },
    alt: { type: String, trim: true, default: "" },
    caption: { type: String, trim: true, default: "" },
    durationSec: { type: Number, min: 0 },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const ContributorSchema = new Schema<IContributor>(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    avatarUrl: { type: String, trim: true },
  },
  { _id: false }
);

const MetricItemSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const DailyMetricSchema = new Schema<IDailyMetric>(
  {
    date: { type: String, required: true },
    views: { type: Number, default: 0 },
    uniqueVisitors: { type: Number, default: 0 },
    linkClicks: { type: Number, default: 0 },
  },
  { _id: false }
);

const MonthlyMetricSchema = new Schema<IMonthlyMetric>(
  {
    month: { type: String, required: true },
    views: { type: Number, default: 0 },
    uniqueVisitors: { type: Number, default: 0 },
    linkClicks: { type: Number, default: 0 },
  },
  { _id: false }
);

const RevisionSchema = new Schema<IRevisionEntry>(
  {
    version: { type: Number, required: true },
    savedAt: { type: Date, default: Date.now },
    savedBy: { type: String },
    note: { type: String, default: "" },
    snapshot: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

const PortfolioSchema = new Schema<IPortfolio>(
  {
    title: { type: String, required: true, trim: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    shortDescription: { type: String, required: true, trim: true, maxlength: 400 },
    fullDescription: { type: String, required: true },
    clientName: { type: String, trim: true },
    category: { type: String, required: true, trim: true, index: true },
    tags: [{ type: String, trim: true, lowercase: true }],
    technologies: [{ type: String, trim: true }],
    projectType: { type: String, required: true, trim: true, index: true },
    industry: { type: String, required: true, trim: true, index: true },
    projectUrl: { type: String, trim: true },
    repoUrl: { type: String, trim: true },
    coverImage: { type: MediaAssetSchema, required: true },
    gallery: { type: [MediaAssetSchema], default: [] },
    caseStudy: {
      overview: { type: String, default: "" },
      problem: { type: String, default: "" },
      solution: { type: String, default: "" },
      architecture: { type: String, default: "" },
      challenges: [{ type: String, trim: true }],
      outcomes: [{ type: String, trim: true }],
      metrics: { type: [MetricItemSchema], default: [] },
      toolsUsed: [{ type: String, trim: true }],
    },
    contributors: { type: [ContributorSchema], default: [] },
    status: {
      type: String,
      enum: ["draft", "scheduled", "published", "archived"],
      default: "draft",
      index: true,
    },
    publishedAt: { type: Date, index: true },
    scheduledAt: { type: Date, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isPinned: { type: Boolean, default: false, index: true },
    displayOrder: { type: Number, default: 0, index: true },
    seo: {
      metaTitle: { type: String, trim: true, maxlength: 120 },
      metaDescription: { type: String, trim: true, maxlength: 320 },
      keywords: [{ type: String, trim: true }],
      canonicalUrl: { type: String, trim: true },
      ogImage: { type: String, trim: true },
      noIndex: { type: Boolean, default: false },
    },
    analytics: {
      totalViews: { type: Number, default: 0, index: true },
      uniqueVisitorsCount: { type: Number, default: 0 },
      visitorHashes: { type: [String], default: [], select: false },
      linkClicks: { type: Number, default: 0 },
      daily: { type: [DailyMetricSchema], default: [] },
      monthly: { type: [MonthlyMetricSchema], default: [] },
    },
    revisions: { type: [RevisionSchema], default: [], select: false },
    revisionCount: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
    createdBy: { type: Schema.Types.Mixed },
    updatedBy: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

PortfolioSchema.index({
  title: "text",
  shortDescription: "text",
  fullDescription: "text",
  clientName: "text",
  category: "text",
  tags: "text",
  technologies: "text",
  "contributors.name": "text",
  "contributors.role": "text",
});

PortfolioSchema.index({
  isDeleted: 1,
  status: 1,
  isPinned: -1,
  displayOrder: 1,
  publishedAt: -1,
});

export const PortfolioModel =
  mongoose.models.Portfolio || mongoose.model<IPortfolio>("Portfolio", PortfolioSchema);