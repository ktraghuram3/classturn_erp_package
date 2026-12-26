import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import {
  buildDisasterRecoveryManifest,
  buildFullCampusExcelArchive,
  buildPortableRecoveryJson,
  computeIntegrityChecksum,
  parsePortableRecoveryJson,
} from './dataContinuity';

test('buildPortableRecoveryJson creates checksum-verified package and rejects tampered files', () => {
  const state = createInitialSeedState();
  const tenant = state.tenants[0];
  const { filename, jsonText, pkg } = buildPortableRecoveryJson(state, tenant);

  assert.ok(filename.endsWith('.json'));
  assert.ok(pkg.integrityChecksum.startsWith('CT-'));
  assert.ok(pkg.manifest.totalProtectedRecords > 560);

  const parsedOk = parsePortableRecoveryJson(jsonText);
  assert.equal(parsedOk.ok, true);
  if (parsedOk.ok) {
    assert.equal(parsedOk.checksumVerified, true);
    assert.equal(parsedOk.state.students.length, 560);
  }

  // Tamper checksum -> must reject cleanly
  const tampered = jsonText.replace(pkg.integrityChecksum, 'CT-DEADBEEF-00000000');
  const parsedBad = parsePortableRecoveryJson(tampered);
  assert.equal(parsedBad.ok, false);
});

test('buildFullCampusExcelArchive generates a valid multi-sheet XLSX binary for zero vendor lock-in', async () => {
  const state = createInitialSeedState();
  const tenant = state.tenants[0];
  const manifest = buildDisasterRecoveryManifest(state, tenant);
  assert.equal(manifest.counts.students, 560);
  assert.ok(manifest.counts.transcriptArchive >= 4);

  const { filename, bytes } = await buildFullCampusExcelArchive(state, tenant);
  assert.ok(filename.endsWith('.xlsx'));
  // XLSX is a ZIP archive starting with PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.ok(bytes.byteLength > 25_000);
  assert.equal(computeIntegrityChecksum('abc'), computeIntegrityChecksum('abc'));
});
