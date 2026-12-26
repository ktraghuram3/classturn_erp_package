# ClassTurn Institute ERP — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Master Gate**: Every subcollection under `/institutes/{instituteId}` (`modules`, `members`, `records`, `snapshots`, `supportTickets`, `auditLogs`) and `/workspaces/{workspaceId}` verifies parent existence and membership/ownership via `get()`/`exists()`. Revoking `members/{uid}.isActive = false` instantly terminates subcollection access.
2. **PII Isolation**: `/users/{userId}` and `/memberInvites/{inviteId}` restrict reads to the verified owner/recipient email, institute college admin, or verified platform admin. No blanket `isSignedIn()` reads exist anywhere.
3. **Zero-Escalation Atomic Invite Claim**: An invited user can only create `/institutes/{instituteId}/members/{request.auth.uid}` if a `PENDING` `/memberInvites/{inviteId}` document exists matching their verified email (`request.auth.token.email.lower()`), exact server-assigned `role`, and `instituteId`, AND the same atomic batch marks that invite `ACCEPTED` with `claimedByUid == request.auth.uid` (`getAfter`/`existsAfter`).
4. **Terminal State Locking**: Once a `/memberInvites/{inviteId}` transitions from `PENDING` to `ACCEPTED` or `REVOKED`, non-admin updates are permanently rejected.
5. **Immutable Audit Trail & Snapshots**: `auditLogs` and `snapshots` permit `create` and scoped reads ONLY. `update` and `delete` are unconditionally `false`.
6. **Verified Email & Server Timestamps**: All reads and writes require `request.auth.token.email_verified == true` and enforce `createdAt == request.time` on create and `updatedAt == request.time` on update.
7. **Staff-Only Module Mutations**: Active `Student`, `Parent`, and `Student / Parent` members can read `/institutes/{instituteId}/modules/*` and file `supportTickets`, but CANNOT mutate shared institute ERP modules or records.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/institutes/inst_nie_123` or `/memberInvites/inv_1` with `auth == null`.
2. **Cross-Tenant PII Read**: User B reads `/users/userA` or lists `/memberInvites` for another email.
3. **Cross-Tenant Module Hijack**: User B (not a member of `instA`) reads or writes `/institutes/instA/modules/wing4`.
4. **Role Escalation During Invite Claim**: User invited as `Faculty` submits `role: 'Super Admin'` when creating `/institutes/instA/members/{uid}`.
5. **Non-Atomic Invite Replay**: User creates `/institutes/instA/members/{uid}` without updating `/memberInvites/{inviteId}` to `ACCEPTED` in the same batch, or tries to re-claim an `ACCEPTED`/`REVOKED` invite.
6. **Student Overwriting Fees/Marks**: Active `Student` member attempts `update` on `/institutes/instA/modules/wing4` or `/institutes/instA/records/rec_1`.
7. **Shadow Field Injection**: Create `/users/userA`, `/memberInvites/inv_1`, or `/institutes/instA/modules/core` with extra ghost key `isAdmin: true`.
8. **Email Spoofing**: Token has `email: 'faculty@college.edu'` or `'ktraghuram2@gmail.com'` with `email_verified: false`.
9. **ID Poisoning**: Write `/institutes/bad$id!with*invalid` or >128-char ID.
10. **Immutable Audit Log Tampering / Deletion**: Owner attempts `update` or `delete` on `/institutes/instA/auditLogs/log1`.
11. **Client Timestamp Forgery**: Create `/memberInvites/inv_1` or `/institutes/instA/modules/core` with past timestamp instead of `request.time`.
12. **Unscoped List Scraping**: Non-admin runs `list` on `/institutes` or `/memberInvites` without matching `ownerId == uid` or `emailLower == request.auth.token.email.lower()`.
