import api from "./api-template";
export async function fetchImportHistory({dateFrom,dateTo,account,action,search,page=1,limit=25}={},signal) {
  const response=await api.get("/wfm/import-history",{signal,params:{dateFrom:dateFrom||undefined,dateTo:dateTo||undefined,account:account||undefined,action:action||undefined,search:search||undefined,page,limit}});return response.data;
}
export async function clearImportHistory(reason,confirmation) {
  return (await api.delete("/wfm/import-history",{data:{reason,confirmation}})).data;
}
export function recordLocalImportHistoryQuietly(payload) {
  return api.post("/wfm/import-history/local",payload).catch(error=>console.warn("Unable to record local import history",error?.response?.data?.message||error.message));
}
