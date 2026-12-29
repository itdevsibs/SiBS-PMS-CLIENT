import {manilaDate,dailyParams,assertReportPeriod,DAILY_FILTERS} from './employeeDailyModel.js';
import TablePagination from '@/components/common/tables/TablePagination';
import EmployeeReportFilterBar, { ReportDropdown, ReportNotice } from './EmployeeReportFilterBar.jsx';
import {PeriodSelector,DailyFilter,WorkforceLabel} from './EmployeeDailyControls.jsx';
import {employeeWindowLabel} from './employeeReportCoverageModel.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import AdminSidebar from '@/components/common/layout/AdminSidebar';
import AppHeader from '@/components/common/layout/AppHeader';
import ConfirmationModal from '@/components/common/ui/ConfirmationModal';
import LoadingModal from '@/components/common/ui/LoadingModal';
import EmployeeCalculationBreakdownModal from './EmployeeCalculationBreakdownModal.jsx';
import EmployeeReportCoveragePanel from './EmployeeReportCoveragePanel.jsx';
import useDashboardPage from '@/hooks/useDashboardPage';
import { fetchEmployeeSummary, refreshEmployeeKpi } from '@/lib/axios/us-visa-employee-kpi';
import { SUMMARY_VIEWS, SUMMARY_SORTS, manilaMonth, periodParams, formatSummaryMetric, validateSummaryResponse, reportError } from './employeeSummaryModel.js';

const buttonClass='inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
const unitLabel={hours:'hrs',clock:'m:ss',ratio:'%',count:'',decimal:''};

function EmployeeSummaryReport({readOnly=false}) {
  const [selectedEmployee,setSelectedEmployee]=useState(null);
  const [monthlyMonth,setMonth]=useState(manilaMonth);
  const [mode,setMode]=useState('DAILY');
  const [date,setDate]=useState(manilaDate);
  const [dailyStatus,setDailyStatus]=useState('ALL');
  const daily=mode==='DAILY', month=daily?date.slice(0,7):monthlyMonth;
  const reportDate=daily?date:undefined;
  const periodKey=reportDate??month;
  const [taskOrder,setTaskOrder]=useState('ALL');
  const [draftSearch,setDraftSearch]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(25);
  const [sortBy,setSortBy]=useState('employeeName');
  const [sortDir,setSortDir]=useState('asc');
  const [view,setView]=useState('overview');
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState(null);
  const [orderOptions,setOrderOptions]=useState({month:null,values:[]});
  const [refreshing,setRefreshing]=useState(false);
  const [confirmRefresh,setConfirmRefresh]=useState(false);
  const [refreshError,setRefreshError]=useState('');
  const refreshRef=useRef(null);
  const params=useMemo(()=>({...(daily?{...dailyParams(date),dailyStatus}:periodParams(month)),taskOrder,search,page,pageSize,sortBy,sortDir}),[daily,date,month,dailyStatus,taskOrder,search,page,pageSize,sortBy,sortDir]);
  const requestKey=JSON.stringify([params,revision]);
  useEffect(()=>{setSelectedEmployee(null);},[requestKey]);
  const current=result?.key===requestKey&&!refreshing&&!refreshError;
  const report=current?result.report:null;
  const error=refreshError||(current?result.error:'');
  const loading=!current&&!error&&!refreshing;
  useEffect(()=>{
    if(refreshing||refreshError)return;
    const controller=new AbortController();let active=true;
    fetchEmployeeSummary(params,controller.signal).then(response=>{
      if(!active)return;
      const valid=validateSummaryResponse(response,month,reportDate);
      if(valid.data.pagination.page!==page||valid.data.pagination.pageSize!==pageSize)throw new Error('Unexpected pagination');
      setOrderOptions({month:periodKey,values:valid.data.taskOrders.filter(v=>typeof v==='string'&&/^TO[1-9]\d*$/.test(v))});
      const lastPage=Math.max(1,valid.data.pagination.totalPages);
      if(page>lastPage){setPage(lastPage);return;}
      setResult({key:requestKey,report:valid,error:''});
    }).catch(err=>{if(active&&!controller.signal.aborted)setResult({key:requestKey,report:null,error:reportError(err)});});
    return()=>{active=false;controller.abort();};
  },[params,month,page,pageSize,requestKey,refreshing,refreshError]);
  useEffect(()=>()=>{const c=refreshRef.current;refreshRef.current=null;c?.abort();},[]);
  function resetPage(){setPage(1);setRefreshError('');}
  const commitSearch=useCallback(value=>{setSearch(value);setPage(1);setRefreshError('');},[]);
  function selectMonth(value){try{periodParams(value);}catch{return;}setMonth(value);setTaskOrder('ALL');resetPage();}
  function selectDate(value){try{dailyParams(value);}catch{return;}setDate(value);resetPage();}
  function selectMode(value){if(mode===value||refreshing)return;setMode(value);setTaskOrder('ALL');setDailyStatus('ALL');resetPage();}
  function reload(){setRefreshError('');setRevision(v=>v+1);}
  async function recalculate(){
    setConfirmRefresh(false);
    if(readOnly||refreshRef.current||loading||refreshing)return;
    const controller=new AbortController();refreshRef.current=controller;
    setRefreshing(true);setResult(null);setRefreshError('');
    try{
      const response=await refreshEmployeeKpi(daily?dailyParams(date):periodParams(month),controller.signal);
      if(response?.success!==true)throw new Error('Invalid refresh response');
      assertReportPeriod(response,month,reportDate);
      if(refreshRef.current===controller)setRevision(v=>v+1);
    }catch(err){if(refreshRef.current===controller&&!controller.signal.aborted)setRefreshError(reportError(err));}
    finally{if(refreshRef.current===controller){refreshRef.current=null;setRefreshing(false);}}
  }
  const columns=SUMMARY_VIEWS.find(v=>v.key===view).columns;
  // Selection belongs to this exact report view. Changing filters/period or reloading unmounts the modal.
  const detailSelection=selectedEmployee?.requestKey===requestKey&&report?selectedEmployee:null;
  const data=report?.data;
  const rows=data?.employees??[];
  const pagination=data?.pagination;
  const taskOrders=orderOptions.month===periodKey?orderOptions.values:[];
  const options=[...new Set([...taskOrders,...(taskOrder==='ALL'?[]:[taskOrder])])];
  return <>
    <EmployeeReportFilterBar search={{draft:draftSearch,value:search,onDraft:setDraftSearch,onCommit:commitSearch,disabled:refreshing}} onReload={reload} onRecalculate={readOnly?undefined:()=>setConfirmRefresh(true)} busy={loading||refreshing} reloading={loading||refreshing}>
      <PeriodSelector mode={mode} date={date} month={monthlyMonth} onMode={selectMode} onDate={selectDate} onMonth={selectMonth} disabled={refreshing}/>
      <ReportDropdown label="Task Order" value={taskOrder} onChange={v=>{setTaskOrder(v);resetPage();}} options={[["ALL","All Task Orders"],...options.map(to=>[to,to])]} disabled={refreshing} className="w-full sm:w-[140px]"/>
      {daily&&<DailyFilter label="Workforce status" value={dailyStatus} onChange={v=>{setDailyStatus(v);resetPage();}} options={DAILY_FILTERS} disabled={refreshing}/>}

    </EmployeeReportFilterBar>
    <ReportNotice title="Provisional report. Not approved for scoring or incentives.">Reference values use available records, including standard schedule candidates where breaks are unresolved. Attendance uses classified days; tardiness uses matched schedule and attendance days. A dash indicates unavailable evidence, not zero.</ReportNotice>
    {error&&<div role="alert" className="sibs-card flex flex-wrap items-center justify-between gap-2 border border-red-200 bg-red-50 p-3 text-xs text-red-800"><span className="flex items-center gap-2"><AlertCircle size={16}/>{error}</span><button type="button" className={buttonClass} onClick={reload}>Retry report</button></div>}
    <div className="sibs-card min-w-0 shrink-0 bg-white p-3 sm:p-4" aria-busy={loading||refreshing}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-sm font-bold text-[#042c51]">{daily?'Daily':'Monthly'} employee metrics</h3><p className="mt-1 text-xs text-slate-500">{pagination?`${pagination.total.toLocaleString('en-US')} matching employees`:'Employee population not loaded'} · Manila reporting dates</p></div>
        <div className="relative z-40 flex flex-wrap items-end gap-2">
          <ReportDropdown label="Sort by" value={sortBy} onChange={v=>{setSortBy(v);resetPage();}} options={SUMMARY_SORTS} disabled={refreshing} className="w-full sm:w-[166px]"/>
          <ReportDropdown label="Direction" value={sortDir} onChange={v=>{setSortDir(v);resetPage();}} options={[['asc','Ascending'],['desc','Descending']]} disabled={refreshing} className="w-full sm:w-[115px]"/>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Metric views">{SUMMARY_VIEWS.map(v=><button key={v.key} type="button" aria-pressed={view===v.key} onClick={()=>setView(v.key)} className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${view===v.key?'border-[#042c51] bg-[#042c51] text-white':'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{v.label}</button>)}</div>
      {(loading||refreshing)?<div role="status" className="flex min-h-48 flex-col items-center justify-center gap-2 text-xs text-slate-600"><Loader2 size={24} className="animate-spin text-[#042c51]"/><strong>{refreshing?'Recalculating report…':'Loading employee report…'}</strong><span>A cold request may need to retrieve operational and workforce data.</span></div>:error?<div className="min-h-32 p-6 text-center text-xs text-slate-500">No report is displayed while the request is unsuccessful.</div>:!rows.length?<div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-xs text-slate-500"><strong className="text-slate-700">{report?.status==='NO_ELIGIBLE_CANDIDATES'?'No eligible employee candidates':'No matching employees'}</strong><span>{report?.status==='NO_ELIGIBLE_CANDIDATES'?'The backend found no eligible employee candidates for this period.':'Try another filter or reporting period.'}</span></div>:
      <div tabIndex={0} role="region" aria-label="Scrollable employee metrics table" className="sibs-scrollbar mt-3 max-h-[58vh] overflow-auto rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-100">
        <table className="w-full border-separate border-spacing-0 text-left text-xs"><caption className="sr-only">Employee Summary, {periodKey}; selected metric view</caption><thead><tr className="text-[11px] font-bold text-slate-600"><th scope="col" className="sticky left-0 top-0 z-30 min-w-[180px] border-b border-r border-slate-200 bg-slate-50 px-3 py-3">Employee / SiBS ID</th><th scope="col" className="sticky top-0 z-20 min-w-[90px] border-b border-slate-200 bg-slate-50 px-3 py-3">Task Order</th><th scope="col" className="sticky top-0 z-20 min-w-[110px] border-b border-slate-200 bg-slate-50 px-3 py-3">Evidence</th>{columns.map(c=><th key={c.key} scope="col" className="sticky top-0 z-20 min-w-[116px] max-w-[200px] border-b border-slate-200 bg-slate-50 px-3 py-3 text-right">{c.label}{unitLabel[c.unit]&&<span className="block text-[10px] font-normal text-slate-500">{unitLabel[c.unit]}</span>}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.sibsId} className="group hover:bg-slate-50"><th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2.5 font-medium group-hover:bg-slate-50"><button type="button" className="max-w-[230px] break-words text-left font-semibold text-[#042c51] underline decoration-slate-300 underline-offset-2 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#042c51]" aria-label={`View calculation breakdown for ${row.employeeName||row.sibsId}, SiBS ID ${row.sibsId}`} onClick={()=>setSelectedEmployee({sibsId:row.sibsId,requestKey,month,date:reportDate,calculatedAt:report?.cache?.calculatedAt??null})}>{row.employeeName||'Name unavailable'}</button><div className="mt-0.5 text-[10px] font-normal text-slate-500">{row.sibsId}</div>{daily&&<div className="mt-1"><WorkforceLabel status={row.dailyStatus}/></div>}{employeeWindowLabel(row.eligibility,report)&&<div className="mt-0.5 text-[10px] font-normal text-slate-600">{employeeWindowLabel(row.eligibility,report)}</div>}</th><td className="whitespace-nowrap border-b border-slate-100 px-3 py-2.5">{row.taskOrder||'—'}</td><td className="border-b border-slate-100 px-3 py-2.5"><span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">Provisional</span>{!!row.issues?.length&&<div className="mt-1 text-[10px] text-slate-500">{row.issues.length} evidence issues</div>}</td>{columns.map(c=>{const value=row.metrics?.[c.key];const missing=typeof value!=='number'||!Number.isFinite(value);const partial=row.issues?.some(i=>i?.metric===c.key&&i?.code==='OBSERVED_PARTIAL_COVERAGE');const flagged=row.issues?.some(i=>i?.metric===c.key)||(!missing&&(value<0||(c.unit==='ratio'&&value>1)));return <td key={c.key} title={missing?'Unavailable evidence':partial?'Observed/reference value; full-period coverage not verified':flagged?'Review required; reference value preserved':undefined} className={`whitespace-nowrap border-b border-slate-100 px-3 py-2.5 text-right tabular-nums ${missing?'text-slate-400':flagged?'font-semibold text-amber-800':'text-slate-700'}`}>{formatSummaryMetric(value,c.unit)}{flagged&&!missing&&<span aria-label={partial?"Observed partial coverage":"Review required"} className="ml-1 text-amber-700">{partial?"†":"*"}</span>}</td>;})}</tr>)}</tbody></table>
      </div>}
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
      <p className="mt-2 text-[10px] text-slate-500">— Unavailable · * Review required. † Observed partial coverage. Hours are displayed as decimal hours; AHT as minutes:seconds. Values are formatted only; no client-side KPI calculation.</p>
    </div>
    {report&&<EmployeeReportCoveragePanel key={`${periodKey}:${report.cache?.calculatedAt??requestKey}`} month={month} date={reportDate} report={report} onReload={reload}/>}
    {detailSelection&&<EmployeeCalculationBreakdownModal key={`${detailSelection.month}:${detailSelection.sibsId}:${detailSelection.requestKey}`} selection={detailSelection} onClose={()=>setSelectedEmployee(null)}/>}
    <ConfirmationModal isOpen={confirmRefresh} title="Recalculate employee report?" message={daily?`Recalculate ${date}? This refreshes source data and invalidates related daily, history and monthly caches for ${month}.` : "This clears the selected month’s server cache, retrieves current source data and recalculates the report. It may take longer than reloading."} cancelText="Cancel" confirmText="Recalculate" tone="neutral" onCancel={()=>setConfirmRefresh(false)} onConfirm={recalculate}/>
  </>;
}

export default function EmployeeSummaryPage(){
  const dashboard=useDashboardPage();
  // Clear in-memory employee rows if authenticated user/interface changes.
  const user=dashboard.authUser;
  const identity=JSON.stringify([user?.sibsId??user?.sibs_id??user?.employeeCode??user?.username??user?.id??user?.email,user?.adminAccess??user?.admin_access,user?.chosenInterface]);
  return <section className="font-jakarta flex h-screen max-h-[100dvh] min-h-screen overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
    <AdminSidebar isMobileOpen={dashboard.isMobileSidebarOpen} modules={dashboard.modules} onLogoutClick={()=>dashboard.setShowLogoutModal(true)} onMobileClose={()=>dashboard.setIsMobileSidebarOpen(false)} userName={dashboard.userName} userRole={user?.email||dashboard.roleLabel}/>
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden"><AppHeader title="Employee Summary" subtitle="Workforce Management System" userName={dashboard.userName} onMenuClick={()=>dashboard.setIsMobileSidebarOpen(true)} onLogoutClick={()=>dashboard.setShowLogoutModal(true)}/><main className="sibs-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 py-3 sm:px-4 lg:px-5"><EmployeeSummaryReport key={identity} readOnly={Number(user?.adminAccess??user?.admin_access)===6}/></main></div>
    <ConfirmationModal isOpen={dashboard.showLogoutModal} title="Confirm logout" message="Are you sure you want to logout?" cancelText="Cancel" confirmText="Logout" tone="neutral" onCancel={()=>dashboard.setShowLogoutModal(false)} onConfirm={dashboard.handleLogout}/><LoadingModal isOpen={dashboard.isLoggingOut} title="Logging out" message="Please wait while we end your session."/>
  </section>;
}
