const field=(key,label,unit='count')=>({key,label,unit});
export const OPERATIONAL_REPORT_COLUMNS=Object.freeze({
  calls:[field('handledCalls','Handled calls'),field('callHandlingSeconds','Call handling','hours'),field('generalAhtSeconds','Call AHT','clock'),field('documentedCalls','Documented calls'),field('documentedHandlingSeconds','Documented handling','hours'),field('documentedAhtSeconds','Documented AHT','clock')],
  emails:[field('handledEmails','Handled emails (reference)'),field('emailHandlingSeconds','Estimated handling','hours')],
  chats:[field('handledChats','Handled chats (concurrency)'),field('chatHandlingSeconds','Chat handling','hours')],
  occupancy:[field('totalWorkSeconds','Total work','hours'),field('availableIdleSeconds','Available idle','hours'),field('trueAvailableSeconds','True available','hours'),field('shrinkageSeconds','Shrinkage','hours'),field('occupancyRatio','Occupancy','ratio'),field('utilizationRatio','Utilization','ratio'),field('finalOccupancyRatio','Final occupancy','ratio')],
});
export function validateManagementOperationalResponse(r,kind,params){
  const columns=OPERATIONAL_REPORT_COLUMNS[kind];
  const month=params.date?params.date.slice(0,7):`${params.year}-${String(params.month).padStart(2,'0')}`;
  const d=r?.data,p=d?.pagination;
  if(!columns||r?.success!==true||r.reportKind!==kind||r.reportMonth!==month||r.reportDate!==(params.date??null)||!Array.isArray(d?.employees)||!Array.isArray(d.taskOrders)||p?.page!==params.page||p?.pageSize!==params.pageSize||!Number.isSafeInteger(p.total)||p.total<0||p.totalPages!==Math.ceil(p.total/p.pageSize)||d.employees.length>p.pageSize)throw Error('Invalid management report response');
  const keys=columns.map(c=>c.key);
  for(const row of d.employees){if(typeof row.sibsId!=='string'||!/^\d{1,15}$/.test(row.sibsId)||!/^TO\d+$/.test(row.taskOrder)||!row.metrics||Object.keys(row.metrics).length!==keys.length||keys.some(k=>!(row.metrics[k]===null||Number.isFinite(row.metrics[k])))||!Array.isArray(row.reviewMetrics)||row.reviewMetrics.some(k=>!keys.includes(k)))throw Error('Invalid management report row');}
  if(d.taskOrders.some(t=>typeof t!=='string'||!/^TO\d+$/.test(t))||(d.teamLeaderOptions!==undefined&&(!Array.isArray(d.teamLeaderOptions)||d.teamLeaderOptions.some(t=>!/^\d{1,15}$/.test(t?.uid)||!(t.name===null||typeof t.name==='string')))))throw Error('Invalid management report options');
  return r;
}
