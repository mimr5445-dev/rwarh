/**
 * سجل ACOS — طبقة التخزين للحوكمة.
 *
 * السجل ملف JSONL (سطر = حدث) بسلسلة تجزئات SHA-256:
 *   hash(n) = sha256(hash(n-1) + "\n" + canonical(entry(n)))
 * أي تعديل أو حذف أو إعادة ترتيب يكسر السلسلة ويكشفه `verifyChain`.
 *
 * الدوال هنا نقية (لا IO)؛ القراءة والكتابة في `cli.mjs`.
 */

import { createHash } from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);

/** JSON بمفاتيح مرتّبة — ضروري لتطابق التجزئة بين الأجهزة. */
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

export function hashEntry(prevHash, entry) {
  const { hash: _ignored, prevHash: _ignoredPrev, ...rest } = entry;
  return createHash('sha256').update(`${prevHash}\n${canonical(rest)}`).digest('hex');
}

/** يعيد نسخة جديدة من السجل مع الحدث مضافًا ومختومًا. */
export function appendEntry(entries, entry) {
  const prevHash = entries.length ? entries[entries.length - 1].hash : GENESIS_HASH;
  const seq = entries.length + 1;
  const body = { seq, ...entry };
  const sealed = { ...body, prevHash, hash: hashEntry(prevHash, body) };
  return [...entries, sealed];
}

/** @returns {{ok: boolean, index?: number, reason?: string}} */
export function verifyChain(entries) {
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.seq !== i + 1) return { ok: false, index: i, reason: 'seq غير متسلسل' };
    if (entry.prevHash !== prevHash) return { ok: false, index: i, reason: 'prevHash لا يطابق سابقه' };
    if (entry.hash !== hashEntry(prevHash, entry)) return { ok: false, index: i, reason: 'التجزئة لا تطابق المحتوى' };
    prevHash = entry.hash;
  }
  return { ok: true };
}

export function parseLedger(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      try {
        return JSON.parse(line);
      } catch {
        throw new Error(`سطر ${i + 1} في السجل ليس JSON صالحًا`);
      }
    });
}

export function serialize(entries) {
  return entries.map((entry) => JSON.stringify(entry)).join('\n') + (entries.length ? '\n' : '');
}

/** أحداث الاستلام النشطة لمهمة (استلام بلا تسليم أو تحرير لاحق). */
export function activeClaims(entries, task) {
  const closed = new Set();
  const open = new Map();
  for (const entry of entries) {
    if (entry.task !== task) continue;
    if (entry.kind === 'claim') open.set(entry.actor, entry);
    if (entry.kind === 'release' || entry.kind === 'close') closed.add(entry.actor);
  }
  return [...open.values()].filter((entry) => !closed.has(entry.actor));
}
