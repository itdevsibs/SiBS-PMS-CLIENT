import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getTaskOrderOptions} from '../src/config/kpiFiltersConfig.js';

test('TL source selector is absent and both the report and TO options ignore stale source state',()=>{
 for(const name of ['Calls','Chats']){
  const text=readFileSync(new URL(`./${name}EodPage.jsx`,import.meta.url),'utf8');
  assert.match(text,/const teamLeaderView = access === 8/);
  assert.match(text,/const effectiveSources = teamLeaderView \? ALL_EOD_SOURCES : selectedSources/);
  assert.match(text,/\{!teamLeaderView && (?:<div[^>]*>\s*)?<MultiSelectDropdown\s+label="Source System"/);
  assert.match(text,/sourceSystem: effectiveSources.length \? effectiveSources.join\(","\) : "US_VISA"/);
  assert.match(text,/getTaskOrderOptions\(effectiveSources, (?:versionTaskOrders|liveTaskOrders)\)/);
  assert.match(text,/\[selectedDate, effectiveSources, selectedTaskOrders/);
 }
 const emails=readFileSync(new URL('./EmailsEodPage.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(emails,/label="Source System"/);
});
test('Task Order options use server-provided profiles, with OM source narrowing preserved',()=>{
 const scoped=[{value:'TO10',sourceSystem:'FUSECOM',active:1},{value:'TO16',sourceSystem:'HERODASH',active:1}];
 assert.deepEqual(getTaskOrderOptions([],scoped).map(o=>o.value),['TO10','TO16']);
 assert.deepEqual(getTaskOrderOptions(['FUSECOM'],scoped).map(o=>o.value),['TO10']);
 assert.deepEqual(getTaskOrderOptions([],[]),[]);
});
