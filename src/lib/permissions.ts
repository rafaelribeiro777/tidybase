// Single source of truth for who can do what.
//
// OWNER and MANAGER are NOT two permission sets: both map to the one ADMIN group below, so they
// always have identical, unrestricted access. The only difference is the account designation
// (the Owner account can't be demoted or disabled, to protect against lock-outs).
//
// Every check here is enforced on the server (pages, server actions, API routes) — the UI only
// mirrors it.

export const ROLES = ["OWNER", "MANAGER", "SUPERVISOR", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export type Group = "ADMIN" | "SUPERVISOR" | "EMPLOYEE";

export function groupOf(role: string): Group {
  if (role === "OWNER" || role === "MANAGER") return "ADMIN";
  if (role === "SUPERVISOR") return "SUPERVISOR";
  return "EMPLOYEE";
}

export function isAdminRole(role: string) {
  return groupOf(role) === "ADMIN";
}

/** Scope of a permission: everything, only jobs the person is assigned to, only their own records. */
export type Scope = "all" | "assigned" | "own" | false;

export const PERMISSIONS = {
  businessDashboard: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  customerInfo: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  customerAddresses: { ADMIN: "all", SUPERVISOR: "assigned", EMPLOYEE: false },
  companyScheduling: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  assignedSchedule: { ADMIN: "all", SUPERVISOR: "assigned", EMPLOYEE: "assigned" },
  employeeManagement: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  jobCompensation: { ADMIN: "all", SUPERVISOR: "own", EMPLOYEE: "own" },
  companyPayroll: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  personalPayroll: { ADMIN: "all", SUPERVISOR: "own", EMPLOYEE: "own" },
  financialReports: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  customerPayments: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  jobStopwatch: { ADMIN: "all", SUPERVISOR: "assigned", EMPLOYEE: false },
  checklistsPhotos: { ADMIN: "all", SUPERVISOR: "assigned", EMPLOYEE: "assigned" },
  messagesWithManagement: { ADMIN: "all", SUPERVISOR: "own", EMPLOYEE: "own" },
  customerCommunication: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  companySettings: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  // Training & Development: admins manage courses, the onboarding program and assignments;
  // Supervisors/Employees see and complete only their own assigned training.
  trainingManagement: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
  ownTraining: { ADMIN: "all", SUPERVISOR: "own", EMPLOYEE: "own" },
  userPermissions: { ADMIN: "all", SUPERVISOR: false, EMPLOYEE: false },
} as const satisfies Record<string, Record<Group, Scope>>;

export type Permission = keyof typeof PERMISSIONS;

export function scopeOf(role: string, permission: Permission): Scope {
  return PERMISSIONS[permission][groupOf(role)];
}

export function can(role: string, permission: Permission) {
  return scopeOf(role, permission) !== false;
}

/** Roles an administrator may assign. OWNER is a designation set at sign-up, never assigned. */
export const ASSIGNABLE_ROLES = ["MANAGER", "SUPERVISOR", "EMPLOYEE"] as const;

export function homePath(role: string) {
  return isAdminRole(role) ? "/dashboard" : "/work";
}
