import {assertReportPeriod,assertDailyCounts,assertDailyScore} from './employeeDailyModel.js';
import { formatSummaryMetric, reportError } from './employeeSummaryModel.js';

// Presentation only: scoring, classification and ranking remain authoritative on the server.
export const KPI_COMPONENTS = [
  {key:'quality',label:'Quality Audit',actual:'qaScoreRatio',target:'qualityRatio',unit:'ratio'},
  {key:'documentedAht',label:'Documented AHT',actual:'documentedAhtSeconds',target:'documentedAhtSeconds',unit:'clock'},
  {key:'efficiency',label:'Efficiency',actual:'efficiencyRatio',target:'efficiencyRatio',unit:'ratio'},
  {key:'attendance',label:'Attendance',actual:'attendanceRatio',target:'attendanceRatio',unit:'ratio'},
  {key:'tardiness',label:'Tardiness / shortage',actual:'tardinessSeconds',target:null,unit:'hours'},
];
export const KPI_SORTS = [['totalPoints','KPI score'],['provisionalRank','Provisional rank'],['employeeName','Employee name'],['sibsId','SiBS ID'],['taskOrder','Task Order'],['classification','Classification']];
export const KPI_STATUSES = {PROVISIONAL_CANDIDATE:'Provisional candidate',REFERENCE_ONLY:'Reference only',INCOMPLETE:'Incomplete',NOT_APPLICABLE:'Not applicable',IN_PROGRESS:'In progress'};
const finite = v=>typeof v==='number'&&Number.isFinite(v);
const points = v=>v===null||finite(v)&&v>=0&&v<=100+1e-9;
const obj = v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const classifications = ['Very Satisfactory','Satisfactory','Unsatisfactory'];
const componentStates = ['PROVISIONAL_CANDIDATE','REFERENCE_ONLY','UNAVAILABLE'];
const actualKeys = ['qaScoreRatio','documentedAhtSeconds','efficiencyRatio','attendanceRatio','tardinessSeconds','scheduledSeconds','handledCalls','qaAuditCount'];
export function validateKpiResponse(response,month,date,management=false){
  assertReportPeriod(response,month,date);
  const data=response?.data,p=data?.pagination;
  const fail=()=>{throw new Error('Invalid Employee KPI response.');};
  if(response?.success!==true||response.period?.month!==month||response.officialPublicationAllowed!==false||!Array.isArray(data?.employees)||!Array.isArray(data?.taskOrders)||!p||!Number.isInteger(p.total)||p.total<0||!Number.isInteger(p.totalPages)||p.totalPages!==Math.ceil(p.total/p.pageSize)||!Number.isInteger(p.page)||p.page<1||!Number.isInteger(p.pageSize)||p.pageSize<1||p.pageSize>100||data.employees.length!==Math.min(p.pageSize,Math.max(0,p.total-(p.page-1)*p.pageSize))||data.rankingBasis!==(date?'DAILY_REFERENCE_MONITORING_NO_RANK':management?'AUTHORIZED_POPULATION_NO_RANK':'FULL_CALCULATED_POPULATION_NOT_FILTERED'))fail();
  const ids=new Set(),ranks=new Set();
  if(data.employees.length){
    const config=data.configuration;
    if(!obj(config?.weights)||!obj(config?.targets)||!obj(config?.thresholds)||KPI_COMPONENTS.some(c=>!finite(config.weights[c.key])||config.weights[c.key]<=0||config.weights[c.key]>100||(c.target&&(!finite(config.targets[c.target])||config.targets[c.target]<=0)))||!finite(config.thresholds.satisfactory)||!finite(config.thresholds.verySatisfactory))fail();
  }
  for(const row of data.employees){
    if(!row||typeof row.sibsId!=='string'||!/^\d{1,15}$/.test(row.sibsId)||ids.has(row.sibsId)||!Object.hasOwn(KPI_STATUSES,row.status)||row.officialScore!==null||!points(row.totalPoints)||!obj(row.actuals)||actualKeys.some(k=>row.actuals[k]!==null&&!finite(row.actuals[k]))||!obj(row.components)||!Array.isArray(row.issues))fail();
    ids.add(row.sibsId);
    for(const {key} of KPI_COMPONENTS){const c=row.components[key];if(!obj(c)||!points(c.points)||!finite(c.maxPoints)||c.maxPoints!==data.configuration.weights[key]||!componentStates.includes(c.status)||(c.reason!=null&&typeof c.reason!=='string')||(c.points===null)!==(c.status==='UNAVAILABLE')||(c.points!==null&&c.points>c.maxPoints+1e-9))fail();}
    const complete=KPI_COMPONENTS.every(c=>row.components[c.key].points!==null);
    if(!date&&['availableComponents','availableWeight','subtotalPoints'].some(k=>Object.hasOwn(row,k))){const available=KPI_COMPONENTS.map(c=>row.components[c.key]).filter(c=>finite(c.points));const weight=available.reduce((n,c)=>n+c.maxPoints,0),subtotal=available.reduce((n,c)=>n+c.points,0);if(row.availableComponents!==available.length||!finite(row.availableWeight)||Math.abs(row.availableWeight-weight)>1e-7||(available.length?(!finite(row.subtotalPoints)||Math.abs(row.subtotalPoints-subtotal)>1e-7):row.subtotalPoints!==null))fail();}
    if(date){assertDailyScore(row);if(row.status==='PROVISIONAL_CANDIDATE')fail();}
    if(['NOT_APPLICABLE','IN_PROGRESS'].includes(row.status)){if(!date||complete||row.totalPoints!==null||row.referenceClassification!==null||row.classification!=='Unverified'||row.provisionalRank!==null)fail();continue;}
    if(row.status==='PROVISIONAL_CANDIDATE'){
      if(!complete||row.totalPoints===null||!classifications.includes(row.classification)||row.referenceClassification!==row.classification||(management?row.provisionalRank!==null:!Number.isSafeInteger(row.provisionalRank)||row.provisionalRank<1||ranks.has(row.provisionalRank))||KPI_COMPONENTS.some(c=>row.components[c.key].status!=='PROVISIONAL_CANDIDATE'))fail();
      ranks.add(row.provisionalRank);
    }else if(row.provisionalRank!==null||row.classification!=='Unverified'||(row.status==='INCOMPLETE'?(complete||row.totalPoints!==null||row.referenceClassification!==null):(!complete||row.totalPoints===null||!classifications.includes(row.referenceClassification))))fail();
  }
  if(date)assertDailyCounts(data,true);
  return response;
}
export function formatKpiPoints(value){return formatSummaryMetric(value,'decimal');}
export function formatKpiActual(value,unit){const formatted=formatSummaryMetric(value,unit);return formatted==='—'||unit!=='hours'?formatted:`${formatted} hrs`;}
export function formatKpiTarget(component,configuration){
  if(!component.target)return '0.00 hrs'; // Phase 5 shortage target is fixed zero, not configurable.
  const v=configuration?.targets?.[component.target];return formatKpiActual(v,component.unit);
}
export function formatKpiTotal(value){const v=formatKpiPoints(value);return v==='—'?v:`${v}%`;}
export function kpiReportError(error){return reportError(error).replace('Employee Summary','Employee KPI');}
