import { useEffect, useId, useRef } from 'react';
import { AlertCircle, RefreshCw, Search, X } from 'lucide-react';
import SingleSelectDropdown from '@/components/common/filters/SingleSelectDropdown';
import { manilaMonth } from './employeeSummaryModel.js';
import { changeReportMonth, changeReportYear, normalizeReportSearch, reportMonthOptions, scheduleReportSearch } from './employeeReportFilterModel.js';

export const filterLabel = 'mb-0.5 block text-[9.5px] font-extrabold uppercase text-sibs-tertiary-5';
export const filterButton = 'inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sibs-tertiary-8 bg-white px-2.5 text-xs font-semibold text-sibs-primary-1 transition hover:border-sibs-primary-1 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
const primaryButton = 'inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#042c51] bg-[#042c51] px-3 text-xs font-bold text-white transition hover:bg-[#063d70] disabled:cursor-not-allowed disabled:opacity-50';

export function ReportDropdown({label,value,onChange,options,disabled=false,className='w-full sm:w-[150px]'}) {
  return <SingleSelectDropdown label={label} value={value} onChange={e=>{if(!disabled)onChange(e.target.value);}} options={options.map(([value,label])=>({value,label}))} disabled={disabled} className={`min-w-0 ${className}`}/>;
}
export function MonthSelector({month,onMonth,disabled}) {
  const max=manilaMonth(), choices=reportMonthOptions(month,max);
  return <>
    <ReportDropdown label="Month" value={choices.month} options={choices.months} onChange={v=>onMonth(changeReportMonth(month,v,max))} disabled={disabled} className="w-full sm:w-[122px]"/>
    <ReportDropdown label="Year" value={choices.year} options={choices.years} onChange={v=>onMonth(changeReportYear(month,v,max))} disabled={disabled} className="w-full sm:w-[84px]"/>
  </>;
}
export function EmployeeReportSearch({draft,value,onDraft,onCommit,disabled=false}) {
  const id=useId();
  const normalized=normalizeReportSearch(draft);
  const pending=useRef(()=>{});
  useEffect(()=>{
    pending.current=scheduleReportSearch(normalized,value,disabled,onCommit);
    return ()=>pending.current();
  },[normalized,value,disabled,onCommit]);
  const commit=next=>{pending.current();if(!disabled&&next!==value)onCommit(next);};
  return <form className="min-w-0 w-full sm:w-auto sm:min-w-[165px] sm:flex-1 sm:max-w-[270px]" onSubmit={e=>{e.preventDefault();commit(normalized);}}>
    <label htmlFor={id} className={filterLabel}>Employee search</label>
    <div className="relative flex h-8 items-center rounded-lg border border-sibs-tertiary-8 bg-white px-2.5 transition-colors hover:border-sibs-primary-1 focus-within:border-sibs-primary-1 focus-within:ring-1 focus-within:ring-sibs-primary-1/20">
      <Search size={12} className="mr-1.5 shrink-0 text-slate-400"/>
      <input id={id} value={draft} onChange={e=>{if(normalizeReportSearch(e.target.value)!==normalized)pending.current();onDraft(e.target.value);}} placeholder="Name or SiBS ID" maxLength={100} disabled={disabled} className="min-w-0 w-full bg-transparent text-xs font-semibold text-slate-800 outline-none placeholder:text-slate-400 disabled:opacity-50"/>
      {(draft||value)&&<button type="button" aria-label="Clear employee search" disabled={disabled} onClick={()=>{onDraft('');commit('');}} className="ml-1 shrink-0 cursor-pointer text-slate-400 hover:text-slate-600 disabled:opacity-50"><X size={13}/></button>}
    </div>
  </form>;
}
export function ReportNotice({title,children,context}) {
  return <details className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 [&::-webkit-details-marker]:hidden">
      <AlertCircle size={14} className="shrink-0"/><strong className="min-w-0 flex-1">{title}</strong><span className="shrink-0 font-semibold underline underline-offset-2">Details</span>
    </summary>
    <div className="mt-1.5 pl-[22px] leading-relaxed">{children}{context&&<div className="mt-1">{context}</div>}</div>
  </details>;
}
export default function EmployeeReportFilterBar({children,search,onReload,onRecalculate,busy=false,reloading=false}) {
  return <div className="relative z-50 sibs-card shrink-0 bg-white p-2.5 sm:p-3">
    <div className="flex flex-wrap items-end gap-x-2 gap-y-2">
      {children}
      <EmployeeReportSearch {...search}/>
      <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <button type="button" className={onRecalculate?filterButton:primaryButton} disabled={busy} onClick={onReload}><RefreshCw size={12} className={reloading?'animate-spin':''}/> Reload</button>
        {onRecalculate&&<button type="button" className={primaryButton} disabled={busy} onClick={onRecalculate}><RefreshCw size={12}/> Recalculate</button>}
      </div>
    </div>
  </div>;
}
