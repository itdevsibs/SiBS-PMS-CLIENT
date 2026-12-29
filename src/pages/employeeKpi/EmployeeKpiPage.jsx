import {getUserAdminAccess} from "@/config/accessControl";
import {manilaDate,dailyParams,assertReportPeriod,DAILY_FILTERS,CALCULATION_FILTERS,CLASSIFICATION_FILTERS,availablePointsLabel,hasNegativeShiftWarning} from './employeeDailyModel.js';
import TablePagination from '@/components/common/tables/TablePagination';
import EmployeeReportFilterBar, { ReportDropdown } from './EmployeeReportFilterBar.jsx';
import {PeriodSelector,DailyFilter,WorkforceLabel} from './EmployeeDailyControls.jsx';
import {employeeWindowLabel} from './employeeReportCoverageModel.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Eye } from 'lucide-react';
import { Skeleton } from "@/components/common/ui/Skeleton.jsx";
import AdminSidebar from '@/components/common/layout/AdminSidebar';
import AppHeader from '@/components/common/layout/AppHeader';
import ConfirmationModal from '@/components/common/ui/ConfirmationModal';
import LoadingModal from '@/components/common/ui/LoadingModal';
import EmployeeCalculationBreakdownModal from './EmployeeCalculationBreakdownModal.jsx';
import ManagementOperationalReport, { OPERATIONAL_REPORT_TITLES } from './ManagementOperationalReport.jsx';
import EmployeeReportCoveragePanel from './EmployeeReportCoveragePanel.jsx';
import useDashboardPage from '@/hooks/useDashboardPage';
import { fetchEmployeeKpi, refreshEmployeeKpi } from '@/lib/axios/us-visa-employee-kpi';
import { manilaMonth, periodParams } from './employeeSummaryModel.js';
import { KPI_COMPONENTS, KPI_SORTS, KPI_STATUSES, validateKpiResponse, formatKpiPoints, formatKpiTotal, kpiReportError } from './employeeKpiModel.js';

const buttonClass='inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

function KpiSkeletonRows({daily,pageSize}) {
  return Array.from({length:Math.min(pageSize,10)},(_,i)=><tr key={i} aria-hidden="true" className="bg-white even:bg-slate-50">
    <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2.5"><Skeleton className="h-3 w-32 max-w-full motion-reduce:animate-none"/><Skeleton className="mt-1 h-2.5 w-12 motion-reduce:animate-none"/>{daily&&<Skeleton className="mt-1 h-4 w-20 motion-reduce:animate-none"/>}</td>
    <td className="border-b border-slate-100 px-3 py-2.5"><Skeleton className="h-3 w-10 motion-reduce:animate-none"/></td>
    {KPI_COMPONENTS.map(c=><td key={c.key} className="border-b border-slate-100 px-3 py-2.5"><Skeleton className="ml-auto h-3 w-10 motion-reduce:animate-none"/><Skeleton className="ml-auto mt-1 h-2 w-6 motion-reduce:animate-none"/></td>)}
    <td className="border-b border-slate-100 px-3 py-2.5"><Skeleton className="h-3 w-14 motion-reduce:animate-none"/></td>
    <td className="border-b border-slate-100 px-3 py-2.5"><Skeleton className="h-3 w-24 max-w-full motion-reduce:animate-none"/><Skeleton className="mt-1 h-2.5 w-16 motion-reduce:animate-none"/></td>
    <td className="border-b border-slate-100 px-3 py-2.5"><Skeleton className="h-9 w-16 rounded-lg motion-reduce:animate-none"/></td>
  </tr>);
}

function EmployeeKpiReport({management=false,operationsManager=false,readOnly=false}) {
  const [selectedEmployee,setSelectedEmployee]=useState(null);
  const [monthlyMonth,setMonth]=useState(manilaMonth);
  const [mode,setMode]=useState('MONTHLY');
  const [date,setDate]=useState(manilaDate);
  const [dailyStatus,setDailyStatus]=useState('ALL');
  const [calculationStatus,setCalculationStatus]=useState('ALL');
  const [classification,setClassification]=useState('ALL');
  const daily=mode==='DAILY', month=daily?date.slice(0,7):monthlyMonth;
  const reportDate=daily?date:undefined;
  const periodKey=reportDate??month;
  const [taskOrder,setTaskOrder]=useState('ALL');
  const [teamLeader,setTeamLeader]=useState('ALL');
  const [teamOptions,setTeamOptions]=useState([]);
  const [teamNames,setTeamNames]=useState({});
  const [draftSearch,setDraftSearch]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(25);
  const [sortBy,setSortBy]=useState('totalPoints');
  const [sortDir,setSortDir]=useState('desc');
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState(null);
  const [orderOptions,setOrderOptions]=useState({month:null,values:[]});
  const [refreshing,setRefreshing]=useState(false);
  const [confirmRefresh,setConfirmRefresh]=useState(false);
  const [refreshError,setRefreshError]=useState('');
  const refreshRef=useRef(null);
  const params=useMemo(()=>({...(daily?{...dailyParams(date),dailyStatus}:periodParams(month)),calculationStatus,classification,taskOrder,search,page,pageSize,sortBy,sortDir,...(operationsManager&&teamLeader!=='ALL'?{teamLeader}:{})}),[daily,date,month,dailyStatus,calculationStatus,classification,taskOrder,search,page,pageSize,sortBy,sortDir,operationsManager,teamLeader]);
  const requestKey=JSON.stringify([params,revision]);
  useEffect(()=>{setSelectedEmployee(null);},[requestKey]);
  const current=result?.key===requestKey&&!refreshing&&!refreshError;
  const report=current?result.report:null;
  const error=refreshError||(current?result.error:'');
  const loading=!current&&!error&&!refreshing;
  const pending=loading||refreshing;
  useEffect(()=>{
    if(refreshing||refreshError)return;
    const controller=new AbortController();let active=true;
    fetchEmployeeKpi(params,controller.signal).then(response=>{
      if(!active)return;
      const valid=validateKpiResponse(response,month,reportDate,management);
      if(valid.data.pagination.page!==page||valid.data.pagination.pageSize!==pageSize)throw new Error('Unexpected pagination');
      if(operationsManager){setTeamOptions((valid.data.teamLeaders??[]).filter(v=>typeof v==='string'&&/^\d{1,15}$/.test(v)));setTeamNames(Object.fromEntries((valid.data.teamLeaderOptions??[]).filter(t=>typeof t?.uid==='string'&&typeof t?.name==='string').map(t=>[t.uid,t.name])));}
      setOrderOptions({month:periodKey,values:valid.data.taskOrders.filter(v=>typeof v==='string'&&/^TO[1-9]\d*$/.test(v))});
      const lastPage=Math.max(1,valid.data.pagination.totalPages);
      if(page>lastPage){setPage(lastPage);return;}
      setResult({key:requestKey,report:valid,error:''});
    }).catch(err=>{if(active&&!controller.signal.aborted)setResult({key:requestKey,report:null,error:kpiReportError(err)});});
    return()=>{active=false;controller.abort();};
  },[params,month,page,pageSize,requestKey,refreshing,refreshError,operationsManager]);
  useEffect(()=>()=>{const c=refreshRef.current;refreshRef.current=null;c?.abort();},[]);
  function resetPage(){setPage(1);setRefreshError('');}
  const commitSearch=useCallback(value=>{setSearch(value);setPage(1);setRefreshError('');},[]);
  function selectMonth(value){try{periodParams(value);}catch{return;}setMonth(value);setTaskOrder('ALL');resetPage();}
  function selectDate(value){try{dailyParams(value);}catch{return;}setDate(value);resetPage();}
  function selectMode(value){if(mode===value||refreshing)return;setMode(value);if(sortBy==='provisionalRank')setSortBy('totalPoints');setTaskOrder('ALL');setDailyStatus('ALL');setCalculationStatus('ALL');setClassification('ALL');resetPage();}
  function reload(){setRefreshError('');setRevision(v=>v+1);}
  async function recalculate(){
    setConfirmRefresh(false);
    if(readOnly||management||refreshRef.current||loading||refreshing)return;
    const controller=new AbortController();refreshRef.current=controller;
    setRefreshing(true);setResult(null);setRefreshError('');
    try{
      const response=await refreshEmployeeKpi(daily?dailyParams(date):periodParams(month),controller.signal);
      if(response?.success!==true)throw new Error('Invalid refresh response');
      assertReportPeriod(response,month,reportDate);
      if(refreshRef.current===controller)setRevision(v=>v+1);
    }catch(err){if(refreshRef.current===controller&&!controller.signal.aborted)setRefreshError(kpiReportError(err));}
    finally{if(refreshRef.current===controller){refreshRef.current=null;setRefreshing(false);}}
  }
  // Selection belongs to this exact report view. Changing filters/period or reloading unmounts the modal.
  const detailSelection=selectedEmployee?.requestKey===requestKey&&report?selectedEmployee:null;
  const data=report?.data;
  const rows=data?.employees??[];
  const pagination=data?.pagination;
  const taskOrders=orderOptions.month===periodKey?orderOptions.values:[];
  const openDetail=row=>setSelectedEmployee({sibsId:row.sibsId,requestKey,month,management,date:reportDate,calculatedAt:report?.cache?.calculatedAt??null});
  const options=[...new Set([...taskOrders,...(taskOrder==='ALL'?[]:[taskOrder])])];
  return <>
    <EmployeeReportFilterBar search={{draft:draftSearch,value:search,onDraft:setDraftSearch,onCommit:commitSearch,disabled:refreshing}} onReload={reload} onRecalculate={readOnly||management?undefined:()=>setConfirmRefresh(true)} busy={loading||refreshing} reloading={loading||refreshing}>
      <PeriodSelector mode={mode} date={date} month={monthlyMonth} onMode={selectMode} onDate={selectDate} onMonth={selectMonth} disabled={refreshing}/>
      {operationsManager&&<ReportDropdown label="Team Leader" value={teamLeader} onChange={v=>{setTeamLeader(v);setTaskOrder('ALL');resetPage();}} options={[['ALL','All managed teams'],...[...new Set([...teamOptions,...(teamLeader==='ALL'?[]:[teamLeader])])].map(uid=>[uid,teamNames[uid]?`${teamNames[uid]} · ${uid}`:`TL · ${uid}`])]} disabled={refreshing} className="w-full sm:w-[150px]"/>}
      <ReportDropdown label="Task Order" value={taskOrder} onChange={v=>{setTaskOrder(v);resetPage();}} options={[["ALL","All Task Orders"],...options.map(to=>[to,to])]} disabled={refreshing} className="w-full sm:w-[140px]"/>
      {daily&&<DailyFilter label="Workforce status" value={dailyStatus} onChange={v=>{setDailyStatus(v);resetPage();}} options={DAILY_FILTERS} disabled={refreshing}/>}

      <DailyFilter label="Calculation status" value={calculationStatus} onChange={v=>{setCalculationStatus(v);resetPage();}} options={daily?CALCULATION_FILTERS:CALCULATION_FILTERS.filter(([k])=>['COMPLETE','INCOMPLETE'].includes(k))} disabled={refreshing}/>
      <DailyFilter label="Reference classification" value={classification} onChange={v=>{setClassification(v);resetPage();}} options={CLASSIFICATION_FILTERS} disabled={refreshing}/>
      {!management&&report&&<EmployeeReportCoveragePanel compact key={`${periodKey}:${report.cache?.calculatedAt??requestKey}`} month={month} date={reportDate} report={report} onReload={reload}/>}
    </EmployeeReportFilterBar>
    {error&&<div role="alert" className="sibs-card flex flex-wrap items-center justify-between gap-2 border border-red-200 bg-red-50 p-3 text-xs text-red-800"><span className="flex items-center gap-2"><AlertCircle size={16}/>{error}</span><button type="button" className={buttonClass} onClick={reload}>Retry report</button></div>}
    <div className="sibs-card flex min-h-[300px] min-w-0 flex-1 flex-col bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-sm font-bold text-[#042c51]">{daily?'Daily':'Monthly'} employee scores</h3><p className="mt-1 text-xs text-slate-500">{pagination?`${pagination.total.toLocaleString('en-US')} matching employees`:pending?'Retrieving employee population…':'Employee population not loaded'} · {daily?'Daily reference scores are not ranked':'Monthly scores are calculated from monthly evidence'}</p></div>
        <div className="relative z-40 flex flex-wrap items-end gap-2">
          <ReportDropdown label="Sort by" value={sortBy} onChange={v=>{setSortBy(v);resetPage();}} options={KPI_SORTS.filter(([k])=>k!=='provisionalRank')} disabled={refreshing} className="w-full sm:w-[166px]"/>
          <ReportDropdown label="Direction" value={sortDir} onChange={v=>{setSortDir(v);resetPage();}} options={[['asc','Ascending'],['desc','Descending']]} disabled={refreshing} className="w-full sm:w-[115px]"/>
        </div>
      </div>
      {pending&&<p role="status" className="mt-2 text-xs font-medium text-slate-600">{refreshing?'Recalculating report…':'Loading employee report…'}</p>}
      {error?<div className="min-h-32 p-6 text-center text-xs text-slate-500">No report is displayed while the request is unsuccessful.</div>:!pending&&!rows.length?<div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-xs text-slate-500"><strong className="text-slate-700">{report?.status==='NO_ELIGIBLE_CANDIDATES'?'No eligible employee candidates':'No matching employees'}</strong><span>{report?.status==='NO_ELIGIBLE_CANDIDATES'?'The backend found no eligible employee candidates for this period.':'Try another filter or reporting period.'}</span></div>:
      <div tabIndex={0} role="region" aria-label="Scrollable employee KPI table" aria-busy={pending} className="sibs-scrollbar mt-3 min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-100">
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          <caption className="sr-only">Employee KPI, {periodKey}; weighted points; select a row for calculation evidence</caption>
          <thead><tr className="text-[11px] font-bold text-slate-600">
            <th scope="col" className="sticky left-0 top-0 z-30 min-w-[180px] border-b border-r border-slate-200 bg-[#082d4e] text-white px-3 py-3">Employee / SiBS ID</th>
            {['Task Order'].map(label=><th key={label} scope="col" className="sticky top-0 z-20 min-w-[80px] border-b border-slate-200 bg-[#082d4e] text-white px-3 py-3">{label}</th>)}
            {KPI_COMPONENTS.map(c=><th key={c.key} scope="col" className="sticky top-0 z-20 min-w-[84px] border-b border-slate-200 bg-[#082d4e] text-white px-3 py-3 text-right">{c.label}<div className="block text-[10px] font-normal text-blue-100">{pending?<Skeleton aria-hidden="true" className="ml-auto mt-1 h-2.5 w-12 motion-reduce:animate-none"/>:<>{data?.configuration?.weights?.[c.key]??'—'} pts max</>}</div></th>)}
            {['KPI score','Classification','Details'].map(label=><th key={label} scope="col" className="sticky top-0 z-20 min-w-[125px] border-b border-slate-200 bg-[#082d4e] text-white px-3 py-3">{label}</th>)}
          </tr></thead>
          <tbody>{pending?<KpiSkeletonRows daily={daily} pageSize={pageSize}/>:rows.map(row=><tr key={row.sibsId} className="group hover:bg-slate-50">
            <th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2.5 font-medium group-hover:bg-slate-50"><button type="button" className="max-w-[230px] break-words text-left font-semibold text-[#042c51] underline decoration-slate-300 underline-offset-2 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#042c51]" aria-label={`View calculation breakdown for ${row.employeeName||row.sibsId}, SiBS ID ${row.sibsId}`} onClick={()=>openDetail(row)}>{row.employeeName||'Name unavailable'}</button><div className="mt-0.5 text-[10px] font-normal text-slate-500">{row.sibsId}</div>{daily&&<div className="mt-1"><WorkforceLabel status={row.dailyStatus}/></div>}{employeeWindowLabel(row.eligibility,report)&&<div className="mt-0.5 text-[10px] font-normal text-slate-600">{employeeWindowLabel(row.eligibility,report)}</div>}</th>
            <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2.5">{row.taskOrder||'—'}</td>
            {KPI_COMPONENTS.map(c=>{const component=row.components[c.key];return <td key={c.key} className="border-b border-slate-100 px-3 py-2.5 text-right tabular-nums"><button type="button" onClick={()=>openDetail(row)} title={`${c.label}: ${component.status==='REFERENCE_ONLY'?'Reference only':component.points===null?'Unavailable':'Weighted points'}`} className={`font-semibold underline-offset-2 hover:underline ${component.status==='REFERENCE_ONLY'?'text-amber-800':component.points===null?'text-slate-400':'text-[#042c51]'}`}>{formatKpiPoints(component.points)}</button>{component.status==='REFERENCE_ONLY'&&<span className="block text-[10px] text-amber-800">Ref.</span>}</td>;})}
            <td className="border-b border-slate-100 px-3 py-2.5 tabular-nums"><button type="button" className="font-bold text-[#042c51] hover:underline" onClick={()=>openDetail(row)}>{row.status==='NOT_APPLICABLE'?'N/A':row.totalPoints===null&&row.availableWeight>0?availablePointsLabel(row):formatKpiTotal(row.totalPoints)}</button>{row.totalPoints===null&&row.availableWeight>0&&<div className="text-[10px] text-slate-500">Partial points</div>}{hasNegativeShiftWarning(row)&&<div className="text-[10px] text-amber-800">Efficiency requires review</div>}</td>
            <td className="border-b border-slate-100 px-3 py-2.5"><div className="font-semibold text-slate-800">{row.referenceClassification??(row.status==='NOT_APPLICABLE'?'Not applicable':KPI_STATUSES[row.status])}</div>{row.status==='REFERENCE_ONLY'&&<span className="text-[10px] font-medium text-amber-800">Reference only</span>}</td>
            <td className="border-b border-slate-100 px-3 py-2.5"><button type="button" className={buttonClass} aria-label={`View calculation breakdown for ${row.employeeName||row.sibsId}`} onClick={()=>openDetail(row)}><Eye size={14}/> View</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {pending&&<div aria-hidden="true" className="mt-3 flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2"><Skeleton className="h-3 w-40 max-w-full motion-reduce:animate-none"/><div className="flex gap-1.5">{Array.from({length:5},(_,i)=><Skeleton key={i} className="h-8 w-8 motion-reduce:animate-none"/>)}</div></div>}
      {pagination&&<TablePagination
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        totalItems={pagination.total}
        pageSize={pagination.pageSize}
        onPageChange={setPage}
        itemLabel="employees"
        disabled={loading||refreshing}
        className="mt-3 shrink-0"
        extraLeft={
          <label className="ml-2 flex items-center gap-1.5">
            <span className="text-slate-500 font-normal">Rows per page:</span>
            <select aria-label="Rows per page" value={pageSize} disabled={loading||refreshing} onChange={event=>{setPageSize(Number(event.target.value));resetPage();}} className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 shadow-2xs outline-none focus:border-[#0b3b68] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50">
              {[10,25,50,100].map(size=><option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        }
      />}
    </div>
    {detailSelection&&<EmployeeCalculationBreakdownModal key={`${detailSelection.month}:${detailSelection.sibsId}:${detailSelection.requestKey}`} selection={detailSelection} onClose={()=>setSelectedEmployee(null)} onReload={reload}/>}
    <ConfirmationModal isOpen={confirmRefresh} title="Recalculate employee report?" message={daily?`Recalculate ${date}? This refreshes source data and invalidates related daily, history and monthly caches for ${month}.` : "This clears the selected month’s server cache, retrieves current source data and recalculates the report. It may take longer than reloading."} cancelText="Cancel" confirmText="Recalculate" tone="neutral" onCancel={()=>setConfirmRefresh(false)} onConfirm={recalculate}/>
  </>;
}

export default function EmployeeKpiPage({managementHome=false,operationalKind=null}){
  const dashboard=useDashboardPage();
  // Clear in-memory employee rows if authenticated user/interface changes.
  const user=dashboard.authUser;
  const access=getUserAdminAccess(user);
  const management=[5,8].includes(access);
  const identity=JSON.stringify([user?.sibsId??user?.sibs_id??user?.employeeCode??user?.username??user?.id??user?.email,user?.adminAccess??user?.admin_access,user?.chosenInterface]);
  return <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
    <AdminSidebar isMobileOpen={dashboard.isMobileSidebarOpen} modules={dashboard.modules} onLogoutClick={()=>dashboard.setShowLogoutModal(true)} onMobileClose={()=>dashboard.setIsMobileSidebarOpen(false)} userName={dashboard.userName} userRole={user?.email||dashboard.roleLabel}/>
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden"><AppHeader title={operationalKind?OPERATIONAL_REPORT_TITLES[operationalKind]:managementHome?(access===5?"Operations Performance":"Team Performance"):"Employee KPI"} subtitle="Performance Management System" userName={dashboard.userName} onMenuClick={()=>dashboard.setIsMobileSidebarOpen(true)} onLogoutClick={()=>dashboard.setShowLogoutModal(true)}/><main className="sibs-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 py-3 sm:px-4 lg:px-5">{operationalKind&&management?<ManagementOperationalReport key={`${identity}:${operationalKind}`} kind={operationalKind} operationsManager={access===5}/>:<EmployeeKpiReport key={identity} management={management} operationsManager={access===5} readOnly={access===6}/>}</main></div>
    <ConfirmationModal isOpen={dashboard.showLogoutModal} title="Confirm logout" message="Are you sure you want to logout?" cancelText="Cancel" confirmText="Logout" tone="neutral" onCancel={()=>dashboard.setShowLogoutModal(false)} onConfirm={dashboard.handleLogout}/><LoadingModal isOpen={dashboard.isLoggingOut} title="Logging out" message="Please wait while we end your session."/>
  </section>;
}
