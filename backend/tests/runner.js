// ══════════════════════════════════════════════════════════════
// DeveloperOS Test Suite Master Runner
// Controls execution of Regression, Golden Path, Security, and Phase Acceptance
// ══════════════════════════════════════════════════════════════

require('./test-env'); // MUST be first: redirects DATABASE_URL to the isolated *_test database
const { runRegressionSuite } = require('./devos-v1-regression.test');
const { runGoldenPath } = require('./devos-golden-001.test');
const { runSecurityDebtSuite } = require('./devos-sec-known-debt.test');
const { runEF1AcceptanceSuite } = require('./devos-ef1-acceptance.test');
const { runEF2AcceptanceSuite } = require('./devos-ef2-acceptance.test');
const { runEF3AcceptanceSuite } = require('./devos-ef3-acceptance.test');
const { runDI1AcceptanceSuite } = require('./devos-di1-acceptance.test');
const { runDI23AcceptanceSuite } = require('./devos-di23-acceptance.test');
const { runDG1DI6AcceptanceSuite } = require('./devos-dg1-di6-acceptance.test');
const { runDI7AcceptanceSuite } = require('./devos-di7-intake-revisions.test');
const { runCF1AcceptanceSuite } = require('./devos-cf1-finance-draws.test');
const { runEF4AcceptanceSuite } = require('./devos-ef4-onboarding-approvals.test');
const { runGoldenSecurityPath } = require('./devos-golden-sec-001.test');
const { stopTestServer } = require('./helpers');

async function main() {
  const target = process.argv[2] || 'all';

  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║       DEVELOPEROS GATED TEST HARNESS — MASTER RUNNER         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  let regressionRes = null;
  let goldenRes = null;
  let securityRes = null;
  let ef1Res = null;
  let ef2Res = null;
  let ef3Res = null;
  let di1Res = null;
  let di23Res = null;
  let dg1Res = null;
  let di7Res = null;
  let cf1Res = null;
  let ef4Res = null;
  let goldenSecurityRes = null;

  try {
    if (target === 'regression' || target === 'all') {
      regressionRes = await runRegressionSuite();
    }
    if (target === 'golden' || target === 'all') {
      goldenRes = await runGoldenPath();
    }
    if (target === 'security' || target === 'all') {
      securityRes = await runSecurityDebtSuite();
    }
    if (target === 'ef1' || target === 'all') {
      ef1Res = await runEF1AcceptanceSuite();
    }
    if (target === 'ef2' || target === 'all') {
      ef2Res = await runEF2AcceptanceSuite();
    }
    if (target === 'ef3' || target === 'all') {
      ef3Res = await runEF3AcceptanceSuite();
    }
    if (target === 'di1' || target === 'all') {
      di1Res = await runDI1AcceptanceSuite();
    }
    if (target === 'di23' || target === 'all') {
      di23Res = await runDI23AcceptanceSuite();
    }
    if (target === 'dg1' || target === 'all') {
      dg1Res = await runDG1DI6AcceptanceSuite();
    }
    if (target === 'di7' || target === 'all') {
      di7Res = await runDI7AcceptanceSuite();
    }
    if (target === 'cf1' || target === 'all') {
      cf1Res = await runCF1AcceptanceSuite();
    }
    if (target === 'ef4' || target === 'all') {
      ef4Res = await runEF4AcceptanceSuite();
    }
    if (target === 'golden-security' || target === 'all') {
      goldenSecurityRes = await runGoldenSecurityPath();
    }
  } finally {
    await stopTestServer();
    try {
      const { closePool } = require('../db/pool');
      await closePool();
    } catch (e) {}
  }

  console.log('\n===============================================================');
  console.log('                   MASTER GATE STATUS SUMMARY                  ');
  console.log('===============================================================');

  if (regressionRes) {
    console.log(`  1. DEVOS-V1-REGRESSION   : ${regressionRes.passedCount}/${regressionRes.total} PASSED  [GREEN]`);
  }
  if (goldenRes) {
    console.log(`  2. DEVOS-GOLDEN-001       : ${goldenRes.passedCount}/${goldenRes.total} PASSED  [GREEN]`);
  }
  if (securityRes) {
    const statusLabel = securityRes.redCount === 0 ? '[GREEN — P0 SENTINELS ENFORCED]' : '[RED — P0 DEFECTS PRESENT]';
    console.log(`  3. DEVOS-SEC-KNOWN-DEBT   : ${securityRes.passedCount}/${securityRes.total} PASSED  ${statusLabel}`);
  }
  if (ef1Res) {
    const statusLabel = ef1Res.redCount === 0 ? '[GREEN — PERSISTENCE VERIFIED]' : `[${ef1Res.redCount} RED]`;
    console.log(`  4. DEVOS-EF-1 ACCEPTANCE  : ${ef1Res.passedCount}/${ef1Res.total} PASSED  ${statusLabel}`);
  }
  if (ef2Res) {
    const statusLabel = ef2Res.redCount > 0 ? `[${ef2Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(`  5. DEVOS-EF-2 ACCEPTANCE  : ${ef2Res.passedCount}/${ef2Res.total} PASSED  ${statusLabel}`);
  }
  if (ef3Res) {
    const statusLabel = ef3Res.redCount > 0 ? `[${ef3Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(`  7. DEVOS-EF-3 ACCEPTANCE  : ${ef3Res.passedCount}/${ef3Res.total} PASSED  ${statusLabel}`);
  }
  if (di1Res) {
    const statusLabel = di1Res.redCount > 0 ? `[${di1Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(`  8. DEVOS-DI-1 ACCEPTANCE  : ${di1Res.passedCount}/${di1Res.total} PASSED  ${statusLabel}`);
  }
  if (di23Res) {
    const statusLabel = di23Res.redCount > 0 ? `[${di23Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(`  9. DEVOS-DI-2/3 ACCEPTANCE: ${di23Res.passedCount}/${di23Res.total} PASSED  ${statusLabel}`);
  }
  if (dg1Res) {
    const statusLabel = dg1Res.redCount > 0 ? `[${dg1Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(` 10. DEVOS-DG-1/DI-6 ACCEPT: ${dg1Res.passedCount}/${dg1Res.total} PASSED  ${statusLabel}`);
  }
  if (di7Res) {
    const statusLabel = di7Res.redCount > 0 ? `[${di7Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(` 11. DEVOS-DI-7 ACCEPTANCE : ${di7Res.passedCount}/${di7Res.total} PASSED  ${statusLabel}`);
  }
  if (cf1Res) {
    const statusLabel = cf1Res.redCount > 0 ? `[${cf1Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(` 12. DEVOS-CF-1 ACCEPTANCE : ${cf1Res.passedCount}/${cf1Res.total} PASSED  ${statusLabel}`);
  }
  if (ef4Res) {
    const statusLabel = ef4Res.redCount > 0 ? `[${ef4Res.redCount} RED — PRE-IMPLEMENTATION GATE]` : `[GREEN]`;
    console.log(` 13. DEVOS-EF-4 ACCEPTANCE : ${ef4Res.passedCount}/${ef4Res.total} PASSED  ${statusLabel}`);
  }
  if (goldenSecurityRes) {
    const statusLabel = goldenSecurityRes.failedCount === 0 ? '[GREEN]' : `[${goldenSecurityRes.failedCount} FAILED]`;
    console.log(`  6. DEVOS-GOLDEN-SEC-001 : ${goldenSecurityRes.passedCount}/${goldenSecurityRes.total} PASSED  ${statusLabel}`);
  }
  console.log('===============================================================\n');
  const failed =
    (regressionRes && regressionRes.failedCount > 0) ||
    (goldenRes && goldenRes.failedCount > 0) ||
    (securityRes && securityRes.redCount > 0) ||
    (ef1Res && ef1Res.redCount > 0) ||
    (ef2Res && ef2Res.redCount > 0) ||
    (ef3Res && ef3Res.redCount > 0) ||
    (di1Res && di1Res.redCount > 0) ||
    (di23Res && di23Res.redCount > 0) ||
    (dg1Res && dg1Res.redCount > 0) ||
    (di7Res && di7Res.redCount > 0) ||
    (cf1Res && cf1Res.redCount > 0) ||
    (ef4Res && ef4Res.redCount > 0) ||
    (goldenSecurityRes && goldenSecurityRes.failedCount > 0);
  process.exit(failed ? 1 : 0);
}

main().catch(err => {
  console.error('[RUNNER ERROR]', err);
  process.exit(1);
});

