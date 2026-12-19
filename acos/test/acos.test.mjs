/**
 * اختبارات ACOS — تُشغَّل بـ `npm run acos:test` أو `node --test acos/test`.
 * لا اعتماديات خارجية؛ Node 22+.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { appendEntry, canonical, parseLedger, serialize, verifyChain, activeClaims } from '../ledger.mjs';
import { evaluateGate, evaluatePipeline, EVIDENCE_KINDS } from '../gates.mjs';
import { checkClaim, checkClose, checkRole, checkCompletion } from '../policy.mjs';
import { canTransition, roleCan, assertSeparation, ROLES } from '../registry.mjs';

const CLI = resolve(import.meta.dirname, '..', 'cli.mjs');
const base = { at: '2026-12-18T00:00:00.000Z', task: 'MIM-900', actor: 'agent-a', role: 'builder' };

function tempLedger() {
  const dir = mkdtempSync(join(tmpdir(), 'acos-'));
  return join(dir, 'ledger.jsonl');
}

function run(args, ledger) {
  try {
    const stdout = execFileSync(process.execPath, [CLI, ...args, '--ledger', ledger], { encoding: 'utf8' });
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.status, stdout: `${error.stdout ?? ''}${error.stderr ?? ''}` };
  }
}

test('canonical يرتّب المفاتيح فيتطابق التجزئة', () => {
  assert.equal(canonical({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
});

test('السجل يُختَم بسلسلة صحيحة', () => {
  let entries = [];
  entries = appendEntry(entries, { ...base, kind: 'claim', summary: 'استلام' });
  entries = appendEntry(entries, { ...base, kind: 'log', summary: 'بناء' });
  assert.equal(entries.length, 2);
  assert.equal(entries[0].prevHash, '0'.repeat(64));
  assert.deepEqual(verifyChain(entries), { ok: true });
});

test('تعديل حدث يكسر السلسلة', () => {
  const entries = appendEntry([], { ...base, kind: 'claim', summary: 'استلام' });
  entries[0].summary = 'تعديل بعد الختم';
  const result = verifyChain(entries);
  assert.equal(result.ok, false);
  assert.equal(result.index, 0);
});

test('حذف حدث من الوسط يكشفه ترقيم seq', () => {
  let entries = [];
  entries = appendEntry(entries, { ...base, kind: 'claim', summary: '1' });
  entries = appendEntry(entries, { ...base, kind: 'log', summary: '2' });
  entries = appendEntry(entries, { ...base, kind: 'close', summary: '3' });
  const tampered = [entries[0], entries[2]];
  assert.equal(verifyChain(tampered).ok, false);
});

test('parseLedger/serialize رحلة ذهاب وعودة', () => {
  const entries = appendEntry([], { ...base, kind: 'claim', summary: 'استلام' });
  assert.deepEqual(parseLedger(serialize(entries)), entries);
});

test('activeClaims يتجاهل المستلم الذي حرّر أو أغلق', () => {
  let entries = [];
  entries = appendEntry(entries, { ...base, kind: 'claim', summary: 'استلام' });
  entries = appendEntry(entries, { ...base, kind: 'release', summary: 'تحرير' });
  assert.equal(activeClaims(entries, 'MIM-900').length, 0);
  entries = appendEntry(entries, { ...base, actor: 'agent-b', kind: 'claim', summary: 'استلام' });
  assert.deepEqual(activeClaims(entries, 'MIM-900').map((entry) => entry.actor), ['agent-b']);
});

test('P1: استلام مزدوج يُرفض، وإعادة استلام نفس الوكيل تُقبل', () => {
  const entries = appendEntry([], { ...base, kind: 'claim', summary: 'استلام' });
  assert.equal(checkClaim(entries, { task: 'MIM-900', actor: 'agent-b' }).ok, false);
  assert.equal(checkClaim(entries, { task: 'MIM-900', actor: 'agent-a' }).ok, true);
});

test('P2: الإغلاق يحتاج دليلًا ووسم NOT VERIFIED', () => {
  assert.equal(checkClose({ evidence: [], unverified: '' }).ok, false);
  assert.equal(checkClose({ evidence: ['tests'], unverified: 'لم يُختبر' }).ok, false);
  assert.equal(checkClose({ evidence: ['tests'], unverified: 'NOT VERIFIED: الجهاز' }).ok, true);
});

test('P4: فصل الواجبات يمنع المدقّق من اعتماد الإصدار', () => {
  const same = assertSeparation({ builderRole: 'builder', verifierRole: 'builder' });
  assert.equal(same.ok, false);
  const leak = assertSeparation({ verifierRole: 'verifier', releaserRole: 'verifier' });
  assert.equal(leak.ok, false);
  const clean = assertSeparation({ builderRole: 'builder', verifierRole: 'verifier', releaserRole: 'owner' });
  assert.equal(clean.ok, true);
});

test('P5: الأدوار لا تتجاوز صلاحياتها', () => {
  assert.equal(checkRole('builder', 'close').ok, false);
  assert.equal(checkRole('owner', 'release').ok, true);
  assert.equal(checkRole('verifier', 'gate').ok, true);
});

test('checkCompletion يجمع الإغلاق والفصل', () => {
  const result = checkCompletion({
    evidence: ['docs/BASELINE.md'],
    unverified: 'NOT VERIFIED: لا اختبار جهاز',
    builderRole: 'builder',
    verifierRole: 'verifier',
    releaserRole: 'owner',
  });
  assert.deepEqual(result, { ok: true, violations: [] });
});

test('G3 لا تمرّ بلا دليل وما لم يُختبر، وترفض الأدلة المجهولة', () => {
  assert.equal(evaluateGate('G3', ['evidence']).ok, false);
  assert.equal(evaluateGate('G3', ['evidence', 'unverified']).ok, true);
  const unknown = evaluateGate('G3', ['evidence', 'unverified', 'كلام']);
  assert.equal(unknown.ok, false);
  assert.deepEqual(unknown.unknown, ['كلام']);
});

test('كل رموز الأدلة في البوابات معروفة', () => {
  const used = new Set(['intent', 'owner_ack', 'spec', 'acceptance', 'change', 'commands', 'evidence', 'unverified', 'verify_chain', 'owner_release']);
  for (const kind of used) assert.ok(EVIDENCE_KINDS.includes(kind), `رمز غير معرّف: ${kind}`);
});

test('خط البوابات يتوقف عند أول فشل', () => {
  const ok = evaluatePipeline({ G0: ['intent', 'owner_ack'], G1: ['spec', 'acceptance'] });
  assert.equal(ok.passed, 2);
  assert.equal(ok.ok, false);
  assert.equal(ok.results.length, 3);
});

test('انتقالات الحالات محكومة', () => {
  assert.equal(canTransition('Intake', 'Claimed'), true);
  assert.equal(canTransition('Intake', 'Done'), false);
  assert.equal(canTransition('Released', 'Claimed'), false);
});

test('كل دور معروف يملك إجراءً واحدًا على الأقل', () => {
  for (const role of ROLES) {
    assert.ok(role.actions.length > 0, role.id);
    assert.equal(roleCan(role.id, role.actions[0]), true);
  }
});

test('CLI: استلام ثم منع استلام ثانٍ من وكيل آخر', () => {
  const ledger = tempLedger();
  const first = run(['claim', '--task', 'MIM-901', '--actor', 'agent-a', '--role', 'builder'], ledger);
  assert.equal(first.code, 0, first.stdout);
  const second = run(['claim', '--task', 'MIM-901', '--actor', 'agent-b', '--role', 'builder'], ledger);
  assert.equal(second.code, 1);
  assert.match(second.stdout, /P1/);
});

test('CLI: بوابة بلا دليل تفشل، وبالدليل تنجح وتُسجَّل', () => {
  const ledger = tempLedger();
  const failed = run(['gate', '--gate', 'G3', '--evidence', 'evidence'], ledger);
  assert.equal(failed.code, 1);
  const passed = run(['gate', '--gate', 'G3', '--evidence', 'evidence,unverified', '--task', 'MIM-902'], ledger);
  assert.equal(passed.code, 0, passed.stdout);
  const status = run(['status'], ledger);
  assert.equal(status.code, 0);
  assert.match(status.stdout, /سليمة/);
});

test('CLI: verify يكشف تعديلًا يدويًا في الملف', () => {
  const ledger = tempLedger();
  run(['claim', '--task', 'MIM-903', '--actor', 'agent-a', '--role', 'builder'], ledger);
  const entry = JSON.parse(readFileSync(ledger, 'utf8').trim().split('\n')[0]);
  entry.summary = 'فُبرك بعد الختم';
  writeFileSync(ledger, `${JSON.stringify(entry)}\n`, 'utf8');
  const result = run(['verify'], ledger);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /مكسورة|التجزئة/);
});

test('CLI: إغلاق بلا بيان NOT VERIFIED يُرفض', () => {
  const ledger = tempLedger();
  const result = run(
    ['close', '--task', 'MIM-904', '--actor', 'agent-v', '--role', 'verifier', '--evidence', 'tests', '--unverified', 'لا شيء'],
    ledger,
  );
  assert.equal(result.code, 1);
  assert.match(result.stdout, /P2/);
});
