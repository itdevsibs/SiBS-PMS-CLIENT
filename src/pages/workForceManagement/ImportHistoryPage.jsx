import {useEffect,useState} from "react";
import {History,FileUp,FileX,Eye,RefreshCw,Trash2,Search} from "lucide-react";
import AdminSidebar from "@/components/common/layout/AdminSidebar";
import AppHeader from "@/components/common/layout/AppHeader";
import AppModal from "@/components/common/ui/AppModal";
import ConfirmationModal from "@/components/common/ui/ConfirmationModal";
import LoadingModal from "@/components/common/ui/LoadingModal";
import TablePagination from "@/components/common/tables/TablePagination";
import SingleSelectDropdown from "@/components/common/filters/SingleSelectDropdown";
import DatePicker from "@/components/common/filters/DatePicker";
import useDashboardPage from "@/hooks/useDashboardPage";
import {fetchImportHistory,clearImportHistory} from "@/lib/axios/import-history";

const emptyFilters={search:"",action:"",account:"",dateFrom:"",dateTo:""};
const emptySummary={total:0,imported:0,removed:0};
const fmt=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Manila",year:"numeric",month:"short",day:"numeric"});
const clock=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Manila",hour:"numeric",minute:"2-digit",hour12:true});
function dateParts(row){const d=new Date(row.timestamp||row.createdAt||"");return Number.isFinite(d.getTime())?[fmt.format(d),clock.format(d)]:[row.date||"—", "—"];}
const button="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-sibs-primary-1 hover:bg-slate-50 disabled:opacity-50";
const label="text-[10px] font-bold uppercase tracking-wide text-slate-500";
function ActionBadge({action}){const imported=action==="imported";const Icon=imported?FileUp:FileX;return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold ${imported?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700"}`}><Icon size={12}/>{imported?"Imported":"Removed"}</span>;}
export default function ImportHistoryPage(){
 const dashboard=useDashboardPage();const user=dashboard.authUser;const admin=Number(user?.adminAccess??user?.admin_access)===7;
 const [filters,setFilters]=useState(emptyFilters),[debouncedSearch,setDebouncedSearch]=useState(""),[page,setPage]=useState(1),[limit,setLimit]=useState(25),[reload,setReload]=useState(0);
 const [logs,setLogs]=useState([]),[summary,setSummary]=useState(emptySummary),[accounts,setAccounts]=useState([]),[pagination,setPagination]=useState({page:1,total:0,totalPages:1}),[loading,setLoading]=useState(true),[error,setError]=useState(""),[detail,setDetail]=useState(null);
 const [clearOpen,setClearOpen]=useState(false),[clearing,setClearing]=useState(false),[reason,setReason]=useState(""),[confirmation,setConfirmation]=useState(""),[clearError,setClearError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{const timer=setTimeout(()=>{setPage(1);setDebouncedSearch(filters.search.trim());},350);return ()=>clearTimeout(timer);},[filters.search]);
 const {action,account,dateFrom,dateTo}=filters;
 useEffect(()=>{
   const controller=new AbortController();let active=true;
   if(dateFrom&&dateTo&&dateFrom>dateTo){setError("Start date must not be after end date.");setLoading(false);return ()=>controller.abort();}
   setLoading(true);setError("");
   fetchImportHistory({search:debouncedSearch,action,account,dateFrom,dateTo,page,limit},controller.signal).then(result=>{if(!active)return;setLogs(result.data||[]);setSummary(result.summary||emptySummary);setAccounts(result.accounts||[]);setPagination(result.pagination||{page:1,total:0,totalPages:1});}).catch(err=>{if(active){setError(err?.response?.data?.message||"Unable to load import history.");setLogs([]);setSummary(emptySummary);setPagination({page:1,total:0,totalPages:1});}}).finally(()=>{if(active)setLoading(false);});
   return ()=>{active=false;controller.abort();};
 },[debouncedSearch,action,account,dateFrom,dateTo,page,limit,reload]);
 const change=(key,value)=>{setFilters(f=>({...f,[key]:value||""}));if(key!=="search")setPage(1);};
 const reset=()=>{setFilters(emptyFilters);setDebouncedSearch("");setPage(1);};
 async function handleClear(){if(!admin||clearing||confirmation!=="CLEAR IMPORT HISTORY"||!reason.trim())return;setClearing(true);setClearError("");try{const result=await clearImportHistory(reason.trim(),confirmation);setClearOpen(false);setNotice(`${Number(result.deletedCount||0).toLocaleString()} import history logs cleared.`);setPage(1);setReload(n=>n+1);}catch(err){setClearError(err?.response?.data?.message||"Unable to clear import history.");}finally{setClearing(false);}}
 return <section className="font-jakarta flex h-screen max-h-[100dvh] overflow-hidden bg-[#eef3f7] text-sibs-primary-1">
  <AdminSidebar isMobileOpen={dashboard.isMobileSidebarOpen} modules={dashboard.modules} onLogoutClick={()=>dashboard.setShowLogoutModal(true)} onMobileClose={()=>dashboard.setIsMobileSidebarOpen(false)} userName={user?.name||user?.username||"User"} userRole={user?.email||user?.roleLabel||"User"}/>
  <main className="min-w-0 flex-1 flex flex-col overflow-hidden">
   <AppHeader title="Import History" subtitle="Performance Management System" onMenuClick={()=>dashboard.setIsMobileSidebarOpen(true)} onLogoutClick={()=>dashboard.setShowLogoutModal(true)}/>
   <div className="sibs-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto bg-white p-3 sm:p-4 gap-3">
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
     {[["Total Logs",summary.total,History,"text-sibs-primary-1"],["Imported",summary.imported,FileUp,"text-emerald-700"],["Removed",summary.removed,FileX,"text-rose-700"]].map(([title,value,Icon,color])=><div key={title} className="sibs-card flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3"><div><p className={label}>{title}</p><p className={`text-2xl font-bold ${color}`}>{loading||error?"—":Number(value).toLocaleString()}</p></div><Icon className={color} size={22}/></div>)}
    </div>
    <section className="sibs-card flex min-h-[320px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
     <div className="flex flex-wrap items-end gap-2 p-3 shrink-0 border-b border-slate-100">
      <div className="min-w-[185px] flex-1"><label className={label} htmlFor="import-history-search">Search</label><div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={15} className="text-slate-400"/><input id="import-history-search" className="min-w-0 flex-1 bg-transparent text-xs outline-none" value={filters.search} onChange={e=>change("search",e.target.value)} placeholder="Filename, employee or SIBS ID..."/></div></div>
      <DatePicker label="From date" value={dateFrom} onChange={v=>change("dateFrom",v?.target?.value??v)} maxDate={dateTo||undefined} className="min-w-[130px]"/>
      <DatePicker label="To date" value={dateTo} onChange={v=>change("dateTo",v?.target?.value??v)} minDate={dateFrom||undefined} className="min-w-[130px]"/>
      <SingleSelectDropdown label="Action" value={action} onChange={e=>change("action",e.target.value)} options={[{label:"All Actions",value:""},{label:"Imported",value:"imported"},{label:"Removed",value:"removed"}]} className="min-w-[120px]"/>
      <SingleSelectDropdown label="Account" value={account} onChange={e=>change("account",e.target.value)} options={[{label:"All Accounts",value:""},...accounts.map(a=>({label:a,value:a}))]} className="min-w-[125px]"/>
      <button type="button" className={button} onClick={reset}>Reset</button><button type="button" className={button} disabled={loading||clearing} onClick={()=>setReload(n=>n+1)}><RefreshCw size={14}/> Reload</button>
      {admin&&<button type="button" className={`${button} text-rose-700 border-rose-200`} disabled={loading||clearing||!!error} onClick={()=>{setReason("");setConfirmation("");setClearError("");setClearOpen(true);}}><Trash2 size={14}/> Clear Import History</button>}
     </div>
     {notice&&<div role="status" className="bg-emerald-50 px-4 py-2 text-xs text-emerald-800">{notice}</div>}
     <div className="min-h-0 flex-1 overflow-auto sibs-scrollbar">
      <table className="w-full min-w-[900px] table-fixed text-left text-xs"><thead className="sticky top-0 z-10 bg-sibs-primary-1 text-white"><tr>{[["Date & Time","w-[15%]"],["Action","w-[11%]"],["Filename","w-[29%]"],["Report Type","w-[17%]"],["Account","w-[9%]"],["Performed By","w-[14%]"],["Details","w-[5%]"]].map(([name,w])=><th key={name} className={`${w} px-3 py-3 text-[10px] font-bold uppercase`}>{name}</th>)}</tr></thead><tbody>
       {(loading||error||!logs.length)?<tr><td colSpan={7} className={`px-4 py-12 text-center ${error?"text-rose-700":"text-slate-500"}`}>{error||(loading?"Loading import history…":"No matching import history found.")}</td></tr>:logs.map(row=>{const [date,time]=dateParts(row);return <tr key={row.id} className="border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50/40"><td className="px-3 py-3"><div className="font-semibold">{date}</div><div className="text-slate-500 mt-1">{time}</div></td><td className="px-3 py-3"><ActionBadge action={row.action}/></td><td className="px-3 py-3"><div className="truncate font-semibold" title={row.fileName}>{row.fileName||"—"}</div></td><td className="px-3 py-3 break-words">{row.rawDataTitle||"—"}</td><td className="px-3 py-3">{row.account||"—"}</td><td className="px-3 py-3 break-words"><div className="font-semibold">{row.userName||"—"}</div><div className="text-slate-500 mt-1">SIBS ID: {row.sibsId||"—"}</div></td><td className="px-2 py-3"><button className="rounded-md border border-slate-200 p-2 hover:bg-slate-100" type="button" title="View activity details" aria-label="View activity details" onClick={()=>setDetail(row)}><Eye size={15}/></button></td></tr>;})}
      </tbody></table>
     </div>
     <TablePagination currentPage={pagination.page} totalPages={pagination.totalPages} totalItems={pagination.total} pageSize={limit} onPageChange={setPage} disabled={loading||clearing||!!error} itemLabel="logs" extraLeft={<select aria-label="Rows per page" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs" value={limit} onChange={e=>{setLimit(Number(e.target.value));setPage(1);}}>{[10,25,50,100].map(n=><option key={n} value={n}>{n} per page</option>)}</select>}/>
    </section>
   </div>
  </main>
  <AppModal isOpen={!!detail} className="max-w-lg !p-0 overflow-hidden"><div className="bg-sibs-primary-1 p-4 text-white font-bold">Import Activity Details</div>{detail&&<div className="p-5 space-y-3 text-sm"><ActionBadge action={detail.action}/><p className="break-words font-semibold">{detail.fileName||"—"}</p><div className="grid grid-cols-2 gap-3">{[["Account",detail.account],["Report Type",detail.rawDataTitle],["Date",dateParts(detail)[0]],["Time",dateParts(detail)[1]],["Performed By",detail.userName],["SIBS ID",detail.sibsId]].map(([k,v])=><div key={k}><p className={label}>{k}</p><p className="break-words">{v||"—"}</p></div>)}</div><div className="rounded-lg bg-slate-50 p-3"><p className={label}>Original activity description</p><p className="break-words">{detail.message}</p></div><div className="flex justify-end"><button type="button" className={button} onClick={()=>setDetail(null)}>Close</button></div></div>}</AppModal>
  <AppModal isOpen={admin&&clearOpen} className="max-w-md"><h2 className="font-bold text-lg">Clear Import History</h2><p className="mt-2 text-sm text-slate-600">Permanently delete all import and removal logs, not just the filtered results. Imported data and other audit records will not be deleted.</p><label className="mt-4 block text-sm font-semibold" htmlFor="clear-history-reason">Reason</label><textarea id="clear-history-reason" className="w-full rounded-lg border p-2 text-sm" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} disabled={clearing}/><label className="mt-3 block text-sm font-semibold" htmlFor="clear-history-confirm">Type CLEAR IMPORT HISTORY to confirm</label><input id="clear-history-confirm" className="w-full rounded-lg border p-2 text-sm" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={clearing}/>{clearError&&<p role="alert" className="text-sm text-rose-700 mt-2">{clearError}</p>}<div className="mt-4 flex justify-end gap-2"><button className={button} disabled={clearing} onClick={()=>setClearOpen(false)}>Cancel</button><button className="rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={clearing||confirmation!=="CLEAR IMPORT HISTORY"||!reason.trim()} onClick={handleClear}>{clearing?"Clearing…":"Clear Import History"}</button></div></AppModal>
  <ConfirmationModal isOpen={dashboard.showLogoutModal} title="Confirm logout" message="Are you sure you want to logout?" cancelText="Cancel" confirmText="Logout" onCancel={()=>dashboard.setShowLogoutModal(false)} onConfirm={dashboard.handleLogout} tone="neutral"/>
  <LoadingModal isOpen={dashboard.isLoggingOut} title="Logging out" message="Ending your session."/>
 </section>;
}
