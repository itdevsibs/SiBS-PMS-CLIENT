import api from "./api-template";

function unwrap(response) {
  return response?.data || {};
}

export async function fetchAttendanceSheetStatus() {
  const response = await api.get("/kronos/status");
  return unwrap(response);
}

export async function fetchAttendanceSheetAccounts() {
  const response = await api.get("/kronos/accounts");
  return unwrap(response);
}

export async function fetchAttendanceSheet(params = {}, { signal } = {}) {
  const response = await api.get("/kronos/attendance-sheet", { params, signal });
  return unwrap(response);
}

export async function fetchAttendanceTrackerHistory(params = {}) {
  const response = await api.get("/kronos/tracker-history/preview", { params });
  return unwrap(response);
}

export async function fetchLiveAttendanceSheet(params = {}) {
  const response = await api.get("/kronos/attendance/live", { params });
  return unwrap(response);
}

export function getAttendanceProfileImageUrl(value) {
  if (typeof value !== "string" || !/^\/api\/kronos\/attendance-sheet\/profile-picture\/[A-Z0-9_-]{1,50}\?ticket=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) return null;
  return `${String(api.defaults.baseURL || "").replace(/\/+$/, "")}${value}`;
}
