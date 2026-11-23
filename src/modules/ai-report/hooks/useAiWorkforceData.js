import { useState, useEffect, useCallback, useRef } from "react";
import {
  getMonthDateRange,
  fetchAiEmployeeLedger,
  fetchAiMasterDataAccounts,
  fetchAiMasterDataTaskOrders,
  fetchAiStaffingRequirements,
  fetchAiStaffingDailyCoverage,
  fetchAiStaffingTaskOrders,
} from "../adapters/workforceDataAdapter";

export function useAiEmployeeLedgerData() {
  const [ledgerData, setLedgerData] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [account, setAccountState] = useState("all");
  const [taskOrder, setTaskOrderState] = useState("all");
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [accountsList, setAccountsList] = useState([]);
  const [taskOrdersList, setTaskOrdersList] = useState([]);

  const requestIdRef = useRef(0);

  const setAccount = useCallback((nextAccount) => {
    setAccountState(nextAccount);
    setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
  }, []);

  const setTaskOrder = useCallback((nextTaskOrder) => {
    setTaskOrderState(nextTaskOrder);
    setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
  }, []);

  // Debounce search input and reset page to 1 when the debounced term updates
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPagination((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load filter options
  useEffect(() => {
    fetchAiMasterDataAccounts().then(setAccountsList);
    fetchAiMasterDataTaskOrders().then(setTaskOrdersList);
  }, []);

  useEffect(() => {
    const reqId = ++requestIdRef.current;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAiEmployeeLedger({
          page: pagination.page,
          limit: pagination.limit,
          search: debouncedSearch,
          account: account !== "all" ? account : undefined,
          taskOrder: taskOrder !== "all" ? taskOrder : undefined,
        });

        if (!active || reqId !== requestIdRef.current) return;

        if (res.success) {
          setLedgerData(res.data);
          if (res.pagination) {
            setPagination((prev) => ({
              ...prev,
              ...res.pagination,
            }));
          }
          setSummary(res.summary || null);
        } else {
          setLedgerData([]);
          setPagination((prev) => ({ ...prev, total: 0, totalPages: 1 }));
          setSummary(null);
          setError(res.error);
        }
      } catch (err) {
        if (!active || reqId !== requestIdRef.current) return;
        setLedgerData([]);
        setPagination((prev) => ({ ...prev, total: 0, totalPages: 1 }));
        setError(err?.message || "Failed to load employee ledger data");
      } finally {
        if (active && reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [pagination.page, pagination.limit, debouncedSearch, account, taskOrder, refreshNonce]);

  const refreshLedger = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  return {
    ledgerData,
    pagination,
    setPagination,
    summary,
    loading,
    error,
    search,
    setSearch,
    account,
    setAccount,
    taskOrder,
    setTaskOrder,
    accountsList,
    taskOrdersList,
    refreshLedger,
  };
}

export function useAiStaffingRequirementsData() {
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [taskOrder, setTaskOrder] = useState("all");
  const [taskOrdersList, setTaskOrdersList] = useState([]);

  const [requirementsData, setRequirementsData] = useState([]);
  const [coverageData, setCoverageData] = useState(null);
  const [coverageError, setCoverageError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const requestIdRef = useRef(0);

  useEffect(() => {
    fetchAiStaffingTaskOrders().then(setTaskOrdersList);
  }, []);

  useEffect(() => {
    const range = getMonthDateRange(selectedMonth);
    if (!range) return;

    const reqId = ++requestIdRef.current;
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setCoverageError(null);

      try {
        const [reqRes, covRes] = await Promise.all([
          fetchAiStaffingRequirements({
            dateFrom: range.dateFrom,
            dateTo: range.dateTo,
            taskOrderId: taskOrder,
          }),
          fetchAiStaffingDailyCoverage({
            dateFrom: range.dateFrom,
            dateTo: range.dateTo,
            taskOrderId: taskOrder,
          }),
        ]);

        if (!active || reqId !== requestIdRef.current) return;

        if (reqRes.success) {
          setRequirementsData(reqRes.data);
        } else {
          setRequirementsData([]);
          setError(reqRes.error || "Failed to load staffing requirements");
        }

        if (covRes.success) {
          setCoverageData(covRes.data);
        } else {
          setCoverageData(null);
          setCoverageError(covRes.error || "Failed to load daily coverage");
        }
      } catch (err) {
        if (!active || reqId !== requestIdRef.current) return;
        setRequirementsData([]);
        setCoverageData(null);
        setError(err?.message || "Failed to load staffing requirements");
      } finally {
        if (active && reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [selectedMonth, taskOrder, refreshNonce]);

  const refreshStaffing = useCallback(() => {
    setRefreshNonce((n) => n + 1);
  }, []);

  return {
    selectedMonth,
    setSelectedMonth,
    taskOrder,
    setTaskOrder,
    taskOrdersList,
    requirementsData,
    coverageData,
    coverageError,
    loading,
    error,
    refreshStaffing,
  };
}
