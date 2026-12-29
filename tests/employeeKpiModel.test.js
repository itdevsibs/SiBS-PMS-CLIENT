import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KPI_COMPONENTS,KPI_SORTS,validateKpiResponse,formatKpiActual,formatKpiTarget,formatKpiPoints,formatKpiTotal,kpiReportError} from '../src/pages/employeeKpi/employeeKpiModel.js';
import {createEmployeeKpiApi} from '../src/lib/axios/employeeKpiApiContract.js';
import {getAllowedModules,canAccessDashboardPath} from '../src/config/accessControl.js';
const config={weights:{quality:25,documentedAht:15,efficiency:20,attendance:20,tardiness:20},targets:{qualityRatio:.85,documentedAhtSeconds:360,efficiencyRatio:.85,attendanceRatio:.97},thresholds:{verySatisfactory:90,satisfactory:85}};
const actuals={qaScoreRatio:.9908,documentedAhtSeconds:317.43,efficiencyRatio:.3969090414,attendanceRatio:1,tardinessSeconds:0,scheduledSeconds:604800,handledCalls:292,qaAuditCount:10};
function row(status='REFERENCE_ONLY'){
 const components=Object.fromEntries(KPI_COMPONENTS.map(({key})=>[key,{points:config.weights[key],maxPoints:config.weights[key],status:'PROVISIONAL_CANDIDATE',reason:null}]));
 if(status==='REFERENCE_ONLY')Object.assign(components.efficiency,{points:9.33903626810202,status:'REFERENCE_ONLY',reason:'EFFICIENCY_REFERENCE_ONLY'});
 if(status==='INCOMPLETE')Object.assign(components.quality,{points:null,status:'UNAVAILABLE',reason:'QA_EVIDENCE_UNAVAILABLE'});
 return {sibsId:'4768',employeeName:'Fixture Agent',taskOrder:'TO10',actuals:{...actuals},status,components,totalPoints:status==='INCOMPLETE'?null:status==='REFERENCE_ONLY'?89.33903626810202:100,classification:status==='PROVISIONAL_CANDIDATE'?'Very Satisfactory':'Unverified',referenceClassification:status==='INCOMPLETE'?null:status==='REFERENCE_ONLY'?'Satisfactory':'Very Satisfactory',provisionalRank:status==='PROVISIONAL_CANDIDATE'?4:null,officialScore:null,issues:[]};
}
function fixture(employee=row()){return {success:true,period:{month:'2026-10'},officialPublicationAllowed:false,status:'PROVISIONAL_DYNAMIC_REPORT',data:{employees:[employee],taskOrders:['TO10'],pagination:{page:1,pageSize:25,total:1,totalPages:1},configuration:structuredClone(config),rankingBasis:'FULL_CALCULATED_POPULATION_NOT_FILTERED'}};}
test('all five components and actual/target fields match the API scoring model',()=>{assert.deepEqual(KPI_COMPONENTS.map(c=>c.key),Object.keys(config.weights));assert.equal(KPI_SORTS.length,6);assert.equal(formatKpiTarget(KPI_COMPONENTS[1],config),'6:00');assert.equal(formatKpiTarget(KPI_COMPONENTS[4],config),'0.00 hrs');assert.equal(formatKpiTarget(KPI_COMPONENTS[0],{targets:{qualityRatio:.9}}),'90.00%');});
test('reference score and classification preserved without rank',()=>{const f=fixture();assert.equal(validateKpiResponse(f,'2026-10'),f);assert.equal(f.data.employees[0].totalPoints,89.33903626810202);assert.equal(formatKpiTotal(f.data.employees[0].totalPoints),'89.34%');assert.equal(f.data.employees[0].classification,'Unverified');assert.equal(f.data.employees[0].referenceClassification,'Satisfactory');assert.equal(f.data.employees[0].provisionalRank,null);});
test('incomplete report retains independent points and null total; provisional rank need not equal row number',()=>{for(const status of ['INCOMPLETE','PROVISIONAL_CANDIDATE']){const e=row(status);assert.equal(validateKpiResponse(fixture(e),'2026-10').data.employees[0],e);}assert.equal(row('PROVISIONAL_CANDIDATE').provisionalRank,4);});
test('null actual, zero telephony full weight, true zero points and rounding remain presentation-only',()=>{const e=row('PROVISIONAL_CANDIDATE');e.actuals.documentedAhtSeconds=null;e.actuals.handledCalls=0;assert.doesNotThrow(()=>validateKpiResponse(fixture(e),'2026-10'));assert.equal(formatKpiActual(null,'clock'),'—');assert.equal(formatKpiPoints(0),'0.00');assert.equal(formatKpiActual(0,'ratio'),'0.00%');assert.equal(formatKpiActual(3600,'hours'),'1.00 hrs');assert.equal(formatKpiActual(317.43,'clock'),'5:17');assert.equal(formatKpiTotal(89.999),'90.00%');assert.equal(formatKpiTotal(null),'—');});
test('empty roster without configuration and page beyond last are allowed',()=>{const f=fixture();f.status='NO_ELIGIBLE_CANDIDATES';f.data.employees=[];f.data.configuration=null;f.data.pagination.total=0;f.data.pagination.totalPages=0;assert.equal(validateKpiResponse(f,'2026-10'),f);const b=fixture();b.data.employees=[];b.data.pagination.page=2;assert.doesNotThrow(()=>validateKpiResponse(b,'2026-10'));});
test('reject wrong period, publication, invalid pagination, wrong ranking basis and duplicate employees',()=>{for(const edit of [f=>f.period.month='2026-11',f=>f.officialPublicationAllowed=true,f=>f.data.pagination.totalPages=2,f=>f.data.rankingBasis='FILTERED',f=>{f.data.employees.push(f.data.employees[0]);f.data.pagination.total=2;}]){const f=fixture();edit(f);assert.throws(()=>validateKpiResponse(f,'2026-10'));}});
test('reject official scores, reference rank, missing components, incompatible weights and nonnumeric values',()=>{for(const edit of [r=>r.officialScore=90,r=>r.provisionalRank=1,r=>delete r.components.quality,r=>r.components.quality.maxPoints=24,r=>r.actuals.qaScoreRatio='99',r=>r.components.quality.points=Infinity,r=>r.components.quality.reason='SECRET'&& (r.components.quality.status='BAD')]){const f=fixture();edit(f.data.employees[0]);assert.throws(()=>validateKpiResponse(f,'2026-10'));}});
test('KPI request uses existing authenticated transport, strict query and cancellation',async()=>{const calls=[];const f=fixture();const api=createEmployeeKpiApi({get:async(...args)=>{calls.push(args);return {data:f};}});const signal=new AbortController().signal,params={year:2026,month:10,sortBy:'totalPoints',sortDir:'desc',page:1,pageSize:25,taskOrder:'ALL',search:''};assert.equal(await api.fetchEmployeeKpi(params,signal),f);assert.deepEqual(calls,[['/kpis/us-visa/employee-kpi',{signal,timeout:180000,skipCacheBust:true,params}]]);});
test('management KPI access is separate from incentives; no parent route',()=>{for(let level=0;level<=11;level++)for(const tokenType of ['admin','employee',undefined]){const u={adminAccess:level,tokenType};const allowed=tokenType==='admin'&&[5,6,7,8,9].includes(level);const incentives=tokenType==='admin'&&[6,7,9].includes(level);for(const path of ['/employee-kpi/summary','/employee-kpi/report'])assert.equal(canAccessDashboardPath(u,path),allowed);const g=getAllowedModules(u).find(x=>x.key==='employee-kpi-management');assert.equal(!!g,allowed);if(g)assert.deepEqual(g.submodules.map(x=>x.path),incentives?['/employee-kpi/report','/employee-kpi/incentives']:['/employee-kpi/report']);assert.equal(canAccessDashboardPath(u,'/employee-kpi'),false);assert.equal(canAccessDashboardPath(u,'/employee-kpi/incentives'),incentives);}});
test('page uses protected route, cancels requests, displays backend classification and points, never persists data (static)',()=>{const router=readFileSync(new URL('../../router.jsx',import.meta.url),'utf8');assert.match(router,/path="\/employee-kpi\/report"[\s\S]*?<Protected permission=\{PERMISSIONS\.VIEW_US_VISA_EMPLOYEE_KPI\}>\s*<EmployeeKpiPage/);const p=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8');for(const text of ['controller.abort()','if(!active)return','result?.key===requestKey','onConfirm={recalculate}','row.referenceClassification','row.availableWeight','availablePointsLabel(row)','row.totalPoints','component.points','data?.configuration'])assert.ok(p.includes(text),text);assert.doesNotMatch(p,/localStorage|sessionStorage|\.reduce\(/);assert.match(p,/key=\{identity\}/);});
test('errors are sanitized and distinguish authorization and cache invalidation',()=>{assert.match(kpiReportError({response:{status:403}}),/do not have access/);assert.match(kpiReportError({response:{status:409}}),/Source data changed/);assert.equal(kpiReportError(new Error('secret')),'Unable to retrieve Employee KPI. Retry the request.');});

test('Employee KPI Management remains a top-level module directly after EOD Report for authorized users',()=>{
 for(const level of [7,9]){
  const modules=getAllowedModules({adminAccess:level,tokenType:'admin'});
  const keys=modules.map(x=>x.key);
  assert.ok(keys.includes('eod-report'));
  assert.equal(keys[keys.indexOf('eod-report')+1],'employee-kpi-management');
  assert.ok(keys.indexOf('employee-kpi-management')<keys.indexOf('workforce-management'));
  assert.equal(keys.filter(key=>key==='employee-kpi-management').length,1);
  assert.deepEqual(modules.find(x=>x.key==='employee-kpi-management').submodules.map(x=>x.path),['/employee-kpi/report','/employee-kpi/incentives']);
 }
});

test('monthly partial score coverage validates backend subtotal without normalizing or awarding missing points',()=>{const f=fixture(row('INCOMPLETE'));const e=f.data.employees[0];const available=Object.values(e.components).filter(c=>c.points!==null);Object.assign(e,{availableComponents:available.length,availableWeight:available.reduce((n,c)=>n+c.maxPoints,0),subtotalPoints:available.reduce((n,c)=>n+c.points,0)});assert.equal(validateKpiResponse(f,'2026-10'),f);assert.equal(e.totalPoints,null);e.subtotalPoints+=1;assert.throws(()=>validateKpiResponse(f,'2026-10'));});
test('score-first page defaults monthly; coverage and detailed evidence are on demand',()=>{const p=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8'),m=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');assert.ok(p.includes("useState('MONTHLY')"));assert.ok(p.includes('availablePointsLabel(row)'));assert.ok(p.includes('<EmployeeReportCoveragePanel compact'));assert.ok(m.includes("['Score Breakdown','Operational Summary','Daily History','Data Evidence']"));assert.ok(m.includes('config={r.data.configuration}'));assert.doesNotMatch(m,/fetchEmployeeKpiConfiguration/);assert.ok(m.includes("relation==='CHANGED'?"));});

 test('KPI list omits population summary cards but preserves report and row evidence warnings',()=>{
  const p=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(p,/scoreCounts|Classification totals include these scores/);
  assert.doesNotMatch(p,/<ReportNotice|Reference scores only\. Not approved for incentive payouts\./);
  for(const text of ['<EmployeeReportCoveragePanel compact','availablePointsLabel(row)','hasNegativeShiftWarning(row)','<TablePagination','matching employees',"row.status==='REFERENCE_ONLY'"])assert.ok(p.includes(text),text);
 });

test('KPI skeleton uses the existing table columns, shared skeleton component and real request state (static)',()=>{
  const p=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8');
  const skeleton=p.slice(p.indexOf('function KpiSkeletonRows'),p.indexOf('function EmployeeKpiReport'));
  for(const text of ['import { Skeleton } from "@/components/common/ui/Skeleton.jsx"','const pending=loading||refreshing','aria-busy={pending}','<thead>','<tbody>{pending?<KpiSkeletonRows daily={daily} pageSize={pageSize}/>:rows.map','!pending&&!rows.length','{pending&&<div aria-hidden="true"','Recalculating report…','Loading employee report…','Retry report'])assert.ok(p.includes(text),text);
  for(const text of ['Math.min(pageSize,10)','KPI_COMPONENTS.map','aria-hidden="true"','{daily&&<Skeleton','motion-reduce:animate-none'])assert.ok(skeleton.includes(text),text);
  assert.equal((skeleton.match(/<td\b/g)||[]).length,6); // Five fixed cells plus the five-component map.
  assert.doesNotMatch(skeleton,/<button|onClick|fetch|setTimeout/);
  assert.doesNotMatch(p,/Loader2|setTimeout\(/);
});

test('management navigation exposes scoped operational reports and KPI, not WoW, AI reports or incentives',()=>{for(const level of [5,8]){const u={adminAccess:level,tokenType:'admin'};for(const path of ['/employee-master-data','/staffing-requirements','/task-order-ledger','/employee-kpi/report','/attendance-sheet','/occupancy','/eod-report/calls','/eod-report/emails','/eod-report/chats'])assert.equal(canAccessDashboardPath(u,path),true,path);for(const path of ['/view-graphs','/ai-report/view-graphs','/ai-report/occupancy','/ai-report/calls-report','/ai-report/chat-reports','/employee-kpi/incentives'])assert.equal(canAccessDashboardPath(u,path),false,path);}});
test('management screens use scoped monthly and daily KPI, show limited calculation evidence and preserve the compact main screen',()=>{const p=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8'),m=readFileSync(new URL('./EmployeeCalculationBreakdownModal.jsx',import.meta.url),'utf8');assert.ok(p.includes('management?undefined:'));assert.ok(p.includes('!management&&report&&'));assert.ok(m.includes('tab===tabs[3]&&selection.management'));assert.ok(m.includes('tab===tabs[3]&&!selection.management'));assert.doesNotMatch(p,/Classification thresholds:|— Unavailable, not zero\. Partial points/);for(const path of ['operationsManager/OperationsManagementPage.jsx','teamLeader/TeamLeaderPage.jsx'])assert.match(readFileSync(new URL('../'+path,import.meta.url),'utf8'),/<EmployeeKpiPage managementHome\/>/);});

test('WoW parent and nested navigation are absent for OM/TL, retained for existing privileged viewers',()=>{for(const level of [5,8]){const u={adminAccess:level,tokenType:'admin'};assert.equal(getAllowedModules(u).some(x=>x.key==='wow-report'),false);assert.equal(getAllowedModules(u).flatMap(x=>x.submodules||[]).some(x=>x.key==='ai-wow-report'),false);assert.equal(canAccessDashboardPath(u,'/view-graphs?section=calls'),false);}for(const level of [6,7,9,10])assert.equal(getAllowedModules({adminAccess:level,tokenType:'admin'}).some(x=>x.key==='wow-report'),true);});
test('management monthly response preserves points but rejects account-wide rank and ranking basis',()=>{const f=fixture(row('PROVISIONAL_CANDIDATE'));f.data.rankingBasis='AUTHORIZED_POPULATION_NO_RANK';f.data.employees[0].provisionalRank=null;assert.equal(validateKpiResponse(f,'2026-10',undefined,true),f);assert.throws(()=>validateKpiResponse(f,'2026-10'));f.data.employees[0].provisionalRank=1;assert.throws(()=>validateKpiResponse(f,'2026-10',undefined,true));});

test('final audit: empty scoped monthly and daily report contracts render without configuration or fabricated values',()=>{
 const f=fixture();Object.assign(f,{status:'NO_ELIGIBLE_CANDIDATES',cache:{calculatedAt:null},storage:'NONE'});Object.assign(f.data,{employees:[],taskOrders:[],configuration:null,pagination:{page:1,pageSize:25,total:0,totalPages:0},rankingBasis:'AUTHORIZED_POPULATION_NO_RANK'});
 assert.equal(validateKpiResponse(f,'2026-10',undefined,true),f);
 Object.assign(f,{reportMode:'DAILY',reportDate:'2026-10-15',reportWindow:{month:'2026-10',from:'2026-10-15',last:'2026-10-15',end:'2026-10-16'}});Object.assign(f.data,{rankingBasis:'DAILY_REFERENCE_MONITORING_NO_RANK',dailyCounts:{evaluated:0,scheduled:0,workforceStatuses:{},complete:0,incomplete:0,inProgress:0,notApplicable:0,tiers:{VS:0,S:0,U:0},averageKpi:null}});
 assert.equal(validateKpiResponse(f,'2026-10','2026-10-15',true),f);
});

// Route-level guard must agree with sidebar permission; checking only the path
// registry misses stale router.jsx deployments (all three EOD links redirect home).
test('canonical EOD routes share WFM pages while occupancy remains employee-scoped',()=>{
 const router=readFileSync(new URL('../../router.jsx',import.meta.url),'utf8');
 const routeEntries=[['/eod-report/calls','calls','CallsEodPage'],['/eod-report/emails','emails','EmailsEodPage'],['/eod-report/chats','chats','ChatsEodPage'],['/occupancy','occupancy','OccupancyPage']];
 for(const [path,kind,page] of routeEntries){
  const element=kind==='occupancy'?'\\s*<OperationalReport kind="occupancy">\\s*<OccupancyPage\\s*/>\\s*</OperationalReport>':'\\s*<'+page+'\\s*/>';
  const route=router.match(new RegExp('path="'+path+'"\\s+element=\\{\\(\\s*<Protected permission=\\{PERMISSIONS\\.(\\w+)\\}>'+element));
  assert.ok(route,`Missing scoped router element for ${path}`);
  assert.equal(route[1],kind==='occupancy'?'VIEW_US_VISA_OCCUPANCY_TRACKING':'VIEW_US_VISA_OPERATIONAL_REPORT',path);
  for(const level of [5,8,6,7,9,10]){
   const user={adminAccess:level,tokenType:'admin',assignedAccounts:[]};
   const allowed=!(kind==='occupancy'&&level===6);
   assert.equal(canAccessDashboardPath(user,path),allowed,`${level}: ${path}`);
   const links=getAllowedModules(user).flatMap(m=>m.submodules||[m]);
   assert.equal(links.find(m=>m.path===path)?.permission,allowed?route[1]:undefined,`${level}: ${path}`);
  }
  for(const level of [0,1,2,3,4,11]) assert.equal(canAccessDashboardPath({adminAccess:level,tokenType:'employee'},path),false,path);
 }
 assert.match(router,/\[5,8\]\.includes\(getUserAdminAccess\(authUser\)\)\s*\?\s*<EmployeeKpiPage operationalKind=\{kind\}\/>\s*:\s*children/);
 const guard=readFileSync(new URL('../../components/common/auth/ProtectedRoute.jsx',import.meta.url),'utf8');
 assert.match(guard,/permission\s*\?\s*hasPermission\(permission\)/);
 assert.match(guard,/<Navigate to=\{homeRoute\} replace/);
});
