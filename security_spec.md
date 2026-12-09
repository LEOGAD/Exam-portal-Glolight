# Glolight Exam Portal — Security Specification (Phase 0 TDD)

## 1. Master Source of Truth & Relationship Mapping
- **Bootstrapped Admin**: Verified Google account `gadimohleonard60@gmail.com` (`request.auth.token.email_verified == true`) plus explicit admin records in `/admins/{uid}` (`exists(/databases/$(database)/documents/admins/$(request.auth.uid))`).
- **Role Integrity**: No client-controlled custom claims or self-registered `/admins` writes are allowed. Only existing verified admins can add or remove `/admins/{uid}`.
- **PII & Academic Records**: All PII collections (`/students`, `/parents`, `/staff`, `/admissionInquiries`) and academic/config collections (`/schoolConfig`, `/classes`, `/subjects`, `/subjectAllocations`, `/classTeacherAllocations`, `/scoreSheets`, `/extraSheets`, `/behaviours`, `/remarks`, `/generatedResults`, `/posts`, `/smsLogs`, `/cbtAssessments`, `/notifications`) require `isAdmin()` for both `get` and `list` (never blanket `isSignedIn()`).
- **Generated Result Lock**: `/generatedResults/{resultId}` has terminal state `'Ready'` blocking non-admin edits, requiring explicit `RE-OPEN` (deletion by admin) before score or result edits.
- **Temporal Integrity**: All writable documents require `syncedAt == request.time` (and `/admins/{uid}` requires `createdAt == request.time` on create and `updatedAt == request.time` on update).

## 2. Data Invariants
1. No unauthenticated user may read or write any school collection.
2. Unverified email tokens (`email_verified: false`) must be rejected even if the email matches the bootstrapped admin email.
3. All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
4. No shadow/ghost fields may be injected into any document (`keys().hasAll(...)` + `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).
5. Non-admin users cannot read `/parents`, `/staff`, `/students`, or `/admissionInquiries`.
6. Non-admin users cannot promote themselves by creating `/admins/{uid}`.
7. Client-forged timestamps (`syncedAt` / `createdAt` / `updatedAt` != `request.time`) must be rejected.
8. Oversized string/array payloads exceeding declared bounds (e.g., 1MB IDs or >150KB images or >300 map entries) must be rejected.

## 3. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Student Read**: `get(/students/stu-1)` with `auth = null` -> `PERMISSION_DENIED`.
2. **Email Spoof (Unverified Admin Email)**: `set(/classes/cls-1, ...)` with `email: 'gadimohleonard60@gmail.com', email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Privilege Escalation**: `set(/admins/attackerUid, { uid: 'attackerUid', email: 'attacker@evil.com', label: 'Boss', createdAt: serverTimestamp, updatedAt: serverTimestamp })` as non-admin `attackerUid` -> `PERMISSION_DENIED`.
4. **Shadow/Ghost Field Injection**: `set(/subjects/sub-1, { id: 'sub-1', name: 'MATH', shortForm: 'MTH', group: 'PRIMARY', syncedAt: serverTimestamp, isSuperAdmin: true })` -> `PERMISSION_DENIED`.
5. **ID Poisoning (1.5KB Document ID)**: `set(/classes/${'a'.repeat(1500)}, ...)` -> `PERMISSION_DENIED`.
6. **ID Path Traversal / Invalid Characters**: `set(/scoreSheets/2026/2027__bad, ...)` -> `PERMISSION_DENIED`.
7. **PII Blanket Read on Parents**: `list(/parents)` as non-admin signed-in user -> `PERMISSION_DENIED`.
8. **PII Single-Get on Staff**: `get(/staff/stf-1)` as non-admin signed-in user -> `PERMISSION_DENIED`.
9. **Client-Forged Timestamp**: `set(/posts/post-1, { ..., syncedAt: '2020-01-01T00:00:00Z' })` as admin -> `PERMISSION_DENIED`.
10. **Enum Tampering on Subject Group**: `set(/subjects/sub-2, { id: 'sub-2', name: 'ART', shortForm: 'ART', group: 'INVALID_GROUP', syncedAt: serverTimestamp })` -> `PERMISSION_DENIED`.
11. **Value Poisoning / Type Confusion on Update**: `update(/students/stu-1, { gender: 12345, syncedAt: serverTimestamp })` as admin -> `PERMISSION_DENIED`.
12. **Blanket List Query on ScoreSheets**: `list(/scoreSheets)` as non-admin signed-in user -> `PERMISSION_DENIED`.
