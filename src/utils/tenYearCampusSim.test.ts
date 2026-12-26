import test from 'node:test';
import assert from 'node:assert/strict';
import { runTenYearCampusSimulation } from './tenYearCampusSim';

test('10-Year Campus Simulation runs fastly across 87,648 hours, 3,652 days, 120 months, and 10 years with 0 loopholes in HARDENED mode', () => {
  const report = runTenYearCampusSimulation('HARDENED');

  // Blank Day-1 start verified
  assert.equal(report.blankStartVerified.initialEmployees, 0);
  assert.equal(report.blankStartVerified.initialStudents, 0);
  assert.equal(report.blankStartVerified.initialFeeDues, 0);

  // Exact 10-year calendar math (2026-27 through 2035-36 includes leap years 2028, 2032, 2036 -> 3,653 or 3,652 days)
  assert.equal(report.summary.yearsSimulated, 10);
  assert.equal(report.summary.monthsSimulated, 120);
  assert.ok(report.summary.daysSimulated >= 3652 && report.summary.daysSimulated <= 3653);
  assert.equal(report.summary.hoursSimulated, report.summary.daysSimulated * 24);
  assert.equal(report.yearlyBreakdown.length, 10);
  assert.equal(report.monthlyBreakdown.length, 120);
  assert.equal(report.hourlyProfile.length, 24);
  assert.equal(report.dayOfWeekProfile.length, 7);

  // Fast execution (well under 3 seconds even including 20 exam cycles & 10 rollovers)
  assert.ok(
    report.computeDurationMs < 3500,
    `Expected fast 10-year run < 3500ms, took ${report.computeDurationMs}ms`
  );

  // All 1,200+ unique people kept unique portraits and made mistakes across 10 years
  assert.ok(report.summary.totalHumans >= 1200);
  assert.equal(report.summary.uniqueAvatarsCount, report.summary.totalHumans);
  assert.equal(report.summary.peopleWhoMadeMistakes, report.summary.totalHumans);

  // 100% of honest mistakes & deliberate misuse caught with 0 loopholes & 0 crashes
  assert.ok(report.summary.honestMistakesTotal > 1500);
  assert.ok(report.summary.deliberateMisuseTotal > 3000);
  assert.equal(report.summary.fraudLoopholes, 0);
  assert.equal(report.summary.crashes, 0);
  assert.equal(report.summary.caughtAndBlocked, report.summary.totalIssuesTried);
  assert.equal(report.summary.annualRolloversCompleted, 10);
  assert.ok(report.summary.totalGraduatedAlumni >= 500);
  assert.ok(report.summary.virtualMoneySettled > 100000000);
  assert.ok(report.summary.fraudMoneyBlocked > 50000000);

  // Per-staff 10-year class accounting verified across all 69 staff (36 teaching/lab + 33 non-teaching)
  assert.equal(report.summary.totalStaffCount, 69);
  assert.equal(report.summary.teachingStaffCount, 36);
  assert.equal(report.summary.nonTeachingStaffCount, 33);
  assert.equal(report.staffTeachingLoad.length, 36);
  assert.ok(report.summary.teachingDaysSimulated >= 1900);
  assert.ok(report.summary.totalClassesScheduled > 100000);
  assert.equal(report.summary.totalClassesTaken, report.summary.totalClassesScheduled);
  assert.ok(report.summary.totalSubstituteClasses > 1000);
  assert.ok(report.summary.totalClassesBunked > 100);
  assert.ok(report.staffTeachingLoad.every((r) => r.classesTaken > 0 && r.classesScheduled > 0));
});

test('10-Year Campus Simulation BASELINE_BEFORE_FIX exposes decade-scale fraud loss when guards are disabled', () => {
  const report = runTenYearCampusSimulation('BASELINE_BEFORE_FIX');

  assert.equal(report.summary.yearsSimulated, 10);
  assert.ok(report.summary.fraudLoopholes > 2000, `Expected >2000 loopholes in baseline, got ${report.summary.fraudLoopholes}`);
  assert.ok(report.summary.fraudMoneyLost > 50000000, `Expected massive 10-year fraud loss in baseline`);
  assert.equal(report.summary.crashes, 0);
});
