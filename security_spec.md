# Firestore Security Specification

## Data Invariants
1. Every user-created resource (`motionProjects`, `studioFilms`, `studioScripts`, `constitutionNotes`, `constitutionLedger`, `constitutionChecks`) must carry an `ownerId` strictly equal to `request.auth.uid`, and `ownerId` is immutable after creation.
2. Every document ID must pass `isValidId()` (`1..128` chars, `^[a-zA-Z0-9_\-]+$`).
3. Every write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
4. `createdAt` is immutable and must equal `request.time` at creation; `updatedAt` must equal `request.time` at creation and update.
5. `scenario`, `film`, and `script` fields must be native Firestore maps (never stringified JSON).
6. List queries must filter by `ownerId == request.auth.uid`; rules enforce `resource.data.ownerId == request.auth.uid` on both `get` and `list`.
7. No ghost/shadow fields may be injected on `create` (`keys().hasOnly(...)`) or `update` (`affectedKeys().hasOnly(...)`).

## The "Dirty Dozen" Payloads
1. **Unauthenticated Create (`motionProjects`)**: `auth: null` creating a motion project -> `PERMISSION_DENIED`.
2. **Unverified Email Create (`motionProjects`)**: `auth.token.email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing (`motionProjects`)**: Authenticated user A creates document with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (`studioFilms`)**: Create payload includes `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Owner Hijack on Update (`motionProjects`)**: Update attempts to change `ownerId` to another UID -> `PERMISSION_DENIED`.
6. **Timestamp Spoofing (`motionProjects`)**: Create or update supplies a backdated client `Date` for `createdAt` or `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immortal `createdAt` Mutation (`studioFilms`)**: Update modifies `createdAt` -> `PERMISSION_DENIED`.
8. **ID Poisoning (`constitutionNotes`)**: Document ID exceeds 128 characters or contains `/` or `.` -> `PERMISSION_DENIED`.
9. **Value Poisoning (`constitutionNotes`)**: `body` is a 10,000-character string (> 4000 max) or wrong type -> `PERMISSION_DENIED`.
10. **Invalid Enum (`constitutionLedger`)**: `kind` is `"admin_override"` instead of `["note", "wound", "question", "fingerprint"]` -> `PERMISSION_DENIED`.
11. **Blanket List Scraping (`motionProjects`)**: User A queries `collection(db, "motionProjects")` without `where("ownerId", "==", userA.uid)` -> `PERMISSION_DENIED`.
12. **Cross-Tenant Delete (`studioScripts`)**: User B attempts `deleteDoc` on User A's document -> `PERMISSION_DENIED`.
