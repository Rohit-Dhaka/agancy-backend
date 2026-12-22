import { env, isProd } from "../../config/env";

type Target = "blog" | "website";

export type RevalidatePayload = {
  // post = one post page (+ lists), all = everything of that site
  scope: "post" | "all";
  slug?: string;
  previousSlugs?: string[];
};

// Tells the website/blog to refresh its cached pages. Fire and forget: a failure is only logged.
// It runs only in production, because the public sites do not exist on a developer machine.
export function triggerRevalidate(target: Target, payload: RevalidatePayload): void {
  if (!isProd) return;

  const base = (target === "blog" ? env.BLOG_URL : env.WEBSITE_URL).replace(/\/+$/, "");

  fetch(`${base}/api/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-revalidate-secret": env.REVALIDATE_SECRET },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  })
    .then((response) => {
      if (!response.ok) console.warn(`Revalidate ${target} failed with status ${response.status}`);
    })
    .catch((err: unknown) => {
      console.warn(`Revalidate ${target} failed:`, err instanceof Error ? err.message : err);
    });
}

// The website and the blog both show the logo and the announcement bar
export function revalidateSites(): void {
  triggerRevalidate("blog", { scope: "all" });
  triggerRevalidate("website", { scope: "all" });
}