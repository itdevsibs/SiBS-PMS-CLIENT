import {useCallback,useEffect,useMemo,useState} from 'react';
import DatePicker from '@/components/common/filters/DatePicker';
import {Skeleton} from '@/components/common/ui/Skeleton.jsx';
import TablePagination from '@/components/common/tables/TablePagination';
import {fetchManagementOperationalReport} from '@/lib/axios/us-visa-employee-kpi';
import EmployeeReportFilterBar,{ReportDropdown,filterLabel} from './EmployeeReportFilterBar.jsx';
import {PeriodSelector} from './EmployeeDailyControls.jsx';
import {dailyParams,manilaDate} from './employeeDailyModel.js';
import {manilaMonth,periodParams,formatSummaryMetric} from './employeeSummaryModel.js';
import {kpiReportError} from './employeeKpiModel.js';
import {OPERATIONAL_REPORT_COLUMNS,validateManagementOperationalResponse} from './managementOperationalReportModel.js';

export const OPERATIONAL_REPORT_TITLES={calls:'Calls Details',emails:'Email Details',chats:'Chat Details',occupancy:'Occupancy & Utilization'};
const cell='border-b border-slate-100 px-3 py-2.5 text-xs';
export default function ManagementOperationalReport({kind,operationsManager=false}){
  const columns=OPERATIONAL_REPORT_COLUMNS[kind];
  const [mode,setMode]=useState('DAILY');
  const [date,setDate]=useState(manilaDate);
  const [month,setMonth]=useState(manilaMonth);
  const [draft,setDraft]=useState(''); const [search,setSearch]=useState('');
  const [taskOrder,setTaskOrder]=useState('ALL'); const [teamLeader,setTeamLeader]=useState('ALL');
  const [page,setPage]=useState(1); const [pageSize,setPageSize]=useState(25); const [revision,setRevision]=useState(0);
  const [result,setResult]=useState(null); const [options,setOptions]=useState({taskOrders:[],teamLeaderOptions:[]});
  const daily=kind!=='occupancy'||mode==='DAILY';
  const params=useMemo(()=>({...daily?dailyParams(date):periodParams(month),search,taskOrder,page,pageSize,...operationsManager&&teamLeader!=='ALL'?{teamLeader}:{}}),[daily,date,month,search,taskOrder,page,pageSize,operationsManager,teamLeader]);
  const requestKey=JSON.stringify([kind,params,revision]);
  const current=result?.key===requestKey?result:null;
  const report=current?.report; const error=current?.error; const loading=!current;
  useEffect(()=>{
    const controller=new AbortController();let active=true;
    fetchManagementOperationalReport(kind,params,controller.signal).then(r=>{
      if(!active)return;
      const valid=validateManagementOperationalResponse(r,kind,params);
      setOptions({taskOrders:valid.data.taskOrders,teamLeaderOptions:valid.data.teamLeaderOptions??[]});
      if(page>Math.max(1,valid.data.pagination.totalPages)){setPage(Math.max(1,valid.data.pagination.totalPages));return;}
      setResult({key:requestKey,report:valid});
    }).catch(e=>{if(active&&!controller.signal.aborted){setOptions({taskOrders:[],teamLeaderOptions:[]});setResult({key:requestKey,error:kpiReportError(e)});}});
    return()=>{active=false;controller.abort();};
  },[kind,params,page,requestKey]);
  const commit=useCallback(v=>{setSearch(v);setPage(1);},[]);
  const resetPeriod=()=>{setPage(1);setTaskOrder('ALL');setTeamLeader('ALL');};
  const changeDate=v=>{try{dailyParams(v);}catch{return;}setDate(v);resetPeriod();};
  const changeMonth=v=>{try{periodParams(v);}catch{return;}setMonth(v);resetPeriod();};
  const orders=[...new Set([...options.taskOrders,...(taskOrder==='ALL'?[]:[taskOrder])])];
  const teams=options.teamLeaderOptions;
  return <>
    <EmployeeReportFilterBar search={{draft,value:search,onDraft:setDraft,onCommit:commit}} onReload={()=>setRevision(v=>v+1)} busy={loading} reloading={loading}>
      {kind==='occupancy'?<PeriodSelector mode={mode} date={date} month={month} onMode={v=>{setMode(v);resetPeriod();}} onDate={changeDate} onMonth={changeMonth}/>:<div><span className={filterLabel}>Reporting date · Manila</span><DatePicker ariaLabel="Reporting date · Manila" value={date} onChange={changeDate} getTodayDate={manilaDate} resetOnClear minDate="2000-01-01" maxDate={manilaDate()} className="w-[145px]"/></div>}
      {operationsManager&&<ReportDropdown label="Team Leader" value={teamLeader} onChange={v=>{setTeamLeader(v);setTaskOrder('ALL');setPage(1);}} options={[["ALL","All managed teams"],...teams.map(t=>[t.uid,t.name?`${t.name} · ${t.uid}`:`TL · ${t.uid}`])]}/>}
      <ReportDropdown label="Task Order" value={taskOrder} onChange={v=>{setTaskOrder(v);setPage(1);}} options={[["ALL","All Task Orders"],...orders.map(v=>[v,v])]}/>
    </EmployeeReportFilterBar>
    <div className="sibs-card min-w-0 bg-white p-3" aria-busy={loading}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">{daily?'Daily':'Monthly'} agent {kind==='occupancy'?'occupancy & utilization':kind+' performance'}</h2><span className="text-xs text-slate-500" role="status">{loading?'Loading employee report…':report?`${report.data.pagination.total} employees`:''}</span></div>
      {kind==='emails'&&<p className="mb-2 text-xs text-slate-500">Historical email candidates · estimated handling time at configured target AHT.</p>}
      {error?<div role="alert" className="rounded border border-red-200 p-3 text-xs text-red-700">{error} <button type="button" className="ml-2 underline" onClick={()=>setRevision(v=>v+1)}>Retry</button></div>:<>
        <div className="overflow-x-auto"><table className="w-full min-w-[580px] border-collapse text-left"><thead className="bg-sibs-primary-1 text-white"><tr><th className="px-3 py-2 text-xs">Employee</th><th className="px-3 py-2 text-xs">Task Order</th>{columns.map(c=><th key={c.key} className="px-3 py-2 text-right text-xs">{c.label}{c.unit==='hours'?' (hrs)':c.unit==='clock'?' (m:ss)':''}</th>)}</tr></thead><tbody>
        {loading?Array.from({length:Math.min(10,pageSize)},(_,i)=><tr key={i} aria-hidden="true">{Array.from({length:columns.length+2},(_,j)=><td key={j} className={cell}><Skeleton className="h-3 w-16 max-w-full motion-reduce:animate-none"/></td>)}</tr>):report?.data.employees.length?report.data.employees.map(row=><tr key={row.sibsId} className="even:bg-slate-50"><td className={cell}><div className="font-semibold">{row.employeeName||'—'}</div><div className="text-[10px] text-slate-500">{row.sibsId}</div></td><td className={cell}>{row.taskOrder}</td>{columns.map(c=><td key={c.key} className={`${cell} text-right tabular-nums ${row.metrics[c.key]===null?'text-slate-400':row.reviewMetrics.includes(c.key)?'text-amber-800':''}`}>{formatSummaryMetric(row.metrics[c.key],c.unit)}{row.reviewMetrics.includes(c.key)&&<span className="block text-[10px]">Review</span>}</td>)}</tr>):<tr><td className="px-3 py-10 text-center text-xs text-slate-500" colSpan={columns.length+2}>No matching authorized employee records.</td></tr>}
        </tbody></table></div>
        {report&&<TablePagination currentPage={page} totalPages={report.data.pagination.totalPages} totalItems={report.data.pagination.total} pageSize={pageSize} onPageChange={setPage} itemLabel="employees" className="mt-3" extraLeft={<label className="text-xs">Rows per page: <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);}}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select></label>}/>}
      </>}
    </div>
  </>;
}
