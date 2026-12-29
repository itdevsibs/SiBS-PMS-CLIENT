import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {ACCESS,PERMISSIONS,isBodDeferredPath,hasPermissionForUser,canAccessDashboardPath,getAllowedModules,getUserAdminAccess,resolveUserRole,getHomeRouteForUser} from '../src/config/accessControl.js';
const bod={role:'bod',adminAccess:6,tokenType:'admin',assignedAccounts:[]};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const standardRoutes=['/bod','/view-graphs','/eod-report/calls','/eod-report/emails','/eod-report/chats','/employee-kpi/report','/employee-kpi/incentives','/employee-kpi/summary'];
const deferredRoutes=['/ai-report','/ai-report/view-graphs','/ai-report/view-graphs?section=calls','/ai-report/wow-report','/ai-report/calls','/ai-report/emails','/ai-report/qa','/ai-report/occupancy-hc','/ai-report/employee-ledger','/ai-report/policy','/ai-report/policies','/ai-report/policy-processing','/ai-report/employee-master-data','/ai-report/staffing-requirements','/ai-report/occupancy','/ai-report/attendance-sheet','/ai-report/calls-report','/ai-report/chat-reports','/frontsteps','/frontsteps?tab=dashboard-summary','/frontsteps/ai-report','/frontsteps/ai-report/summary','/frontsteps/ai-report/account-kpi','/frontsteps/ai-report/pmp-pip','/frontsteps/ai-report/policy-processing','/AI-REPORT/view-graphs','/FrontSteps/ai-report/summary/','/ai-report/future-feature'];
test('BOD exposes standard reporting navigation and routes; AI and prototype FrontSteps are deferred',()=>{
  assert.deepEqual(getAllowedModules(bod).map(m=>m.key),['wow-report','eod-report','employee-kpi-management']);
  for(const p of standardRoutes){assert.ok(canAccessDashboardPath(bod,p),p);assert.equal(isBodDeferredPath(p),false,p);}
  for(const p of deferredRoutes){assert.equal(canAccessDashboardPath(bod,p),false,p);assert.ok(isBodDeferredPath(p),p);}
  for(const p of ['/employee-master-data','/staffing-requirements','/task-order-ledger','/occupancy','/attendance-sheet','/import-data','/import-repository','/import-history','/superadmin','/us-visa-kpi-configuration','/interface-access-history'])assert.equal(canAccessDashboardPath(bod,p),false,p);
  assert.equal(hasPermissionForUser(bod,PERMISSIONS.VIEW_WOW_REPORT),true);
  for(const p of [PERMISSIONS.VIEW_AI_WOW_REPORT,PERMISSIONS.VIEW_FRONTSTEPS,PERMISSIONS.VIEW_POLICY_PROCESSING,PERMISSIONS.MANAGE_POLICY_PROCESSING])assert.equal(hasPermissionForUser(bod,p),false,p);
});
test('BOD interface selection cannot bypass deferred routes or become WFM',()=>{
  for(const chosenInterface of ['FrontSteps','WFM','US Visa']){const user={...bod,chosenInterface,accessibleInterfaces:['FrontSteps']};assert.equal(getUserAdminAccess(user),ACCESS.BOD);assert.equal(resolveUserRole(user),'bod');assert.equal(getHomeRouteForUser(user),'/bod');assert.equal(hasPermissionForUser(user,PERMISSIONS.VIEW_FRONTSTEPS),false);assert.equal(hasPermissionForUser(user,PERMISSIONS.MANAGE_POLICY_PROCESSING),false);assert.equal(hasPermissionForUser(user,PERMISSIONS.VIEW_EMPLOYEE_LEDGER),false);for(const p of deferredRoutes)assert.equal(canAccessDashboardPath(user,p),false,p);}
  for(const tokenType of ['employee',undefined])assert.equal(getAllowedModules({...bod,tokenType}).length,0);
});
test('non-BOD AI WoW permissions stay equivalent to the existing standard WoW permission',()=>{
  for(const [role,adminAccess] of [['admin',7],['wfm',9],['som',10],['om',5],['tl',8],['frontsteps',11],['employee',0]])for(const chosenInterface of [undefined,'FrontSteps','US Visa']){
    const user={role,adminAccess,tokenType:adminAccess?'admin':'employee',chosenInterface};const allowed=hasPermissionForUser(user,PERMISSIONS.VIEW_WOW_REPORT);
    assert.equal(hasPermissionForUser(user,PERMISSIONS.VIEW_AI_WOW_REPORT),allowed,role);assert.equal(canAccessDashboardPath(user,'/ai-report/view-graphs'),allowed,role);
  }
  const frontsteps={role:'frontsteps',adminAccess:11,tokenType:'admin'};assert.ok(canAccessDashboardPath(frontsteps,'/frontsteps/ai-report/summary'));assert.ok(canAccessDashboardPath(frontsteps,'/frontsteps'));
});
test('router blocks BOD deferred paths without importing a new AI module and retains report-only controls',()=>{
  const router=read('router.jsx');assert.doesNotMatch(router,/BodPublishedPolicyPage|PublishedPolicyAccess|FrontStepsEntry/);
  assert.match(router,/function Protected[\s\S]*?isBodSession\(authUser\) && isBodDeferredPath\(location.pathname\)[\s\S]*?<Navigate to="\/bod" replace/);
  assert.match(router,/path="\/ai-report\/view-graphs"[\s\S]*?<Protected permission=\{PERMISSIONS.VIEW_AI_WOW_REPORT\}>/);
  assert.match(router,/path="\/frontsteps"[\s\S]*?<Protected permission=\{PERMISSIONS.VIEW_FRONTSTEPS\}>[\s\S]*?<FrontStepsDashboard \/>/);
  // Every relative router import resolves with the already-integrated source tree.
  for(const [,path] of router.matchAll(/from "(\.\/[^"\n]+)"/g))assert.ok(['','.js','.jsx','.ts','.tsx','/index.js','/index.jsx'].some(ext=>existsSync(new URL('../'+path+ext,import.meta.url))),path);
  assert.match(read('pages/employeeKpi/EmployeeKpiPage.jsx'),/onRecalculate=\{readOnly\|\|management\?undefined/);assert.match(read('pages/employeeKpi/EmployeeSummaryPage.jsx'),/onRecalculate=\{readOnly\?undefined/);
});
test('BOD initial page only loads Calls; obsolete graph requests are canceled, combined reporting preserved',()=>{
  const page=read('pages/graphs/ViewGraphsPage.jsx');assert.match(page,/location.pathname === "\/bod" && isBodSession\(dashboard.authUser\) \? "calls" : ""/);assert.match(page,/getCallKpis\(callParams,\{signal:weekAbort.signal\}\)/);assert.match(page,/getEmailKpis\(emailParams,\{signal:weekAbort.signal\}\)/);assert.match(page,/getQualityAuditKpis\(qualityAuditParams,\{signal:weekAbort.signal\}\)/);
});
