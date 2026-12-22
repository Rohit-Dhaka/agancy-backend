export const PERMISSION_ACTIONS = ["view", "create", "edit", "delete"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const PERMISSION_MODULES = [
  "users", "roles", "profile_banners",
  "leads", "clients", "follow_ups", "quotations", "sales",
  "portfolio", "blog_posts", "testimonials", "banners", "announcement_bar", "logos",
  "form_submissions", "services", "team_members", "pricing_plans", "workspace_gallery",
  "site_info", "newsletter",
  "projects", "tasks", "calendar",
  "social_posts", "campaigns", "marketing_leads",
  "employees", "attendance", "leaves", "payroll",
  "invoices", "payments", "income", "expenses", "profit_loss",
  "announcements", "tickets", "maintenance_plans",
  "settings", "audit_logs", "trash", "import_export",
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export type ModulePermission = Record<PermissionAction, boolean>;
export type PermissionMap = Partial<Record<PermissionModule, ModulePermission>>;