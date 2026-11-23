import { useState, useEffect, useCallback, useRef } from "react";
import {
  fetchAiOccupancyData,
  fetchAiAttendanceSheet,
  fetchAiAttendanceAccounts,
  fetchAiAttendanceStatus,
  fetchAiCallsReport,
  fetchAiCallsReportSkills,
  fetchAiChatReport,
  fetchAiChatSkills,
} from "../adapters/operationsDataAdapter";

export function useAiOccupancyData() {
  const [data, setData] = useState([]);
  const [manualLoading, setManualLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const requestIdRef = useRef(0);

  const runFetch = useCallback((isCancelled = () => false) => {
    const currentRequestId = ++requestIdRef.current;
    return fetchAiOccupancyData()
      .then((res) => {
        if (isCancelled() || currentRequestId !== requestIdRef.current) return;
        if (res.success) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error);
        }
      })
      .catch((err) => {
        if (isCancelled() || currentRequestId !== requestIdRef.current) return;
        setError(err?.message || "Failed to load occupancy data");
      })
      .finally(() => {
        if (!isCancelled() && currentRequestId === requestIdRef.current) {
          setLoaded(true);
        }
      });
  }, []);

  const refreshOccupancy = useCallback(async () => {
    setManualLoading(true);
    setError(null);
    try {
      await runFetch();
    } finally {
      setManualLoading(false);
    }
  }, [runFetch]);

  useEffect(() => {
    let cancelled = false;
    runFetch(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [runFetch]);

  return { data, loading: manualLoading || !loaded, error, refreshOccupancy };
}

export function useAiAttendanceData() {
  const [data, setData] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0 });
  const [summary, setSummary] = useState(null);
  const [manualLoading, setManualLoading] = useState(false);
  const [loadedKey, setLoadedKey] = useState(null);
  const [error, setError] = useState(null);

  const [date, setDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [search, setSearch] = useState("");
  const [account, setAccount] = useState("all");
  const [status, setStatus] = useState("all");

  const [accountsList, setAccountsList] = useState([]);
  const [statusList, setStatusList] = useState([]);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    fetchAiAttendanceAccounts().then((res) => {
      if (!cancelled) setAccountsList(res);
    });
    fetchAiAttendanceStatus().then((res) => {
      if (!cancelled) setStatusList(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const requestKey = JSON.stringify({
    date,
    page: pagination.page,
    limit: pagination.limit,
    search,
    account,
    status,
  });

  const runFetch = useCallback(
    (isCancelled = () => false) => {
      const currentRequestId = ++requestIdRef.current;
      return fetchAiAttendanceSheet({
        date,
        page: pagination.page,
        limit: pagination.limit,
        search,
        account: account !== "all" ? account : undefined,
        status: status !== "all" ? status : undefined,
      })
        .then((res) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          if (res.success) {
            setData(res.data);
            setError(null);
            if (res.pagination) setPagination(res.pagination);
            if (res.summary) setSummary(res.summary);
          } else {
            setError(res.error);
          }
        })
        .catch((err) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          setError(err?.message || "Failed to load attendance data");
        })
        .finally(() => {
          if (!isCancelled() && currentRequestId === requestIdRef.current) {
            setLoadedKey(requestKey);
          }
        });
    },
    [date, pagination.page, pagination.limit, search, account, status, requestKey],
  );

  const refreshAttendance = useCallback(async () => {
    setManualLoading(true);
    setError(null);
    try {
      await runFetch();
    } finally {
      setManualLoading(false);
    }
  }, [runFetch]);

  useEffect(() => {
    let cancelled = false;
    runFetch(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [runFetch]);

  return {
    data,
    pagination,
    setPagination,
    summary,
    loading: manualLoading || loadedKey !== requestKey,
    error,
    date,
    setDate,
    search,
    setSearch,
    account,
    setAccount,
    status,
    setStatus,
    accountsList,
    statusList,
    refreshAttendance,
  };
}

export function useAiCallsReportData() {
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0 });
  const [manualLoading, setManualLoading] = useState(false);
  const [loadedKey, setLoadedKey] = useState(null);
  const [error, setError] = useState(null);

  const [date, setDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("us-visa");
  const [taskOrder, setTaskOrder] = useState("all");
  const [skillsList, setSkillsList] = useState([]);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    fetchAiCallsReportSkills().then((res) => {
      if (!cancelled) setSkillsList(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const requestKey = JSON.stringify({
    date,
    page: pagination.page,
    limit: pagination.limit,
    search,
    source,
    taskOrder,
  });

  const runFetch = useCallback(
    (isCancelled = () => false) => {
      const currentRequestId = ++requestIdRef.current;
      return fetchAiCallsReport({
        date,
        page: pagination.page,
        limit: pagination.limit,
        search,
        source,
        taskOrder: taskOrder !== "all" ? taskOrder : undefined,
      })
        .then((res) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          if (res.success) {
            setData(res.data);
            setError(null);
            if (res.summary) setSummary(res.summary);
            if (res.pagination) setPagination(res.pagination);
          } else {
            setError(res.error);
          }
        })
        .catch((err) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          setError(err?.message || "Failed to load calls report");
        })
        .finally(() => {
          if (!isCancelled() && currentRequestId === requestIdRef.current) {
            setLoadedKey(requestKey);
          }
        });
    },
    [date, pagination.page, pagination.limit, search, source, taskOrder, requestKey],
  );

  const refreshCallsReport = useCallback(async () => {
    setManualLoading(true);
    setError(null);
    try {
      await runFetch();
    } finally {
      setManualLoading(false);
    }
  }, [runFetch]);

  useEffect(() => {
    let cancelled = false;
    runFetch(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [runFetch]);

  return {
    data,
    summary,
    pagination,
    setPagination,
    loading: manualLoading || loadedKey !== requestKey,
    error,
    date,
    setDate,
    search,
    setSearch,
    source,
    setSource,
    taskOrder,
    setTaskOrder,
    skillsList,
    refreshCallsReport,
  };
}

export function useAiChatReportData() {
  const [data, setData] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0 });
  const [manualLoading, setManualLoading] = useState(false);
  const [loadedKey, setLoadedKey] = useState(null);
  const [error, setError] = useState(null);

  const [date, setDate] = useState(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("US_VISA");
  const [taskOrder, setTaskOrder] = useState("all");
  const [skillsList, setSkillsList] = useState([]);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    fetchAiChatSkills().then((res) => {
      if (!cancelled) setSkillsList(res);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const requestKey = JSON.stringify({
    date,
    page: pagination.page,
    limit: pagination.limit,
    search,
    source,
    taskOrder,
  });

  const runFetch = useCallback(
    (isCancelled = () => false) => {
      const currentRequestId = ++requestIdRef.current;
      const normalizedSource =
        !source || source.toLowerCase() === "us-visa" || source.toLowerCase() === "us_visa" || source.toLowerCase() === "all"
          ? "US_VISA"
          : source.toUpperCase();
      return fetchAiChatReport({
        date,
        page: pagination.page,
        limit: pagination.limit,
        search,
        sourceSystem: normalizedSource,
        taskOrder: taskOrder !== "all" ? taskOrder : undefined,
      })
        .then((res) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          if (res.success) {
            setData(Array.isArray(res.data) ? res.data : []);
            setSummary(res.summary || null);
            setError(null);
            if (res.pagination) setPagination(res.pagination);
          } else {
            setData([]);
            setSummary(null);
            setError(res.error);
          }
        })
        .catch((err) => {
          if (isCancelled() || currentRequestId !== requestIdRef.current) return;
          setData([]);
          setSummary(null);
          setError(err?.message || "Failed to load chat report");
        })
        .finally(() => {
          if (!isCancelled() && currentRequestId === requestIdRef.current) {
            setLoadedKey(requestKey);
          }
        });
    },
    [date, pagination.page, pagination.limit, search, source, taskOrder, requestKey],
  );

  const refreshChatReport = useCallback(async () => {
    setManualLoading(true);
    setError(null);
    try {
      await runFetch();
    } finally {
      setManualLoading(false);
    }
  }, [runFetch]);

  useEffect(() => {
    let cancelled = false;
    runFetch(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [runFetch]);

  return {
    data,
    summary,
    pagination,
    setPagination,
    loading: manualLoading || loadedKey !== requestKey,
    error,
    date,
    setDate,
    search,
    setSearch,
    source,
    setSource,
    taskOrder,
    setTaskOrder,
    skillsList,
    refreshChatReport,
  };
}
