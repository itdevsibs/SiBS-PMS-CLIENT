// Phase 8E: cross-project contract tests. Uses production client transport contract,
// presentation validators, server handlers and calculation/cache services. No live data.
// Run from CLIENT root; override sibling server path using EMPLOYEE_KPI_SERVER_ROOT.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createEmployeeKpiApi } from '../../src/lib/axios/employeeKpiApiContract.js';
import { SUMMARY_VIEWS, SUMMARY_SORTS, validateSummaryResponse, formatSummaryMetric, reportError } from '../../src/pages/employeeKpi/employeeSummaryModel.js';
import { KPI_SORTS, KPI_COMPONENTS, validateKpiResponse, formatKpiTotal } from '../../src/pages/employeeKpi/employeeKpiModel.js';
import { validateBreakdownResponse, snapshotRelation, currentScoringConfiguration } from '../../src/pages/employeeKpi/employeeCalculationBreakdownModel.js';
import { validateCoverageResponse, compareCoverage, metricGroups, workforceCounts, freshness } from '../../src/pages/employeeKpi/employeeReportCoverageModel.js';
import { validateIncentivesResponse } from '../../src/pages/employeeKpi/employeeIncentivesModel.js';
import { canAccessDashboardPath, getAllowedModules } from '../../src/config/accessControl.js';

const root = resolve(process.env.EMPLOYEE_KPI_SERVER_ROOT || fileURLToPath(new URL('../../../SiBS-PMS-SERVER',import.meta.url)));
const load = path => import(pathToFileURL(resolve(root,'src',path)).href);
const {createEmployeeKpiHandlers,requireEmployeeKpiAccess} = await load('controllers/usVisa/employeeKpiController.js');
const {createEmployeeKpiReportService} = await load('services/kpi/usVisa/employeeKpi/employeeKpiReportService.js');
const {createCachedEmployeeKpiReportService} = await load('services/kpi/usVisa/employeeKpi/employeeKpiCachedReportService.js');
const {createEmployeeKpiCache} = await load('services/cache/employeeKpiCacheService.js');
const {aggregateEmployeeTimesheet}=await load('services/kpi/usVisa/employeeKpi/employeeTimesheetCalculationService.js');
const month='2026-10', period={year:2026,month:10};
const params={...period,taskOrder:'ALL',search:'',page:1,pageSize:25,sortBy:'employeeName',sortDir:'asc'};
import {validateHistoryResponse} from '../../src/pages/employeeKpi/employeeDailyModel.js';
const routes=new Map([['GET /employee-summary','summary'],['GET /employee-kpi','kpi'],['GET /employee-incentives','incentives'],['GET /employee-kpi/configuration','configuration'],['GET /employee-kpi/data-coverage','coverage'],['POST /employee-kpi/refresh','refresh']]);
const row=(id,to,name)=>({sibs_id:id,task_order_raw:to,kronos_name:name,organizational_role:'AGENT',role_review_status:'VERIFIED',kronos_membership_status:'CURRENT_US_VISA',kronos_account_id:20,kronos_employee_id:Number(id),kronos_user_status:0,us_visa_join_date:'2026-01-01',us_visa_departure_date:null});
const mappings={scheduledHours:{path:'scheduled_hours',unit:'hours'},breakHours:{path:'break_hours',unit:'hours'},sourceActualHours:{path:'gy_tracker_wh',unit:'hours'},referenceOtHours:{path:'reference_ot',unit:'hours'}};
const dates=Array.from({length:31},(_,i)=>`2026-10-${String(i+1).padStart(2,'0')}`);
const payload=data=>({success:true,data,pagination:{currentPage:1,totalPages:1,totalRecords:data.length}});
async function harness(t,{empty=false,failWorkforce=false,dailyFixture=false}={}){
 let now=Date.parse('2026-12-03T08:00:00Z'),snapshots=0,requests=0,qa=.9;
 const employees=empty?[]:[row('990001','TO10','Fixture Alpha'),row('990002','TO4','Fixture Beta'),row('990003','TO10','Fixture Gamma')];
 const excluded={...row('990099','TO10','Fixture excluded'),role_review_status:'UNVERIFIED'};
 const repo={populationCandidates:async()=>[...employees,excluded],candidates:async()=>[],roster:async()=>employees.map(e=>({employee_uid:e.sibs_id,task_order_raw:e.task_order_raw})),occupancy:async()=>[],performance:async()=>[],activity:async()=>[],documented:async()=>[],emails:async()=>({current:[],observed:[]}),chats:async()=>[],quality:async()=>employees.map(e=>({employee_uid:e.sibs_id,batch_id:1,row_count:1,valid_scores:1,score_sum:qa,missing_call_case_id:0}))};
 const collectSharedWorkforce=async({month,employees})=>({status:'PROVISIONAL_TIMESHEET_EVIDENCE_ONLY',period:{month,from:month+'-01',last:month+'-31',end:'2026-11-01'},employees:employees.map(e=>({...aggregateEmployeeTimesheet({month,employee:e,functional:true,days:dates.filter(d=>d>=e.from&&d<=e.to).map(d=>({workDate:d,mode:d==='2026-10-07'?'Rest Day':'Working',scheduledSeconds:28800,loginAt:d+' 08:00:00',logoutAt:d+' 17:00:00',breakSeconds:3600,sourceActualSeconds:28800,referenceOtSeconds:0,attendanceComplete:true,functional:true,source:{scheduledEndWallSeconds:Date.parse(d+'T17:00:00Z')/1000,scheduleRows:1,attendanceRows:1,attendancePartitionStatus:'FETCHED',leaveState:'NO_APPROVED_LEAVE'}}))}),coverage:{schedule:{status:'FETCHED'},attendance:{status:'FETCHED'},leave:{status:'FETCHED'}}})),diagnostics:{scheduleRemainingTtlMs:300000}});
 const reportService=createEmployeeKpiReportService({...(dailyFixture?{collectSharedWorkforce}:{}),now:()=>new Date(now),options:{fieldMappings:mappings},withSnapshot:async work=>{snapshots++;return work(repo);},request:async(endpoint,{params:p})=>{requests++;if(failWorkforce)throw Error('FIXTURE_PRIVATE_UPSTREAM');const ds=dates.filter(d=>d>=p.date_from&&d<=p.date_to);return payload(endpoint.endsWith('schedules')?ds.map(d=>({gy_emp_code:p.gy_emp_code,gy_sched_day:d,gy_sched_mode:1,scheduled_hours:8})):endpoint.endsWith('attendance')?ds.map(d=>({gy_emp_code:p.gy_emp_code,gy_tracker_date:d,gy_tracker_login:`${d} 08:00:00`,gy_tracker_logout:`${d} 17:00:00`,break_hours:1,gy_tracker_wh:8,reference_ot:0})):[]);}});
 const cache=createEmployeeKpiCache({now:()=>now});
 const service=createCachedEmployeeKpiReportService({reportService,cache});
 const handlers=createEmployeeKpiHandlers({getService:async()=>service,now:()=>now});
 const server=createServer(async(req,res)=>{
   res.status=n=>{res.statusCode=n;return res;};res.set=(k,v)=>{res.setHeader(k,v);return res;};res.json=b=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(b));return res;};
   const token=req.headers.authorization;
   // Synthetic auth context only. Real JWT middleware is tested by Phase 7E.
   const identities={'Bearer fixture-wfm':{adminAccess:9,tokenType:'admin',tokenSource:'bearer'},'Bearer fixture-super':{adminAccess:7,tokenType:'admin',tokenSource:'bearer'},'Bearer fixture-manager':{adminAccess:5,tokenType:'admin',tokenSource:'bearer'},'Bearer fixture-employee':{adminAccess:9,tokenType:'employee',tokenSource:'bearer'}};
   if(!Object.hasOwn(identities,token))return res.status(401).json({success:false});req.user=identities[token];
   const u=new URL(req.url,'http://localhost'),prefix='/api/kpis/us-visa';
   if(!u.pathname.startsWith(prefix+'/'))return res.status(404).json({success:false});
   const path=u.pathname.slice(prefix.length);req.query={};for(const [k,v] of u.searchParams)req.query[k]=Object.hasOwn(req.query,k)?[req.query[k],v]:v;
   req.params={};req.is=type=>req.headers['content-type']===type;
   let handler=routes.get(`${req.method} ${path}`);
   if(req.method==='GET'&&/^\/employee-kpi\/employees\/[^/]+$/.test(path)){handler='employee';req.params.sibsId=decodeURIComponent(path.split('/').at(-1));}
   if(req.method==='GET'&&/^\/employee-kpi\/employees\/[^/]+\/daily-history$/.test(path)){handler='history';req.params.sibsId=decodeURIComponent(path.split('/').at(-2));}
   if(!handler)return res.status(404).json({success:false});
   if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;try{req.body=JSON.parse(raw);}catch{return res.status(400).json({success:false});}}
   await requireEmployeeKpiAccess(req,res,()=>handlers[handler](req,res));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(async()=>{server.closeAllConnections?.();await new Promise(r=>server.close(r));});
 const origin=`http://127.0.0.1:${server.address().port}`;const history=[];
 function api(token='fixture-wfm'){
   async function send(method,path,body,opts){assert.equal(opts.skipCacheBust,true);assert.equal(opts.timeout,180000);const url=new URL('/api'+path,origin);for(const [k,v] of Object.entries(opts.params??{}))url.searchParams.set(k,String(v));history.push({method,path,params:opts.params,body});const res=await fetch(url,{method,signal:opts.signal,redirect:'error',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw Object.assign(Error('HTTP error'),{response:{status:res.status,data}});assert.equal(res.headers.get('cache-control'),'private, no-store');return {data};}
   return createEmployeeKpiApi({get:(p,o)=>send('GET',p,null,o),post:(p,b,o)=>send('POST',p,b,o)});
 }
 return {api,history,cache,counts:()=>({snapshots,requests}),advance:ms=>{now+=ms;},changeQa:v=>{qa=v;}};
}

test('actual client API contract -> HTTP -> calculation pipeline -> all report validators',async t=>{
 const f=await harness(t),api=f.api();const s=validateSummaryResponse(await api.fetchEmployeeSummary(params),month);const k=validateKpiResponse(await api.fetchEmployeeKpi(params),month);assert.equal(s.data.employees.length,3);assert.equal(s.cache.status,'MISS');assert.equal(k.cache.status,'HIT');assert.equal(s.cache.calculatedAt,k.cache.calculatedAt);
 assert.equal(SUMMARY_VIEWS.find(v=>v.key==='all').columns.length,64);for(const c of SUMMARY_VIEWS.find(v=>v.key==='all').columns)assert.ok(Object.hasOwn(s.data.employees[0].metrics,c.key),c.key);
 const e=s.data.employees[0],d=validateBreakdownResponse(await api.fetchEmployeeKpiDetail(e.sibsId,period),{sibsId:e.sibsId,month});const c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage(period),month);const config=currentScoringConfiguration(await api.fetchEmployeeKpiConfiguration());assert.ok(config);assert.equal(d.data.summary.timesheetEvidence.days.length,31);assert.deepEqual(d.data.summary.metrics,e.metrics);assert.equal(snapshotRelation({calculatedAt:s.cache.calculatedAt},d),'SAME');assert.equal(compareCoverage(s,c),'MATCH');assert.deepEqual(f.counts(),{snapshots:1,requests:9});assert.equal(f.history.length,5);assert.ok(f.history.every(h=>h.method==='GET'));assert.equal(k.data.employees[0].totalPoints,null);assert.equal(k.data.employees[0].components.quality.points,25);assert.equal(formatKpiTotal(null),'—');assert.equal(formatSummaryMetric(e.metrics.tardinessSeconds,'hours'),'0.00');assert.equal(formatSummaryMetric(e.metrics.handledEmails,'count'),'—');
});
test('every supported sort, pagination and search uses server filters without changing full report coverage',async t=>{
 const f=await harness(t),api=f.api();for(const [sortBy] of SUMMARY_SORTS)for(const sortDir of ['asc','desc'])validateSummaryResponse(await api.fetchEmployeeSummary({...params,sortBy,sortDir}),month);for(const [sortBy] of KPI_SORTS)for(const sortDir of ['asc','desc'])validateKpiResponse(await api.fetchEmployeeKpi({...params,sortBy,sortDir}),month);
 const page=validateSummaryResponse(await api.fetchEmployeeSummary({...params,pageSize:1,page:2}),month);assert.equal(page.data.employees[0].sibsId,'990002');const filtered=validateKpiResponse(await api.fetchEmployeeKpi({...params,taskOrder:'TO4',search:'beta'}),month);assert.equal(filtered.data.pagination.total,1);assert.equal(filtered.data.employees[0].sibsId,'990002');assert.deepEqual(filtered.data.taskOrders,['TO10','TO4']);const noMatch=validateSummaryResponse(await api.fetchEmployeeSummary({...params,search:'nobody'}),month);assert.equal(noMatch.data.pagination.total,0);assert.notEqual(noMatch.status,'NO_ELIGIBLE_CANDIDATES');const beyond=validateKpiResponse(await api.fetchEmployeeKpi({...params,page:4,pageSize:1}),month);assert.equal(beyond.data.employees.length,0);const c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage(period),month);assert.equal(c.data.evaluatedEmployeeCount,3);assert.equal(c.data.scoreCoverage.incomplete,3);assert.equal(metricGroups(c.data.metricCoverage).flatMap(g=>g.metrics).length,64);assert.deepEqual(f.counts(),{snapshots:1,requests:9});
});
test('empty roster is not missing source rows; exclusions aggregate without identity leakage',async t=>{
 const f=await harness(t,{empty:true}),api=f.api();const s=validateSummaryResponse(await api.fetchEmployeeSummary(params),month),k=validateKpiResponse(await api.fetchEmployeeKpi(params),month),c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage(period),month);assert.equal(s.status,'NO_ELIGIBLE_CANDIDATES');assert.equal(k.data.employees.length,0);assert.equal(c.data.population.candidateCount,0);assert.equal(c.data.scoreCoverage.evaluated,0);assert.deepEqual(c.data.exclusionReasons,[{reason:'UNVERIFIED_AGENT_IDENTITY_OR_ROLE',count:1}]);assert.ok(metricGroups(c.data.metricCoverage).flatMap(g=>g.metrics).every(m=>m.available===null));assert.doesNotMatch(JSON.stringify(c),/990099|Fixture excluded/);assert.equal(f.counts().requests,0);await assert.rejects(api.fetchEmployeeKpiDetail('990099',period),e=>e.response.status===404);
});
test('source change invalidation, snapshot mismatch, expiry and explicit refresh preserve the actual cache contract',async t=>{
 const f=await harness(t),api=f.api();const s=validateSummaryResponse(await api.fetchEmployeeSummary(params),month);f.changeQa(.8);f.advance(1000);f.cache.invalidate('IMPORT');const k=validateKpiResponse(await api.fetchEmployeeKpi(params),month);assert.equal(k.cache.status,'MISS');assert.equal(k.data.employees[0].actuals.qaScoreRatio,.8);assert.deepEqual(f.counts(),{snapshots:2,requests:9});const d=validateBreakdownResponse(await api.fetchEmployeeKpiDetail('990001',period),{sibsId:'990001',month});assert.equal(snapshotRelation({calculatedAt:s.cache.calculatedAt},d),'CHANGED');const c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage(period),month);assert.equal(compareCoverage(s,c),'CHANGED');assert.equal(freshness(k.cache,Date.parse(k.cache.expiresAt)).expired,true);f.advance(1000);const r=await api.refreshEmployeeKpi({...period,weights:{quality:100}});assert.equal(r.success,true);assert.equal(r.period.month,month);assert.deepEqual(f.history.at(-1).body,period);assert.deepEqual(f.counts(),{snapshots:3,requests:18});const next=validateKpiResponse(await api.fetchEmployeeKpi(params),month);assert.equal(next.cache.status,'HIT');assert.equal(next.data.employees[0].components.quality.maxPoints,25);
});
test('Kronos failure remains unavailable and cannot leak upstream error details',async t=>{
 const f=await harness(t,{failWorkforce:true}),api=f.api();const s=validateSummaryResponse(await api.fetchEmployeeSummary(params),month),k=validateKpiResponse(await api.fetchEmployeeKpi(params),month),c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage(period),month);assert.equal(s.cache.degraded,true);assert.equal(s.data.employees[0].metrics.attendanceRatio,null);assert.equal(k.data.employees[0].components.attendance.points,null);assert.equal(k.data.employees[0].components.quality.points,25);assert.ok(workforceCounts(c.data).every(x=>x.unavailable===3));assert.doesNotMatch(JSON.stringify([s,k,c]),/FIXTURE_PRIVATE_UPSTREAM/);
});
test('frontend navigation and server permission gate agree for all seven projections',async t=>{
 const f=await harness(t);for(const [token,adminAccess,tokenType,allowed] of [['fixture-wfm',9,'admin',true],['fixture-super',7,'admin',true],['fixture-manager',5,'admin',false],['fixture-employee',9,'employee',false]]){const user={adminAccess,tokenType};for(const path of ['/employee-kpi/summary','/employee-kpi/report','/employee-kpi/incentives'])assert.equal(canAccessDashboardPath(user,path),allowed);assert.equal(getAllowedModules(user).some(m=>m.key==='employee-kpi-management'),allowed);const api=f.api(token);if(allowed){assert.equal((await api.fetchEmployeeKpiConfiguration()).success,true);continue;}for(const req of [()=>api.fetchEmployeeSummary(params),()=>api.fetchEmployeeKpi(params),()=>api.fetchEmployeeIncentives(params),()=>api.fetchEmployeeKpiDetail('990001',period),()=>api.fetchEmployeeKpiCoverage(period),()=>api.fetchEmployeeKpiConfiguration(),()=>api.refreshEmployeeKpi(period)])await assert.rejects(req(),e=>e.response.status===403);}
 assert.deepEqual(f.counts(),{snapshots:0,requests:0});await assert.rejects(f.api('invalid').fetchEmployeeSummary(params),e=>e.response.status===401);assert.match(reportError({response:{status:403}}),/do not have access/);await assert.rejects(f.api().fetchEmployeeSummary({...params,_t:123}),e=>e.response.status===400);assert.deepEqual(f.counts(),{snapshots:0,requests:0});
});
test('client cancellation and invalid identity do not issue an unwanted detail request',async t=>{
 const f=await harness(t),api=f.api(),controller=new AbortController();controller.abort();await assert.rejects(api.fetchEmployeeSummary(params,controller.signal),e=>e.name==='AbortError');await assert.rejects(api.fetchEmployeeKpiDetail('../other',period),/Invalid employee ID/);assert.deepEqual(f.counts(),{snapshots:0,requests:0});
});

test('incentives uses existing snapshot and preserves missing qualification evidence',async t=>{const f=await harness(t),api=f.api();const k=validateKpiResponse(await api.fetchEmployeeKpi(params),month);const r=validateIncentivesResponse(await api.fetchEmployeeIncentives(params),month);assert.equal(r.cache.calculatedAt,k.cache.calculatedAt);assert.equal(r.cache.status,'HIT');assert.equal(r.data.counts.evaluated,k.data.pagination.total);assert.equal(r.payoutAllowed,false);assert.ok(r.data.employees.every(e=>e.approvedAmount===null&&e.callOutCount===null&&e.trainingStatus==='UNKNOWN'&&e.eligibility==='PENDING_VERIFICATION'));assert.deepEqual(f.counts(),{snapshots:1,requests:9});});

 test('daily client transport and server handlers share exact date, history and monthly isolation',async t=>{const f=await harness(t,{dailyFixture:true}),api=f.api(),date='2026-10-05',q={date,page:1,pageSize:100,dailyStatus:'ALL'};const s=validateSummaryResponse(await api.fetchEmployeeSummary(q),month,date),k=validateKpiResponse(await api.fetchEmployeeKpi({...q,calculationStatus:'ALL',classification:'ALL'}),month,date);assert.equal(s.cache.calculatedAt,k.cache.calculatedAt);assert.equal(k.cache.status,'HIT');const id=s.data.employees[0].sibsId;const d=validateBreakdownResponse(await api.fetchEmployeeKpiDetail(id,{date,month:10,year:2026}),{sibsId:id,month,date});assert.deepEqual(f.history.at(-1).params,{date});assert.deepEqual(d.data.summary.metrics,s.data.employees[0].metrics);const c=validateCoverageResponse(await api.fetchEmployeeKpiCoverage({date}),month,date);assert.equal(compareCoverage(s,c),'MATCH');const h=validateHistoryResponse(await api.fetchEmployeeKpiHistory(id,period),{sibsId:id,month});assert.equal(h.data.days.length,31);assert.equal(h.data.days.find(d=>d.date===date).summary.metrics.scheduledSeconds,d.data.summary.metrics.scheduledSeconds);assert.equal((await api.refreshEmployeeKpi({date})).reportDate,date);assert.deepEqual(f.history.at(-1).body,{date});validateKpiResponse(await api.fetchEmployeeKpi(params),month);await assert.rejects(api.fetchEmployeeIncentives({date}),e=>e.response.status===400);await assert.rejects(f.api('fixture-manager').fetchEmployeeKpiHistory(id,period),e=>e.response.status===403);});

test('shared report pagination uses server page metadata for daily and monthly reports and incentives',async t=>{
 const f=await harness(t,{dailyFixture:true}),api=f.api(),date='2026-10-05';
 const reports=[
  [api.fetchEmployeeSummary,validateSummaryResponse,period,undefined],
  [api.fetchEmployeeKpi,validateKpiResponse,period,undefined],
  [api.fetchEmployeeIncentives,validateIncentivesResponse,period,undefined],
  [api.fetchEmployeeSummary,validateSummaryResponse,{date},date],
  [api.fetchEmployeeKpi,validateKpiResponse,{date},date],
 ];
 for(const [fetch,validate,query,day] of reports){
  const get=async overrides=>validate(await fetch({...query,sortBy:'employeeName',sortDir:'asc',...overrides}),month,day).data;
  const all=await get({page:1,pageSize:25});
  assert.equal(all.pagination.total,3);
  for(const pageSize of [10,25,50,100]){
   const result=await get({page:1,pageSize});
   assert.deepEqual(result.pagination,{page:1,pageSize,total:3,totalPages:1});
   assert.deepEqual(result.employees,all.employees);
  }
  const first=await get({page:1,pageSize:2}),second=await get({page:2,pageSize:2});
  assert.deepEqual(second.pagination,{page:2,pageSize:2,total:3,totalPages:2});
  assert.deepEqual([...first.employees,...second.employees],all.employees);
  const filtered=await get({page:2,pageSize:2,search:'beta'});
  assert.deepEqual(filtered.pagination,{page:2,pageSize:2,total:1,totalPages:1});
  assert.equal(filtered.employees.length,0);
  const reset=await get({page:1,pageSize:2,search:'beta'});
  assert.equal(reset.employees[0].sibsId,'990002');
  const empty=await get({page:1,pageSize:10,search:'nobody'});
  assert.deepEqual(empty.pagination,{page:1,pageSize:10,total:0,totalPages:0});
 }
});
