import {assertReportPeriod,DAILY_STATUSES} from './employeeDailyModel.js';
import {SUMMARY_GROUPS} from './employeeSummaryModel.js';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const dateMs=v=>typeof v==='string'&&v?Date.parse(v):NaN;
export const SOURCE_LABELS={fusecomOccupancy:'FuseCom occupancy',fusenetOccupancy:'FuseNet occupancy',herodashOccupancy:'HeroDash occupancy',herodashPerformance:'HeroDash performance by skill',herodashActivity:'HeroDash activity',documentedCalls:'Documented calls',emails:'Emails (historical candidates)',fusecomChats:'FuseCom chats',fusenetChats:'FuseNet chats',herodashChats:'HeroDash chats',quality:'Quality audits'};
export const EXCLUSION_LABELS={INVALID_EMPLOYEE_ID:'Invalid employee ID',DUPLICATE_LEDGER_IDENTITY:'Duplicate ledger identity',UNVERIFIED_AGENT_IDENTITY_OR_ROLE:'Agent identity or role not verified',CONFLICTING_KRONOS_EMPLOYEE_ID:'Conflicting Kronos employee ID',UNVERIFIED_TASK_ORDER:'Task Order not verified',UNVERIFIED_EMPLOYMENT_DATES:'Employment dates not verified',UNVERIFIED_ACCOUNT_MEMBERSHIP_FOR_PERIOD:'Account membership not verified for period',OUTSIDE_ELIGIBILITY_WINDOW:'Outside eligibility dates',OTHER:'Other exclusion reason'};
export const BATCH_LABELS={FUSECOM_AGENT_OCCUPANCY:'FuseCom occupancy',FUSENET_AGENT_OCCUPANCY:'FuseNet occupancy',HERODASH_AGENT_OCCUPANCY:'HeroDash occupancy',HERODASH_AGENT_PERFORMANCE_BY_SKILL:'HeroDash performance by skill'};
export const statusLabel=v=>typeof v==='string'?v.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()):'Unavailable';
export const formatCount=v=>count(v)?v.toLocaleString('en-US'):'—';
export function formatStamp(v){const ms=typeof v==='number'?v:dateMs(v);return Number.isFinite(ms)?new Date(ms).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}):'—';}
export function freshness(cache,now=Date.now()){
  const expiry=dateMs(cache?.expiresAt);
  return {label:!Number.isFinite(expiry)?'Expiry unknown':cache?.stored===false?'Not retained':expiry<=now?'Cache expired':'Within cache TTL',expired:Number.isFinite(expiry)&&expiry<=now};
}
export function compareCoverage(report,coverage){const a=dateMs(report?.cache?.calculatedAt),b=dateMs(coverage?.cache?.calculatedAt);if(!Number.isFinite(a)||!Number.isFinite(b))return 'UNKNOWN';return a===b&&report.asOfManilaDate===coverage.asOfManilaDate&&report.reportMode===coverage.reportMode&&report.reportDate===coverage.reportDate?'MATCH':'CHANGED';}
export function validateCoverageResponse(response,month,date){
  assertReportPeriod(response,month,date);
  const d=response?.data,p=d?.population;
  if(response?.success!==true||response.period?.month!==month||response.officialPublicationAllowed!==false||!obj(p)||!count(p.candidateCount)||!count(p.excludedCount)||!Array.isArray(d.batchDiscovery?.groups)||!Array.isArray(d.workforce)||!obj(d.metricCoverage))throw Error('Invalid report coverage response');
  for(const g of d.batchDiscovery.groups)if(!obj(g)||typeof g.profile!=='string'||(g.candidates!==undefined&&(!Array.isArray(g.candidates)||g.candidates.some(c=>!obj(c)))))throw Error('Invalid batch discovery');
  for(const c of Object.values(d.metricCoverage))if(!obj(c)||!count(c.available)||!count(c.unavailable)||c.available+c.unavailable!==p.candidateCount||(c.observedPartial!==undefined&&(!count(c.observedPartial)||c.observedPartial>c.available)))throw Error('Invalid metric coverage');
  if(d.exclusionReasons!==undefined&&(!Array.isArray(d.exclusionReasons)||d.exclusionReasons.some(r=>!obj(r)||!Object.hasOwn(EXCLUSION_LABELS,r.reason)||!count(r.count))||new Set(d.exclusionReasons.map(r=>r.reason)).size!==d.exclusionReasons.length||d.exclusionReasons.reduce((n,r)=>n+r.count,0)!==p.excludedCount))throw Error('Invalid exclusion counts');
  if(d.evaluatedEmployeeCount!==undefined&&(!count(d.evaluatedEmployeeCount)||d.evaluatedEmployeeCount!==p.candidateCount))throw Error('Invalid evaluated population');
  if(d.operationalCoverage!==undefined&&(!obj(d.operationalCoverage)||Object.keys(SOURCE_LABELS).some(k=>{const v=d.operationalCoverage[k];return !obj(v)||['observed','noRows','reviewRequired','unreported'].some(k=>!count(v[k]))||v.observed+v.noRows+v.reviewRequired+v.unreported!==d.evaluatedEmployeeCount;})))throw Error('Invalid operational coverage');
  if(d.scoreCoverage!==undefined){const s=d.scoreCoverage;if(!obj(s)||['evaluated','numerical','provisional','referenceOnly','incomplete'].some(k=>!count(s[k]))||s.evaluated!==p.candidateCount||s.provisional+s.referenceOnly+s.incomplete+(date?Object.entries(d.dailyStatuses??{}).filter(([k])=>['LEAVE','REST_DAY','RDOT','IN_PROGRESS'].includes(k)).reduce((n,[,v])=>n+v,0):0)!==s.evaluated||s.numerical!==s.provisional+s.referenceOnly)throw Error('Invalid score coverage');}
  if(date&&(!obj(d.dailyStatuses)||Object.entries(d.dailyStatuses).some(([k,v])=>!Object.hasOwn(DAILY_STATUSES,k)||!count(v))||Object.values(d.dailyStatuses).reduce((n,v)=>n+v,0)!==p.candidateCount))throw Error('Invalid daily coverage counts');
  const ids=new Set();for(const e of d.workforce){if(!obj(e)||typeof e.sibsId!=='string'||!/^\d{1,15}$/.test(e.sibsId)||ids.has(e.sibsId)||!obj(e.coverage))throw Error('Invalid workforce coverage');ids.add(e.sibsId);}if(ids.size>p.candidateCount)throw Error('Invalid workforce population');
  return response;
}
// Counts only evidence availability, never KPI values. Missing categories are not zero.
export function metricGroups(coverage){return SUMMARY_GROUPS.map(g=>({label:g.label,metrics:g.columns.map(c=>({key:c.key,label:c.label,...(coverage?.[c.key]??{available:null,unavailable:null})}))}));}
export function workforceCounts(d){return ['schedule','attendance','leave'].map(key=>{const out={key,withRows:0,empty:0,unavailable:0,unreported:d.population.candidateCount};for(const e of d.workforce){const c=e.coverage[key];if(c?.status==='FETCHED'&&count(c.rows)){out[c.rows===0?'empty':'withRows']++;out.unreported--;}else if(c?.status==='UNAVAILABLE'){out.unavailable++;out.unreported--;}}return out;});}
export function coverageError(error){const s=error?.response?.status;if(s===401)return 'Session expired. Sign in again.';if(s===403)return 'You do not have access to report diagnostics.';if(s===409)return 'Source data changed during calculation. Retry diagnostics or reload the report.';if(s===503)return 'Report calculation capacity is busy. Retry diagnostics.';return 'Unable to retrieve data coverage. Retry diagnostics.';}

// Display server-authoritative inclusive dates, never infer the cutoff from the browser clock.
const isoDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function reportingWindowLabel(report){
 const w=report?.reportWindow,p=report?.period;
 if(report?.reportMode==='DAILY'&&isoDay(report.reportDate)&&w?.from===report.reportDate&&w?.last===report.reportDate)return `Selected date: ${report.reportDate} (Manila)`;
 if(!w||!p||w.month!==p.month||!isoDay(w.from)||!isoDay(w.last)||w.from!==p.from||w.last>p.last||w.last<w.from)return null;
 return `${w.last<p.last?'Month to date':'Selected month'}: ${w.from} to ${w.last} (inclusive)`;
}
export function employeeWindowLabel(eligibility,report){
 const w=report?.reportWindow,e=eligibility;
 if(!reportingWindowLabel(report)||!isoDay(e?.from)||!isoDay(e?.to)||e.from<w.from||e.to>w.last||e.from>e.to||e.from===w.from&&e.to===w.last)return null;
 return `Eligible: ${e.from} to ${e.to}`;
}

// Historical snapshot timings and source counters, not the current HTTP latency.
export const formatDurationMs=v=>count(v)?(v<1000?`${v} ms`:`${(v/1000).toFixed(2)} s`):'—';
export function cacheRetryLabel(cache){
 if(cache?.degraded!==true)return cache?.degraded===false?'Normal freshness policy':'Unknown';
 return cache.retryRecommended===true?'Short retry window — retrieval incomplete':cache.retryRecommended===false?'Normal freshness window — evidence needs review':'Limited coverage — retry policy unknown';
}
export function performanceFacts(response){
 const w=response?.data?.workforceRetrieval,c=response?.cache;
 return [['Snapshot calculation',formatDurationMs(c?.buildMs)],['Workforce retrieval',formatDurationMs(w?.retrievalElapsedMs)],['Schedule requests',formatCount(w?.scheduleRequests)],['Schedule cache hits',formatCount(w?.scheduleCacheHits)],['Schedule cache misses',formatCount(w?.scheduleCacheMisses)],['Schedule retries',formatCount(w?.scheduleRetries)],['Schedule failures',formatCount(w?.scheduleFailures)],['Leave requests',formatCount(w?.leaveRequests)]];
}
