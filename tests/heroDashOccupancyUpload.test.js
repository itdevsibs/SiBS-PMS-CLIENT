import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getRawDataCardByImportProfileCode } from '../src/lib/wfm-raw-data-cards.js';

test('all three Occupancy upload cards bypass manual Task Order selection',()=>{for(const platform of ['HERODASH','FUSECOM','FUSENET']){const card=getRawDataCardByImportProfileCode(`${platform}_AGENT_OCCUPANCY`);assert.ok(card);assert.equal(card.requiresTaskOrderSelection,false);assert.equal(card.requiresReportingPeriod,false);assert.equal(card.fileExtension,'.xlsx');}});
test('HeroDash direct upload keeps Review Import dates optional and preserves shared modal flow',()=>{const page=readFileSync(new URL('../pages/workForceManagement/WfmImportDataPage.jsx',import.meta.url),'utf8');const api=readFileSync(new URL('./axios/us-visa-imports.js',import.meta.url),'utf8');assert.match(page,/if \(!card\.requiresTaskOrderSelection\)\s*\{\s*openReviewImport\(card, file/);assert.match(page,/reportDateFrom: from \|\| undefined/);assert.match(page,/reportDateTo: to \|\| undefined/);assert.match(api,/if \(taskOrderId\)\s*\{\s*formData\.append\("taskOrderId", taskOrderId\)/);});

test('Review Import shows a single-day production date preview only for HeroDash occupancy and does not alter upload parameters',()=>{
 const modal=readFileSync(new URL('../components/modules/wfm/imports/WfmReviewImportModal.jsx',import.meta.url),'utf8');
 assert.match(modal,/card\?\.importProfileCode === "HERODASH_AGENT_OCCUPANCY"/);
 assert.match(modal,/isHeroDashOccupancy && !incompleteDates && !invalidRange/);
 assert.match(modal,/completeDates && reportDateFrom === reportDateTo/);
 assert.match(modal,/Multi-day period: production date stays empty/);
 assert.match(modal,/disabled=\{cannotConfirm\}/);
});
