# ClassTurn Institute ERP — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Master Gate**: Every `workspaces/{workspaceId}/modules/{moduleId}` and `workspaces/{workspaceId}/auditLogs/{logId}` document can only be accessed if the parent `/workspaces/{workspaceId}` exists and `parent.ownerId == request.auth.uid` (or `isAdmin()`).
2. **PII Isolation**: `/users/{userId}` contains private email and account metadata and is strictly readable only by `userId == request.auth.uid` or verified admin. No blanket `isSignedIn()` reads exist anywhere.
3. **Immutable Audit Trail**: `/workspaces/{workspaceId}/auditLogs/{logId}` permits `create`, `get`, and `list` (scoped by `resource.data.ownerId == request.auth.uid`) ONLY. `update` and `delete` are unconditionally `false`.
4. **Verified Email & Server Timestamps**: All writes require `request.auth.token.email_verified == true` and enforce `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **No Shadow Fields or Self-Assigned Roles**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)` and every update enforces `affectedKeys().hasOnly(...)` wrapped inside `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/workspaces/uid1` with `auth == null`.
2. **Cross-Tenant PII Read**: User B reads `/users/userA`.
3. **Cross-Tenant Workspace Hijack**: User B writes `/workspaces/userA/modules/wing1`.
4. **Shadow Field Injection**: Create `/users/userA` with extra ghost key `isAdmin: true`.
5. **Self-Assigned Admin Escalation**: Non-admin user writes `/admins/attackerUid`.
6. **Email Spoofing**: Token has `email: 'ktraghuram2@gmail.com'` but `email_verified: false`.
7. **ID Poisoning**: Write `/workspaces/bad$id!with*invalid/chars` or >128-char ID.
8. **Immutable Audit Log Tampering**: Owner attempts `update` on `/workspaces/userA/auditLogs/log1`.
9. **Immutable Audit Log Deletion**: Owner attempts `delete` on `/workspaces/userA/auditLogs/log1`.
10. **Owner Transfer Spoofing**: Update `/workspaces/userA` attempting to change `ownerId` or `createdAt`.
11. **Client Timestamp Forgery**: Create `/workspaces/userA` with past timestamp instead of `request.time`.
12. **Unscoped List Scraping**: User B runs `list` on `/workspaces` without `ownerId == userB`.
