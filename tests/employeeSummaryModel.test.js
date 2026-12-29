import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SUMMARY_VIEWS,SUMMARY_SORTS,manilaMonth,periodParams,formatSummaryMetric,validateSummaryResponse,reportError} from '../src/pages/employeeKpi/employeeSummaryModel.js';
import {createEmployeeKpiApi} from '../src/lib/axios/employeeKpiApiContract.js';
import {getAllowedModules,canAccessDashboardPath,hasPermissionForUser,PERMISSIONS} from '../src/config/accessControl.js';
const path='/employee-kpi/summary';
const perm=PERMISSIONS.VIEW_US_VISA_EMPLOYEE_KPI;
const fixture=()=>({success:true,period:{month:'2026-10'},officialPublicationAllowed:false,status:'PROVISIONAL_DYNAMIC_REPORT',data:{employees:[{sibsId:'1',metrics:{handledCalls:0,efficiencyRatio:null,expectedEmails:-607.04},issues:[]}],taskOrders:['TO10'],pagination:{page:1,pageSize:25,total:1,totalPages:1}}});
test('verified role sessions see KPI; incentives stay privileged',()=>{
 for(const level of [0,1,2,3,4,5,6,7,8,9,10,11])for(const tokenType of ['admin','employee',undefined]){
   const u={adminAccess:level,tokenType};const allowed=tokenType==='admin'&&[5,6,7,8,9].includes(level);
   assert.equal(hasPermissionForUser(u,perm),allowed);assert.equal(canAccessDashboardPath(u,path),allowed);
   const g=getAllowedModules(u).find(x=>x.key==='employee-kpi-management');assert.equal(!!g,allowed);
   if(g)assert.deepEqual(g.submodules.map(x=>x.path),([5,8].includes(level)?['/employee-kpi/report']:['/employee-kpi/report','/employee-kpi/incentives']));assert.equal(canAccessDashboardPath(u,'/employee-kpi'),false);
 }
});
test('reject guessed role, assigned-account fallback, invalid claims and FrontSteps interface',()=>{
 for(const u of [{role:'wfm',tokenType:'admin'},{tokenType:'admin',assignedAccounts:[{adminAccess:9}]},{tokenType:'admin',adminAccess:9,chosenInterface:'FrontSteps'},{tokenType:'admin',adminAccess:true},{tokenType:'admin',adminAccess:'9.0'}]) assert.equal(canAccessDashboardPath(u,path),false);
 assert.equal(canAccessDashboardPath({tokenType:'admin',admin_access:'9'},path),true);
});
test('all 64 unique metrics accessible across views, overview is subset',()=>{
 const all=SUMMARY_VIEWS.at(-1).columns;assert.equal(all.length,64);assert.equal(new Set(all.map(x=>x.key)).size,64);
 for(const view of SUMMARY_VIEWS)for(const c of view.columns)assert.ok(all.some(a=>a.key===c.key&&a.unit===c.unit));
 assert.ok(all.some(c=>c.key==='actualHoursHeroDashSeconds'));assert.equal(SUMMARY_SORTS.length,11);
});
test('Manila month boundaries and explicit period validation',()=>{
 assert.equal(manilaMonth(new Date('2026-11-30T15:59:59Z')),'2026-11');assert.equal(manilaMonth(new Date('2026-11-30T16:00:00Z')),'2026-12');
 assert.deepEqual(periodParams('2026-10','2026-12'),{year:2026,month:10});
 for(const m of ['2026-13','2027-01','1999-12','2026-1',''])assert.throws(()=>periodParams(m,'2026-12'));
});
test('display only: preserve null, known zero, fractional/negative references and durations',()=>{
 for(const v of [null,undefined,NaN,Infinity,'0'])assert.equal(formatSummaryMetric(v,'count'),'—');
 assert.equal(formatSummaryMetric(0,'count'),'0');assert.equal(formatSummaryMetric(0,'ratio'),'0.00%');
 assert.equal(formatSummaryMetric(1.2,'ratio'),'120.00%');assert.equal(formatSummaryMetric(-.1,'ratio'),'-10.00%');
 assert.equal(formatSummaryMetric(-607.0375,'decimal'),'-607.04');assert.equal(formatSummaryMetric(3600,'hours'),'1.00');
 assert.equal(formatSummaryMetric(317.43,'clock'),'5:17');assert.equal(formatSummaryMetric(59.9,'clock'),'1:00');
});
test('validate matching period, official status and response shape; retain original values',()=>{
 const f=fixture();assert.equal(validateSummaryResponse(f,'2026-10'),f);assert.equal(f.data.employees[0].metrics.handledCalls,0);assert.equal(f.data.employees[0].metrics.efficiencyRatio,null);
 assert.throws(()=>validateSummaryResponse(f,'2026-11'));assert.throws(()=>validateSummaryResponse({...f,officialPublicationAllowed:true},'2026-10'));assert.throws(()=>validateSummaryResponse({...f,data:{employees:[]}},'2026-10'));
 f.data.employees.push(f.data.employees[0]);assert.throws(()=>validateSummaryResponse(f,'2026-10'));
});
test('successful empty report remains distinct from failure',()=>{
 const f=fixture();f.status='NO_ELIGIBLE_CANDIDATES';f.data.employees=[];f.data.taskOrders=[];f.data.pagination.total=0;f.data.pagination.totalPages=0;assert.equal(validateSummaryResponse(f,'2026-10').status,'NO_ELIGIBLE_CANDIDATES');
 assert.throws(()=>validateSummaryResponse({...f,success:false},'2026-10'));
});
test('API uses authenticated shared transport, cancellation, strict query, refresh JSON only',async()=>{
 const calls=[];const f=fixture();const api=createEmployeeKpiApi({get:async(...args)=>{calls.push(['get',...args]);return {data:f};},post:async(...args)=>{calls.push(['post',...args]);return {data:f};}});
 const signal=new AbortController().signal;const params={year:2026,month:10,taskOrder:'ALL',search:'',page:1,pageSize:25,sortBy:'employeeName',sortDir:'asc'};
 assert.equal(await api.fetchEmployeeSummary(params,signal),f);assert.deepEqual(calls[0],['get','/kpis/us-visa/employee-summary',{signal,timeout:180000,skipCacheBust:true,params}]);
 await api.refreshEmployeeKpi({...params,fieldMappings:{}},signal);assert.deepEqual(calls[1],['post','/kpis/us-visa/employee-kpi/refresh',{year:2026,month:10},{signal,timeout:180000,skipCacheBust:true}]);
});
test('shared Axios opt-out is explicit; ordinary GET cache bust and headers preserved (static)',()=>{
 const source=readFileSync(new URL('../../lib/axios/api-template.js',import.meta.url),'utf8');assert.match(source,/if \(!config\.skipCacheBust\)\s*\{\s*config\.params = \{\s*\.\.\.\(config\.params \|\| \{\}\),\s*_t: Date\.now\(\),\s*\};\s*\}/);assert.match(source,/config\.headers\["Cache-Control"\] = "no-cache"/);assert.match(source,/withCredentials: true/);
});
test('route and page use permission and cancel obsolete requests; no local employee storage (static)',()=>{
 const router=readFileSync(new URL('../../router.jsx',import.meta.url),'utf8');assert.match(router,/path="\/employee-kpi\/summary"[\s\S]*?<Protected permission=\{PERMISSIONS\.VIEW_US_VISA_EMPLOYEE_KPI\}>\s*<Navigate to="\/employee-kpi\/report" replace/);
 const page=readFileSync(new URL('./EmployeeKpiPage.jsx',import.meta.url),'utf8');assert.match(page,/controller\.abort\(\)/);assert.match(page,/if\(!active\)return/);assert.match(page,/result\?\.key===requestKey/);assert.match(page,/onConfirm=\{recalculate\}/);assert.doesNotMatch(page,/localStorage|sessionStorage/);
});
test('sanitize error messages and no automatic retry advice for authentication',()=>{
 for(const status of [400,401,403,409,503,500])assert.ok(!reportError({response:{status,data:{message:'private secret'}}}).includes('private secret'));
 assert.match(reportError({response:{status:403}}),/do not have access/);assert.match(reportError({code:'ECONNABORTED'}),/may still be calculating/);
});
