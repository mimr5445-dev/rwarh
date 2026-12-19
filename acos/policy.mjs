/**
 * سياسة ACOS — القواعد التي تُفحص قبل أي كتابة في السجل.
 * كل قاعدة تُعيد {ok, violations[]}؛ المتصل يقرر المنع أو التحذير.
 */

import { activeClaims } from './ledger.mjs';
import { roleCan, assertSeparation } from './registry.mjs';

export const RULES = [
  { id: 'P1', statement: 'لا استلام لمهمة مستلمة استلامًا نشطًا من وكيل آخر.' },
  { id: 'P2', statement: 'لا إغلاق (Done) بلا دليل واحد على الأقل وبيان صريح لما لم يُختبر.' },
  { id: 'P3', statement: 'لا بوابة تُمَرّ بلا كل أدلتها المعلنة.' },
  { id: 'P4', statement: 'فصل الواجبات: المنفّذ ≠ المدقّق ≠ معتمد الإصدار.' },
  { id: 'P5', statement: 'لا دور يكتب خارج صلاحياته المعلنة في السجل.' },
  { id: 'P6', statement: 'لا ادعاء نجاح بلا أمر قابل لإعادة التشغيل أو ملف ناتج.' },
];

export const UNVERIFIED_MARKER = 'NOT VERIFIED';

/** هل هذا الاستلام يتعارض مع استلام نشط آخر؟ */
export function checkClaim(entries, { task, actor }) {
  const violations = [];
  if (!task) violations.push({ rule: 'P1', detail: 'المهمة مطلوبة' });
  if (!actor) violations.push({ rule: 'P1', detail: 'الفاعل مطلوب' });
  const busy = activeClaims(entries, task).filter((entry) => entry.actor !== actor);
  if (busy.length) {
    violations.push({
      rule: 'P1',
      detail: `استلام نشط آخر: ${busy.map((entry) => entry.actor).join('، ')}`,
    });
  }
  return { ok: violations.length === 0, violations };
}

/** هل يمكن إغلاق المهمة بهذه الأدلة؟ */
export function checkClose({ evidence = [], unverified = '' } = {}) {
  const violations = [];
  if (!Array.isArray(evidence) || evidence.length === 0) {
    violations.push({ rule: 'P2', detail: 'لا دليل؛ الإغلاق مرفوض' });
  }
  if (!String(unverified).trim()) {
    violations.push({ rule: 'P2', detail: 'لم يُذكر ما لم يُختبر' });
  } else if (!String(unverified).includes(UNVERIFIED_MARKER)) {
    violations.push({ rule: 'P2', detail: `بيان ما لم يُختبر يجب أن يحمل الوسم ${UNVERIFIED_MARKER}` });
  }
  return { ok: violations.length === 0, violations };
}

/** هل يحق لهذا الدور كتابة هذا النوع من الأحداث؟ */
export function checkRole(role, kind) {
  const action = { claim: 'claim', release: 'release', close: 'close', gate: 'verify', decision: 'spec', log: 'log' }[kind] ?? 'log';
  const ok = roleCan(role, action);
  return {
    ok,
    violations: ok ? [] : [{ rule: 'P5', detail: `الدور ${role} لا يملك الصلاحية ${action}` }],
  };
}

/** فحص مركّب قبل الإغلاق الكامل للمهمة. */
export function checkCompletion({ evidence, unverified, builderRole, verifierRole, releaserRole }) {
  const close = checkClose({ evidence, unverified });
  const separation = assertSeparation({ builderRole, verifierRole, releaserRole });
  const violations = [...close.violations, ...separation.violations.map((detail) => ({ rule: 'P4', detail }))];
  return { ok: violations.length === 0, violations };
}
