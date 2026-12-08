import { useEffect, useState } from "react";

const EMPTY_ROWS = [];

// A result belongs to one exact set of parameters and one refresh. Never
// display rows from a different request, even before the effect cleanup runs.
export default function useEodDailyReport(loadReport, params, errorMessage) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await loadReport(params);
        if (!active) return;
        const rows = Array.isArray(response?.data) ? response.data
          : Array.isArray(response) ? response : [];
        setResult({ params, refreshKey, rows, error: null });
      } catch (error) {
        if (!active) return;
        setResult({ params, refreshKey, rows: EMPTY_ROWS,
          error: error?.response?.data?.message || error?.message || errorMessage });
      }
    }
    void load();
    return () => { active = false; };
  }, [loadReport, params, refreshKey, errorMessage]);

  const current = result?.params === params && result?.refreshKey === refreshKey;
  return {
    reportData: current ? result.rows : EMPTY_ROWS,
    isLoading: !current,
    fetchError: current ? result.error : null,
    refresh: () => setRefreshKey((key) => key + 1),
  };
}
