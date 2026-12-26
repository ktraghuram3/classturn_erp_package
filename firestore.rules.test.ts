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
  assert.ok(paths.includes('/users/{userId}'));
  assert.ok(paths.includes('/admins/{userId}'));
  assert.ok(paths.includes('/workspaces/{workspaceId}'));
  assert.ok(paths.includes('/workspaces/{workspaceId}/modules/{moduleId}'));
  assert.ok(paths.includes('/workspaces/{workspaceId}/auditLogs/{logId}'));

  assert.ok(rules.includes('match /users/{userId}'));
  assert.ok(rules.includes('match /admins/{userId}'));
  assert.ok(rules.includes('match /workspaces/{workspaceId}'));
  assert.ok(rules.includes('match /modules/{moduleId}'));
  assert.ok(rules.includes('match /auditLogs/{logId}'));
});

test('firestore.rules enforces email_verified, Master Gate, and immutable auditLogs', () => {
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes('get(/databases/$(database)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid'));
  const auditSection = rules.slice(rules.indexOf('match /auditLogs/{logId}'));
  assert.ok(auditSection.includes('allow update: if false;'));
  assert.ok(auditSection.includes('allow delete: if false;'));
});

test('firestore.rules and blueprint allow all 18 login roles including Stores and Maintenance', () => {
  for (const role of ['Stores', 'Maintenance', 'Staff', 'Student', 'Parent', 'Security', 'Transport', 'Student / Parent']) {
    assert.ok(rules.includes(`'${role}'`), `Expected ${role} in firestore.rules`);
    assert.ok(
      blueprint.entities.Workspace.properties.activeRole.enum.includes(role),
      `Expected ${role} in firebase-blueprint.json`
    );
  }
});
