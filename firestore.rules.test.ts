// Dirty Dozen Security Rule Verification Cases
// Evaluated against DRAFT_firestore.rules and firestore.rules

export interface DirtyDozenCase {
  name: string;
  collection: string;
  operation: "create" | "update" | "delete" | "list" | "get";
  docId: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: "PERMISSION_DENIED";
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    name: "1. Unauthenticated create on motionProjects",
    collection: "motionProjects",
    operation: "create",
    docId: "proj-1",
    auth: null,
    payload: { ownerId: "userA", title: "Test", environment: "desert", scenario: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "2. Unverified email create on motionProjects",
    collection: "motionProjects",
    operation: "create",
    docId: "proj-2",
    auth: { uid: "userA", email_verified: false },
    payload: { ownerId: "userA", title: "Test", environment: "desert", scenario: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "3. Identity spoofing on motionProjects create",
    collection: "motionProjects",
    operation: "create",
    docId: "proj-3",
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userB", title: "Spoof", environment: "desert", scenario: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "4. Shadow field injection on studioFilms create",
    collection: "studioFilms",
    operation: "create",
    docId: "film-1",
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userA", title: "Film", film: {}, isAdmin: true },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "5. Owner hijack on motionProjects update",
    collection: "motionProjects",
    operation: "update",
    docId: "proj-1",
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userB", title: "Hijack" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "6. Client timestamp spoofing on motionProjects create",
    collection: "motionProjects",
    operation: "create",
    docId: "proj-4",
    auth: { uid: "userA", email_verified: true },
    payload: {
      ownerId: "userA",
      title: "Backdated",
      environment: "desert",
      scenario: {},
      createdAt: "2020-01-01T00:00:00Z",
      updatedAt: "2020-01-01T00:00:00Z",
    },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "7. Immortal createdAt mutation on studioFilms update",
    collection: "studioFilms",
    operation: "update",
    docId: "film-1",
    auth: { uid: "userA", email_verified: true },
    payload: { createdAt: "2025-01-01T00:00:00Z" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "8. ID poisoning (>128 chars) on constitutionNotes create",
    collection: "constitutionNotes",
    operation: "create",
    docId: "n".repeat(129),
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userA", chapterSlug: "how-to-read", body: "Note text" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "9. Value poisoning (>4000 chars) on constitutionNotes create",
    collection: "constitutionNotes",
    operation: "create",
    docId: "note-1",
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userA", chapterSlug: "how-to-read", body: "x".repeat(4001) },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "10. Invalid enum kind on constitutionLedger create",
    collection: "constitutionLedger",
    operation: "create",
    docId: "ledger-1",
    auth: { uid: "userA", email_verified: true },
    payload: { ownerId: "userA", kind: "admin_override", title: "Test", body: "Body", sortOrder: 1 },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "11. Unfiltered collection list query on motionProjects",
    collection: "motionProjects",
    operation: "list",
    docId: "",
    auth: { uid: "userA", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "12. Cross-tenant delete on studioScripts",
    collection: "studioScripts",
    operation: "delete",
    docId: "script-owned-by-userA",
    auth: { uid: "userB", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
];
