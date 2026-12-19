import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { check } from './check-governance.mjs';
test('repository has governance references', () => assert.deepEqual(check(resolve('.')), []));
test('missing documents fail closed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rakan-governance-'));
  try { assert.ok(check(dir).some(e => e === 'Missing: AGENTS.md')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
});
