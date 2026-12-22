import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  // App
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),

  // Database
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  // Allowed origins (CORS)
  APP_URL: z.url(),
  WEBSITE_URL: z.url(),
  BLOG_URL: z.url(),

  // Auth
  JWT_ACCESS_SECRET: z.string().min(32, "must be at least 32 characters"),
  JWT_REFRESH_SECRET: z.string().min(32, "must be at least 32 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  COOKIE_DOMAIN: z.string().optional(),

  // Encryption (32 bytes = 64 hex characters)
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "must be 64 hex characters (32 bytes)"),

  // First Super Admin (used by the seed script)
  SUPER_ADMIN_NAME: z.string().min(1).default("Super Admin"),
  SUPER_ADMIN_EMAIL: z.email(),
  SUPER_ADMIN_PASSWORD: z.string().min(8, "must be at least 8 characters"),

  // Cloudinary (optional for now)
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  // Email (optional for now)
  EMAIL_PROVIDER: z.enum(["resend", "brevo"]).optional(),
  EMAIL_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  // Firebase FCM (optional for now)
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),

  // Website/blog revalidate webhook
  REVALIDATE_SECRET: z.string().min(16, "must be at least 16 characters"),
});

// Empty values in .env (KEY=) are treated as "not set"
const rawEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined && value !== "")
);

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  console.error("Invalid environment variables:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;

export const isProd = env.NODE_ENV === "production";

// Only these domains can call the API
export const allowedOrigins: string[] = [env.APP_URL, env.WEBSITE_URL, env.BLOG_URL];