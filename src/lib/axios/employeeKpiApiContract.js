// Existing authenticated Axios transport handles cookies and session refresh.
const base = '/kpis/us-visa';
const options = signal => ({ signal, timeout: 180000, skipCacheBust: true });
const reportParams = period => period.date !== undefined ? {date:period.date} : {year:period.year,month:period.month};
export function createEmployeeKpiApi(transport) {
  return {
    async fetchManagementOperationalReport(kind, params, signal) {
      if (!["calls","emails","chats","occupancy"].includes(kind)) throw new Error("Invalid report kind");
      const response = await transport.get(`${base}/management-operational/${kind}`, { ...options(signal), params });
      return response.data;
    },
    async fetchEmployeeSummary(params, signal) {
      const response = await transport.get(`${base}/employee-summary`, { ...options(signal), params });
      return response.data;
    },
    async fetchEmployeeKpi(params, signal) {
      const response = await transport.get(`${base}/employee-kpi`, { ...options(signal), params });
      return response.data;
    },
    async fetchEmployeeIncentives(params, signal) {
      const response = await transport.get(`${base}/employee-incentives`, { ...options(signal), params });
      return response.data;
    },
    async fetchEmployeeKpiDetail(sibsId, period, signal) {
      if (typeof sibsId !== 'string' || !/^\d{1,15}$/.test(sibsId)) throw new Error('Invalid employee ID');
      const response = await transport.get(`${base}/employee-kpi/employees/${encodeURIComponent(sibsId)}`, { ...options(signal), params: reportParams(period) });
      return response.data;
    },
    async fetchEmployeeKpiHistory(sibsId, period, signal) {
      if (typeof sibsId !== 'string' || !/^\d{1,15}$/.test(sibsId)) throw new Error('Invalid employee ID');
      const response = await transport.get(`${base}/employee-kpi/employees/${encodeURIComponent(sibsId)}/daily-history`, { ...options(signal), params: {year:period.year,month:period.month} });
      return response.data;
    },
    async fetchEmployeeKpiCoverage(period, signal) {
      const response = await transport.get(`${base}/employee-kpi/data-coverage`, { ...options(signal), params: reportParams(period) });
      return response.data;
    },
    async fetchEmployeeKpiConfiguration(signal) {
      const response = await transport.get(`${base}/employee-kpi/configuration`, options(signal));
      return response.data;
    },
    async refreshEmployeeKpi(period, signal) {
      const response = await transport.post(`${base}/employee-kpi/refresh`, reportParams(period), options(signal));
      return response.data;
    },
  };
}
