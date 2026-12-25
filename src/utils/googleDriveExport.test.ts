import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultipartUploadBody,
  escapeDriveQueryValue,
  normalizeDriveFolderName,
} from './googleDriveExport';
import { ERP_RESEARCH_PACK } from '../data/erpBenchmarksLibrary';

test('escapeDriveQueryValue safely escapes quotes and backslashes for Drive v3 q parameter', () => {
  assert.equal(escapeDriveQueryValue("classturn's \\ erp"), "classturn\\'s \\\\ erp");
  assert.equal(escapeDriveQueryValue('classturn erp'), 'classturn erp');
});

test('normalizeDriveFolderName strips slashes and falls back when empty', () => {
  assert.equal(normalizeDriveFolderName('  classturn/erp  ', 'default'), 'classturn erp');
  assert.equal(normalizeDriveFolderName('   ', 'classturn erp'), 'classturn erp');
});

test('buildMultipartUploadBody creates valid RFC-2387 multipart payload for Google Drive', () => {
  const { body, contentType } = buildMultipartUploadBody(
    { name: 'notes.txt', parents: ['folder-123'] },
    'Hello ERP World',
    'text/plain; charset=UTF-8',
    'test_boundary'
  );
  assert.equal(contentType, 'multipart/related; boundary=test_boundary');
  assert.ok(body.includes('--test_boundary\r\nContent-Type: application/json; charset=UTF-8'));
  assert.ok(body.includes('"name":"notes.txt"'));
  assert.ok(body.includes('Hello ERP World'));
  assert.ok(body.endsWith('--test_boundary--'));
});

test('ERP_RESEARCH_PACK contains observations text file and all 6 ERP reference manuals', () => {
  assert.equal(ERP_RESEARCH_PACK.length, 7);
  assert.equal(ERP_RESEARCH_PACK[0].filename, 'famous_erp_end_to_end_observations.txt');
  const manuals = ERP_RESEARCH_PACK.filter((f) => f.category === 'MANUAL');
  assert.equal(manuals.length, 6);
  for (const file of ERP_RESEARCH_PACK) {
    assert.ok(file.filename.endsWith('.txt'));
    assert.ok(file.content.length > 400);
  }
});
