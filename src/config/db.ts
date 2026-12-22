import mongoose from "mongoose";
import { env, isProd } from "./env";

// Strict queries: unknown fields in filters are ignored, not matched
mongoose.set("strictQuery", true);

// Auto-index only in development. In production, indexes are built deliberately.
const autoIndex = !isProd;

export async function connectDB(): Promise<void> {
  mongoose.connection.on("connected", () => {
    console.log("MongoDB connected");
  });

  mongoose.connection.on("error", (err) => {
    console.error("MongoDB error:", err.message);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });

  try {
    await mongoose.connect(env.MONGODB_URI, {
      autoIndex,
      serverSelectionTimeoutMS: 10_000,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("MongoDB connection failed:", message);
    process.exit(1);
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.connection.close();
}