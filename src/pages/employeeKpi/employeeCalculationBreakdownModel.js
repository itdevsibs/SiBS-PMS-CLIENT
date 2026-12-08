import {assertReportPeriod,assertDailyScore} from './employeeDailyModel.js';
import { SUMMARY_GROUPS, formatSummaryMetric, reportError } from './employeeSummaryModel.js';
import { KPI_COMPONENTS, KPI_STATUSES, formatKpiActual } from './employeeKpiModel.js';

const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const nullableNumber=v=>v===null||finite(v);
const definitions=Object.fromEntries(SUMMARY_GROUPS.flatMap(g=>g.columns).map(c=>[c.key,c]));
export function metricLabel(key){return definitions[key]?.label??key;}
export function metricValue(key,value){const unit=definitions[key]?.unit;return unit?formatKpiActual(value,unit):formatSummaryMetric(value,'decimal');}
export function validateBreakdownResponse(response,selection){
  assertReportPeriod(response,selection.month,selection.date);
  const s=response?.data?.summary,k=response?.data?.kpi;
  const fail=()=>{throw new Error('Invalid employee calculation breakdown.');};
  if(response?.success!==true||response.period?.month!==selection.month||response.officialPublicationAllowed!==false||!obj(s)||!obj(k)||s.sibsId!==selection.sibsId||k.sibsId!==selection.sibsId||s.taskOrder!==k.taskOrder||k.officialScore!==null||!obj(s.metrics)||!obj(s.metricEvidence)||!Array.isArray(s.issues)||!Array.isArray(k.issues)||!obj(k.components)||!Object.hasOwn(KPI_STATUSES,k.status)||!nullableNumber(k.totalPoints))fail();
  if(Object.keys(definitions).some(key=>!nullableNumber(s.metrics[key])||!obj(s.metricEvidence[key])||typeof s.metricEvidence[key].basis!=='string'||!['PROVISIONAL_CANDIDATE','OBSERVED_PARTIAL','UNAVAILABLE'].includes(s.metricEvidence[key].status)))fail();
  if(s.sourceEvidence!=null&&(!obj(s.sourceEvidence)||s.sourceEvidence.sibsId!==selection.sibsId))fail();
  const ts=s.timesheetEvidence;
  if(!obj(ts)||ts.sibsId!==selection.sibsId||ts.period?.month!==selection.month||ts.taskOrder!==s.taskOrder||!Array.isArray(ts.days)||ts.days.length>31)fail();
  const seen=new Set();for(const d of ts.days){if(!obj(d)||typeof d.workDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.workDate)||!d.workDate.startsWith(selection.month+'-')||seen.has(d.workDate)||!Array.isArray(d.issues)||['scheduledSeconds','renderedSeconds','regularSeconds','calculatedOvertimeSeconds','referenceOtSeconds'].some(key=>!nullableNumber(d[key])))fail();seen.add(d.workDate);}
  for(const {key} of KPI_COMPONENTS){const c=k.components[key];if(!obj(c)||!nullableNumber(c.points)||!finite(c.maxPoints)||c.maxPoints<=0||c.maxPoints>100||(c.points!==null&&(c.points<0||c.points>c.maxPoints+1e-9))||!['PROVISIONAL_CANDIDATE','REFERENCE_ONLY','UNAVAILABLE'].includes(c.status)||(c.points===null)!==(c.status==='UNAVAILABLE')||typeof c.formula!=='string'||!obj(c.inputs)||Object.entries(c.inputs).some(([name,input])=>!Object.hasOwn(definitions,name)||!obj(input)||!nullableNumber(input.value)))fail();}
  const complete=KPI_COMPONENTS.every(c=>k.components[c.key].points!==null);
  const labels=['Very Satisfactory','Satisfactory','Unsatisfactory'];
  if(k.totalPoints!==null&&(k.totalPoints<0||k.totalPoints>100+1e-9))fail();
  if(selection.date){assertDailyScore(k);if(s.dailyStatus!==k.dailyStatus||ts.days.some(d=>d.workDate!==selection.date))fail();}
  if(['NOT_APPLICABLE','IN_PROGRESS'].includes(k.status)){if(!selection.date||complete||k.totalPoints!==null||k.referenceClassification!==null||k.classification!=='Unverified'||k.provisionalRank!==null)fail();return response;}
  if(k.status==='PROVISIONAL_CANDIDATE'){if(!complete||k.totalPoints===null||!labels.includes(k.classification)||k.referenceClassification!==k.classification||!Number.isSafeInteger(k.provisionalRank)||k.provisionalRank<1||KPI_COMPONENTS.some(c=>k.components[c.key].status!=='PROVISIONAL_CANDIDATE'))fail();}
  else if(k.provisionalRank!==null||k.classification!=='Unverified'||(k.status==='INCOMPLETE'?(complete||k.totalPoints!==null||k.referenceClassification!==null):(!complete||k.totalPoints===null||!labels.includes(k.referenceClassification))))fail();
  return response;
}
export function snapshotRelation(selection,response){const a=selection.calculatedAt,b=response?.cache?.calculatedAt;return !a||!b?'UNKNOWN':a===b?'SAME':'CHANGED';}
export function breakdownError(error){return error?.response?.status===404?'This employee is no longer available in the report population. Close the breakdown and reload the report.':reportError(error).replace('Employee Summary','employee calculation breakdown');}
export function safeIssue(issue){if(typeof issue==='string')return issue;return [issue?.code,issue?.metric??issue?.component].filter(v=>typeof v==='string').join(' · ')||'Unspecified evidence issue';}
// Only explicitly selected employee-level aggregated source fields are presented. No raw payload dump.
const sourceFields=[['handledCalls','Handled calls','count'],['ringingSeconds','Ringing time','hours'],['handlingSeconds','Handling time','hours'],['idleSeconds','Idle time','hours'],['shrinkageSeconds','Shrinkage','hours'],['answeredCalls','Answered calls','count'],['handledChats','Handled chats','count'],['adjustedSecondsCandidate','Adjusted handling','hours'],['validAdjustmentRows','Valid adjustment rows','count'],['invalidIntervals','Invalid intervals','count'],['duplicateIds','Duplicate IDs','count'],['missingDuration','Missing duration','count'],['eligibleCalls','Eligible calls','count'],['ahtSeconds','AHT','clock'],['currentCanonicalCount','Current canonical count','count'],['observedHistoricalCandidateCount','Historical candidate count','count'],['auditCount','Audit count','count'],['validScores','Valid scores','count'],['averageScore','Average score','ratio'],['missingCallCaseIds','Missing call/case IDs','count'],['stateRows','State rows','count'],['excludedNonStateRows','Excluded non-state rows','count'],['excludedRows','Excluded session rows','count'],['excludedInvalidStateRows','Excluded invalid state rows','count'],['rows','Rows','count']];
export function operationalSections(source){
  if(!obj(source))return [];
  const sections=[...['FUSECOM','FUSENET','HERODASH'].map(s=>[`${s} occupancy`,source.occupancy?.[s]]),['HeroDash performance by skill',source.heroDashPerformance],['HeroDash activity',source.heroDashActivity],['Documented calls',source.documentedCalls],['Emails',source.emails],...['FUSECOM','FUSENET','HERODASH'].map(s=>[`${s} chats`,source.chats?.[s]]),['Quality audits',source.quality]];
  return sections.map(([label,r])=>({label,status:typeof r?.status==='string'?r.status:null,batchIds:Array.isArray(r?.batchIds)?r.batchIds.filter(v=>typeof v==='string'&&/^\d+$/.test(v)):[],issues:Array.isArray(r?.issues)?r.issues.map(safeIssue):[],values:[...sourceFields.filter(([k])=>obj(r)&&Object.hasOwn(r,k)).map(([k,label,unit])=>({label,value:formatKpiActual(r[k],unit)})),...['excludedGroups','excludedRows','supersededGrainGroups','supersededGrainRows'].filter(k=>obj(r?.coverageResolution)&&Object.hasOwn(r.coverageResolution,k)).map(k=>({label:({excludedGroups:'Excluded coverage groups',excludedRows:'Excluded coverage rows',supersededGrainGroups:'Superseded grain groups',supersededGrainRows:'Superseded grain rows'})[k],value:formatKpiActual(r.coverageResolution[k],'count')})),...['available','onTask','bioBreak','training'].filter(k=>obj(r?.[k])).map(k=>({label:k,value:formatKpiActual(r[k].seconds,'hours')}))],method:typeof r?.method==='string'?r.method:typeof r?.dateBasis==='string'?r.dateBasis:null}));
}
export function currentScoringConfiguration(response){const c=response?.data?.scoring;if(response?.success!==true||response.data?.officialPublicationAllowed!==false||!obj(c?.targets)||KPI_COMPONENTS.some(x=>x.target&&(!finite(c.targets[x.target])||c.targets[x.target]<=0)))return null;return c;}
