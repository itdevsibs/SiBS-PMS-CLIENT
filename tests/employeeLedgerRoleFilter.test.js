import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getLedgerRoleOptions, getLedgerRoleFilter } from '../src/pages/employeeMasterData/employeeLedgerRoleFilter.js';

test('Employee Ledger role filters follow TL, OM and WFM ceilings', () => {
  const options = access => getLedgerRoleOptions(access).map(([value]) => value);
  assert.deepEqual(options(8), ['AGENT']);
  assert.deepEqual(options(5), ['', 'AGENT', 'TEAM_LEADER']);
  assert.deepEqual(options(9), ['', 'AGENT', 'TEAM_LEADER', 'MANAGER']);
  for (const access of [7, 6, 10, 11]) assert.ok(options(access).includes('SENIOR_MANAGER'));
});
test('Role changes and refresh cannot send a stale elevated role filter', () => {
  assert.equal(getLedgerRoleFilter(8, ''), 'AGENT');
  assert.equal(getLedgerRoleFilter(8, 'MANAGER'), 'AGENT');
  assert.equal(getLedgerRoleFilter(5, 'MANAGER'), '');
  assert.equal(getLedgerRoleFilter(9, 'SENIOR_MANAGER'), '');
  assert.equal(getLedgerRoleFilter(9, 'MANAGER'), 'MANAGER');
  assert.equal(getLedgerRoleFilter(7, 'NEEDS_REVIEW'), 'NEEDS_REVIEW');
  const page = readFileSync(new URL('./EmployeeMasterDataPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /\{!teamLeaderView && <div[^\n]*ref=\{roleDropdownRef\}/);
  assert.match(page, /organizationalRole: getLedgerRoleFilter\(access, activeRole\)/);
  assert.match(page, /organizationalRole: getLedgerRoleFilter\(access, selectedRole\)/);
});
