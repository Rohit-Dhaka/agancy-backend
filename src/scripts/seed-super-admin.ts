import { connectDB, disconnectDB } from "../config/db";
import { env } from "../config/env";
import { logAudit } from "../modules/audit-logs/audit-logs.service";
import { User } from "../modules/users/users.model";
import { hashPassword } from "../utils/password";

async function seedSuperAdmin(): Promise<void> {
  await connectDB();

  // Make sure the unique indexes exist before inserting (the one-Super-Admin rule depends on it)
  await User.init();

  const existing = await User.findOne({ isSuperAdmin: true, isDeleted: false }).select("email").lean();
  if (existing) {
    console.log(`Super Admin already exists (${existing.email}). Nothing to do.`);
    return;
  }

  const emailTaken = await User.exists({ email: env.SUPER_ADMIN_EMAIL.toLowerCase(), isDeleted: false });
  if (emailTaken) {
    console.error(
      `A normal user already uses ${env.SUPER_ADMIN_EMAIL}. Change SUPER_ADMIN_EMAIL in .env and run again.`
    );
    process.exitCode = 1;
    return;
  }

  const superAdmin = await User.create({
    name: env.SUPER_ADMIN_NAME,
    email: env.SUPER_ADMIN_EMAIL,
    passwordHash: await hashPassword(env.SUPER_ADMIN_PASSWORD),
    isSuperAdmin: true,
    status: "active",
    passwordChangedAt: new Date(),
    approvedAt: new Date(),
  });

  await logAudit({
    actor: { id: superAdmin.id, name: superAdmin.name, email: superAdmin.email },
    action: "create",
    module: "users",
    entityId: superAdmin.id,
    entityLabel: "Super Admin created by seed script",
  });

  console.log(`Super Admin created: ${superAdmin.email}`);
  console.log("Tip: after the first login, change the password and remove SUPER_ADMIN_PASSWORD from .env.");
}

seedSuperAdmin()
  .catch((err: unknown) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });