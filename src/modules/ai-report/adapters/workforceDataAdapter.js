/**
 * AI Report Adapter: Workforce Management Data Access
 *
 * Strict Isolation: Authorized Read-Only access to Employee Master Data Ledger
 * and Staffing Requirements.
 * Mutations (CSV uploads, employee record updates, saving/deleting staffing targets)
 * are NOT exposed or allowed through this adapter.
 */

import {
  fetchMasterDataLedger,
  fetchMasterDataAccounts,
  fetchMasterDataTaskOrders,
} from "@/lib/axios/masterdata";

import {
  getStaffingRequirements,
  getStaffingRequirementHistory,
  getStaffingDailyCoverage,
  getStaffingTaskOrders,
} from "@/lib/axios/staffing-requirements";

/**
 * Convert a month string ("YYYY-MM" or "YYYY-MM-DD") into a valid
 * { dateFrom, dateTo } range covering the full calendar month.
 * Returns null if the input is empty or malformed.
 */
export function getMonthDateRange(monthValue) {
  const match = String(monthValue || "").trim().match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");

  return {
    dateFrom: `${year}-${mm}-01`,
    dateTo: `${year}-${mm}-${dd}`,
  };
}

/**
 * Fetch Employee Master Data Ledger records in read-only mode.
 */
export async function fetchAiEmployeeLedger(params = {}) {
  try {
    const res = await fetchMasterDataLedger(params);
    const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
    const total = Number.isFinite(Number(res?.total)) ? Number(res.total) : rows.length;
    const page = Number.isFinite(Number(res?.page)) ? Number(res.page) : (params.page || 1);
    const limit = Number.isFinite(Number(res?.limit)) ? Number(res.limit) : (params.limit || 15);
    const totalPages = Number.isFinite(Number(res?.totalPages))
      ? Number(res.totalPages)
      : Math.max(1, Math.ceil(total / Math.max(1, limit)));

    return {
      success: true,
      data: rows,
      pagination: res?.pagination || { page, limit, total, totalPages },
      summary: res?.summary || null,
    };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load employee ledger data",
      data: [],
      pagination: null,
      summary: null,
    };
  }
}

/**
 * Fetch authorized Master Data accounts for filters.
 */
export async function fetchAiMasterDataAccounts() {
  try {
    const res = await fetchMasterDataAccounts();
    if (Array.isArray(res?.accounts)) return res.accounts;
    return Array.isArray(res) ? res : [];
  } catch {
    return [];
  }
}

/**
 * Fetch authorized Master Data task orders for filters.
 */
export async function fetchAiMasterDataTaskOrders(account) {
  try {
    const res = await fetchMasterDataTaskOrders(account);
    if (Array.isArray(res?.taskOrders)) return res.taskOrders;
    return Array.isArray(res) ? res : [];
  } catch {
    return [];
  }
}

/**
 * Fetch Staffing Requirements targets in read-only mode.
 */
export async function fetchAiStaffingRequirements({ dateFrom, dateTo, taskOrderId } = {}) {
  try {
    const query = { dateFrom, dateTo };
    if (taskOrderId && taskOrderId !== "all") {
      query.taskOrderId = taskOrderId;
    }
    const res = await getStaffingRequirements(query);
    return {
      success: true,
      data: Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []),
    };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load staffing requirements",
      data: [],
    };
  }
}

/**
 * Fetch Daily Coverage calculations (Required HC vs Actual HC / Buffer) read-only.
 * Backend /coverage requires a specific taskOrderId; returns skipped: true when "all".
 */
export async function fetchAiStaffingDailyCoverage({ dateFrom, dateTo, taskOrderId } = {}) {
  if (!taskOrderId || taskOrderId === "all") {
    return {
      success: true,
      skipped: true,
      data: null,
    };
  }

  try {
    const res = await getStaffingDailyCoverage({ dateFrom, dateTo, taskOrderId });
    return {
      success: true,
      skipped: false,
      data: res || null,
    };
  } catch (err) {
    return {
      success: false,
      skipped: false,
      error: err?.response?.data?.message || err?.message || "Failed to load staffing daily coverage",
      data: null,
    };
  }
}

/**
 * Fetch available Task Orders for Staffing Requirements.
 */
export async function fetchAiStaffingTaskOrders() {
  try {
    const res = await getStaffingTaskOrders();
    if (Array.isArray(res)) return res;
    return Array.isArray(res?.data) ? res.data : [];
  } catch {
    return [];
  }
}

/**
 * Fetch Staffing Requirements historical revisions read-only.
 */
export async function fetchAiStaffingHistory({ dateFrom, dateTo, taskOrderId } = {}) {
  try {
    const query = { dateFrom, dateTo };
    if (taskOrderId && taskOrderId !== "all") {
      query.taskOrderId = taskOrderId;
    }
    const res = await getStaffingRequirementHistory(query);
    return {
      success: true,
      data: Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []),
    };
  } catch (err) {
    return {
      success: false,
      error: err?.response?.data?.message || err?.message || "Failed to load staffing history",
      data: [],
    };
  }
}
