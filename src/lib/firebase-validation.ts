// Validation constants synchronized directly with firebase-blueprint.json and firestore.rules

export const BLUEPRINT_LIMITS = {
  id: { minLength: 1, maxLength: 128, pattern: /^[a-zA-Z0-9_\-]+$/ },
  userProfile: {
    displayName: { minLength: 1, maxLength: 120 },
  },
  motionProject: {
    title: { minLength: 1, maxLength: 160 },
    environment: { minLength: 1, maxLength: 64 },
  },
  studioFilm: {
    title: { minLength: 1, maxLength: 140 },
  },
  studioScript: {
    title: { minLength: 2, maxLength: 140 },
  },
  constitutionNote: {
    chapterSlug: { minLength: 1, maxLength: 80, pattern: /^[a-z0-9\-]+$/ },
    body: { minLength: 2, maxLength: 4000 },
  },
  constitutionLedger: {
    kinds: ["note", "wound", "question", "fingerprint"] as const,
    title: { minLength: 2, maxLength: 140 },
    body: { minLength: 2, maxLength: 4000 },
  },
  constitutionCheck: {
    checkKey: { minLength: 1, maxLength: 80, pattern: /^[a-zA-Z0-9_\-]+$/ },
  },
} as const;

export function assertValidDocId(id: string): string {
  if (
    id.length < BLUEPRINT_LIMITS.id.minLength ||
    id.length > BLUEPRINT_LIMITS.id.maxLength ||
    !BLUEPRINT_LIMITS.id.pattern.test(id)
  ) {
    throw new Error("Invalid document identifier");
  }
  return id;
}

export function clampString(value: string, min: number, max: number, label: string): string {
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(`${label} must be between ${min} and ${max} characters`);
  }
  return trimmed;
}
