import api from './api-template';
import { createEmployeeKpiApi } from './employeeKpiApiContract.js';
export const { fetchEmployeeSummary, fetchEmployeeKpi, fetchEmployeeIncentives, fetchEmployeeKpiDetail, fetchEmployeeKpiHistory, fetchEmployeeKpiConfiguration, fetchEmployeeKpiCoverage, refreshEmployeeKpi } = createEmployeeKpiApi(api);
