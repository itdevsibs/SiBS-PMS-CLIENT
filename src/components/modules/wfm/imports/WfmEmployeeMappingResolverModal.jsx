import { useEffect, useRef, useState } from "react";
import { Link2, Search, Loader2, AlertTriangle, AlertCircle, CheckCircle2, UserX, Undo2, UserRoundCheck } from "lucide-react";
import AppModal from "@/components/common/ui/AppModal";
import { Button } from "@/components/common/ui/Button";
import { searchUsVisaMappingLedger, previewUsVisaEmployeeResolution, resolveUsVisaEmployeeMapping, undoUsVisaEmployeeResolution } from "@/lib/axios/us-visa-imports";

const errorText = error => error?.response?.data?.message || error?.message || "Unable to complete the resolution.";
const aliasTitles = {
  ALIAS_EXISTS: "Existing Employee Ledger Alias",
  ALIAS_COLLISION: "Source Alias Already Assigned",
  ALIAS_LEDGER_REVIEW: "Employee Ledger Verification Required",
  ALIAS_UNAVAILABLE: "Alias Saving Unavailable",
};
function resolutionError(error) {
  const message = errorText(error);
  const code = error?.response?.data?.code;
  if (aliasTitles[code]) return { title: aliasTitles[code], message, advisory: true };
  // Support the previous server during a coordinated deployment.
  if (message === "Existing ledger alias requires separate review. Uncheck alias saving to resolve this batch.") {
    return { title: "Employee Ledger Alias Requires Review", message: "An existing alias or ledger record requires verification. Please review the Employee Ledger. You may continue resolving this batch by deselecting the option to save the source name.", advisory: true };
  }
  return { title: "Unable to Complete Resolution", message, advisory: false };
}
function ResolutionNotice({error}) {
  if (!error) return null;
  const Icon = error.advisory ? AlertTriangle : AlertCircle;
  return <div role="alert" className={`flex items-start gap-2 rounded-lg border p-3 ${error.advisory ? "border-amber-200 bg-amber-50 text-amber-800" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
    <Icon className="mt-0.5 h-4 w-4 shrink-0"/><div className="min-w-0 space-y-1"><p className="m-0 font-semibold">{error.title}</p><p className="m-0 leading-relaxed">{error.message}</p></div>
  </div>;
}
export function formatResolutionDate(value) {
  if (!value) return "—";
  const raw = String(value).trim();
  const local = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw);
  // MySQL dateStrings are returned using the existing +08:00 session timezone.
  const date = new Date(local ? raw.replace(" ", "T") + "+08:00" : raw);
  if (!Number.isFinite(date.getTime())) return "—";
  const day = new Intl.DateTimeFormat("en-US", {timeZone:"Asia/Manila",month:"short",day:"numeric",year:"numeric"}).format(date);
  const time = new Intl.DateTimeFormat("en-US", {timeZone:"Asia/Manila",hour:"numeric",minute:"2-digit",hour12:true}).format(date);
  return `${day} · ${time}`;
}
export function ResolutionStatus({resolution}) {
  const reversed = Boolean(resolution.reversedAt), mapped = resolution.resolutionType === "MAP_EMPLOYEE";
  const Icon = reversed ? Undo2 : mapped ? CheckCircle2 : UserX;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reversed ? "border-orange-200 bg-orange-50 text-orange-700" : mapped ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}><Icon className="h-3 w-3"/>{reversed?"Reversed":mapped?"Manually Mapped":"Confirmed Non-SiBS"}</span>;
}
function MappingHeader({title,subtitle,icon:Icon=Link2}) {
  return <header className="shrink-0 bg-sibs-primary-1 p-5 text-white"><div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"><Icon className="h-5 w-5"/></div><div className="min-w-0"><h2 className="m-0 text-base font-bold text-white">{title}</h2><p className="mb-0 mt-1 break-words text-xs text-slate-200">{subtitle}</p></div></div></header>;
}
function Resolver({batchId,employee,onClose,onResolved}) {
  const [action,setAction]=useState("MAP_EMPLOYEE"),[reason,setReason]=useState(""),[alias,setAlias]=useState(false);
  const [search,setSearch]=useState(""),[results,setResults]=useState([]),[selected,setSelected]=useState(null);
  const [preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [done,setDone]=useState(null);
  const [searchStatus,setSearchStatus]=useState("idle"),[searchError,setSearchError]=useState("");
  const searchGeneration=useRef(0);
  const invalidate=()=>{setPreview(null);setError("");};
  const request=()=>({resolutionType:action,employeeLedgerId:selected?.id,reason:reason.trim(),saveSourceAlias:action==="MAP_EMPLOYEE"&&alias});
  const resetLookup=()=>{
    searchGeneration.current++;
    setSelected(null);setResults([]);setSearchError("");setSearchStatus("idle");
    invalidate();
  };
  useEffect(()=>{
    const query=search.trim();
    if(action!=="MAP_EMPLOYEE"||done||!query)return;
    const generation=++searchGeneration.current;
    const controller=new AbortController();
    const isCurrent=()=>!controller.signal.aborted&&generation===searchGeneration.current;
    setSearchStatus("loading");
    const timer=setTimeout(async()=>{
      if(!isCurrent())return;
      try{
        const response=await searchUsVisaMappingLedger(batchId,query,controller.signal);
        if(!isCurrent())return;
        setResults(Array.isArray(response.data)?response.data:[]);
        setSearchStatus("success");
      }catch(e){
        if(!isCurrent())return;
        setSearchError(errorText(e));setSearchStatus("error");
      }
    },350);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[batchId,search,action,done]);
  const prepare=async()=>{setBusy(true);setError("");setPreview(null);try{setPreview((await previewUsVisaEmployeeResolution(batchId,employee.groupKey,request())).data);}catch(e){setError(resolutionError(e));}finally{setBusy(false);}};
  const apply=async()=>{setBusy(true);setError("");try{const {data}=await resolveUsVisaEmployeeMapping(batchId,employee.groupKey,{...request(),previewToken:preview.previewToken});setDone(data);await onResolved?.();}catch(e){setPreview(null);setError(resolutionError(e));}finally{setBusy(false);}};
  const canAlias=!employee.missingIdentity&&action==="MAP_EMPLOYEE"&&["AGENT NAME","MODIFIED BY","CREATED BY","SOURCE_AGENT_KEY"].includes(String(employee.sourceColumn||"").trim().toUpperCase());
  return <AppModal isOpen zIndex="z-[160]" className="max-w-2xl !p-0 overflow-hidden">
    <div className="flex h-[480px] max-h-[calc(100dvh_-_3rem)] flex-col text-xs text-slate-700">
      <MappingHeader title="Resolve Employee Mapping" subtitle={`${employee.sourceEmployee} · ${employee.affectedRows} affected rows`}/>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        {done?<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800"><b>{Number(done.affectedRows).toLocaleString()} records successfully resolved.</b>{Number(done.skippedRows)>0&&<> {Number(done.skippedRows).toLocaleString()} records remain for review.</>} KPI caches have been invalidated.</div>:<>
        {employee.missingIdentity&&<p className="rounded-lg bg-amber-50 p-3">This source identity is missing. Verify the individual source row before selecting an employee.</p>}
        <fieldset disabled={busy} className="space-y-3"><legend className="mb-2 font-semibold text-sibs-primary-1">Resolution type</legend>
          <label className="flex items-center gap-2"><input type="radio" checked={action==="MAP_EMPLOYEE"} onChange={()=>{resetLookup();setAction("MAP_EMPLOYEE");}}/> Map to a SiBS employee</label>
          <label className="flex items-center gap-2"><input type="radio" checked={action==="CONFIRM_NON_SIBS"} onChange={()=>{resetLookup();setAction("CONFIRM_NON_SIBS");setAlias(false);}}/> Confirm Non-SiBS employee</label>
          {action==="MAP_EMPLOYEE"&&<>
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-9" placeholder="Search Employee Ledger by SIBS ID or name" aria-label="Employee Ledger search" autoComplete="off" maxLength={100} value={search} onChange={e=>{const value=e.target.value;resetLookup();setSearch(value);if(value.trim())setSearchStatus("loading");}}/>{searchStatus==="loading"&&<Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" aria-hidden="true"/>}</div>
            {searchStatus==="loading"&&<p role="status" className="m-0 text-slate-500">Searching Employee Ledger…</p>}
            {searchStatus==="error"&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-700">Unable to search Employee Ledger. {searchError} Change your search to retry.</p>}
            {results.length>0&&<div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y">{results.map(row=><label key={row.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-slate-50"><input type="radio" checked={String(selected?.id)===String(row.id)} onChange={()=>{setSelected(row);invalidate();}}/><div><b>{row.sibs_id} · {row.kronos_name||row.agent_name||"Employee"}</b><p className="m-0 text-slate-500">{row.task_order||"No Task Order"} · {row.status||"Status unknown"} · {String(row.us_visa_join_date||"Unknown").slice(0,10)} – {String(row.us_visa_departure_date||"Current").slice(0,10)}</p></div></label>)}</div>}
            {searchStatus==="success"&&!results.length&&<p role="status">No ledger employees found. Try a different search.</p>}
            {selected&&<p className="rounded-lg bg-sky-50 p-2">Selected: <b>{selected.sibs_id} · {selected.kronos_name||selected.agent_name}</b></p>}
            {canAlias&&<label className="flex items-center gap-2"><input type="checkbox" checked={alias} onChange={e=>{setAlias(e.target.checked);invalidate();}}/> Save this source name in the Employee Ledger for future imports (only if safe)</label>}
          </>}
          <label className="block font-semibold">Reason<textarea className="mt-1 block w-full rounded-lg border border-slate-200 p-3 font-normal" rows={3} maxLength={500} value={reason} onChange={e=>{setReason(e.target.value);invalidate();}}/></label>
        </fieldset>
        {preview&&<div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="flex justify-between"><b>Eligible rows: {preview.eligibleRows}</b><span>Skipped: {preview.skippedRows}</span></div>{preview.alias&&<p>Save alias: {preview.alias.field} = {preview.alias.value}</p>}{preview.skipped?.length>0&&<div className="max-h-32 overflow-y-auto">{preview.skipped.map((r,i)=><p key={i} className="my-1">{r.rawRowId?`Raw row ${r.rawRowId}: `:""}{r.message}</p>)}</div>}<p className="m-0 text-slate-500">Only eligible rows will be updated. Original raw data and import hashes are preserved. Skipped rows remain unresolved.</p></div>}
        </>}
        <ResolutionNotice error={error}/>
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 p-4"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{done?"Close":"Cancel"}</Button>{!done&&(preview?<Button type="button" disabled={busy||!preview.eligibleRows} onClick={apply}>Confirm {preview.eligibleRows} records</Button>:<Button type="button" disabled={busy||reason.trim().length<3||(action==="MAP_EMPLOYEE"&&(!selected||searchStatus!=="success"))} onClick={prepare}>{busy?<Loader2 className="h-4 w-4 animate-spin"/>:null} Preview resolution</Button>)}</footer>
    </div>
  </AppModal>;
}
function ResolutionDetails({batchId,resolution,onClose,onResolved,initialUndo=false,sourceSystem}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(null),[confirmUndo,setConfirmUndo]=useState(initialUndo);
  const mapped=resolution.resolutionType==="MAP_EMPLOYEE";
  const reversed=Boolean(resolution.reversedAt);
  async function apply(){setBusy(true);setError(null);try{await undoUsVisaEmployeeResolution(batchId,resolution.resolutionId);await onResolved?.();onClose();}catch(e){setError(resolutionError(e));}finally{setBusy(false);}}
  const fields=[["Affected records",Number(resolution.affectedRows||0).toLocaleString()],["Resolution method",mapped?"Manual mapping":"Non-SiBS confirmation"],["Resolved by (SIBS ID)",resolution.resolvedBy||"—"],["Resolved on",formatResolutionDate(resolution.createdAt)],...(reversed?[["Reversed by (SIBS ID)",resolution.reversedBy||"—"],["Reversed on",formatResolutionDate(resolution.reversedAt)]]:[])];
  return <AppModal isOpen zIndex="z-[160]" className="max-w-xl !p-0 overflow-hidden">
    <div className="flex max-h-[86vh] flex-col text-xs text-slate-700">
      <MappingHeader title="Employee Mapping Details" subtitle={sourceSystem||"Resolution history"} icon={UserRoundCheck}/>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        <ResolutionStatus resolution={resolution}/>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><div><p className="m-0 text-slate-500">Original source employee</p><p className="mb-0 mt-1 break-words font-semibold">{resolution.sourceEmployee||"—"}</p></div><div><p className="m-0 text-slate-500">Source column</p><p className="mb-0 mt-1 break-words font-semibold">{resolution.sourceColumn||"—"}</p></div></div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="m-0 text-slate-500">{reversed?"Previously resolved as":"Mapped employee"}</p>{mapped?<><p className="mb-0 mt-1 break-words text-sm font-bold text-sibs-primary-1">{resolution.mappedEmployeeName||"Ledger name unavailable"}</p><p className="mb-0 mt-1 text-slate-600">SIBS ID: {resolution.sibsId||"—"}</p></>:<p className="mb-0 mt-1 font-semibold">External employee · No SIBS ID assigned</p>}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields.map(([label,value])=><div key={label}><p className="m-0 text-slate-500">{label}</p><p className="mb-0 mt-1 break-words font-semibold">{value}</p></div>)}</div>
        <div className="border-t border-slate-100 pt-3"><p className="m-0 text-slate-500">Resolution reason</p><p className="mb-0 mt-1 whitespace-pre-wrap break-words">{resolution.reason||"—"}</p></div>
        {confirmUndo&&!reversed&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800"><p className="m-0 font-semibold">Confirm reversal</p><p className="mb-0 mt-1">Restore the previous attribution for {resolution.affectedRows} records? Any saved ledger alias will remain unchanged. A conflicting later correction will prevent undo.</p></div>}
        <ResolutionNotice error={error}/>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 p-4">
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Close</Button>
        {!reversed&&(confirmUndo?<><Button type="button" variant="outline" disabled={busy} onClick={()=>{setConfirmUndo(false);setError(null);}}>Cancel reversal</Button><Button type="button" disabled={busy} onClick={apply}>{busy&&<Loader2 className="h-4 w-4 animate-spin"/>} Confirm undo</Button></>:<Button type="button" variant="outline" className="text-rose-700" onClick={()=>setConfirmUndo(true)}><Undo2 className="h-4 w-4"/> Undo Resolution</Button>)}
      </footer>
    </div>
  </AppModal>;
}
export default function WfmEmployeeMappingResolverModal(props){if(!props.batchId)return null;if(props.employee)return <Resolver key={`${props.batchId}:${props.employee.groupKey}`} {...props}/>;if(props.resolution)return <ResolutionDetails key={`${props.resolution.resolutionId}:${Boolean(props.initialUndo)}`} {...props}/>;return null;}
