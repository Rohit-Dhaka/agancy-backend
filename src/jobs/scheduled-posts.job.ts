import { BlogPost } from "../modules/blog-posts/blog-posts.model";
import { logAudit } from "../modules/audit-logs/audit-logs.service";
import { triggerRevalidate } from "../modules/revalidate/revalidate.service";

const INTERVAL_MS = 60_000;

// Publishes every scheduled post whose time has come. Safe to run on several servers:
// the update only succeeds for the one that finds the post still "scheduled".
export async function publishDueScheduledPosts(): Promise<number> {
  const due = await BlogPost.find({
    isDeleted: false,
    status: "scheduled",
    scheduledFor: { $lte: new Date() },
  })
    .select("title slug scheduledFor")
    .limit(50)
    .lean();

  let published = 0;

  for (const post of due) {
    const result = await BlogPost.updateOne(
      { _id: post._id, status: "scheduled", isDeleted: false },
      { $set: { status: "published", publishedAt: post.scheduledFor ?? new Date() }, $unset: { scheduledFor: 1 } }
    );
    if (result.modifiedCount !== 1) continue;

    published += 1;
    await logAudit({
      action: "update",
      module: "blog_posts",
      entityId: post._id,
      entityLabel: `${post.title} (published by schedule)`,
      before: { status: "scheduled" },
      after: { status: "published" },
    });
    triggerRevalidate("blog", { scope: "post", slug: post.slug });
  }

  return published;
}

// Returns a function that stops the job
export function startScheduledPostsJob(): () => void {
  let running = false;

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const count = await publishDueScheduledPosts();
      if (count > 0) console.log(`Published ${count} scheduled post(s)`);
    } catch (err) {
      console.error("Scheduled posts job failed:", err);
    } finally {
      running = false;
    }
  }

  // Runs once right away, so posts that came due while the server was off are published
  void tick();
  const timer = setInterval(() => void tick(), INTERVAL_MS);

  return () => clearInterval(timer);
}