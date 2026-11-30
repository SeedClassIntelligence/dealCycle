// ══════════════════════════════════════════════════════════════
// DEVOS-QUAL — WP4 Qualification screens (browser acceptance)
//
// Workflow stage 5 operated through the application, on the DI-2 API:
// an organization administrator authors, publishes and versions a policy;
// a developer records the development candidate and location evidence,
// previews and records policy screenings; viewers read; other tenants see
// nothing. Every UI claim is cross-checked against the API.
// ══════════════════════════════════════════════════════════════

const { Client } = require('pg');
const { startTestServer, apiRequest, loginAs } = require('./helpers');

const PORT = 3005;
const BASE = `http://127.0.0.1:${PORT}`;
const DEV = { email: 'maria@kgdevelopment.com', password: 'password123' };
const ADMIN = { email: 'admin@developeros.com', password: 'password123' };
const SHOTS = process.env.DEVOS_UI_SHOTS;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

async function withOwner(fn) {
  const c = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

async function runQualificationUISuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-QUAL WP4 QUALIFICATION (API + browser)');
  console.log('===============================================================\n');

  await startTestServer(PORT, true);
  const stamp = Date.now();
  const adminLogin = await loginAs(ADMIN.email);
  const devLogin = await loginAs(DEV.email);
  const adminToken = adminLogin.token;
  const devToken = devLogin.token;
  const devId = devLogin.user.id;
  const api = (token, method, path, body) => apiRequest(method, path, { headers: { Authorization: `Bearer ${token}` }, body });
  const prov = { sourceType: 'USER_ENTRY', sourceReference: 'wp4 fixture' };

  // A viewer in org1, and a second tenant the admin can switch into.
  const viewer = { email: `viewer.${stamp}@ui-wp4.test`, password: 'viewer-pass-4' };
  const inv = await api(adminToken, 'POST', '/api/invitations', { email: viewer.email, role: 'viewer' });
  await apiRequest('POST', '/api/invitations/accept', { body: { token: inv.body.token, password: viewer.password } });
  await withOwner(async c => {
    await c.query(`INSERT INTO organizations (id, name, type, plan) VALUES ('ui4-beta', 'UI4 Beta Holdings', 'developer', 'enterprise') ON CONFLICT DO NOTHING`);
    await c.query(`INSERT INTO memberships (id, user_id, organization_id, role_id, status)
      SELECT 'ui4-m-admin-beta', id, 'ui4-beta', 'org-admin', 'ACTIVE' FROM users WHERE email = $1 ON CONFLICT DO NOTHING`, [ADMIN.email]);
  });

  // A Gate-0-complete opportunity, READY_FOR_QUALIFICATION, built through the DI-1 API.
  async function readyOpportunity(name, { ready = true, region = 'CA' } = {}) {
    const p = await api(devToken, 'POST', '/api/di/properties', { name: `${name} site`, address: { street: '1 Main St', city: 'Oakland', region, postalCode: '94607', country: 'US' }, provenance: prov });
    const facts = { apn: 'A-1', ownership: 'Private', lot_area_sqft: 30000, zoning: 'R4', current_use: 'Vacant', acquisition_basis: 4000000 };
    await api(devToken, 'PUT', `/api/di/properties/${p.body.id}/site-intelligence`, {
      facts: Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, { value: v, status: 'KNOWN', provenance: prov }])) });
    const o = await api(devToken, 'POST', '/api/di/opportunities', { name, propertyId: p.body.id, concept: { description: 'Infill multifamily' }, provenance: prov });
    if (ready) {
      await api(devToken, 'POST', `/api/di/opportunities/${o.body.id}/transition`, { to: 'SCREENING', reason: 'wp4 fixture' });
      const r = await api(devToken, 'POST', `/api/di/opportunities/${o.body.id}/transition`, { to: 'READY_FOR_QUALIFICATION', reason: 'wp4 fixture' });
      if (r.status !== 200) throw new Error(`fixture: READY refused ${r.status} ${JSON.stringify(r.body)}`);
    }
    return { propertyId: p.body.id, opportunityId: o.body.id };
  }

  const results = [];
  async function t(id, title, fn) {
    let passed = false; let detail = '';
    try {
      const out = await fn();
      passed = out === true || (out && out.pass === true);
      detail = out && out.detail !== undefined ? (typeof out.detail === 'string' ? out.detail : JSON.stringify(out.detail)) : '';
    } catch (err) { detail = `error: ${err.message.split('\n')[0]}`; }
    results.push({ id, title, passed, detail: detail.slice(0, 600) });
    console.log(`  ${passed ? '[PASS]' : '[FAIL]'} ${id} — ${title}${passed ? '' : ` :: ${detail.slice(0, 300)}`}`);
  }

  let browser;
  try {
    browser = await require('./browser').launchChromium();
  } catch (err) {
    results.push({ id: 'DEVOS-QUAL-BROWSER', title: 'Headless Chromium available', passed: false, detail: err.message.split('\n')[0] });
    console.log(`  [FAIL] DEVOS-QUAL-BROWSER — ${err.message.split('\n')[0]}`);
  }

  if (browser) {
    const cspViolations = [];
    const pageErrors = [];
    async function newPage() {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
      const page = await context.newPage();
      page.on('console', m => { if (/Content Security Policy/i.test(m.text())) cspViolations.push(m.text().slice(0, 160)); });
      page.on('pageerror', e => pageErrors.push(e.message.slice(0, 160)));
      page.on('dialog', d => d.accept());
      page.setDefaultTimeout(10000);
      return page;
    }
    const ready = (page, matcher) => page.waitForFunction(src => new RegExp(src).test(document.getElementById('app').dataset.ready || ''), matcher.source || matcher);
    async function open(page, route) {
      const same = page.url() === `${BASE}/#${route}`;
      if (same) await page.reload(); else await page.goto(`${BASE}/#${route}`);
      await ready(page, `^${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    }
    async function signIn(page, who) {
      await page.goto(`${BASE}/`);
      await page.waitForSelector('[data-testid=login-form]');
      await page.fill('input[name=email]', who.email);
      await page.fill('input[name=password]', who.password);
      await page.click('[data-testid=login-form] button[type=submit]');
      await ready(page, '^/portfolio$');
    }
    const shot = async (page, name) => { if (SHOTS) { require('fs').mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); } };
    const formError = async page => (await page.locator('[data-role=form-error]:not([hidden])').first().textContent().catch(() => '')) || '';
    async function fillCriterion(page, i, c) {
      const row = page.locator('[data-crit-row]').nth(i);
      await row.locator('[name=label]').fill(c.label);
      await row.locator('[name=key]').fill(c.key);
      await row.locator('[name=kind]').selectOption(c.kind);
      await row.locator('[name=subject]').selectOption(c.subject);
      await row.locator('[name=operator]').selectOption(c.operator);
      await row.locator('[name=operand]').fill(c.operand);
      if (c.na) await row.locator('[name=allowNotApplicable]').check();
    }
    const S = {};

    try {
      const admin = await newPage();
      await signIn(admin, ADMIN);

      await t('DEVOS-QUAL-NAV-001', 'Policies are reachable from the navigation; a tenant with no policy is told none is published (no platform default)', async () => {
        await admin.click('[data-testid=nav-policies]');
        await ready(admin, '^/intelligence/policies$');
        const empty = await admin.textContent('.empty-state');
        const list = await api(adminToken, 'GET', '/api/di/policies');
        return { pass: /platform supplies none/i.test(empty) && list.status === 200 && list.body.length === 0 && await admin.isVisible('[data-testid=policy-create]'), detail: { empty, count: list.body.length } };
      });

      await t('DEVOS-QUAL-POL-001', 'An administrator creates the default policy and lands on it, ready to write version 1', async () => {
        S.policyName = `Infill policy ${stamp}`;
        await admin.fill('[data-testid=policy-create] input[name=name]', S.policyName);
        await admin.fill('[data-testid=policy-create] input[name=description]', 'Tenant screening criteria');
        await admin.click('[data-testid=policy-create] button[type=submit]');
        await ready(admin, `^/intelligence/policies/${UUID}$`);
        S.profileId = (await admin.evaluate(() => location.hash)).split('/').pop();
        const p = await api(adminToken, 'GET', `/api/di/policies/${S.profileId}`);
        return { pass: p.status === 200 && p.body.name === S.policyName && p.body.isDefault === true && await admin.isVisible('[data-testid=criteria-editor]'), detail: p.body };
      });

      await t('DEVOS-QUAL-POL-002', 'The criteria editor refuses a non-numeric threshold in the form and nothing is saved; a valid two-criterion draft is saved as v1', async () => {
        await fillCriterion(admin, 0, { label: 'At least 50 units', key: 'units_min', kind: 'HARD_VETO', subject: 'candidate.proposed_units', operator: 'gte', operand: 'many' });
        await admin.click('[data-testid=criteria-save]');
        await admin.waitForSelector('[data-role=form-error]:not([hidden])');
        const err = await formError(admin);
        const none = await api(adminToken, 'GET', `/api/di/policies/${S.profileId}/versions`);
        await admin.locator('[data-crit-row]').nth(0).locator('[name=operand]').fill('50');
        await admin.click('[data-testid=crit-add]');
        await fillCriterion(admin, 1, { label: 'Target market', key: 'market', kind: 'WATCH', subject: 'property.region', operator: 'in', operand: 'CA, NV' });
        await admin.click('[data-testid=criteria-save]');
        await admin.waitForSelector('[data-testid=version-detail][data-state=DRAFT]');
        const vs = await api(adminToken, 'GET', `/api/di/policies/${S.profileId}/versions`);
        S.v1 = vs.body[0];
        const v = S.v1 ? await api(adminToken, 'GET', `/api/di/policy-versions/${S.v1.id}`) : { body: {} };
        const c = v.body.criteria || [];
        return { pass: /not a number/i.test(err) && none.body.length === 0 && vs.body.length === 1 && S.v1.state === 'DRAFT' && c.length === 2 &&
          c[0].operand === 50 && c[0].kind === 'HARD_VETO' && JSON.stringify(c[1].operand) === '["CA","NV"]' && c[1].allowNotApplicable === false,
          detail: { err, criteria: c } };
      });

      await t('DEVOS-QUAL-POL-003', 'Publishing fixes the version: the server hash is shown, the editor is replaced by a read-only table', async () => {
        await admin.click('[data-testid=publish-version]');
        await admin.waitForSelector('[data-testid=version-detail][data-state=PUBLISHED]');
        const v = await api(adminToken, 'GET', `/api/di/policy-versions/${S.v1.id}`);
        const text = await admin.textContent('[data-testid=version-detail]');
        await shot(admin, 'wp4-policy-published');
        return { pass: v.body.state === 'PUBLISHED' && !!v.body.contentHash && text.includes(v.body.contentHash) && !(await admin.isVisible('[data-testid=criteria-editor]')) &&
          (await admin.locator('[data-criterion]').count()) === 2, detail: { state: v.body.state } };
      });

      await t('DEVOS-QUAL-POL-004', 'A new draft copies the published criteria into an editable v2; v1 stays published and unchanged', async () => {
        await admin.click('[data-testid=new-draft]');
        await admin.waitForSelector('[data-testid=version-detail][data-state=DRAFT]');
        const vs = (await api(adminToken, 'GET', `/api/di/policies/${S.profileId}/versions`)).body;
        const v1 = await api(adminToken, 'GET', `/api/di/policy-versions/${S.v1.id}`);
        const rows = await admin.locator('[data-crit-row]').count();
        return { pass: vs.map(v => `${v.version}:${v.state}`).join() === '1:PUBLISHED,2:DRAFT' && rows === 2 && v1.body.state === 'PUBLISHED',
          detail: { versions: vs.map(v => [v.version, v.state]), rows } };
      });

      // Workflow stage 5 as the developer.
      const fx = await readyOpportunity(`Lakeside ${stamp}`);
      const blocked = await readyOpportunity(`Early ${stamp}`, { ready: false });
      const dev = await newPage();
      await signIn(dev, DEV);
      const oppRoute = `/intelligence/opportunities/${fx.opportunityId}`;

      await t('DEVOS-QUAL-CAND-001', 'A developer records the development candidate; a fractional unit count is refused in the form, and valid entries are stored as versions with provenance', async () => {
        await open(dev, oppRoute);
        await dev.click('[data-testid=edit-candidate]');
        await ready(dev, /\?edit=candidate$/);
        await dev.selectOption('[data-testid=cand-status-proposed_units]', 'KNOWN');
        await dev.fill('[data-testid=cand-value-proposed_units]', '12.5');
        await dev.click('[data-testid=candidate-form] button[type=submit]');
        await dev.waitForSelector('[data-role=form-error]:not([hidden])');
        const err = await formError(dev);
        const before = await api(devToken, 'GET', `/api/di/opportunities/${fx.opportunityId}/candidate-attributes`);
        await dev.fill('[data-testid=cand-value-proposed_units]', '80');
        await dev.selectOption('[data-testid=cand-status-product_type]', 'KNOWN');
        await dev.fill('[data-testid=cand-value-product_type]', 'Garden apartments');
        await dev.selectOption('[data-testid=cand-status-affordable_units]', 'NOT_APPLICABLE');
        await dev.selectOption('select[name=sourceType]', 'DOCUMENT');
        await dev.click('[data-testid=candidate-form] button[type=submit]');
        await ready(dev, `^${oppRoute}$`);
        const a = (await api(devToken, 'GET', `/api/di/opportunities/${fx.opportunityId}/candidate-attributes`)).body.attributes;
        const shown = await dev.textContent('[data-attribute=proposed_units]');
        return { pass: /whole number/i.test(err) && Object.keys(before.body.attributes).length === 0 && a.proposed_units.value === 80 && a.proposed_units.version === 1 &&
          a.proposed_units.provenance.sourceType === 'DOCUMENT' && a.proposed_units.provenance.recordedBy === devId && a.product_type.value === 'Garden apartments' &&
          a.affordable_units.status === 'NOT_APPLICABLE' && shown.includes('80'), detail: { err, a } };
      });

      await t('DEVOS-QUAL-LOC-001', 'Location evidence is recorded on the property as a sourced version (prefilled from the address); the editable address is not what screening reads', async () => {
        const route = `/intelligence/properties/${fx.propertyId}`;
        await open(dev, route);
        const none = await dev.isVisible('[data-testid=location-none]');
        await dev.click('[data-testid=edit-location]');
        await ready(dev, /\?edit=location$/);
        const prefilled = await dev.inputValue('[data-testid=location-form] input[name=region]');
        await dev.selectOption('[data-testid=location-form] select[name=sourceType]', 'PUBLIC_RECORD');
        await dev.fill('[data-testid=location-form] input[name=sourceReference]', 'County GIS parcel');
        await dev.click('[data-testid=location-form] button[type=submit]');
        await ready(dev, `^${route}$`);
        const e = (await api(devToken, 'GET', `/api/di/properties/${fx.propertyId}/location-evidence`)).body.evidence;
        const region = await dev.textContent('[data-testid=location-region]');
        return { pass: none && prefilled === 'CA' && e && e.version === 1 && e.region === 'CA' && e.provenance.sourceType === 'PUBLIC_RECORD' && region.trim() === 'CA',
          detail: { none, prefilled, e } };
      });

      await t('DEVOS-QUAL-RUN-001', 'Preview screens against the default policy (v1; the v2 draft is ignored) and shows each criterion with its observed value — nothing is recorded', async () => {
        await open(dev, oppRoute);
        const label = await dev.textContent('[data-testid=qualify-policy] option');
        await dev.click('[data-testid=qualify-preview]');
        await dev.waitForSelector('[data-testid=qualify-preview-slot] [data-testid=qualification-result]');
        const outcome = await dev.getAttribute('[data-testid=qualify-preview-slot] [data-testid=qualification-result]', 'data-outcome');
        const units = await dev.textContent('[data-testid=qualify-preview-slot] [data-result=units_min]');
        const notRecorded = (await dev.textContent('[data-testid=qualify-preview-slot] .qual-meta')).includes('preview, not recorded');
        const list = await api(devToken, 'GET', `/api/di/opportunities/${fx.opportunityId}/qualifications`);
        await shot(dev, 'wp4-preview');
        return { pass: /v1 \(default\)/.test(label) && outcome === 'GO' && units.includes('At least 50 units') && units.includes('80') && /Pass/.test(units) && notRecorded && list.body.length === 0,
          detail: { label, outcome, units, recorded: list.body.length } };
      });

      await t('DEVOS-QUAL-RUN-002', 'Recording a screening stores an append-only POLICY_SCREEN record and opens it; the lifecycle is unchanged', async () => {
        await dev.click('[data-testid=qualify-record]');
        await ready(dev, `^/intelligence/qualifications/${UUID}$`);
        S.q1 = (await dev.evaluate(() => location.hash)).split('/').pop();
        const q = await api(devToken, 'GET', `/api/di/qualifications/${S.q1}`);
        const opp = await api(devToken, 'GET', `/api/di/opportunities/${fx.opportunityId}`);
        const outcome = await dev.textContent('[data-testid=qualification-outcome]');
        const loc = await dev.textContent('[data-testid=qualification-result] .kv');
        return { pass: q.status === 200 && q.body.outcome === 'GO' && q.body.authority === 'POLICY_SCREEN' && q.body.evaluatedBy === devId && q.body.policyVersionId === S.v1.id &&
          q.body.inputs.locationEvidence && q.body.inputs.locationEvidence.version === 1 && outcome.trim() === 'Go' && /v1/.test(loc) && opp.body.status === 'READY_FOR_QUALIFICATION',
          detail: { outcome: q.body.outcome, opp: opp.body.status } };
      });

      await t('DEVOS-QUAL-RUN-003', 'After the candidate drops to 30 units, re-screening records NO_GO that supersedes the first record; both appear in the history, the first unchanged', async () => {
        await api(devToken, 'PUT', `/api/di/opportunities/${fx.opportunityId}/candidate-attributes`, { attributes: { proposed_units: { value: 30, status: 'KNOWN', provenance: prov } } });
        await open(dev, oppRoute);
        await dev.click('[data-testid=qualify-record]');
        await ready(dev, `^/intelligence/qualifications/${UUID}$`);
        const q2 = (await dev.evaluate(() => location.hash)).split('/').pop();
        const r2 = await api(devToken, 'GET', `/api/di/qualifications/${q2}`);
        const r1 = await api(devToken, 'GET', `/api/di/qualifications/${S.q1}`);
        const banner = await dev.textContent('[data-testid=qualification-outcome]');
        await open(dev, oppRoute);
        const rows = await dev.locator('[data-qualification]').count();
        const latest = await dev.textContent('[data-testid=latest-qualification]');
        await shot(dev, 'wp4-history');
        return { pass: r2.body.outcome === 'NO_GO' && r2.body.supersedes === S.q1 && r1.body.outcome === 'GO' && banner.trim() === 'No go' && rows === 2 && /No go/.test(latest),
          detail: { q2: r2.body.outcome, supersedes: r2.body.supersedes, rows } };
      });

      await t('DEVOS-QUAL-RUN-004', 'An opportunity that is not Ready for Qualification offers no screening, and the server refuses one (409)', async () => {
        await open(dev, `/intelligence/opportunities/${blocked.opportunityId}`);
        const msg = await dev.isVisible('[data-testid=screening-blocked]');
        const form = await dev.isVisible('[data-testid=qualify-form]');
        const r = await api(devToken, 'POST', `/api/di/opportunities/${blocked.opportunityId}/qualify`, { asOf: new Date().toISOString(), dryRun: true });
        return { pass: msg && !form && r.status === 409, detail: { msg, form, status: r.status } };
      });

      await t('DEVOS-QUAL-SEC-001', 'A developer can read policies but gets no authoring, publishing or default controls', async () => {
        await open(dev, `/intelligence/policies`);
        const create = await dev.isVisible('[data-testid=policy-create]');
        await open(dev, `/intelligence/policies/${S.profileId}?version=${S.v1.id}`);
        const controls = await Promise.all(['publish-version', 'retire-version', 'new-draft', 'make-default', 'criteria-editor'].map(id => dev.isVisible(`[data-testid=${id}]`)));
        const rows = await dev.locator('[data-criterion]').count();
        const api403 = (await api(devToken, 'POST', '/api/di/policies', { name: 'dev attempt' })).status;
        return { pass: !create && controls.every(v => !v) && rows === 2 && api403 === 403, detail: { create, controls, rows, api403 } };
      });

      await t('DEVOS-QUAL-SEC-002', 'A viewer reads the candidate, screening history and results but gets no screening, candidate or location controls', async () => {
        const v = await newPage();
        await signIn(v, viewer);
        await open(v, oppRoute);
        const seen = { history: await v.locator('[data-qualification]').count(), candidate: await v.isVisible('[data-testid=candidate]') };
        const controls = await Promise.all(['qualify-form', 'edit-candidate'].map(id => v.isVisible(`[data-testid=${id}]`)));
        await open(v, `/intelligence/properties/${fx.propertyId}`);
        const loc = await v.isVisible('[data-testid=edit-location]');
        await open(v, `/intelligence/qualifications/${S.q1}`);
        const result = await v.isVisible('[data-testid=qualification-result]');
        await v.context().close();
        return { pass: seen.history === 2 && seen.candidate && controls.every(x => !x) && !loc && result, detail: { seen, controls, loc, result } };
      });

      await t('DEVOS-QUAL-SEC-003', 'Tenant isolation — in another organization the policy and screenings are absent and direct links are not found', async () => {
        await admin.selectOption('[data-testid=org-select]', 'ui4-beta');
        await admin.waitForSelector('.toast:has-text("Switched to UI4 Beta Holdings")');
        await open(admin, '/intelligence/policies');
        const listed = await admin.locator('[data-testid=policy-link]').count();
        await open(admin, `/intelligence/policies/${S.profileId}`);
        const polMsg = await admin.textContent('.error-state').catch(() => '');
        await open(admin, `/intelligence/qualifications/${S.q1}`);
        const qMsg = await admin.textContent('.error-state').catch(() => '');
        const leaked = (await admin.content()).includes(S.policyName);
        return { pass: listed === 0 && /not found/i.test(polMsg) && /not found/i.test(qMsg) && !leaked, detail: { listed, leaked } };
      });

      await t('DEVOS-QUAL-SEC-004', 'Zero CSP violations and zero uncaught page errors across the WP4 run', async () => (
        { pass: cspViolations.length === 0 && pageErrors.length === 0, detail: { cspViolations: cspViolations.slice(0, 3), pageErrors: pageErrors.slice(0, 3) } }
      ));
    } finally {
      await browser.close();
    }
  }

  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\nDEVOS-QUAL WP4: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${results.length})`);
  return { passedCount, failedCount, total: results.length, results };
}

module.exports = { runQualificationUISuite };
