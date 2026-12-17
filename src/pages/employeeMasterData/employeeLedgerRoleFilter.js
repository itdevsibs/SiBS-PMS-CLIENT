// Employee Ledger display filters. The API independently enforces the same role ceiling.
export const ORGANIZATIONAL_ROLE_OPTIONS = Object.freeze([
  ["", "All Roles"],
  ["AGENT", "Agent"],
  ["TEAM_LEADER", "Team Leader"],
  ["MANAGER", "Manager"],
  ["SENIOR_MANAGER", "SOM / Senior Manager"],
  ["NEEDS_REVIEW", "Needs Review"],
  ["UNCLASSIFIED", "Unclassified"],
]);

export function getLedgerRoleOptions(access) {
  const allowed = ({5: ["", "AGENT", "TEAM_LEADER"], 8: ["AGENT"], 9: ["", "AGENT", "TEAM_LEADER", "MANAGER"]})[access];
  return allowed ? ORGANIZATIONAL_ROLE_OPTIONS.filter(([value]) => allowed.includes(value)) : ORGANIZATIONAL_ROLE_OPTIONS;
}

export function getLedgerRoleFilter(access, selectedRole = "") {
  if (access === 8) return "AGENT";
  return getLedgerRoleOptions(access).some(([value]) => value === selectedRole) ? selectedRole : "";
}
