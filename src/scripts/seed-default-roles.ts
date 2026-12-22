import { connectDB, disconnectDB } from "../config/db";
import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type PermissionAction,
  type PermissionMap,
  type PermissionModule,
} from "../config/permission-modules";
import { Role } from "../modules/roles/roles.model";
import { normalizePermissions } from "../modules/roles/roles.service";

type Grants = Partial<Record<PermissionModule, PermissionAction[]>>;

const ALL: PermissionAction[] = [...PERMISSION_ACTIONS];
const WORK: PermissionAction[] = ["view", "create", "edit"];
const VIEW: PermissionAction[] = ["view"];

function build(grants: Grants): PermissionMap {
  const map: PermissionMap = {};
  for (const [moduleKey, actions] of Object.entries(grants) as [PermissionModule, PermissionAction[]][]) {
    map[moduleKey] = {
      view: actions.includes("view"),
      create: actions.includes("create"),
      edit: actions.includes("edit"),
      delete: actions.includes("delete"),
    };
  }
  return map;
}

const adminGrants: Grants = Object.fromEntries(PERMISSION_MODULES.map((m) => [m, ALL]));

const managerGrants: Grants = {
  leads: WORK, clients: WORK, follow_ups: WORK, quotations: WORK, sales: WORK,
  projects: WORK, tasks: ALL, calendar: WORK,
  social_posts: WORK, campaigns: WORK, marketing_leads: WORK,
  tickets: WORK, maintenance_plans: WORK, announcements: WORK,
  form_submissions: WORK,
  users: VIEW, employees: VIEW, attendance: WORK, leaves: WORK,
  invoices: VIEW, payments: VIEW, income: VIEW, expenses: VIEW, profit_loss: VIEW,
};

const employeeGrants: Grants = {
  leads: VIEW, clients: VIEW, follow_ups: WORK,
  projects: VIEW, tasks: WORK, calendar: VIEW,
  tickets: WORK, announcements: VIEW,
};

const defaults = [
  { name: "Admin", description: "Full access to all modules", grants: adminGrants },
  { name: "Manager", description: "Manages team work, can view finance", grants: managerGrants },
  { name: "Employee", description: "Works on assigned tasks and follow-ups", grants: employeeGrants },
];

async function seedDefaultRoles(): Promise<void> {
  await connectDB();
  await Role.init();

  for (const item of defaults) {
    const exists = await Role.findOne({ name: item.name, isDeleted: false })
      .collation({ locale: "en", strength: 2 })
      .select("_id")
      .lean();

    if (exists) {
      console.log(`Role "${item.name}" already exists, skipped.`);
      continue;
    }

    await Role.create({
      name: item.name,
      description: item.description,
      permissions: normalizePermissions(build(item.grants)),
      isActive: true,
    });
    console.log(`Role "${item.name}" created.`);
  }
}

seedDefaultRoles()
  .catch((err: unknown) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });