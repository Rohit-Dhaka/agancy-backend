import type { Server } from "node:http";
import { createApp } from "./app";
import { connectDB, disconnectDB } from "./config/db";
import { env } from "./config/env";
import { startLogoScheduleJob } from "./jobs/logo-schedule.job";
import { startScheduledPostsJob } from "./jobs/scheduled-posts.job";

let server: Server | undefined;
let stopJobs: (() => void)[] = [];

async function start(): Promise<void> {
  await connectDB();

  const app = createApp();
  server = app.listen(env.PORT, () => {
    console.log(`API running on port ${env.PORT} (${env.NODE_ENV})`);
  });

  stopJobs = [startScheduledPostsJob(), startLogoScheduleJob()];
}

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down...`);

  // Force exit if shutdown hangs
  const timer = setTimeout(() => process.exit(1), 10_000);
  timer.unref();

  try {
    for (const stop of stopJobs) stop();

    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error("Error during shutdown:", err);
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  void shutdown("unhandledRejection");
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  void shutdown("uncaughtException");
});

void start();


// import type { Server } from "node:http";
// import { createApp } from "./app";
// import { connectDB, disconnectDB } from "./config/db";
// import { env } from "./config/env";

// let server: Server | undefined;

// async function start(): Promise<void> {
//   await connectDB();

//   const app = createApp();
//   server = app.listen(env.PORT, () => {
//     console.log(`API running on port ${env.PORT} (${env.NODE_ENV})`);
//   });
// }

// async function shutdown(signal: string): Promise<void> {
//   console.log(`${signal} received, shutting down...`);

//   // Force exit if shutdown hangs
//   const timer = setTimeout(() => process.exit(1), 10_000);
//   timer.unref();

//   try {
//     if (server) {
//       await new Promise<void>((resolve, reject) => {
//         server?.close((err) => (err ? reject(err) : resolve()));
//       });
//     }
//     await disconnectDB();
//     process.exit(0);
//   } catch (err) {
//     console.error("Error during shutdown:", err);
//     process.exit(1);
//   }
// }

// process.on("SIGINT", () => void shutdown("SIGINT"));
// process.on("SIGTERM", () => void shutdown("SIGTERM"));

// process.on("unhandledRejection", (reason) => {
//   console.error("Unhandled rejection:", reason);
//   void shutdown("unhandledRejection");
// });

// process.on("uncaughtException", (err) => {
//   console.error("Uncaught exception:", err);
//   void shutdown("uncaughtException");
// });

// void start();