import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules enforces default-deny safety net and rules_version 2', () => {
  assert.ok(rules.includes("rules_version = '2';"));
  assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;'));
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore);
  const expectedPaths = [
    '/users/{userId}',
    '/admins/{userId}',
    '/memberInvites/{inviteId}',
    '/workspaces/{workspaceId}',
    '/workspaces/{workspaceId}/modules/{moduleId}',
    '/workspaces/{workspaceId}/auditLogs/{logId}',
    '/institutes/{instituteId}',
    '/institutes/{instituteId}/modules/{moduleId}',
    '/institutes/{instituteId}/members/{memberUid}',
    '/institutes/{instituteId}/records/{recordId}',
    '/institutes/{instituteId}/snapshots/{snapshotId}',
    '/institutes/{instituteId}/supportTickets/{ticketId}',
    '/institutes/{instituteId}/auditLogs/{logId}',
    '/institutes/{instituteId}/attendancePunches/{punchId}',
  ];

  for (const p of expectedPaths) {
    assert.ok(paths.includes(p), `Missing path ${p} in firebase-blueprint.json`);
  }

  for (const snippet of [
    'match /users/{userId}',
    'match /admins/{userId}',
    'match /memberInvites/{inviteId}',
    'match /workspaces/{workspaceId}',
    'match /institutes/{instituteId}',
    'match /modules/{moduleId}',
    'match /members/{memberUid}',
    'match /records/{recordId}',
    'match /snapshots/{snapshotId}',
    'match /supportTickets/{ticketId}',
    'match /auditLogs/{logId}',
    'match /attendancePunches/{punchId}',
  ]) {
    assert.ok(rules.includes(snippet), `Missing ${snippet} in firestore.rules`);
  }
});

test('firestore.rules enforces email_verified, Master Gate, atomic invite claim, and immutable logs/punches', () => {
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes('get(/databases/$(database)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid'));
  assert.ok(rules.includes('isValidAtomicInviteClaim(instituteId, memberUid)'));
  assert.ok(rules.includes("getAfter(/databases/$(database)/documents/memberInvites/$(incoming().inviteId)).data.status == 'ACCEPTED'"));
  assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/institutes/$(existing().instituteId)/members/$(request.auth.uid))'));
  assert.ok(rules.includes("existing().status == 'PENDING' || isAdmin()"));
  const auditSection = rules.slice(rules.lastIndexOf('match /auditLogs/{logId}'));
  assert.ok(auditSection.includes('allow update: if false;'));
  assert.ok(auditSection.includes('allow delete: if false;'));
  const punchSection = rules.slice(rules.lastIndexOf('match /attendancePunches/{punchId}'));
  assert.ok(punchSection.includes('isValidAttendancePunch(incoming(), instituteId, punchId)'));
  assert.ok(punchSection.includes('allow update: if false;'));
});

test('firestore.rules and blueprint allow all 19 login roles including Stores and Maintenance', () => {
  for (const role of [
    'Super Admin',
    'Principal',
    'HOD',
    'Faculty',
    'Exam Cell',
    'Admissions',
    'Accounts',
    'HR',
    'Placement',
    'Librarian',
    'Warden',
    'Transport',
    'Security',
    'Stores',
    'Maintenance',
    'Staff',
    'Student',
    'Parent',
    'Student / Parent',
  ]) {
    assert.ok(rules.includes(`'${role}'`), `Expected ${role} in firestore.rules`);
    assert.ok(
      blueprint.entities.Workspace.properties.activeRole.enum.includes(role),
      `Expected ${role} in Workspace.activeRole blueprint`
    );
    assert.ok(
      blueprint.entities.MemberInviteDoc.properties.role.enum.includes(role),
      `Expected ${role} in MemberInviteDoc.role blueprint`
    );
  }
});
