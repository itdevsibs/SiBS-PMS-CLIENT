import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEmployeeKpiApi} from '../src/lib/axios/employeeKpiApiContract.js';
import {SUMMARY_GROUPS} from '../src/pages/employeeKpi/employeeSummaryModel.js';
import {KPI_COMPONENTS} from '../src/pages/employeeKpi/employeeKpiModel.js';
import {validateBreakdownResponse,snapshotRelation,breakdownError,safeIssue,metricLabel,metricValue,operationalSections,currentScoringConfiguration,operationalSummaryDashboard} from '../src/pages/employeeKpi/employeeCalculationBreakdownModel.js';
const selection={sibsId:'4768',month:'2026-10',calculatedAt:'2026-12-03T01:00:00.000Z'};
const weights={quality:25,documentedAht:15,efficiency:20,attendance:20,tardiness:20};
const targets={qualityRatio:.85,documentedAhtSeconds:360,efficiencyRatio:.85,attendanceRatio:.97};
function fixture(status='REFERENCE_ONLY'){
  const metrics=Object.fromEntries(SUMMARY_GROUPS.flatMap(g=>g.columns).map(c=>[c.key,null]));
  Object.assign(metrics,{qaScoreRatio:.9908,qaAuditCount:10,documentedAhtSeconds:317.43,efficiencyRatio:.3969090414,remainingShiftSeconds:-145692,expectedEmails:-607.05,attendanceRatio:1,tardinessSeconds:0});
  const metricEvidence=Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,{status:v===null?'UNAVAILABLE':'PROVISIONAL_CANDIDATE',basis:'Fixture formula',dependencies:[]} ]));
  const components=Object.fromEntries(KPI_COMPONENTS.map(c=>[c.key,{points:weights[c.key],maxPoints:weights[c.key],status:'PROVISIONAL_CANDIDATE',reason:null,formula:'Fixture scoring rule',inputs:{[c.actual]:{value:metrics[c.actual],evidence:metricEvidence[c.actual]}}}]));
  if(status==='REFERENCE_ONLY')Object.assign(components.efficiency,{points:9.33903626810202,status:'REFERENCE_ONLY',reason:'EFFICIENCY_REFERENCE_ONLY'});
  if(status==='INCOMPLETE')Object.assign(components.quality,{points:null,status:'UNAVAILABLE',reason:'QA_EVIDENCE_UNAVAILABLE'});
  const day={workDate:'2026-10-01',mode:'Working',finalTag:null,scheduledSeconds:28800,renderedSeconds:null,regularSeconds:null,calculatedOvertimeSeconds:0,referenceOtSeconds:null,issues:['BREAK_DURATION_UNVERIFIED'],source:{scheduleRows:1,attendanceRows:1}};
  return {success:true,officialPublicationAllowed:false,period:{month:selection.month},cache:{calculatedAt:selection.calculatedAt},data:{summary:{sibsId:selection.sibsId,taskOrder:'TO10',employeeName:'Fixture employee',metrics,metricEvidence,issues:[{code:'NEGATIVE_REFERENCE_INTERMEDIATE',metric:'remainingShiftSeconds'}],sourceEvidence:{sibsId:selection.sibsId,emails:{currentCanonicalCount:0,observedHistoricalCandidateCount:null}},timesheetEvidence:{sibsId:selection.sibsId,taskOrder:'TO10',period:{month:selection.month},days:[day],issues:[]}},kpi:{sibsId:selection.sibsId,taskOrder:'TO10',officialScore:null,components,status,totalPoints:status==='INCOMPLETE'?null:status==='REFERENCE_ONLY'?89.33903626810202:100,classification:status==='PROVISIONAL_CANDIDATE'?'Very Satisfactory':'Unverified',referenceClassification:status==='INCOMPLETE'?null:status==='REFERENCE_ONLY'?'Satisfactory':'Very Satisfactory',provisionalRank:status==='PROVISIONAL_CANDIDATE'?2:null,issues:[]}}};
}
test('detail contract accepts all three provisional statuses and preserves server score and rank',()=>{for(const status of ['REFERENCE_ONLY','INCOMPLETE','PROVISIONAL_CANDIDATE']){const f=fixture(status);assert.equal(validateBreakdownResponse(f,selection),f);}assert.equal(fixture().data.kpi.provisionalRank,null);assert.equal(fixture().data.kpi.totalPoints,89.33903626810202);});
test('reject mismatched reporting month, employee, source identity, timesheet identity or Task Order',()=>{for(const edit of [f=>f.period.month='2026-11',f=>f.data.summary.sibsId='12',f=>f.data.kpi.sibsId='12',f=>f.data.summary.sourceEvidence.sibsId='12',f=>f.data.summary.timesheetEvidence.sibsId='12',f=>f.data.summary.timesheetEvidence.period.month='2026-11',f=>f.data.kpi.taskOrder='TO99']){const f=fixture();edit(f);assert.throws(()=>validateBreakdownResponse(f,selection));}});
test('reject publication, official score, rank for reference only, malformed total',()=>{for(const edit of [f=>f.officialPublicationAllowed=true,f=>f.data.kpi.officialScore=90,f=>f.data.kpi.provisionalRank=1,f=>f.data.kpi.totalPoints=NaN,f=>f.data.kpi.classification='Satisfactory']){const f=fixture();edit(f);assert.throws(()=>validateBreakdownResponse(f,selection));}});
test('reject missing metric evidence, missing component, inconsistent component status and nonnumeric inputs',()=>{for(const edit of [f=>delete f.data.summary.metricEvidence.qaScoreRatio,f=>delete f.data.summary.metrics.handledEmails,f=>delete f.data.kpi.components.quality,f=>f.data.kpi.components.quality.points=null,f=>f.data.kpi.components.quality.points=99,f=>f.data.kpi.components.quality.inputs.qaScoreRatio.value='0.99']){const f=fixture();edit(f);assert.throws(()=>validateBreakdownResponse(f,selection));}});
test('daily evidence retains zero vs missing and rejects duplicate or out-of-month dates',()=>{const f=fixture();assert.equal(validateBreakdownResponse(f,selection).data.summary.timesheetEvidence.days[0].calculatedOvertimeSeconds,0);assert.equal(f.data.summary.timesheetEvidence.days[0].regularSeconds,null);f.data.summary.timesheetEvidence.days.push(f.data.summary.timesheetEvidence.days[0]);assert.throws(()=>validateBreakdownResponse(f,selection));const b=fixture();b.data.summary.timesheetEvidence.days[0].workDate='2026-11-01';assert.throws(()=>validateBreakdownResponse(b,selection));});
test('unavailable operational evidence is allowed and not zero-filled',()=>{const f=fixture();f.data.summary.sourceEvidence=null;assert.equal(validateBreakdownResponse(f,selection),f);assert.deepEqual(operationalSections(null),[]);});
test('operational evidence uses allowlisted aggregates, preserves zero and never renders raw payload fields',()=>{const s=operationalSections({emails:{currentCanonicalCount:0,observedHistoricalCandidateCount:null,rawPayload:'private'},occupancy:{FUSECOM:{status:'OBSERVED',batchIds:['364','not-a-batch'],handledCalls:0,handlingSeconds:3600,issues:['REVIEW'],secret:'private'}}});assert.equal(s.length,11);assert.deepEqual(s[0].batchIds,['364']);assert.deepEqual(s[0].values,[{label:'Handled calls',value:'0'},{label:'Handling time',value:'1.00 hrs'}]);assert.deepEqual(s.find(x=>x.label==='Emails').values,[{label:'Current canonical count',value:'0'},{label:'Historical candidate count',value:'—'}]);assert.doesNotMatch(JSON.stringify(s),/private|rawPayload|secret/);});
test('metric formatting preserves negatives, unavailable values, ratios, durations and zero',()=>{assert.equal(metricValue('remainingShiftSeconds',-3600),'-1.00 hrs');assert.equal(metricValue('qaScoreRatio',.99),'99.00%');assert.equal(metricValue('documentedAhtSeconds',317.43),'5:17');assert.equal(metricValue('handledEmails',null),'—');assert.equal(metricValue('handledEmails',0),'0');assert.equal(metricLabel('handledEmails'),'Handled emails');});
test('detect differing or absent report calculation timestamps without assuming exact snapshot identity',()=>{assert.equal(snapshotRelation(selection,fixture()),'SAME');const f=fixture();f.cache.calculatedAt='2026-12-03T01:01:00.000Z';assert.equal(snapshotRelation(selection,f),'CHANGED');assert.equal(snapshotRelation(selection,{}),'UNKNOWN');});
test('read-only current target configuration is optional and rejects invalid values',()=>{const f={success:true,data:{officialPublicationAllowed:false,scoring:{targets}}};assert.deepEqual(currentScoringConfiguration(f),f.data.scoring);assert.equal(currentScoringConfiguration({}),null);assert.equal(currentScoringConfiguration({...f,data:{...f.data,scoring:{targets:{...targets,qualityRatio:0}}}}),null);});
test('detail and configuration requests use strict period-only query, authenticated transport and cancellation',async()=>{const calls=[];const api=createEmployeeKpiApi({get:async(...args)=>{calls.push(args);return {data:fixture()};}});const signal=new AbortController().signal;await api.fetchEmployeeKpiDetail('4768',{year:2026,month:10,taskOrder:'TO10'},signal);await api.fetchEmployeeKpiConfiguration(signal);assert.deepEqual(calls,[['/kpis/us-visa/employee-kpi/employees/4768',{signal,timeout:180000,skipCacheBust:true,params:{year:2026,month:10}}],['/kpis/us-visa/employee-kpi/configuration',{signal,timeout:180000,skipCacheBust:true}]]);await assert.rejects(api.fetchEmployeeKpiDetail('../secret',{year:2026,month:10},signal));assert.equal(calls.length,2);});
test('sanitized failure and issue presentation do not dump exception or source details',()=>{assert.match(breakdownError({response:{status:404}}),/no longer available/);assert.match(breakdownError({response:{status:403}}),/do not have access/);assert.doesNotMatch(breakdownError(new Error('secret')),/secret/);assert.equal(safeIssue({code:'REVIEW',metric:'a',detail:'private'}),'REVIEW · a');});
test('consolidated KPI page uses on-demand modal scoped to request key and selected employee; modal has cancellation and native focus handling (static)',()=>{for(const file of ['EmployeeKpiPage.jsx']){const source=readFileSync(new URL(file,import.meta.url),'utf8');for(const text of ['EmployeeCalculationBreakdownModal','selectedEmployee?.requestKey===requestKey','setSelectedEmployee(null)','sibsId:row.sibsId,requestKey,month','aria-label={`View calculation breakdown'])assert.ok(source.includes(text),text);}const modal=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');for(const text of ['el.showModal()','previous.focus()','controller.abort()','onCancel=','validateBreakdownResponse(r,selection)','snapshotRelation(selection,r)','formatKpiTotal(kpi.totalPoints)','v.formula','s.timesheetEvidence'])assert.ok(modal.includes(text),text);assert.doesNotMatch(modal,/localStorage|sessionStorage|dangerouslySetInnerHTML|JSON\.stringify/);});

test('observed partial summary evidence is accepted without relabeling it complete',()=>{const f=fixture();f.data.summary.metrics.handledCalls=11;f.data.summary.metricEvidence.handledCalls={status:'OBSERVED_PARTIAL',basis:'Observed platform subtotal'};assert.equal(validateBreakdownResponse(f,selection).data.summary.metricEvidence.handledCalls.status,'OBSERVED_PARTIAL');});

test('operational breakdown exposes excluded coverage counts without raw payloads',()=>{const r=operationalSections({occupancy:{HERODASH:{status:'INCOMPLETE',coverageResolution:{excludedRows:3,excludedGroups:2,private:'secret'}}}}).find(s=>s.label==='HERODASH occupancy');assert.deepEqual(r.values,[{label:'Excluded coverage groups',value:'2'},{label:'Excluded coverage rows',value:'3'}]);assert.doesNotMatch(JSON.stringify(r),/secret/);});


test('dashboard retains all 64 metrics exactly once in the seven existing groups, prioritizing WFM columns',()=>{
  const summary=fixture().data.summary;
  const r=operationalSummaryDashboard(summary);
  const all=r.groups.flatMap(g=>g.cells);
  assert.equal(r.total,64);
  assert.deepEqual(r.groups.map(g=>[g.label,g.cells.length]),SUMMARY_GROUPS.map(g=>[g.label,g.columns.length]));
  assert.deepEqual(r.groups[0].cells.slice(0,8).map(c=>c.key),['handledEmails','emailHandlingSeconds','handledCalls','callHandlingSeconds','generalAhtSeconds','handledChats','chatHandlingSeconds','totalWorkSeconds']);
  assert.equal(all.find(c=>c.key==='generalAhtSeconds').label,'Call AHT');
  assert.equal(all.find(c=>c.key==='availableIdleSeconds').label,'Avail Time (Idle)');
  assert.equal(all.find(c=>c.key==='availableShiftSeconds').label,'Avail Time (Shift)');
  assert.equal(new Set(all.map(c=>c.key)).size,64);
  assert.deepEqual(all.map(c=>c.key).sort(),Object.keys(summary.metrics).sort());
  assert.deepEqual(r.highlights.map(c=>c.key),['handledCalls','occupancyRatio','attendanceRatio','efficiencyRatio']);
  assert.ok(r.highlights.every(c=>all.includes(c)));
});
test('dashboard preserves valid zero, negative values, long durations and decimal precision',()=>{
  const summary=fixture().data.summary;
  Object.assign(summary.metrics,{handledEmails:608,emailHandlingSeconds:145920,callHandlingSeconds:121192,generalAhtSeconds:135,scheduledSeconds:604800,remainingShiftSeconds:-117942,expectedEmails:-491.425,actualEmailOccupancyRatio:-1.2372,availableIdleSeconds:0,handledChats:0});
  const before=structuredClone(summary);
  const all=Object.fromEntries(operationalSummaryDashboard(summary).groups.flatMap(t=>t.cells).map(c=>[c.key,c]));
  assert.equal(all.emailHandlingSeconds.value,'40:32:00');
  assert.equal(all.callHandlingSeconds.value,'33:39:52');
  assert.equal(all.generalAhtSeconds.value,'0:02:15');
  assert.equal(all.scheduledSeconds.value,'168:00:00');
  assert.equal(all.remainingShiftSeconds.value,'−32:45:42');
  assert.equal(all.actualEmailOccupancyRatio.value,'-123.72%');
  assert.equal(all.availableIdleSeconds.value,'0:00:00');
  assert.equal(all.handledChats.value,'0');
  assert.equal(all.handledChats.missing,false);
  assert.equal(all.actualHoursHeroDashSeconds.value,'—');
  assert.equal(all.actualHoursHeroDashSeconds.missing,true);
  assert.equal(all.remainingShiftSeconds.review,true);
  assert.deepEqual(summary,before);
});
test('missing-only view excludes valid zeros and partial numeric observations without changing counts',()=>{
  const summary=fixture().data.summary;
  summary.metrics.handledEmails=0;
  summary.metricEvidence.handledEmails={status:'PROVISIONAL_CANDIDATE',basis:'Verified zero'};
  summary.metrics.handledCalls=11;
  summary.metricEvidence.handledCalls={status:'OBSERVED_PARTIAL',basis:'Observed platform subtotal'};
  const full=operationalSummaryDashboard(summary);
  const filtered=operationalSummaryDashboard(summary,'missing');
  const partial=full.groups.flatMap(t=>t.cells).find(c=>c.key==='handledCalls');
  assert.equal(partial.partial,true);assert.equal(partial.review,true);assert.equal(partial.missing,false);
  assert.equal(filtered.total,full.total);assert.equal(filtered.missing,full.missing);assert.equal(filtered.review,full.review);
  assert.equal(filtered.groups.flatMap(t=>t.cells).length,full.missing);
  assert.ok(filtered.groups.every(t=>t.cells.every(c=>c.missing)));
  assert.ok(!filtered.groups.flatMap(t=>t.cells).some(c=>['handledEmails','handledCalls'].includes(c.key)));
  for(const key of Object.keys(summary.metrics))summary.metrics[key]=0;
  assert.deepEqual(operationalSummaryDashboard(summary,'missing').groups,[]);
});
test('review filter includes reference, partial and negative metrics without relabeling missing or valid zeros',()=>{
  const summary=fixture().data.summary;
  summary.metrics.handledCalls=11;
  summary.metricEvidence.handledCalls={status:'OBSERVED_PARTIAL',basis:'Observed subtotal'};
  summary.metrics.handledEmails=0;
  summary.metricEvidence.handledEmails={status:'PROVISIONAL_CANDIDATE',basis:'Verified zero'};
  summary.metricEvidence.efficiencyRatio.referenceOnly=true;
  const before=structuredClone(summary);
  const full=operationalSummaryDashboard(summary);
  const filtered=operationalSummaryDashboard(summary,'review');
  const cells=filtered.groups.flatMap(g=>g.cells);
  assert.equal(filtered.total,64);assert.equal(filtered.review,full.review);assert.equal(filtered.missing,full.missing);
  assert.equal(cells.length,full.review);assert.ok(cells.every(c=>c.review&&!c.missing));
  for(const key of ['handledCalls','efficiencyRatio','remainingShiftSeconds','expectedEmails'])assert.ok(cells.some(c=>c.key===key),key);
  assert.ok(!cells.some(c=>['handledEmails','actualHoursHeroDashSeconds'].includes(c.key)));
  assert.deepEqual(summary,before);
});
test('Operational Summary uses responsive visible metric groups and retains formulas in Data Evidence',()=>{
  const source=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');
  assert.ok(source.includes('tab===tabs[1]&&<OperationalSummaryDashboard summary={s}/>'));
  for(const text of ['All metrics','Missing data','Requires review','md:grid-cols-2','lg:grid-cols-3','Operational metric formulas','<MetricFormulas summary={s}/>'])assert.ok(source.includes(text),text);
  const dashboard=source.slice(source.indexOf('function OperationalSummaryDashboard'),source.indexOf('function MetricFormulas'));
  assert.doesNotMatch(dashboard,/<details|<table|overflow-x-auto|fetchEmployee|fetch\(/);
});
test('modal uses a fixed responsive height with independent tab scrolling and persistent navigation and footer (static)',()=>{
  const source=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');
  const shell=source.slice(source.indexOf('return <dialog'));
  for(const text of ['h-[90dvh]','max-w-6xl','flex h-full min-h-0 min-w-0 flex-col','<div key={tab}','overflow-x-hidden overflow-y-auto','<header className="flex shrink-0','<footer className="flex shrink-0','Not approved for publication or incentives',"relation==='CHANGED'?"])assert.ok(shell.includes(text),text);
  assert.ok(shell.indexOf('<nav')<shell.indexOf('<div key={tab}'));
  assert.ok(shell.indexOf('<footer')>shell.indexOf('<div key={tab}'));
  assert.doesNotMatch(shell,/max-h-\[92dvh\]/);
});
test('score visualization does not substitute zero for unavailable points or remove formula evidence (static)',()=>{
  const source=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');
  const score=source.slice(source.indexOf('function ScoreBreakdown'),source.indexOf('function OperationalSummaryDashboard'));
  for(const text of ['available=v.points!==null','aria-valuenow={v.points}','Unavailable — no points assigned','formatKpiTotal(kpi.totalPoints)','availablePointsLabel(kpi)','v.formula','Object.entries(v.inputs)','Official score: Not published','Provisional rank:'])assert.ok(score.includes(text),text);
});

test('initial breakdown skeleton keeps navigation and fixed modal while evidence is pending (static)',()=>{
  const p=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');
  const skeleton=p.slice(p.indexOf('function BreakdownSkeleton'),p.indexOf('export default function EmployeeCalculationBreakdownModal'));
  for(const text of ['import { Skeleton } from "@/components/common/ui/Skeleton.jsx"','{!result?<BreakdownSkeleton/>','disabled={!r}','h-[90dvh]','max-w-6xl','Retry details',"relation==='CHANGED'?",'controller.abort()'])assert.ok(p.includes(text),text);
  for(const text of ['KPI_COMPONENTS.map','role="status"','aria-hidden="true"','motion-reduce:animate-none'])assert.ok(skeleton.includes(text),text);
  assert.doesNotMatch(skeleton,/fetch|setTimeout|<button/);
  assert.doesNotMatch(p,/Loader2|setTimeout\(/);
});
test('daily history skeleton is request-driven with calendar and trend placeholders (static)',()=>{
  const p=readFileSync(new URL('./EmployeeDailyHistory.jsx',import.meta.url),'utf8');
  for(const text of ['import { Skeleton } from "@/components/common/ui/Skeleton.jsx"','if(!result)return <DailyHistorySkeleton/>','grid-cols-7','Complete daily KPI trend','role="status"','Retry history','controller.abort()','motion-reduce:animate-none'])assert.ok(p.includes(text),text);
  assert.doesNotMatch(p,/Loader2|setTimeout\(/);
});
test('coverage skeleton stays on demand and preserves retry and snapshot protection (static)',()=>{
  const p=readFileSync(new URL('./EmployeeReportCoveragePanel.jsx',import.meta.url),'utf8');
  for(const text of ['import { Skeleton } from "@/components/common/ui/Skeleton.jsx"','if(!open)return','open&&(!result?<CoverageSkeleton/>','role="status"','Retry diagnostics','controller.abort()',"relation!=='MATCH'",'motion-reduce:animate-none'])assert.ok(p.includes(text),text);
  assert.doesNotMatch(p,/Loader2|setTimeout\(/);
});

test('scoped daily detail explicitly withholds raw evidence but validates all numeric metrics and points',()=>{const f=fixture();const day='2026-10-01';Object.assign(f,{reportMode:'DAILY',reportDate:day,reportWindow:{month:selection.month,from:day,last:day,end:'2026-10-02'}});Object.assign(f.data.summary,{dailyStatus:'PRESENT',sourceEvidence:null,timesheetEvidence:null});Object.assign(f.data.kpi,{dailyStatus:'PRESENT',availableComponents:5,availableWeight:100,subtotalPoints:f.data.kpi.totalPoints});f.data.evidenceRestricted=true;const scoped={...selection,date:day,management:true};assert.equal(validateBreakdownResponse(f,scoped),f);assert.throws(()=>validateBreakdownResponse(f,{...scoped,management:false}));f.data.summary.sourceEvidence={sibsId:selection.sibsId};assert.throws(()=>validateBreakdownResponse(f,scoped));});
test('managed monthly breakdown allows redacted source evidence and no global rank',()=>{const f=fixture('PROVISIONAL_CANDIDATE');f.data.summary.sourceEvidence=null;f.data.summary.timesheetEvidence=null;f.data.evidenceRestricted=true;f.data.kpi.provisionalRank=null;assert.equal(validateBreakdownResponse(f,{...selection,management:true}),f);assert.throws(()=>validateBreakdownResponse(f,selection));f.data.kpi.provisionalRank=4;assert.throws(()=>validateBreakdownResponse(f,{...selection,management:true}));});
