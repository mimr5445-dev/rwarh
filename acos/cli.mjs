#!/usr/bin/env node
/**
 * ACOS CLI — طبقة التحكم العملية للمشروع.
 *
 * الاستخدام:
 *   node acos/cli.mjs status
 *   node acos/cli.mjs verify
 *   node acos/cli.mjs claim   --task MIM-xxx --actor <اسم> --role builder
 *   node acos/cli.mjs log     --task MIM-xxx --actor <اسم> --role builder --summary "..."
 *   node acos/cli.mjs gate    --gate G3 --evidence evidence,unverified --task MIM-xxx
 *   node acos/cli.mjs close   --task MIM-xxx --actor <اسم> --role verifier --evidence a,b --unverified "NOT VERIFIED: ..."
 *   node acos/cli.mjs roles
 *
 * الخيارات العامة: --ledger <مسار> (الافتراضي acos/state/ledger.jsonl)
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { appendEntry, parseLedger, serialize, verifyChain, activeClaims } from './ledger.mjs';
import { evaluateGate, GATES } from './gates.mjs';
import { checkClaim, checkClose, checkRole, RULES } from './policy.mjs';
import { ROLES, STATES, canTransition } from './registry.mjs';

const DEFAULT_LEDGER = 'acos/state/ledger.jsonl';

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = rest[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i += 1;
    }
  }
  return { command, flags };
}

function ledgerPath(flags) {
  return resolve(process.cwd(), flags.ledger || DEFAULT_LEDGER);
}

function readLedger(path) {
  if (!existsSync(path)) return [];
  return parseLedger(readFileSync(path, 'utf8'));
}

function writeLedger(path, entries) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, serialize(entries), 'utf8');
}

function list(value) {
  if (!value || value === true) return [];
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function fail(message, violations = []) {
  console.error(`✖ ${message}`);
  for (const violation of violations) console.error(`  - [${violation.rule}] ${violation.detail}`);
  process.exit(1);
}

function record(flags, entry) {
  const path = ledgerPath(flags);
  const entries = readLedger(path);
  const next = appendEntry(entries, { at: new Date().toISOString(), ...entry });
  writeLedger(path, next);
  const sealed = next[next.length - 1];
  console.log(`✔ سُجّل ${entry.kind} #${sealed.seq} — ${sealed.hash.slice(0, 12)}`);
  return sealed;
}

function status(flags) {
  const path = ledgerPath(flags);
  const entries = readLedger(path);
  const chain = verifyChain(entries);
  const byKind = entries.reduce((acc, entry) => ({ ...acc, [entry.kind]: (acc[entry.kind] ?? 0) + 1 }), {});
  console.log(`السجل: ${path}`);
  console.log(`الأحداث: ${entries.length}`);
  for (const [kind, count] of Object.entries(byKind).sort()) console.log(`  ${kind}: ${count}`);
  console.log(`سلامة السلسلة: ${chain.ok ? 'سليمة' : `مكسورة عند الحدث ${chain.index + 1} (${chain.reason})`}`);
  const tasks = [...new Set(entries.map((entry) => entry.task).filter(Boolean))];
  for (const task of tasks) {
    const claims = activeClaims(entries, task);
    console.log(`  ${task}: ${claims.length ? `استلام نشط — ${claims.map((c) => c.actor).join('، ')}` : 'بلا استلام نشط'}`);
  }
  if (!chain.ok) process.exit(1);
}

function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));

  switch (command) {
    case 'status':
      return status(flags);

    case 'verify': {
      const path = ledgerPath(flags);
      const chain = verifyChain(readLedger(path));
      if (!chain.ok) fail(`سلسلة السجل مكسورة عند ${chain.index + 1}: ${chain.reason}`);
      console.log('✔ سلسلة السجل سليمة');
      return undefined;
    }

    case 'claim': {
      const task = flags.task;
      const actor = flags.actor;
      const role = flags.role || 'builder';
      const path = ledgerPath(flags);
      const entries = readLedger(path);
      const roleCheck = checkRole(role, 'claim');
      if (!roleCheck.ok) fail('الدور لا يملك صلاحية الاستلام', roleCheck.violations);
      const claim = checkClaim(entries, { task, actor });
      if (!claim.ok) fail('استلام مرفوض', claim.violations);
      return record(flags, { kind: 'claim', task, actor, role, summary: flags.summary || 'استلام' });
    }

    case 'log': {
      const kind = flags.kind || 'log';
      const role = flags.role || 'builder';
      const roleCheck = checkRole(role, kind);
      if (!roleCheck.ok) fail('الدور لا يملك صلاحية هذه الكتابة', roleCheck.violations);
      return record(flags, {
        kind,
        task: flags.task,
        actor: flags.actor,
        role,
        summary: flags.summary || '',
        evidence: list(flags.evidence),
        unverified: flags.unverified && flags.unverified !== true ? String(flags.unverified) : '',
      });
    }

    case 'gate': {
      const gateId = flags.gate;
      const evidence = list(flags.evidence);
      const result = evaluateGate(gateId, evidence);
      if (!result.ok) {
        const violations = [
          ...result.missing.map((kind) => ({ rule: 'P3', detail: `دليل ناقص: ${kind}` })),
          ...result.unknown.map((kind) => ({ rule: 'P3', detail: `دليل غير معروف: ${kind}` })),
        ];
        fail(`البوابة ${gateId} لم تمرّ`, violations);
      }
      return record(flags, {
        kind: 'gate',
        task: flags.task,
        actor: flags.actor || 'acos',
        role: flags.role || 'verifier',
        summary: `البوابة ${gateId} (${result.gate.name}) مرّت`,
        evidence,
      });
    }

    case 'close': {
      const evidence = list(flags.evidence);
      const unverified = flags.unverified && flags.unverified !== true ? String(flags.unverified) : '';
      const roleCheck = checkRole(flags.role || 'verifier', 'close');
      if (!roleCheck.ok) fail('الدور لا يملك صلاحية الإغلاق', roleCheck.violations);
      const close = checkClose({ evidence, unverified });
      if (!close.ok) fail('إغلاق مرفوض', close.violations);
      return record(flags, {
        kind: 'close',
        task: flags.task,
        actor: flags.actor,
        role: flags.role || 'verifier',
        summary: flags.summary || 'إغلاق',
        evidence,
        unverified,
      });
    }

    case 'roles': {
      for (const role of ROLES) console.log(`${role.id}\t${role.label}\t${role.actions.join('|')}`);
      console.log(`\nالحالات: ${STATES.join(' → ')}`);
      console.log(` الانتقال المسموح Intake→Claimed: ${canTransition('Intake', 'Claimed')}`);
      for (const rule of RULES) console.log(`${rule.id}: ${rule.statement}`);
      console.log(`\nالبوابات: ${GATES.map((gate) => `${gate.id} (${gate.requires.join('+')})`).join(' · ')}`);
      return undefined;
    }

    default:
      console.log(
        [
          'ACOS — طبقة التحكم',
          'الأوامر: status | verify | claim | log | gate | close | roles',
          'مثال: node acos/cli.mjs claim --task MIM-200 --actor agent --role builder',
          'الخيارات: --ledger <مسار> (الافتراضي acos/state/ledger.jsonl)',
        ].join('\n'),
      );
      process.exit(command ? 2 : 0);
  }
}

main();
