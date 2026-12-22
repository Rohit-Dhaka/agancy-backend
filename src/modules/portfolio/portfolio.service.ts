import crypto from "crypto";
import { FilterQuery, Types } from "mongoose";
import { IPortfolio, PortfolioModel, PortfolioStatus } from "./portfolio.model";

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}

function getDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

function getMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7); // YYYY-MM
}

function buildSnapshot(doc: IPortfolio): Record<string, unknown> {
  return {
    title: doc.title,
    slug: doc.slug,
    shortDescription: doc.shortDescription,
    fullDescription: doc.fullDescription,
    clientName: doc.clientName,
    category: doc.category,
    tags: doc.tags,
    technologies: doc.technologies,
    projectType: doc.projectType,
    industry: doc.industry,
    projectUrl: doc.projectUrl,
    repoUrl: doc.repoUrl,
    coverImage: doc.coverImage,
    gallery: doc.gallery,
    caseStudy: doc.caseStudy,
    contributors: doc.contributors,
    status: doc.status,
    isFeatured: doc.isFeatured,
    isPinned: doc.isPinned,
    displayOrder: doc.displayOrder,
    seo: doc.seo,
  };
}

export class PortfolioService {
  async ensureUniqueSlug(baseTitle: string, excludeId?: string): Promise<string> {
    const base = toSlug(baseTitle) || "project";
    let candidate = base;
    let counter = 1;

    while (true) {
      const query: FilterQuery<IPortfolio> = { slug: candidate };
      if (excludeId && Types.ObjectId.isValid(excludeId)) {
        query._id = { $ne: new Types.ObjectId(excludeId) };
      }
      const exists = await PortfolioModel.exists(query);
      if (!exists) return candidate;
      counter += 1;
      candidate = `${base}-${counter}`;
    }
  }

  /** Promotes due scheduled projects to published (call from cron/worker or before public reads). */
  async publishDueScheduledProjects(): Promise<number> {
    const now = new Date();
    const res = await PortfolioModel.updateMany(
      {
        isDeleted: false,
        status: "scheduled",
        scheduledAt: { $lte: now },
      },
      {
        $set: {
          status: "published",
          publishedAt: now,
        },
      }
    );
    return res.modifiedCount ?? 0;
  }

  async create(payload: Record<string, any>, actorId?: string): Promise<IPortfolio> {
    const slug = await this.ensureUniqueSlug(payload.slug || payload.title);
    const status: PortfolioStatus = payload.status || "draft";

    const doc = new PortfolioModel({
      ...payload,
      slug,
      publishedAt: status === "published" ? new Date() : undefined,
      scheduledAt: status === "scheduled" && payload.scheduledAt ? new Date(payload.scheduledAt) : undefined,
      createdBy: actorId,
      updatedBy: actorId,
      revisionCount: 1,
      revisions: [
        {
          version: 1,
          savedAt: new Date(),
          savedBy: actorId,
          note: payload.revisionNote || "Initial creation",
          snapshot: {},
        },
      ],
    });

    doc.revisions[0].snapshot = buildSnapshot(doc);
    await doc.save();
    return doc;
  }

  async update(id: string, payload: Record<string, any>, actorId?: string): Promise<IPortfolio | null> {
    const doc = await PortfolioModel.findById(id).select("+revisions");
    if (!doc || doc.isDeleted) return null;

    // Save revision snapshot before mutating
    const nextVersion = (doc.revisionCount || 0) + 1;
    doc.revisions.push({
      version: nextVersion,
      savedAt: new Date(),
      savedBy: actorId,
      note: payload.revisionNote || "Updated project",
      snapshot: buildSnapshot(doc),
    });
    if (doc.revisions.length > 50) {
      doc.revisions = doc.revisions.slice(-50);
    }
    doc.revisionCount = nextVersion;

    if (payload.slug && payload.slug !== doc.slug) {
      doc.slug = await this.ensureUniqueSlug(payload.slug, id);
    }

    const { revisionNote, ...fields } = payload;
    Object.assign(doc, fields);

    if (fields.status === "published" && !doc.publishedAt) {
      doc.publishedAt = new Date();
    }
    if (fields.scheduledAt) {
      doc.scheduledAt = new Date(fields.scheduledAt);
    }

    doc.updatedBy = actorId;
    await doc.save();
    return doc;
  }

  async list(query: Record<string, any>, publicOnly = false) {
    if (publicOnly) {
      await this.publishDueScheduledProjects();
    }

    const filter: FilterQuery<IPortfolio> = {};
    const includeDeleted = !publicOnly && query.includeDeleted === "true";
    filter.isDeleted = includeDeleted ? { $in: [true, false] } : false;

    if (publicOnly) {
      filter.status = "published";
    } else if (query.status && query.status !== "all") {
      filter.status = query.status;
    }

    if (query.category) filter.category = query.category;
    if (query.projectType) filter.projectType = query.projectType;
    if (query.industry) filter.industry = query.industry;
    if (query.technology) filter.technologies = { $in: [query.technology] };
    if (query.tag) filter.tags = { $in: [String(query.tag).toLowerCase()] };
    if (query.featured === "true") filter.isFeatured = true;
    if (query.pinned === "true") filter.isPinned = true;

    if (query.search) {
      const rx = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { title: rx },
        { shortDescription: rx },
        { clientName: rx },
        { category: rx },
        { tags: rx },
        { technologies: rx },
        { "contributors.name": rx },
      ];
    }

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 12;
    const skip = (page - 1) * limit;

    let sortSpec: Record<string, 1 | -1> = { isPinned: -1, displayOrder: 1, publishedAt: -1, createdAt: -1 };
    if (query.sort === "newest") sortSpec = { publishedAt: -1, createdAt: -1 };
    if (query.sort === "oldest") sortSpec = { publishedAt: 1, createdAt: 1 };
    if (query.sort === "views") sortSpec = { "analytics.totalViews": -1 };
    if (query.sort === "clicks") sortSpec = { "analytics.linkClicks": -1 };
    if (query.sort === "title") sortSpec = { title: 1 };

    const [items, total] = await Promise.all([
      PortfolioModel.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
      PortfolioModel.countDocuments(filter),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Public showcase payload: categories with counts, featured projects, technologies/tags, and initial list. */
  async getShowcaseData(query: Record<string, any>) {
    await this.publishDueScheduledProjects();

    const baseFilter: FilterQuery<IPortfolio> = { isDeleted: false, status: "published" };

    const [categoriesAgg, featured, pinned, techAgg, tagAgg, listing] = await Promise.all([
      PortfolioModel.aggregate([
        { $match: baseFilter },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      PortfolioModel.find({ ...baseFilter, isFeatured: true })
        .sort({ isPinned: -1, displayOrder: 1, publishedAt: -1 })
        .limit(8)
        .lean(),
      PortfolioModel.find({ ...baseFilter, isPinned: true })
        .sort({ displayOrder: 1, publishedAt: -1 })
        .limit(6)
        .lean(),
      PortfolioModel.aggregate([
        { $match: baseFilter },
        { $unwind: "$technologies" },
        { $group: { _id: "$technologies", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 30 },
      ]),
      PortfolioModel.aggregate([
        { $match: baseFilter },
        { $unwind: "$tags" },
        { $group: { _id: "$tags", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 30 },
      ]),
      this.list(query, true),
    ]);

    return {
      categories: categoriesAgg.map((c) => ({ name: c._id, count: c.count })),
      featured,
      pinned,
      technologies: techAgg.map((t) => ({ name: t._id, count: t.count })),
      tags: tagAgg.map((t) => ({ name: t._id, count: t.count })),
      projects: listing.items,
      pagination: listing.pagination,
    };
  }

  /** Single project page with related projects, related tags, and contributors. */
  async getBySlugOrId(slugOrId: string, trackViewMeta?: { ip?: string; userAgent?: string }) {
    await this.publishDueScheduledProjects();

    const query: FilterQuery<IPortfolio> = { isDeleted: false };
    if (Types.ObjectId.isValid(slugOrId)) {
      query.$or = [{ _id: new Types.ObjectId(slugOrId) }, { slug: slugOrId }];
    } else {
      query.slug = slugOrId;
    }

    const project = await PortfolioModel.findOne(query).select("+analytics.visitorHashes").lean();
    if (!project) return null;

    if (trackViewMeta) {
      await this.recordView(String(project._id), trackViewMeta.ip || "", trackViewMeta.userAgent || "");
    }

    const relatedProjects = await PortfolioModel.find({
      _id: { $ne: project._id },
      isDeleted: false,
      status: "published",
      $or: [
        { category: project.category },
        { tags: { $in: project.tags || [] } },
        { technologies: { $in: project.technologies || [] } },
      ],
    })
      .sort({ isPinned: -1, displayOrder: 1, publishedAt: -1 })
      .limit(4)
      .lean();

    const relatedTagsAgg = await PortfolioModel.aggregate([
      {
        $match: {
          _id: { $ne: project._id },
          isDeleted: false,
          status: "published",
          $or: [{ category: project.category }, { tags: { $in: project.tags || [] } }],
        },
      },
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]);

    const { analytics, ...safeProject } = project as any;

    return {
      project: {
        ...safeProject,
        stats: {
          totalViews: analytics?.totalViews ?? 0,
          uniqueVisitors: analytics?.uniqueVisitorsCount ?? 0,
          linkClicks: analytics?.linkClicks ?? 0,
        },
      },
      relatedProjects,
      relatedTags: relatedTagsAgg.map((t) => t._id),
    };
  }

  async recordView(id: string, ip: string, userAgent: string) {
    const visitorHash = crypto
      .createHash("sha256")
      .update(`${id}:${ip}:${userAgent}`)
      .digest("hex");
    const dayKey = getDateKey();
    const monthKey = getMonthKey();

    const doc = await PortfolioModel.findById(id).select("+analytics.visitorHashes");
    if (!doc) return;

    const isUnique = !doc.analytics.visitorHashes.includes(visitorHash);
    doc.analytics.totalViews += 1;
    if (isUnique) {
      doc.analytics.uniqueVisitorsCount += 1;
      doc.analytics.visitorHashes.push(visitorHash);
      if (doc.analytics.visitorHashes.length > 50000) {
        doc.analytics.visitorHashes = doc.analytics.visitorHashes.slice(-50000);
      }
    }

    const dayEntry = doc.analytics.daily.find((d) => d.date === dayKey);
    if (dayEntry) {
      dayEntry.views += 1;
      if (isUnique) dayEntry.uniqueVisitors += 1;
    } else {
      doc.analytics.daily.push({ date: dayKey, views: 1, uniqueVisitors: isUnique ? 1 : 0, linkClicks: 0 });
    }

    const monthEntry = doc.analytics.monthly.find((m) => m.month === monthKey);
    if (monthEntry) {
      monthEntry.views += 1;
      if (isUnique) monthEntry.uniqueVisitors += 1;
    } else {
      doc.analytics.monthly.push({ month: monthKey, views: 1, uniqueVisitors: isUnique ? 1 : 0, linkClicks: 0 });
    }

    await doc.save();
  }

  async recordLinkClick(id: string): Promise<string | null> {
    const dayKey = getDateKey();
    const monthKey = getMonthKey();

    const doc = await PortfolioModel.findById(id);
    if (!doc || doc.isDeleted) return null;

    doc.analytics.linkClicks += 1;

    const dayEntry = doc.analytics.daily.find((d) => d.date === dayKey);
    if (dayEntry) dayEntry.linkClicks += 1;
    else doc.analytics.daily.push({ date: dayKey, views: 0, uniqueVisitors: 0, linkClicks: 1 });

    const monthEntry = doc.analytics.monthly.find((m) => m.month === monthKey);
    if (monthEntry) monthEntry.linkClicks += 1;
    else doc.analytics.monthly.push({ month: monthKey, views: 0, uniqueVisitors: 0, linkClicks: 1 });

    await doc.save();
    return doc.projectUrl || null;
  }

  async schedule(id: string, scheduledAt: string, actorId?: string) {
    return this.update(id, { status: "scheduled", scheduledAt, revisionNote: "Scheduled publication" }, actorId);
  }

  async togglePublish(id: string, publish: boolean, actorId?: string) {
    return this.update(
      id,
      {
        status: publish ? "published" : "draft",
        ...(publish ? { publishedAt: new Date(), scheduledAt: undefined } : {}),
        revisionNote: publish ? "Published project" : "Unpublished project",
      },
      actorId
    );
  }

  async duplicate(id: string, actorId?: string) {
    const source = await PortfolioModel.findById(id).lean();
    if (!source) return null;

    const copyPayload = {
      ...source,
      _id: undefined,
      title: `${source.title} (Copy)`,
      slug: undefined,
      status: "draft" as PortfolioStatus,
      isFeatured: false,
      isPinned: false,
      publishedAt: undefined,
      scheduledAt: undefined,
      analytics: undefined,
      revisions: undefined,
      revisionCount: undefined,
      isDeleted: false,
      deletedAt: undefined,
      revisionNote: `Duplicated from ${source.slug}`,
    };

    return this.create(copyPayload, actorId);
  }

  async softDelete(id: string, actorId?: string) {
    return PortfolioModel.findByIdAndUpdate(
      id,
      { $set: { isDeleted: true, deletedAt: new Date(), updatedBy: actorId } },
      { new: true }
    );
  }

  async restore(id: string, actorId?: string) {
    return PortfolioModel.findByIdAndUpdate(
      id,
      { $set: { isDeleted: false, deletedAt: undefined, updatedBy: actorId } },
      { new: true }
    );
  }

  async bulkAction(ids: string[], action: "delete" | "archive" | "restore" | "publish" | "unpublish", actorId?: string) {
    const objectIds = ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (!objectIds.length) return { matched: 0, modified: 0 };

    const updateMap: Record<string, Record<string, any>> = {
      delete: { isDeleted: true, deletedAt: new Date(), updatedBy: actorId },
      archive: { status: "archived", updatedBy: actorId },
      restore: { isDeleted: false, deletedAt: undefined, updatedBy: actorId },
      publish: { status: "published", publishedAt: new Date(), updatedBy: actorId },
      unpublish: { status: "draft", updatedBy: actorId },
    };

    const res = await PortfolioModel.updateMany({ _id: { $in: objectIds } }, { $set: updateMap[action] });
    return { matched: res.matchedCount ?? 0, modified: res.modifiedCount ?? 0 };
  }

  async reorder(items: { id: string; displayOrder: number; isPinned?: boolean }[]) {
    const ops = items
      .filter((i) => Types.ObjectId.isValid(i.id))
      .map((i) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(i.id) },
          update: {
            $set: {
              displayOrder: i.displayOrder,
              ...(typeof i.isPinned === "boolean" ? { isPinned: i.isPinned } : {}),
            },
          },
        },
      }));
    if (!ops.length) return { modified: 0 };
    const res = await PortfolioModel.bulkWrite(ops);
    return { modified: res.modifiedCount ?? 0 };
  }

  async getRevisions(id: string) {
    const doc = await PortfolioModel.findById(id).select("title slug revisionCount revisions").lean();
    if (!doc) return null;
    return {
      title: doc.title,
      slug: doc.slug,
      revisionCount: doc.revisionCount,
      revisions: (doc.revisions || []).sort((a, b) => b.version - a.version),
    };
  }

  async restoreRevision(id: string, version: number, actorId?: string) {
    const doc = await PortfolioModel.findById(id).select("+revisions");
    if (!doc) return null;

    const target = doc.revisions.find((r) => r.version === version);
    if (!target) return null;

    const nextVersion = (doc.revisionCount || 0) + 1;
    doc.revisions.push({
      version: nextVersion,
      savedAt: new Date(),
      savedBy: actorId,
      note: `Restored from v${version}`,
      snapshot: buildSnapshot(doc),
    });
    doc.revisionCount = nextVersion;

    const snap = target.snapshot as Record<string, any>;
    Object.assign(doc, {
      title: snap.title,
      shortDescription: snap.shortDescription,
      fullDescription: snap.fullDescription,
      clientName: snap.clientName,
      category: snap.category,
      tags: snap.tags,
      technologies: snap.technologies,
      projectType: snap.projectType,
      industry: snap.industry,
      projectUrl: snap.projectUrl,
      repoUrl: snap.repoUrl,
      coverImage: snap.coverImage,
      gallery: snap.gallery,
      caseStudy: snap.caseStudy,
      contributors: snap.contributors,
      status: snap.status,
      isFeatured: snap.isFeatured,
      isPinned: snap.isPinned,
      displayOrder: snap.displayOrder,
      seo: snap.seo,
      updatedBy: actorId,
    });

    await doc.save();
    return doc;
  }

  async getAnalyticsOverview() {
    const [totals] = await PortfolioModel.aggregate([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: null,
          totalProjects: { $sum: 1 },
          publishedProjects: { $sum: { $cond: [{ $eq: ["$status", "published"] }, 1, 0] } },
          totalViews: { $sum: "$analytics.totalViews" },
          totalUniqueVisitors: { $sum: "$analytics.uniqueVisitorsCount" },
          totalLinkClicks: { $sum: "$analytics.linkClicks" },
        },
      },
    ]);

    const mostViewed = await PortfolioModel.find({ isDeleted: false, status: "published" })
      .sort({ "analytics.totalViews": -1 })
      .limit(10)
      .select("title slug category analytics.totalViews analytics.uniqueVisitorsCount analytics.linkClicks")
      .lean();

    const dailyAgg = await PortfolioModel.aggregate([
      { $match: { isDeleted: false } },
      { $unwind: "$analytics.daily" },
      {
        $group: {
          _id: "$analytics.daily.date",
          views: { $sum: "$analytics.daily.views" },
          uniqueVisitors: { $sum: "$analytics.daily.uniqueVisitors" },
          linkClicks: { $sum: "$analytics.daily.linkClicks" },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]);

    const monthlyAgg = await PortfolioModel.aggregate([
      { $match: { isDeleted: false } },
      { $unwind: "$analytics.monthly" },
      {
        $group: {
          _id: "$analytics.monthly.month",
          views: { $sum: "$analytics.monthly.views" },
          uniqueVisitors: { $sum: "$analytics.monthly.uniqueVisitors" },
          linkClicks: { $sum: "$analytics.monthly.linkClicks" },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 12 },
    ]);

    return {
      summary: totals || {
        totalProjects: 0,
        publishedProjects: 0,
        totalViews: 0,
        totalUniqueVisitors: 0,
        totalLinkClicks: 0,
      },
      mostViewed,
      daily: dailyAgg.reverse().map((d) => ({ date: d._id, ...d })),
      monthly: monthlyAgg.reverse().map((m) => ({ month: m._id, ...m })),
    };
  }
}

export const portfolioService = new PortfolioService();