import {assertReportPeriod,assertDailyRow,assertDailyCounts} from './employeeDailyModel.js';
// Display metadata only. All numerical business calculations stay on the server.
const field = (key, label, unit = 'count') => ({ key, label, unit });
export const SUMMARY_GROUPS = [
  { label: 'Productivity', columns: [
    field('handledEmails','Handled emails'), field('emailHandlingSeconds','Email handling','hours'),
    field('handledCalls','Handled calls'), field('callHandlingSeconds','Call handling','hours'),
    field('generalAhtSeconds','General AHT','clock'), field('documentedCalls','Documented calls'),
    field('documentedHandlingSeconds','Documented handling','hours'), field('documentedAhtSeconds','Documented AHT','clock'),
    field('handledChats','Handled chats'), field('chatHandlingSeconds','Chat handling','hours'),
    field('totalWorkSeconds','Total work time','hours'), field('qaAuditCount','QA audits'), field('qaScoreRatio','QA score','ratio'),
  ]},
  { label: 'Occupancy & utilization', columns: [
    field('availableIdleSeconds','Available idle','hours'), field('trueAvailableSeconds','True available','hours'),
    field('shrinkageSeconds','In-shrinkage','hours'), field('occupancyRatio','Occupancy','ratio'),
    field('utilizationRatio','Utilization','ratio'), field('phoneOccupancyRatio','Phone occupancy','ratio'),
    field('availableShiftSeconds','Available shift','hours'), field('remainingAvailableSeconds','Remaining available','hours'),
    field('emailOccupancyRatio','Email occupancy','ratio'), field('finalOccupancyRatio','Final occupancy','ratio'),
  ]},
  { label: 'Workforce', columns: [
    field('scheduledSeconds','Scheduled hours','hours'), field('regularActualSeconds','Regular actual hours','hours'),
    field('actualHoursLessTrainingSeconds','Actual hrs (less training)','hours'), field('actualHoursHeroDashSeconds','HeroDash actual hours (unverified)','hours'),
    field('calculatedOvertimeSeconds','Calculated overtime','hours'), field('referenceOtSeconds','Reference overtime','hours'),
    field('actualIncludingCalculatedOtCandidateSeconds','Actual incl. calculated OT (candidate)','hours'),
    field('workingDays','Working days'), field('presentDays','Present days'), field('attendanceRatio','Attendance','ratio'),
    field('tardinessSeconds','Tardiness / shortage','hours'),
  ]},
  { label: 'Efficiency', columns: [
    field('ringingSeconds','Ringing time','hours'), field('phoneSeconds','Phone hours','hours'),
    field('productiveShiftSeconds','Productive shift','hours'), field('remainingShiftSeconds','Remaining shift','hours'),
    field('expectedEmails','Expected emails','decimal'), field('actualEmailOccupancyRatio','Actual email occupancy','ratio'),
    field('efficiencyRatio','Efficiency','ratio'),
  ]},
  ...[['fusecom','FuseCom'],['fusenet','FuseNet'],['herodash','HeroDash']].map(([prefix,label])=>({label,columns:[
    field(`${prefix}HandledCalls`,'Handled calls'),field(`${prefix}RingingSeconds`,'Ringing time','hours'),
    field(`${prefix}HandlingSeconds`,'Call handling','hours'),
    ...(prefix==='herodash'?[field('herodashAvailableSeconds','Available','hours'),field('herodashOnTaskSeconds','On task','hours'),field('herodashBioBreakSeconds','Bio break','hours'),field('herodashTrainingSeconds','Training','hours')]:[field(`${prefix}IdleSeconds`,'Idle','hours'),field(`${prefix}ShrinkageSeconds`,'Shrinkage','hours')]),
    field(`${prefix}HandledChats`,'Handled chats'),field(`${prefix}ChatHandlingSeconds`,'Chat handling','hours'),
  ]})),
];
const all = SUMMARY_GROUPS.flatMap(g=>g.columns);
const overview = ['handledEmails','handledCalls','documentedCalls','documentedAhtSeconds','handledChats','qaScoreRatio','occupancyRatio','utilizationRatio','scheduledSeconds','regularActualSeconds','attendanceRatio','tardinessSeconds','efficiencyRatio'];
export const SUMMARY_VIEWS = [{key:'overview',label:'Overview',columns:overview.map(k=>all.find(c=>c.key===k))}, ...SUMMARY_GROUPS.map((g,i)=>({key:`group-${i}`,label:g.label,columns:g.columns})), {key:'all',label:'All metrics',columns:all.map(c=>({...c,label:SUMMARY_GROUPS.find(g=>g.columns.includes(c)).label+' · '+c.label}))}];
export const SUMMARY_SORTS = [['employeeName','Employee name'],['sibsId','SiBS ID'],['taskOrder','Task Order'],['handledEmails','Handled emails'],['handledCalls','Handled calls'],['handledChats','Handled chats'],['documentedAhtSeconds','Documented AHT'],['occupancyRatio','Occupancy'],['utilizationRatio','Utilization'],['attendanceRatio','Attendance'],['efficiencyRatio','Efficiency']];
export function manilaMonth(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit'}).formatToParts(date);
  return `${p.find(x=>x.type==='year').value}-${p.find(x=>x.type==='month').value}`;
}
export function periodParams(month, max = manilaMonth()) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || month > max) throw new Error('Invalid reporting month.');
  return {year:Number(month.slice(0,4)),month:Number(month.slice(5))};
}
const numeric = (v,d=2) => v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
export function formatSummaryMetric(value, unit) {
  if (typeof value!=='number' || !Number.isFinite(value)) return '—';
  if (unit==='ratio') return `${numeric(value*100)}%`;
  if (unit==='hours') return numeric(value/3600);
  if (unit==='clock') {const s=Math.round(Math.abs(value));return `${value<0?'−':''}${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}
  return numeric(value,unit==='count'?0:2);
}
export function validateSummaryResponse(response, month, date) {
  assertReportPeriod(response,month,date);
  const data=response?.data, p=data?.pagination;
  if (response?.success!==true || response.period?.month!==month || !Array.isArray(data?.employees) || !Array.isArray(data?.taskOrders) || !p || !Number.isInteger(p.total) || p.total<0 || !Number.isInteger(p.totalPages) || p.totalPages<0 || !Number.isInteger(p.page) || p.page<1 || !Number.isInteger(p.pageSize) || p.pageSize<1 || response.officialPublicationAllowed!==false) throw new Error('Invalid Employee Summary response.');
  const ids=new Set();
  for(const row of data.employees){
    if(!row||typeof row.sibsId!=='string'||!/^\d{1,15}$/.test(row.sibsId)||ids.has(row.sibsId)||!row.metrics||typeof row.metrics!=='object'||Array.isArray(row.metrics)||!Array.isArray(row.issues))throw new Error('Invalid Employee Summary row.');
    if(date)assertDailyRow(row);
    ids.add(row.sibsId);
  }
  if(data.employees.length>p.pageSize||data.employees.length>p.total)throw new Error('Invalid Employee Summary pagination.');
  if(date)assertDailyCounts(data);
  return response;
}
export function reportError(error) {
  const status=error?.response?.status;
  if(status===401) return 'Your session has expired. Sign in again.';
  if(status===403) return 'You do not have access to individual US Visa employee reports.';
  if(status===409) return 'Source data changed during calculation. Retry the report.';
  if(status===503) return 'Report calculation is busy or exceeds its configured limits. Retry shortly.';
  if(error?.code==='ECONNABORTED'||error?.code==='ETIMEDOUT') return 'The report request timed out. The server may still be calculating; retry later.';
  return status===400?'Invalid reporting parameters. Check the selected reporting period and filters.':'Unable to retrieve Employee Summary. Retry the request.';
}
