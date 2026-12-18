/**
 * سجل أدوار ACOS وحالات المهمة والانتقالات المسموحة.
 * الأدوار هنا تعريفية (لا تُخزَّن هويات)؛ تُستخدم في السجل للتمييز بين البشري والوكيل.
 */

export const ROLES = [
  {
    id: 'owner',
    label: 'المالك',
    actions: ['ack', 'release', 'close'],
    note: 'السلطة النهائية: إقرار النيّة، الإذن بالإصدار، والإغلاق النهائي.',
  },
  {
    id: 'architect',
    label: 'المهندس المعماري',
    actions: ['claim', 'build', 'log', 'spec'],
    note: 'يحدّد العقد والقرار (ADR) قبل البناء؛ لا يعتمد إصدارًا.',
  },
  {
    id: 'builder',
    label: 'المنفّذ',
    actions: ['claim', 'build', 'log'],
    note: 'ينفّذ التغيير ويسجّل الأدلة؛ لا يتحقق من عمله بنفسه.',
  },
  {
    id: 'verifier',
    label: 'المدقّق',
    actions: ['claim', 'verify', 'log', 'close'],
    note: 'يعيد تشغيل الأدلة ويكتب ما لم يُختبر ويُغلق المهمة بعد التحقق؛ لا يبني ما يدقّقه ولا يعتمد الإصدار.',
  },
  {
    id: 'archivist',
    label: 'الأمين',
    actions: ['log', 'release', 'close'],
    note: 'يحفظ النسخ والسجلات ويراجع السلامة؛ لا يغيّر نطاق المهمة.',
  },
];

export const AGENT_ROLES = ROLES.map((role) => role.id);

export const STATES = ['Intake', 'Claimed', 'InReview', 'Blocked', 'Done', 'Released'];

const TRANSITIONS = {
  Intake: ['Claimed', 'Blocked'],
  Claimed: ['InReview', 'Blocked'],
  InReview: ['Done', 'Claimed', 'Blocked'],
  Blocked: ['Intake', 'Claimed'],
  Done: ['Released', 'InReview'],
  Released: [],
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] ?? []).includes(to);
}

export function roleCan(role, action) {
  const found = ROLES.find((entry) => entry.id === role);
  return Boolean(found && found.actions.includes(action));
}

/** قواعد التكافؤ: من يبني لا يتحقق، ومن يتحقق لا يعتمد الإصدار. */
export function assertSeparation({ builderRole, verifierRole, releaserRole }) {
  const violations = [];
  if (builderRole && verifierRole && builderRole === verifierRole) {
    violations.push('فصل الواجبات: المنفّذ لا يكون مدقّقًا لنفسه');
  }
  if (verifierRole && releaserRole && verifierRole === releaserRole) {
    violations.push('فصل الواجبات: المدقّق لا يعتمد الإصدار');
  }
  return { ok: violations.length === 0, violations };
}
