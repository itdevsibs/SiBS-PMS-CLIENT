import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { getRawDataCardByImportProfileCode, getRawDataCards, getRawDataTitleFromCardId } from '../src/lib/wfm-raw-data-cards.js';
import { getRepositoryToolsForLevel, getRepositoryReportTypeForUpload } from '../src/lib/wfm-import-repository-tools.js';
const hooks=registerHooks({resolve(specifier,context,next){
  if(specifier==='@/lib/wfm-raw-data-cards')return {url:new URL('./wfm-raw-data-cards.js',import.meta.url).href,shortCircuit:true};
  if(specifier==='lucide-react')return {url:'data:text/javascript,export const AlertCircle=0,AlertTriangle=0,CheckCircle2=0,CloudUpload=0,FileSpreadsheet=0,ListPlus=0;',shortCircuit:true};
  if(specifier==='@/lib/axios/us-visa-imports')return {url:'data:text/javascript,export const uploadUsVisaImport=()=>{};',shortCircuit:true};
  return next(specifier,context);
}});
const {getBatchCategory,mapBatchToUpload,mapCalendarBatchToUpload,normalizeUploadsByCard}=await import('../src/lib/wfm-import-utils.js');
hooks.deregister();
const sources=['FUSECOM','FUSENET','HERODASH'];
for(const type of ['CALL','CHAT']){
  const label=type==='CALL'?'Call Details':'Chat Details';
  for(const source of sources)test(`${source} ${type} canonical and cached profile map to same card`,()=>{
    const code=`${source}_${type}_DETAILS`, old=`${source}_${type}_REPORT_EOD`;
    const card=getRawDataCardByImportProfileCode(code);
    assert.ok(card);assert.equal(card.groupLabel,`${type} DETAILS`);assert.equal(card.importProfileCode,code);
    assert.equal(getRawDataCardByImportProfileCode(old).id,card.id);
    assert.equal(getRawDataTitleFromCardId(card.id),card.title);
    for(const profileCode of [code,old]){
      const b={id:42,status:'COMPLETED',importProfileCode:profileCode,sourceFilename:'Original.xlsx',importProfileName:`${source} ${type} Report (EOD)`};
      const u=mapBatchToUpload(b);assert.equal(u.batchId,42);assert.equal(u.cardId,card.id);assert.equal(u.importProfileCode,code);assert.equal(u.fileName,'Original.xlsx');assert.equal(getBatchCategory(u),`${type} DETAILS`);assert.equal(getRepositoryReportTypeForUpload(u),label);
      const failed=mapCalendarBatchToUpload({...b,status:'FAILED'});assert.equal(getBatchCategory(failed),`${type} DETAILS`);assert.equal(failed.importProfileCode,code);
    }
    const cache=normalizeUploadsByCard({[card.id]:[{id:'saved',importProfileCode:old,groupLabel:`${type} REPORT (EOD)`,fileName:'old.xlsx'}]})[card.id][0];
    assert.equal(cache.id,'saved');assert.equal(cache.fileName,'old.xlsx');assert.equal(cache.groupLabel,`${type} DETAILS`);assert.equal(cache.importProfileCode,code);
  });
  test(`${type} filters and legacy report names`,()=>{
    assert.deepEqual(getRepositoryToolsForLevel(`${type} DETAILS`),['Fusecom','FuseNet','HeroDash']);
    assert.equal(getBatchCategory({groupLabel:`${type} REPORT (EOD)`}),`${type} DETAILS`);
    assert.equal(getBatchCategory({groupLabel:`${type}S EOD`}),`${type} DETAILS`);
    assert.equal(getRepositoryReportTypeForUpload({groupLabel:`${type}S EOD`}),label);
    assert.equal(getRepositoryReportTypeForUpload({importProfileCode:`FUSECOM_${type}_REPORT_EOD`}),label);
    assert.equal(getRawDataCards('US VISA').filter(c=>c.groupLabel===`${type} DETAILS`).length,3);
  });
}
test('legacy Agent Level stays distinct and actual aggregated EOD titles unchanged',()=>{
 assert.equal(getRepositoryReportTypeForUpload({importProfileCode:'FUSECOM_AGENT_LEVEL'}),'Agent Level (Legacy)');
 for(const [file,title] of [['CallsEodPage.jsx','Calls EOD'],['ChatsEodPage.jsx','Chats EOD']])assert.ok(readFileSync(new URL(`../pages/eodReport/${file}`,import.meta.url),'utf8').includes(`title="${title}"`));
});

test('empty US Visa uploads use their own notification and skip successful upload updates',()=>{
 const page=readFileSync(new URL('../pages/workForceManagement/WfmImportDataPage.jsx',import.meta.url),'utf8');
 const branch=page.slice(page.indexOf('if (isUsVisa && error?.response?.data?.code === "EMPTY_IMPORT_FILE")'),page.indexOf('console.error("Import failed:", error)'));
 assert.match(branch,/title: "Empty File"/);assert.match(branch,/kind: "empty-import"/);assert.match(branch,/fileName: file\.name/);assert.match(branch,/return;/);
 const modals=readFileSync(new URL('../components/modules/wfm/imports/WfmImportModals.jsx',import.meta.url),'utf8');
 assert.match(modals,/info=\{errorModalInfo\?\.kind === "empty-import" \? errorModalInfo : null\}/);
 assert.match(modals,/isOpen=\{Boolean\(errorModalInfo\) && errorModalInfo\.kind !== "empty-import"\}/);
 const feedback=readFileSync(new URL('../components/modules/wfm/imports/WfmStatusFeedbackModals.jsx',import.meta.url),'utf8');
 assert.match(feedback,/0 data records found/);assert.match(feedback,/onClick=\{onClose\}/);
});
