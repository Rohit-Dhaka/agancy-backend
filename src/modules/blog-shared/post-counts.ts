import type { PipelineStage, Types } from "mongoose";
import { BlogPost } from "../blog-posts/blog-posts.model";

export type PostRef = "category" | "tags" | "authors";

// These fields hold a list of ids, so each post is counted once per item
const LIST_FIELDS: PostRef[] = ["tags", "authors"];

export async function countPostsBy(
  field: PostRef,
  ids: Types.ObjectId[],
  publishedOnly = false
): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();

  const match: Record<string, unknown> = { isDeleted: false, [field]: { $in: ids } };
  if (publishedOnly) {
    match.status = "published";
    match.publishedAt = { $lte: new Date() };
  }

  const pipeline: PipelineStage[] = [{ $match: match }];
  if (LIST_FIELDS.includes(field)) {
    pipeline.push({ $unwind: `$${field}` }, { $match: { [field]: { $in: ids } } });
  }
  pipeline.push({ $group: { _id: `$${field}`, count: { $sum: 1 } } });

  const rows = await BlogPost.aggregate<{ _id: Types.ObjectId; count: number }>(pipeline);
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}