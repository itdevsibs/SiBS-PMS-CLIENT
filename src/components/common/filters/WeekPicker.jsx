import { useEffect, useId, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { getWowWeek, getWowWeekOptions, manilaToday } from './wowReportingWeeks.js';

export default function WeekPicker({label='Reference Week',value,onChange,disabled=false,today=manilaToday()}) {
  const id=useId(), trigger=useRef(null), popup=useRef(null), selectedRef=useRef(null);
  const [open,setOpen]=useState(false), [position,setPosition]=useState({});
  const options=useMemo(()=>getWowWeekOptions(today),[today]);
  const selected=getWowWeek(value);
  useEffect(()=>{
    if(!open) return;
    function place(){
      const r=trigger.current?.getBoundingClientRect(); if(!r)return;
      const width=Math.min(Math.max(288,r.width),window.innerWidth-16);
      const below=window.innerHeight-r.bottom-8, above=r.top-8;
      const upward=below<250&&above>below;
      const maxHeight=Math.min(300,Math.max(80,upward?above:below));
      setPosition({position:'fixed',width,left:Math.max(8,Math.min(r.left,window.innerWidth-width-8)),top:upward?undefined:r.bottom+4,bottom:upward?window.innerHeight-r.top+4:undefined,maxHeight});
    }
    function outside(e){if(!trigger.current?.contains(e.target)&&!popup.current?.contains(e.target))setOpen(false);}
    function escape(e){if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}
    place(); selectedRef.current?.focus({preventScroll:true}); selectedRef.current?.scrollIntoView({block:'nearest'});
    document.addEventListener('mousedown',outside);document.addEventListener('keydown',escape);
    window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
    return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};
  },[open]);
  return <div className="min-w-0">
    <span className="mb-0.5 block text-[9.5px] font-extrabold uppercase text-sibs-tertiary-5">{label}</span>
    <button ref={trigger} type="button" disabled={disabled} aria-label={label} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(v=>!v)} className="flex min-h-8 w-full items-center justify-between gap-2 rounded-lg border border-sibs-tertiary-8 bg-white px-2.5 py-1 text-left text-xs font-semibold text-sibs-primary-1 hover:border-sibs-primary-1 disabled:opacity-50">
      <span className="min-w-0 truncate">{selected?.label||'Select week'}</span><ChevronDown size={14} className={`shrink-0 ${open?'rotate-180':''}`}/>
    </button>
    {open&&createPortal(<div id={id} ref={popup} style={position} className="z-[100] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg [scrollbar-width:thin]" aria-label="Reporting weeks">
      {options.map(w=>{const active=w.value===selected?.value;return <button key={w.value} ref={active?selectedRef:null} type="button" aria-pressed={active} onClick={()=>{onChange(w.value);setOpen(false);trigger.current?.focus();}} className={`block w-full px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sibs-primary-1 ${active?'bg-orange-50':'hover:bg-slate-50'}`}><span className={`block text-xs font-bold ${active?'text-orange-600':'text-slate-700'}`}>{w.label}</span><span className="mt-0.5 block text-[11px] font-medium text-slate-500">{w.range}{w.value<=today&&w.weekTo>today?' · In progress':''}</span></button>;})}
    </div>,document.body)}
  </div>;
}
