// Centralizes frontend role resolution, dashboard routing, and module permissions.
export const ACCESS = Object.freeze({
  EMPLOYEE: 0,
  TA: 1,
  HR: 2,
  HR_ADMIN: 3,
  FINANCE: 4,
  OM: 5,
  BOD: 6,
  SUPER_ADMIN: 7,
  TL: 8,
  WFM: 9,
  SOM: 10,
  FRONTSTEPS: 11,
  MASTER_DATA: 11,
});

export const PERMISSIONS = Object.freeze({
  VIEW_OWN_PERFORMANCE: "VIEW_OWN_PERFORMANCE",
  VIEW_TEAM_PERFORMANCE: "VIEW_TEAM_PERFORMANCE",
  VIEW_OPERATIONS_PERFORMANCE: "VIEW_OPERATIONS_PERFORMANCE",
  VIEW_WOW_REPORT: "VIEW_WOW_REPORT",
  VIEW_AI_WOW_REPORT: "VIEW_AI_WOW_REPORT",
  VIEW_US_VISA_OCCUPANCY_TRACKING: "VIEW_US_VISA_OCCUPANCY_TRACKING",
  VIEW_US_VISA_OPERATIONAL_REPORT: "VIEW_US_VISA_OPERATIONAL_REPORT",
  WFM_IMPORT_DATA: "WFM_IMPORT_DATA",
  WFM_IMPORT_REPOSITORY: "WFM_IMPORT_REPOSITORY",
  WFM_HISTORY_LOGS: "WFM_HISTORY_LOGS",
  WFM_TASK_ORDER_LEDGER: "WFM_TASK_ORDER_LEDGER",
  WFM_STAFFING_CALENDAR: "WFM_STAFFING_CALENDAR",
  WFM_EDIT_STAFFING: "WFM_EDIT_STAFFING",
  WFM_KPI_TARGET_SETTINGS: "WFM_KPI_TARGET_SETTINGS",
  VIEW_EMPLOYEE_LEDGER: "VIEW_EMPLOYEE_LEDGER",
  VIEW_OCCUPANCY: "VIEW_OCCUPANCY",
  VIEW_US_VISA_EMPLOYEE_KPI: "VIEW_US_VISA_EMPLOYEE_KPI",
  VIEW_US_VISA_EMPLOYEE_INCENTIVES: "VIEW_US_VISA_EMPLOYEE_INCENTIVES",
  VIEW_ATTENDANCE_SHEET: "VIEW_ATTENDANCE_SHEET",
  VIEW_CALLS_REPORT: "VIEW_CALLS_REPORT",
  VIEW_CHAT_REPORT: "VIEW_CHAT_REPORT",
  VIEW_FRONTSTEPS: "VIEW_FRONTSTEPS",
  SUPER_ADMIN_ACCESS: "SUPER_ADMIN_ACCESS",
  SUPER_ADMIN_HISTORY: "SUPER_ADMIN_HISTORY",
  US_VISA_KPI_TARGET_SETTINGS: "US_VISA_KPI_TARGET_SETTINGS",
  CLIENT_DASHBOARD: "CLIENT_DASHBOARD",
  VIEW_POLICY_PROCESSING: "VIEW_POLICY_PROCESSING",
  MANAGE_POLICY_PROCESSING: "MANAGE_POLICY_PROCESSING",
});

const ACCESS_PRIORITY = [
  ACCESS.SUPER_ADMIN,
  ACCESS.BOD,
  ACCESS.FRONTSTEPS,
  ACCESS.SOM,
  ACCESS.OM,
  ACCESS.WFM,
  ACCESS.TL,
];

const ROLE_BY_ACCESS = Object.freeze({
  [ACCESS.OM]: "om",
  [ACCESS.BOD]: "bod",
  [ACCESS.SUPER_ADMIN]: "admin",
  [ACCESS.TL]: "tl",
  [ACCESS.WFM]: "wfm",
  [ACCESS.SOM]: "som",
  [ACCESS.FRONTSTEPS]: "frontsteps",
});

const ROLE_LABELS = Object.freeze({
  admin: "Administrator",
  bod: "Board of Directors",
  client: "Client",
  employee: "Employee",
  frontsteps: "FrontSteps",
  masterdata: "Master Data / Ledger Admin",
  om: "Operations Manager",
  som: "Senior Operations Manager",
  tl: "Team Leader",
  wfm: "Workforce Management",
});

const HOME_ROUTES = Object.freeze({
  admin: "/superadmin",
  bod: "/bod",
  client: "/client",
  employee: "/agent",
  frontsteps: "/frontsteps",
  masterdata: "/employee-master-data",
  om: "/om",
  som: "/som",
  tl: "/tl",
  wfm: "/view-graphs",
});

const PERMISSION_RULES = Object.freeze({
  [PERMISSIONS.VIEW_OWN_PERFORMANCE]: {
    roles: ["employee"],
  },
  [PERMISSIONS.VIEW_TEAM_PERFORMANCE]: {
    access: [ACCESS.TL],
  },
  [PERMISSIONS.VIEW_OPERATIONS_PERFORMANCE]: {
    access: [ACCESS.OM],
  },
  [PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT]: { access: [ACCESS.OM, ACCESS.TL, ACCESS.BOD, ACCESS.SUPER_ADMIN, ACCESS.WFM, ACCESS.SOM] },
  [PERMISSIONS.VIEW_US_VISA_OCCUPANCY_TRACKING]: { access: [ACCESS.OM, ACCESS.TL, ACCESS.SUPER_ADMIN, ACCESS.WFM, ACCESS.SOM] },
  [PERMISSIONS.VIEW_WOW_REPORT]: {
    access: [
      ACCESS.BOD,
      ACCESS.SUPER_ADMIN,
      ACCESS.WFM,
      ACCESS.SOM,
    ],
  },
  [PERMISSIONS.WFM_IMPORT_DATA]: {
    access: [ACCESS.WFM],
  },
  [PERMISSIONS.WFM_IMPORT_REPOSITORY]: {
    access: [ACCESS.WFM],
  },
  [PERMISSIONS.WFM_HISTORY_LOGS]: {
    access: [ACCESS.WFM, ACCESS.SUPER_ADMIN],
  },
  [PERMISSIONS.WFM_TASK_ORDER_LEDGER]: {
    access: [ACCESS.OM, ACCESS.TL, ACCESS.WFM, ACCESS.SUPER_ADMIN],
  },
  [PERMISSIONS.WFM_STAFFING_CALENDAR]: {
    access: [ACCESS.WFM, ACCESS.SUPER_ADMIN, ACCESS.BOD, ACCESS.OM, ACCESS.TL, ACCESS.SOM],
  },
  [PERMISSIONS.WFM_EDIT_STAFFING]: {
    access: [ACCESS.WFM],
  },
  [PERMISSIONS.VIEW_EMPLOYEE_LEDGER]: {
    access: [ACCESS.OM, ACCESS.TL, 
      ACCESS.BOD,
      ACCESS.SUPER_ADMIN,
      ACCESS.WFM,
      ACCESS.SOM,
      ACCESS.MASTER_DATA,
    ],
  },
  [PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI]: {
    access: [ACCESS.OM, ACCESS.TL, ACCESS.SUPER_ADMIN, ACCESS.WFM],
  },
  [PERMISSIONS.VIEW_US_VISA_EMPLOYEE_INCENTIVES]: {
    access: [ACCESS.SUPER_ADMIN, ACCESS.WFM],
  },
  [PERMISSIONS.VIEW_OCCUPANCY]: {
    access: [
      ACCESS.OM,
      ACCESS.BOD,
      ACCESS.SUPER_ADMIN,
      ACCESS.TL,
      ACCESS.WFM,
      ACCESS.SOM,
    ],
  },
  [PERMISSIONS.VIEW_ATTENDANCE_SHEET]: {
    access: [ACCESS.SUPER_ADMIN, ACCESS.WFM, ACCESS.OM, ACCESS.TL],
  },
  [PERMISSIONS.VIEW_CALLS_REPORT]: {
    access: [
      ACCESS.OM,
      ACCESS.BOD,
      ACCESS.SUPER_ADMIN,
      ACCESS.TL,
      ACCESS.WFM,
      ACCESS.SOM,
    ],
    roles: ["om", "bod", "admin", "tl", "wfm", "som"],
  },
  [PERMISSIONS.VIEW_CHAT_REPORT]: {
    access: [
      ACCESS.OM,
      ACCESS.BOD,
      ACCESS.SUPER_ADMIN,
      ACCESS.TL,
      ACCESS.WFM,
      ACCESS.SOM,
    ],
    roles: ["om", "bod", "admin", "tl", "wfm", "som"],
  },
  [PERMISSIONS.VIEW_FRONTSTEPS]: {
    access: [ACCESS.FRONTSTEPS, ACCESS.SUPER_ADMIN],
    roles: ["frontsteps"],
  },
  [PERMISSIONS.SUPER_ADMIN_ACCESS]: {
    access: [ACCESS.SUPER_ADMIN],
  },
  [PERMISSIONS.US_VISA_KPI_TARGET_SETTINGS]: {
    // Both WFM and Super Admin can manage US Visa numerical targets.
    access: [ACCESS.SUPER_ADMIN, ACCESS.WFM],
  },
  [PERMISSIONS.WFM_KPI_TARGET_SETTINGS]: {
    // Navigation entry is limited to the WFM interface; Super Admin retains its existing entry.
    access: [ACCESS.WFM],
  },
  [PERMISSIONS.SUPER_ADMIN_HISTORY]: {
    access: [ACCESS.SUPER_ADMIN],
  },
  [PERMISSIONS.CLIENT_DASHBOARD]: {
    roles: ["client"],
  },
  [PERMISSIONS.VIEW_POLICY_PROCESSING]: {
    access: [
      ACCESS.SUPER_ADMIN,
      ACCESS.BOD,
      ACCESS.SOM,
      ACCESS.OM,
      ACCESS.WFM,
      ACCESS.FRONTSTEPS,
    ],
    roles: ["admin", "superadmin", "bod", "som", "om", "wfm", "frontsteps"],
  },
  [PERMISSIONS.MANAGE_POLICY_PROCESSING]: {
    access: [
      ACCESS.SUPER_ADMIN,
      ACCESS.BOD,
      ACCESS.SOM,
      ACCESS.OM,
      ACCESS.FRONTSTEPS,
    ],
    roles: ["admin", "superadmin", "bod", "som", "om", "frontsteps"],
  },
});

export const DASHBOARD_MODULES = Object.freeze([
  {
    key: "own-performance",
    name: "My Performance",
    iconKey: "gauge",
    path: "/agent",
    permission: PERMISSIONS.VIEW_OWN_PERFORMANCE,
  },
  {
    key: "team-performance",
    name: "Team Performance",
    iconKey: "clipboard-list",
    path: "/tl",
    permission: PERMISSIONS.VIEW_TEAM_PERFORMANCE,
  },
  {
    key: "operations-performance",
    name: "Operations Performance",
    iconKey: "filter",
    path: "/om",
    permission: PERMISSIONS.VIEW_OPERATIONS_PERFORMANCE,
  },
  {
    key: "wow-report",
    name: "Wow Report",
    iconKey: "bar-chart",
    path: "/view-graphs",
    activePaths: ["/bod", "/som"],
    permission: PERMISSIONS.VIEW_WOW_REPORT,
    submodules: [
      {
        name: "Calls",
        key: "calls",
        iconKey: "phone-call",
        path: "/view-graphs?section=calls",
      },
      {
        name: "Emails",
        key: "emails",
        iconKey: "mail",
        path: "/view-graphs?section=emails",
      },
      {
        name: "QA",
        key: "qa",
        iconKey: "clipboard-check",
        path: "/view-graphs?section=qa",
      },
      {
        name: "Occupancy & HC",
        key: "occupancy",
        iconKey: "users",
        path: "/view-graphs?section=occupancy",
      },
    ],
  },
  {
    key: "eod-report",
    name: "EOD Report",
    iconKey: "bar-chart",
    submodules: [
      {
        key: "eod-calls",
        name: "Calls",
        iconKey: "phone-call",
        path: "/eod-report/calls",
        permission: PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT,
      },
      {
        key: "eod-emails",
        name: "Emails",
        iconKey: "mail",
        path: "/eod-report/emails",
        permission: PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT,
      },
      {
        key: "eod-chats",
        name: "Chats",
        iconKey: "message-circle",
        path: "/eod-report/chats",
        permission: PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT,
      },
    ],
  },
  {
    key: "employee-kpi-management",
    name: "Employee KPI Management",
    iconKey: "clipboard-list",
    submodules: [
      {
        key: "employee-kpi-report",
        name: "Employee KPI",
        iconKey: "bar-chart",
        path: "/employee-kpi/report",
        permission: PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI,
      },
      {
        key: "employee-incentives",
        name: "Incentive Management",
        iconKey: "bar-chart",
        path: "/employee-kpi/incentives",
        permission: PERMISSIONS.VIEW_US_VISA_EMPLOYEE_INCENTIVES,
      },
    ],
  },
  {
    key: "workforce-management",
    name: "Workforce Management",
    iconKey: "users-round",
    path: "/employee-master-data",
    submodules: [
      {
        key: "employee-ledger",
        name: "Employee Ledger",
        iconKey: "database",
        path: "/employee-master-data",
        permission: PERMISSIONS.VIEW_EMPLOYEE_LEDGER,
      },
      {
        key: "staffing-calendar",
        name: "Staffing Requirements",
        iconKey: "clipboard-list",
        path: "/staffing-requirements",
        permission: PERMISSIONS.WFM_STAFFING_CALENDAR,
      },
      {
        key: "task-order-ledger",
        name: "Task Order Management",
        iconKey: "award",
        path: "/task-order-ledger",
        permission: PERMISSIONS.WFM_TASK_ORDER_LEDGER,
      },
      {
        key: "us-visa-kpi-targets-wfm",
        name: "US Visa KPI Configuration",
        iconKey: "gauge",
        path: "/us-visa-kpi-configuration",
        permission: PERMISSIONS.WFM_KPI_TARGET_SETTINGS,
      },
    ],
  },
  {
    key: "operations-tracking",
    name: "Operations Tracking",
    iconKey: "line-chart",
    path: "/occupancy",
    submodules: [
      {
        key: "occupancy",
        name: "Occupancy",
        iconKey: "users",
        path: "/occupancy",
        permission: PERMISSIONS.VIEW_US_VISA_OCCUPANCY_TRACKING,
      },
      {
        key: "attendance-sheet",
        name: "Attendance Sheet",
        iconKey: "clipboard-check",
        path: "/attendance-sheet",
        permission: PERMISSIONS.VIEW_ATTENDANCE_SHEET,
      },
    ],
  },
  {
    key: "data-imports",
    name: "Data & Imports",
    iconKey: "folder-archive",
    path: "/import-data",
    submodules: [
      {
        key: "import-data",
        name: "Import Data",
        iconKey: "clipboard-list",
        path: "/import-data",
        permission: PERMISSIONS.WFM_IMPORT_DATA,
      },
      {
        key: "import-repository",
        name: "Import Repository",
        iconKey: "folder-down",
        path: "/import-repository",
        permission: PERMISSIONS.WFM_IMPORT_REPOSITORY,
      },
      {
        key: "import-history",
        name: "Import History",
        iconKey: "clipboard-list",
        path: "/import-history",
        permission: PERMISSIONS.WFM_HISTORY_LOGS,
      },
    ],
  },
  {
    key: "super-admin",
    name: "Super Admin",
    iconKey: "shield-check",
    path: "/superadmin",
    permission: PERMISSIONS.SUPER_ADMIN_ACCESS,
  },
  {
    key: "us-visa-kpi-target-settings",
    name: "US Visa KPI Configuration",
    iconKey: "gauge",
    path: "/us-visa-kpi-configuration",
    permission: PERMISSIONS.SUPER_ADMIN_ACCESS,
  },
  {
    key: "super-admin-history",
    name: "Interface Access History",
    iconKey: "clipboard-list",
    path: "/interface-access-history",
    permission: PERMISSIONS.SUPER_ADMIN_HISTORY,
  },
  {
    key: "ai-report",
    name: "AI Report",
    iconKey: "brain-circuit",
    path: "/ai-report/view-graphs",
    isolated: true,
    submodules: [
      {
        key: "ai-wow-report",
        name: "WoW Report",
        iconKey: "bar-chart",
        path: "/ai-report/view-graphs",
        permission: PERMISSIONS.VIEW_AI_WOW_REPORT,
        submodules: [
          {
            name: "Calls",
            key: "calls",
            iconKey: "phone-call",
            path: "/ai-report/view-graphs?section=calls",
            permission: PERMISSIONS.VIEW_AI_WOW_REPORT,
          },
          {
            name: "Emails",
            key: "emails",
            iconKey: "mail",
            path: "/ai-report/view-graphs?section=emails",
            permission: PERMISSIONS.VIEW_AI_WOW_REPORT,
          },
          {
            name: "QA",
            key: "qa",
            iconKey: "clipboard-check",
            path: "/ai-report/view-graphs?section=qa",
            permission: PERMISSIONS.VIEW_AI_WOW_REPORT,
          },
          {
            name: "Occupancy & HC",
            key: "occupancy",
            iconKey: "users",
            path: "/ai-report/view-graphs?section=occupancy",
            permission: PERMISSIONS.VIEW_AI_WOW_REPORT,
          },
        ],
      },
      {
        key: "ai-workforce-management",
        name: "Workforce Management",
        iconKey: "users-round",
        path: "/ai-report/employee-master-data",
        submodules: [
          {
            key: "employee-ledger",
            name: "Employee Ledger",
            iconKey: "database",
            path: "/ai-report/employee-master-data",
            permission: PERMISSIONS.VIEW_EMPLOYEE_LEDGER,
          },
          {
            key: "staffing-calendar",
            name: "Staffing Requirements",
            iconKey: "clipboard-list",
            path: "/ai-report/staffing-requirements",
            permission: PERMISSIONS.WFM_STAFFING_CALENDAR,
          },
        ],
      },
      {
        key: "ai-operations-tracking",
        name: "Operations Tracking",
        iconKey: "line-chart",
        path: "/ai-report/occupancy",
        submodules: [
          {
            key: "occupancy",
            name: "Occupancy",
            iconKey: "users",
            path: "/ai-report/occupancy",
            permission: PERMISSIONS.VIEW_OCCUPANCY,
          },
          {
            key: "attendance-sheet",
            name: "Attendance Sheet",
            iconKey: "clipboard-check",
            path: "/ai-report/attendance-sheet",
            permission: PERMISSIONS.VIEW_ATTENDANCE_SHEET,
          },
          {
            key: "calls-report",
            name: "Calls Report",
            iconKey: "phone-call",
            path: "/ai-report/calls-report",
            permission: PERMISSIONS.VIEW_CALLS_REPORT,
          },
          {
            key: "chat-reports",
            name: "Chat Reports",
            iconKey: "message-circle",
            path: "/ai-report/chat-reports",
            permission: PERMISSIONS.VIEW_CHAT_REPORT,
          },
        ],
      },
      {
        key: "ai-policy-processing",
        name: "Policy Processing",
        iconKey: "file-cog",
        path: "/ai-report/policy-processing",
        permission: PERMISSIONS.VIEW_POLICY_PROCESSING,
      },
    ],
  },
]);

const ROUTE_PERMISSION_RULES = Object.freeze([
  { paths: ["/employee-kpi/summary", "/employee-kpi/report"], permission: PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI },
  { paths: ["/employee-kpi/incentives"], permission: PERMISSIONS.VIEW_US_VISA_EMPLOYEE_INCENTIVES },
  { paths: ["/agent"], permission: PERMISSIONS.VIEW_OWN_PERFORMANCE },
  { paths: ["/tl"], permission: PERMISSIONS.VIEW_TEAM_PERFORMANCE },
  { paths: ["/om"], permission: PERMISSIONS.VIEW_OPERATIONS_PERFORMANCE },
  {
    paths: ["/bod", "/som", "/view-graphs"],
    permission: PERMISSIONS.VIEW_WOW_REPORT,
  },
  { paths: ["/ai-report/view-graphs"], permission: PERMISSIONS.VIEW_AI_WOW_REPORT },
  { paths: ["/import-data"], permission: PERMISSIONS.WFM_IMPORT_DATA },
  {
    paths: ["/import-repository"],
    permission: PERMISSIONS.WFM_IMPORT_REPOSITORY,
  },
  { paths: ["/import-history"], permission: PERMISSIONS.WFM_HISTORY_LOGS },
  {
    paths: ["/task-order-ledger"],
    permission: PERMISSIONS.WFM_TASK_ORDER_LEDGER,
  },
  { paths: ["/us-visa-kpi-configuration"], permission: PERMISSIONS.US_VISA_KPI_TARGET_SETTINGS },
  {
    paths: ["/staffing-requirements", "/ai-report/staffing-requirements"],
    permission: PERMISSIONS.WFM_STAFFING_CALENDAR,
  },
  {
    paths: ["/employee-master-data", "/ai-report/employee-master-data"],
    permission: PERMISSIONS.VIEW_EMPLOYEE_LEDGER,
  },
  { paths: ["/occupancy"], permission: PERMISSIONS.VIEW_US_VISA_OCCUPANCY_TRACKING },
  { paths: ["/eod-report/calls", "/eod-report/emails", "/eod-report/chats", "/calls-report", "/chat-reports"], permission: PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT },
  {
    paths: ["/ai-report/occupancy"],
    permission: PERMISSIONS.VIEW_OCCUPANCY,
  },
  {
    paths: ["/attendance-sheet", "/ai-report/attendance-sheet"],
    permission: PERMISSIONS.VIEW_ATTENDANCE_SHEET,
  },
  {
    paths: ["/ai-report/calls-report"],
    permission: PERMISSIONS.VIEW_CALLS_REPORT,
  },
  {
    paths: ["/ai-report/chat-reports"],
    permission: PERMISSIONS.VIEW_CHAT_REPORT,
  },
  {
    paths: [
      "/frontsteps",
      "/frontsteps/ai-report",
      "/frontsteps/ai-report/summary",
      "/frontsteps/ai-report/account-kpi",
      "/frontsteps/ai-report/pmp-pip",
      "/frontsteps/ai-report/policy-processing",
    ],
    permission: PERMISSIONS.VIEW_FRONTSTEPS,
  },
  {
    paths: ["/ai-report/policy-processing"],
    permission: PERMISSIONS.VIEW_POLICY_PROCESSING,
  },
  { paths: ["/superadmin"], permission: PERMISSIONS.SUPER_ADMIN_ACCESS },
  {
    paths: ["/interface-access-history"],
    permission: PERMISSIONS.SUPER_ADMIN_HISTORY,
  },
  { paths: ["/client"], permission: PERMISSIONS.CLIENT_DASHBOARD },
]);

function normalizeRoleName(value) {
  const role = String(value || "")
    .trim()
    .toLowerCase();

  if (role === "agent") return "employee";
  if (role === "superadmin" || role === "super-admin") return "admin";
  if (role === "master-data") return "masterdata";
  if (role === "frontstep" || role === "front-step" || role === "frontsteps")
    return "frontsteps";

  return ROLE_LABELS[role] ? role : "";
}

export function isBodSession(user) {
  const claim = user?.adminAccess ?? user?.admin_access;
  return user?.tokenType === "admin" && (typeof claim === "number" || (typeof claim === "string" && /^\d+$/.test(claim))) && Number(claim) === ACCESS.BOD;
}

// BOD has no access to the deferred AI interfaces or prototype FrontSteps reports.
export function isBodDeferredPath(pathname) {
  const path = String(pathname || "").split(/[?#]/)[0].toLowerCase();
  return /^\/(?:ai-report|frontsteps)(?:\/|$)/.test(path);
}

export function getUserAdminAccess(user) {
  if (isBodSession(user)) return ACCESS.BOD;
  // If user explicitly selected an interface on login
  const chosen = String(user?.chosenInterface || "").toLowerCase();
  if (chosen.includes("front") || chosen.includes("frontstep")) {
    return ACCESS.FRONTSTEPS;
  }

  const directValue = Number(
    user?.adminAccess ??
      user?.admin_access ??
      user?.accessValue ??
      user?.access_value ??
      user?.access ??
      0,
  );

  if (Number.isFinite(directValue) && directValue > 0) {
    return directValue;
  }

  const assignedAccounts = Array.isArray(user?.assignedAccounts)
    ? user.assignedAccounts
    : [];

  const values = new Set(
    assignedAccounts
      .map((item) =>
        Number(
          item?.adminAccess ??
            item?.admin_access ??
            item?.accessValue ??
            item?.access_value ??
            item?.access ??
            0,
        ),
      )
      .filter((value) => Number.isFinite(value) && value > 0),
  );

  return ACCESS_PRIORITY.find((value) => values.has(value)) || 0;
}

export function resolveUserRole(user) {
  if (isBodSession(user)) return "bod";
  const chosen = String(user?.chosenInterface || "").toLowerCase();
  if (chosen.includes("front") || chosen.includes("frontstep")) {
    return "frontsteps";
  }

  const access = getUserAdminAccess(user);

  if (ROLE_BY_ACCESS[access]) {
    return ROLE_BY_ACCESS[access];
  }

  const explicitRole = normalizeRoleName(
    user?.resolvedRole ??
      user?.resolved_role ??
      user?.role ??
      user?.userRole ??
      user?.user_role,
  );

  return explicitRole || "employee";
}

export function getRoleLabel(roleOrUser) {
  const role =
    typeof roleOrUser === "string"
      ? normalizeRoleName(roleOrUser) || "employee"
      : resolveUserRole(roleOrUser);

  return ROLE_LABELS[role] || ROLE_LABELS.employee;
}

export function getHomeRouteForUser(user) {
  return HOME_ROUTES[resolveUserRole(user)] || HOME_ROUTES.employee;
}

export function normalizeDashboardPath(path) {
  const normalizedPath = String(path || "").trim();
  if (!normalizedPath) return normalizedPath;

  const match = normalizedPath.match(/^([^?#]*)(.*)$/);
  const pathname = (match?.[1] || normalizedPath).replace(/\/$/, "") || "/";
  const suffix = match?.[2] || "";

  const mappings = {
    "/admin/dashboard": "/superadmin",
    "/dashboard/admin": "/superadmin",
    "/dashboard/superadmin": "/superadmin",
    "/dashboard/superadmin/history-logs": "/interface-access-history",
    "/employee/dashboard": "/agent",
    "/dashboard/employee": "/agent",
    "/dashboard/agent": "/agent",
    "/dashboard/agents": "/agent",
    "/dashboard/tl": "/tl",
    "/dashboard/om": "/om",
    "/dashboard/bod": "/bod",
    "/dashboard/som": "/som",
    "/dashboard/client": "/client",
    "/wfm/dashboard": "/view-graphs",
    "/dashboard/wfm": "/view-graphs",
    "/dashboard/wfm/view-graphs": "/view-graphs",
    "/dashboard/wfm/import-data": "/import-data",
    "/dashboard/wfm/import-repository": "/import-repository",
    "/dashboard/wfm/task-order-ledger": "/task-order-ledger",
    "/dashboard/wfm/staffing-requirements": "/staffing-requirements",
    "/dashboard/wfm/skills-ledger": "/task-order-ledger",
    "/history": "/import-history",
    "/dashboard/wfm/history": "/import-history",
    "/dashboard/wfm/history-logs": "/import-history",
    "/dashboard/employee-master-data": "/employee-master-data",
    "/dashboard/masterdata": "/employee-master-data",
    "/dashboard/occupancy": "/occupancy",
    "/dashboard/wfm/occupancy": "/occupancy",
    "/som/dashboard": "/som",
    "/calls-report": "/eod-report/calls",
    "/chat-reports": "/eod-report/chats",
  };

  return `${mappings[pathname] || pathname}${suffix}`;
}

export function hasPermissionForUser(user, permission) {
  if (!permission || !user) return false;
  // BOD is a reporting role, not a union of independently selected interfaces.
  if (Number(user.adminAccess ?? user.admin_access) === ACCESS.BOD) {
    return isBodSession(user) && [PERMISSIONS.VIEW_WOW_REPORT, PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT, PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI, PERMISSIONS.VIEW_US_VISA_EMPLOYEE_INCENTIVES].includes(permission);
  }

  // Preserve the original WoW permission for non-BOD AI users.
  if (permission === PERMISSIONS.VIEW_AI_WOW_REPORT) return hasPermissionForUser(user, PERMISSIONS.VIEW_WOW_REPORT);

  // If user selected Front Steps Account interface, grant frontsteps permission
  const chosen = String(user?.chosenInterface || "").toLowerCase();
  if (chosen.includes("front") || chosen.includes("frontstep")) {
    if (permission === PERMISSIONS.VIEW_FRONTSTEPS) return true;
  }

  // Match the API's explicit access-level policy; assigned-account fallback
  // alone does not establish individual KPI access. The backend verifies JWT type.
  if ([PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI, PERMISSIONS.VIEW_US_VISA_EMPLOYEE_INCENTIVES].includes(permission)) {
    const claim = user.adminAccess ?? user.admin_access;
    const level = typeof claim === "number" || (typeof claim === "string" && /^\d+$/.test(claim)) ? Number(claim) : 0;
    return (permission === PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI ? [ACCESS.SUPER_ADMIN, ACCESS.WFM, ACCESS.OM, ACCESS.TL] : [ACCESS.SUPER_ADMIN, ACCESS.WFM]).includes(level) &&
      !chosen.includes("front") && user.tokenType === "admin";
  }

  if ([PERMISSIONS.VIEW_US_VISA_OPERATIONAL_REPORT, PERMISSIONS.VIEW_US_VISA_OCCUPANCY_TRACKING].includes(permission) && [ACCESS.OM, ACCESS.TL].includes(getUserAdminAccess(user))) return user.tokenType === "admin" && !chosen.includes("front");
  if ([ACCESS.OM, ACCESS.TL].includes(getUserAdminAccess(user)) && [PERMISSIONS.WFM_TASK_ORDER_LEDGER, PERMISSIONS.WFM_STAFFING_CALENDAR, PERMISSIONS.VIEW_EMPLOYEE_LEDGER, PERMISSIONS.VIEW_ATTENDANCE_SHEET].includes(permission)) return user.tokenType === "admin";
  if ([ACCESS.OM, ACCESS.TL].includes(getUserAdminAccess(user)) && [PERMISSIONS.VIEW_WOW_REPORT, PERMISSIONS.VIEW_OCCUPANCY, PERMISSIONS.VIEW_CALLS_REPORT, PERMISSIONS.VIEW_CHAT_REPORT].includes(permission)) return false;
  const rule = PERMISSION_RULES[permission];
  if (!rule) return false;

  const access = getUserAdminAccess(user);
  const role = resolveUserRole(user);

  return Boolean(rule.access?.includes(access) || rule.roles?.includes(role));
}

function filterSubmodules(submodules, user) {
  if (!Array.isArray(submodules)) return [];

  return submodules
    .map((sub) => {
      // If this submodule has nested submodules, filter recursively
      if (Array.isArray(sub.submodules) && sub.submodules.length > 0) {
        const allowedChildren = filterSubmodules(sub.submodules, user);
        if (allowedChildren.length === 0) return null;
        if (sub.permission && !hasPermissionForUser(user, sub.permission)) {
          return null;
        }
        return {
          ...sub,
          path: sub.path || allowedChildren[0].path,
          submodules: allowedChildren,
        };
      }

      // Direct submodule permission check
      if (sub.permission && !hasPermissionForUser(user, sub.permission)) {
        return null;
      }

      return sub;
    })
    .filter(Boolean);
}

export function getAllowedModules(user) {
  if (!user) return [];

  const definitions = isBodSession(user) ? DASHBOARD_MODULES.filter(module => module.key !== "ai-report") : DASHBOARD_MODULES;
  return definitions.map((module) => {
    if (module.permission && !hasPermissionForUser(user, module.permission)) return null;
    // If the module has submodules, filter them by permission (including nested submodules)
    if (Array.isArray(module.submodules) && module.submodules.length > 0) {
      const allowedSubmodules = filterSubmodules(module.submodules, user);

      if (allowedSubmodules.length === 0) return null;

      return {
        ...module,
        path: module.key === "data-imports" && !hasPermissionForUser(user, PERMISSIONS.WFM_IMPORT_DATA) ? allowedSubmodules[0].path : (module.path || allowedSubmodules[0].path),
        submodules: allowedSubmodules,
      };
    }

    // Direct module permission check
    if (module.permission && !hasPermissionForUser(user, module.permission)) {
      return null;
    }

    return module;
  }).filter(Boolean);
}

export function canAccessDashboardPath(user, pathname) {
  if (!user) return false;
  if (isBodSession(user) && isBodDeferredPath(pathname)) return false;

  const cleanPath =
    String(pathname || "")
      .split("?")[0]
      .replace(/\/$/, "") || "/";
  const rule = ROUTE_PERMISSION_RULES.find((item) =>
    item.paths.includes(cleanPath),
  );

  return rule ? hasPermissionForUser(user, rule.permission) : false;
}

export function resolveDashboardPath(user, response = {}) {
  const homeRoute = getHomeRouteForUser(user);
  const serverPath =
    response?.redirectTo ||
    response?.user?.redirectTo ||
    response?.data?.redirectTo ||
    response?.data?.user?.redirectTo ||
    response?.user?.dashboard ||
    response?.data?.dashboard ||
    response?.data?.user?.dashboard ||
    user?.redirectTo ||
    user?.dashboard ||
    "";

  const normalizedPath = normalizeDashboardPath(serverPath);

  if (normalizedPath && canAccessDashboardPath(user, normalizedPath)) {
    return normalizedPath;
  }

  return homeRoute;
}
