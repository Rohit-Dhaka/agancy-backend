import { getActiveLogos } from "../modules/logos/logos.service";
import { revalidateSites } from "../modules/revalidate/revalidate.service";

const INTERVAL_MS = 5 * 60_000;

// When an occasion starts or ends (at midnight IST), the logo changes by itself.
// This job notices it and tells the website and the blog to refresh.
// Returns a function that stops the job.
export function startLogoScheduleJob(): () => void {
  let lastKey: string | null = null;
  let running = false;

  async function tick(): Promise<void> {
    if (running) return;
    running = true;

    try {
      const active = await getActiveLogos();
      const key = JSON.stringify([active.light?.publicId, active.dark?.publicId, active.iconLight?.publicId, active.iconDark?.publicId]);

      // The first check only remembers the state, so a restart does not refresh the sites
      if (lastKey !== null && key !== lastKey) {
        console.log("The active logo changed, refreshing the sites");
        revalidateSites();
      }
      lastKey = key;
    } catch (err) {
      console.error("Logo schedule job failed:", err);
    } finally {
      running = false;
    }
  }

  void tick();
  const timer = setInterval(() => void tick(), INTERVAL_MS);

  return () => clearInterval(timer);
}