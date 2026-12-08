import {ChevronLeft,ChevronRight} from 'lucide-react';
import {manilaDate,shiftDay,DAILY_STATUSES} from './employeeDailyModel.js';
import DatePicker from '@/components/common/filters/DatePicker';
import { filterButton, filterLabel, MonthSelector, ReportDropdown } from './EmployeeReportFilterBar.jsx';
import { REPORT_MIN_DATE } from './employeeReportFilterModel.js';

export function PeriodSelector({mode,date,month,onMode,onDate,onMonth,disabled}) {
  const today=manilaDate();
  return <>
    <div className="w-full sm:w-auto">
      <span className={filterLabel}>Reporting view</span>
      <div className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-sibs-tertiary-8 bg-slate-50 p-0.5" role="group" aria-label="Reporting view">
        {['DAILY','MONTHLY'].map(v=><button key={v} type="button" disabled={disabled} aria-pressed={mode===v} onClick={()=>onMode(v)} className={`h-full rounded-md px-2.5 text-xs font-bold disabled:opacity-50 ${mode===v?'bg-sibs-primary-1 text-white':'text-slate-600 hover:bg-white'}`}>{v==='DAILY'?'Daily':'Monthly'}</button>)}
      </div>
    </div>
    {mode==='DAILY'?<div className="w-full sm:w-auto">
      <span className={filterLabel}>Reporting date · Manila</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous day" title="Previous day" className={`${filterButton} w-8 !px-0`} disabled={disabled||date<=REPORT_MIN_DATE} onClick={()=>onDate(shiftDay(date,-1))}><ChevronLeft size={14}/></button>
        <DatePicker ariaLabel="Reporting date · Manila" value={date} onChange={onDate} getTodayDate={manilaDate} resetOnClear minDate={REPORT_MIN_DATE} maxDate={today} disabled={disabled} className="flex-1 sm:w-[145px] sm:flex-none"/>
        <button type="button" aria-label="Next day" title="Next day" className={`${filterButton} w-8 !px-0`} disabled={disabled||date>=today} onClick={()=>onDate(shiftDay(date,1))}><ChevronRight size={14}/></button>
      </div>
    </div>:<MonthSelector month={month} onMonth={onMonth} disabled={disabled}/>}
  </>;
}
export function DailyFilter({label,value,onChange,options,disabled}) {
  return <ReportDropdown label={label} value={value} onChange={onChange} options={[["ALL","All"],...options]} disabled={disabled}/>;
}
export function WorkforceLabel({status}){return <span className={`inline-block rounded-md px-2 py-1 text-[10px] font-semibold ${status==='PRESENT'?'bg-emerald-50 text-emerald-800':status==='ABSENT'?'bg-red-50 text-red-800':['IN_PROGRESS','UNRESOLVED'].includes(status)?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-600'}`}>{status==='ABSENT'?'Absent (reference)':DAILY_STATUSES[status]??'Unavailable'}</span>;}
