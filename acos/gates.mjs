/**
 * بوابات ACOS الخمس.
 * البوابة تمرّ فقط إذا وصلت **كل** الأدلة المطلوبة كرموز معروفة من `EVIDENCE_KINDS`.
 * لا تُقبل عبارات حرة هنا؛ العبارة الحرة تُكتب في `unverified`.
 */

export const EVIDENCE_KINDS = [
  'intent', // نيّة مكتوبة للمهمة
  'owner_ack', // إقرار المالك للنطاق
  'spec', // عقد/مواصفة مكتوبة
  'acceptance', // معايير قبول قابلة للاختبار
  'change', // تغيير فعلي في المستودع
  'commands', // أوامر قابلة لإعادة التشغيل
  'evidence', // مخرجات الأوامر/الملفات الناتجة
  'unverified', // بيان صريح لما لم يُختبر (NOT VERIFIED)
  'verify_chain', // سلامة سجل ACOS
  'owner_release', // إذن المالك بالإصدار
];

export const GATES = [
  { id: 'G0', name: 'النيّة', requires: ['intent', 'owner_ack'] },
  { id: 'G1', name: 'المواصفة', requires: ['spec', 'acceptance'] },
  { id: 'G2', name: 'البناء', requires: ['change', 'commands'] },
  { id: 'G3', name: 'التحقق', requires: ['evidence', 'unverified'] },
  { id: 'G4', name: 'الإصدار', requires: ['verify_chain', 'owner_release'] },
];

export function getGate(id) {
  return GATES.find((gate) => gate.id === id) ?? null;
}

/**
 * @param {string} id معرّف البوابة (G0..G4)
 * @param {string[]} evidence رموز الأدلة المتوفرة
 * @returns {{ok: boolean, gate: object|null, missing: string[], unknown: string[]}}
 */
export function evaluateGate(id, evidence = []) {
  const gate = getGate(id);
  if (!gate) return { ok: false, gate: null, missing: [], unknown: [...evidence] };
  const provided = new Set(evidence);
  const unknown = [...provided].filter((kind) => !EVIDENCE_KINDS.includes(kind));
  const missing = gate.requires.filter((kind) => !provided.has(kind));
  return { ok: missing.length === 0 && unknown.length === 0, gate, missing, unknown };
}

/** يمرّ G0..Gn بالترتيب ويتوقف عند أول فشل. */
export function evaluatePipeline(evidenceByGate = {}) {
  const results = [];
  for (const gate of GATES) {
    const result = evaluateGate(gate.id, evidenceByGate[gate.id] ?? []);
    results.push(result);
    if (!result.ok) break;
  }
  const passed = results.filter((result) => result.ok).length;
  return { ok: results.every((result) => result.ok) && results.length === GATES.length, passed, results };
}
