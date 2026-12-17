import api from './api-template';
import { createEmployeeKpiApi } from './employeeKpiApiContract.js';
export const { fetchManagementOperationalReport, fetchEmployeeSummary, fetchEmployeeKpi, fetchEmployeeIncentives, fetchEmployeeKpiDetail, fetchEmployeeKpiHistory, fetchEmployeeKpiConfiguration, fetchEmployeeKpiCoverage, refreshEmployeeKpi } = createEmployeeKpiApi(api);
