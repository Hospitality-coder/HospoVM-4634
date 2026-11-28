/** Shared between API and web: module catalogue, levels and role defaults. */
export type Level = "none" | "view" | "edit";
export type Role = "admin" | "manager" | "staff";

export type ModuleKey =
  | "dashboard" | "sales" | "wages" | "roster" | "leave" | "staff" | "onboarding"
  | "inventory" | "stock_costs" | "training" | "compliance" | "announcements"
  | "procedures" | "chat" | "checklists" | "events" | "integrations"
  | "operations" | "catering" | "cogs" | "ai_reports" | "crm";

export type ModuleDef = {
  key: ModuleKey;
  label: string;
  group: string;
  sensitive?: boolean;
  phase?: 2;
  viewMeans: string;
  editMeans: string;
};

export const MODULES: ModuleDef[] = [
  { key: "dashboard", label: "Group Dashboard", group: "Overview", viewMeans: "See dashboard", editMeans: "See dashboard + approvals" },
  { key: "sales", label: "Sales & Revenue", group: "Overview", sensitive: true, viewMeans: "See sales figures", editMeans: "Enter daily sales" },
  { key: "wages", label: "Wages & Labour Cost", group: "Overview", sensitive: true, viewMeans: "See pay rates & labour %", editMeans: "Edit pay rates" },
  { key: "roster", label: "Roster", group: "People", viewMeans: "See published roster", editMeans: "Build & publish roster" },
  { key: "leave", label: "Request Holiday", group: "People", viewMeans: "Request own leave", editMeans: "Approve team leave" },
  { key: "staff", label: "Staff Directory & Progress", group: "People", viewMeans: "Browse team & progress", editMeans: "Update milestones & profiles" },
  { key: "onboarding", label: "Journey Tracker", group: "People", viewMeans: "Review current stages", editMeans: "Assign and approve journeys" },
  { key: "training", label: "Training", group: "People", viewMeans: "Take courses", editMeans: "Build & assign courses" },
  { key: "compliance", label: "Compliance & Certificates", group: "People", viewMeans: "See own certificates", editMeans: "Manage all certificates" },
  { key: "inventory", label: "Inventory & Stock", group: "Operations", viewMeans: "See stock levels", editMeans: "Counts, receiving, wastage" },
  { key: "stock_costs", label: "Stock Costs & Value", group: "Operations", sensitive: true, viewMeans: "See unit costs & value", editMeans: "Edit unit costs" },
  { key: "checklists", label: "Work Checklists", group: "Operations", viewMeans: "Complete checklists", editMeans: "Create & review checklists" },
  { key: "events", label: "Functions & Events", group: "Operations", viewMeans: "See event calendar", editMeans: "Add events + client details" },
  { key: "announcements", label: "Announcements", group: "Team Hub", viewMeans: "Read announcements", editMeans: "Post announcements" },
  { key: "procedures", label: "Procedures & Systems", group: "Team Hub", viewMeans: "Read SOPs", editMeans: "Write & edit SOPs" },
  { key: "chat", label: "Team Chat", group: "Team Hub", viewMeans: "Chat in own groups", editMeans: "Create & manage groups" },
  { key: "integrations", label: "Integrations", group: "Admin", viewMeans: "See connections", editMeans: "Manage connections" },
  { key: "operations", label: "Restaurant Operations", group: "Coming soon", phase: 2, viewMeans: "View", editMeans: "Edit" },
  { key: "catering", label: "Functions & Catering", group: "Coming soon", phase: 2, viewMeans: "View", editMeans: "Edit" },
  { key: "cogs", label: "Food & Beverage COGS", group: "Coming soon", sensitive: true, phase: 2, viewMeans: "View", editMeans: "Edit" },
  { key: "ai_reports", label: "AI Reporting", group: "Coming soon", phase: 2, viewMeans: "View", editMeans: "Edit" },
  { key: "crm", label: "Customer CRM & Loyalty", group: "Coming soon", phase: 2, viewMeans: "View", editMeans: "Edit" },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);
export const SENSITIVE = new Set(MODULES.filter((m) => m.sensitive).map((m) => m.key));

export const DEFAULT_ROLE_LEVELS: Record<"manager" | "staff", Record<ModuleKey, Level>> = {
  manager: {
    dashboard: "edit", sales: "edit", wages: "view", roster: "edit", leave: "edit", staff: "edit", onboarding: "edit",
    training: "edit", compliance: "edit", inventory: "edit", stock_costs: "view", checklists: "edit",
    events: "edit", announcements: "edit", procedures: "edit", chat: "view", integrations: "none",
    operations: "view", catering: "view", cogs: "view", ai_reports: "view", crm: "view",
  },
  staff: {
    dashboard: "view", sales: "none", wages: "none", roster: "view", leave: "view", staff: "none", onboarding: "none",
    training: "view", compliance: "view", inventory: "none", stock_costs: "none", checklists: "view",
    events: "view", announcements: "view", procedures: "view", chat: "view", integrations: "none",
    operations: "none", catering: "none", cogs: "none", ai_reports: "none", crm: "none",
  },
};

/** Modules a staff member can use while onboarding is not yet approved. */
export const ONBOARDING_OPEN: ModuleKey[] = ["roster", "chat"];

export const rank = (l: Level) => (l === "edit" ? 2 : l === "view" ? 1 : 0);
export const atLeast = (have: Level | undefined, need: Level) => rank(have ?? "none") >= rank(need);
