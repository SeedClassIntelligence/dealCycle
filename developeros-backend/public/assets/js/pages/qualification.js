// ═══════════════════════════════════════════════
// pages/qualification.js — Policy & qualification screens (WP4 / DI-2)
//
// Policy authoring (profiles, versioned criteria, publish/retire), the
// development-candidate attributes and versioned location evidence the screen
// reads, and running/reading qualifications. The server owns every rule:
// grammar, immutability, tenant scope, permissions and the evaluation itself.
// A qualification is a policy screen, never an investment decision.
// ═══════════════════════════════════════════════

(function (global) {
  const Pages = (global.Pages = global.Pages || {});
  const DI = '/intelligence';
  const enc = encodeURIComponent;

  const OUTCOME = {
    GO: { label: 'Go', kind: 'green', note: 'Every criterion is satisfied.' },
    CONDITIONAL_GO: { label: 'Conditional go', kind: 'teal', note: 'Satisfied except for the listed conditions.' },
    WATCH: { label: 'Watch', kind: 'blue', note: 'A watch criterion is not met.' },
    HOLD: { label: 'Hold', kind: 'amber', note: 'A hold criterion is not met.' },
    NO_GO: { label: 'No go', kind: 'red', note: 'A hard veto fails on known facts.' },
    INFORMATION_REQUIRED: { label: 'Information required', kind: 'amber', note: 'Gate 0 is not met at this date, or a criterion cannot be decided from what is known. Missing information is never a negative decision.' },
  };
  const RESULT_KIND = { PASS: 'green', FAIL: 'red', UNKNOWN: 'amber', NOT_APPLICABLE: 'navy' };
  const REASON = {
    MISSING: 'Not recorded at this date',
    UNKNOWN: 'Recorded as unknown',
    NOT_APPLICABLE_NOT_PERMITTED: 'Marked not applicable, which this criterion does not accept',
    TYPE_MISMATCH: 'Recorded value cannot be compared with this test',
  };
  const KINDS = [
    { value: 'HARD_VETO', label: 'Hard veto' }, { value: 'HOLD', label: 'Hold' },
    { value: 'WATCH', label: 'Watch' }, { value: 'CONDITION', label: 'Condition' },
  ];
  const KIND_LABEL = Object.fromEntries(KINDS.map(k => [k.value, k.label]));
  const OPERATORS = [
    { value: 'eq', label: '= equals' }, { value: 'neq', label: '≠ not equal' }, { value: 'in', label: 'is one of' },
    { value: 'not_in', label: 'is none of' }, { value: 'gt', label: '> greater than' }, { value: 'gte', label: '≥ at least' },
    { value: 'lt', label: '< less than' }, { value: 'lte', label: '≤ at most' }, { value: 'between', label: 'between (inclusive)' },
  ];
  const OP_SYMBOL = { eq: '=', neq: '≠', in: 'in', not_in: 'not in', gt: '>', gte: '≥', lt: '<', lte: '≤', between: 'between' };
  const NUMERIC_OPS = new Set(['gt', 'gte', 'lt', 'lte', 'between']);
  const VERSION_KIND = { DRAFT: 'amber', PUBLISHED: 'green', RETIRED: 'navy' };
  const SOURCES = [
    { value: 'USER_ENTRY', label: 'User entry' }, { value: 'PUBLIC_RECORD', label: 'Public record' },
    { value: 'DOCUMENT', label: 'Document' }, { value: 'CONNECTED_SYSTEM', label: 'Connected system' },
  ];
  const sourceLabel = v => (SOURCES.find(s => s.value === v) || { label: UI.titleCase(v || '') }).label;

  // Candidate attribute vocabulary (contract §2.1).
  const ATTRIBUTES = [
    { key: 'proposed_units', label: 'Proposed units', type: 'integer' },
    { key: 'affordable_units', label: 'Affordable units', type: 'integer' },
    { key: 'proposed_stories', label: 'Proposed stories', type: 'integer' },
    { key: 'product_type', label: 'Product type', type: 'string' },
    { key: 'development_type', label: 'Development type', type: 'string' },
    { key: 'target_population', label: 'Target population', type: 'string' },
  ];
  // Screenable subjects, grouped as the server's grammar defines them.
  const SITE_SUBJECTS = [
    ['apn', 'APN'], ['ownership', 'Ownership'], ['lot_area_sqft', 'Lot area (sq ft)', true], ['acquisition_basis', 'Acquisition basis ($)', true],
    ['acquisition_structure', 'Acquisition structure'], ['current_use', 'Current use'], ['zoning', 'Zoning'], ['future_land_use', 'Future land use'],
    ['overlays', 'Overlays'], ['density_du_per_acre', 'Density (du/acre)', true], ['far', 'FAR', true], ['height_limit_ft', 'Height limit (ft)', true],
    ['setbacks', 'Setbacks'], ['parking', 'Parking'], ['utilities', 'Utilities'], ['access', 'Access'], ['easements', 'Easements'],
    ['flood_zone', 'Flood zone'], ['environmental', 'Environmental'], ['demolition', 'Demolition'], ['entitlement_path', 'Entitlement path'],
    ['known_constraints', 'Known constraints'],
  ];
  const SUBJECT_GROUPS = [
    { label: 'Site intelligence', items: SITE_SUBJECTS.map(([k, l, n]) => ({ value: `site.${k}`, label: l, numeric: !!n })) },
    { label: 'Development candidate', items: ATTRIBUTES.map(a => ({ value: `candidate.${a.key}`, label: a.label, numeric: a.type === 'integer' })) },
    { label: 'Location evidence', items: [['city', 'City'], ['region', 'Region / state'], ['postal_code', 'Postal code'], ['country', 'Country']].map(([k, l]) => ({ value: `property.${k}`, label: l, numeric: false })) },
  ];
  const SUBJECT = Object.fromEntries(SUBJECT_GROUPS.flatMap(g => g.items.map(i => [i.value, { ...i, group: g.label }])));
  const subjectLabel = s => (SUBJECT[s] ? `${SUBJECT[s].group}: ${SUBJECT[s].label}` : s);

  const who = id => Store.memberName(id);
  const backLink = (href, label) => html`<a class="back-link" href="#${href}">← ${label}</a>`;
  const shortHash = h => (h ? `${h.slice(0, 12)}…` : '—');
  const fmtValue = v => (v === null || v === undefined ? '—' : typeof v === 'number' ? UI.number(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const fmtOperand = (op, v) => (Array.isArray(v) ? (op === 'between' ? `${fmtValue(v[0])} – ${fmtValue(v[1])}` : v.map(fmtValue).join(', ')) : fmtValue(v));
  const outcomeBadge = o => UI.badge((OUTCOME[o] || { label: o }).label, (OUTCOME[o] || { kind: 'navy' }).kind);
  // datetime-local value for "now" in the viewer's time zone (second precision).
  const localNow = () => { const d = new Date(); d.setMilliseconds(0); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

  function provenanceFields() {
    return html`
      <div class="form-grid">
        ${UI.select({ name: 'sourceType', label: 'Source', options: SOURCES, value: 'USER_ENTRY' })}
        ${UI.field({ name: 'sourceReference', label: 'Source reference (optional)', placeholder: 'e.g. pro forma v3, county GIS' })}
      </div>`;
  }
  const readProvenance = form => ({ sourceType: form.sourceType.value, sourceReference: form.sourceReference.value.trim() || undefined });

  // Published versions across the organization's profiles, default profile first.
  async function publishedPolicies() {
    const profiles = await Api.get('/di/policies');
    const lists = await Promise.all(profiles.map(p => Api.get(`/di/policies/${enc(p.id)}/versions`)));
    const out = [];
    profiles.forEach((p, i) => lists[i].filter(v => v.state === 'PUBLISHED').sort((a, b) => b.version - a.version)
      .forEach(v => out.push({ profile: p, version: v })));
    return out.sort((a, b) => (b.profile.isDefault - a.profile.isDefault));
  }

  // ═══════════ Policies ═══════════
  Pages.policies = {
    title: () => 'Policies',
    async render() {
      await Store.getMembers();
      const profiles = await Api.get('/di/policies');
      const versions = await Promise.all(profiles.map(p => Api.get(`/di/policies/${enc(p.id)}/versions`)));
      const canManage = Session.can('policies:manage');
      const rows = profiles.map((p, i) => {
        const vs = versions[i];
        const live = vs.filter(v => v.state === 'PUBLISHED').sort((a, b) => b.version - a.version)[0];
        return { p, live, draft: vs.find(v => v.state === 'DRAFT') };
      });
      return html`
        <div class="page">
          ${UI.pageHeader('Development policies', 'Your organization’s own screening criteria. Qualification applies the highest published version of the default policy unless another published version is chosen.')}
          <section class="card">
            ${UI.table([
              { label: 'Policy', cell: r => html`<a class="cell-link" href="#${DI}/policies/${enc(r.p.id)}" data-testid="policy-link">${r.p.name}</a>${r.p.description ? html`<div class="cell-dim">${r.p.description}</div>` : ''}` },
              { label: 'Default', cell: r => (r.p.isDefault ? UI.badge('Default', 'gold') : html`<span class="cell-dim">—</span>`) },
              { label: 'In force', cell: r => (r.live ? html`v${r.live.version} · ${r.live.criteriaCount} criteria` : html`<span class="cell-dim">Nothing published</span>`) },
              { label: 'Draft', cell: r => (r.draft ? UI.badge(`v${r.draft.version} draft`, 'amber') : html`<span class="cell-dim">—</span>`) },
            ], rows, { empty: 'No policies yet. A policy must be published before any opportunity can be screened — the platform supplies none.', rowAttrs: r => html`data-policy="${r.p.id}"` })}
          </section>
          ${canManage ? html`
            <section class="card">
              <h2 class="section-h">New policy</h2>
              <form data-form="policy-create" data-testid="policy-create" novalidate>
                <div class="form-grid">
                  ${UI.field({ name: 'name', label: 'Name', required: true, placeholder: 'e.g. Affordable infill policy' })}
                  ${UI.field({ name: 'description', label: 'Description (optional)' })}
                </div>
                <label class="check"><input type="checkbox" name="isDefault" ${profiles.some(p => p.isDefault) ? '' : raw('checked')}> Make this the default policy</label>
                ${UI.formError()}
                <div class="form-actions"><button class="btn btn-navy btn-sm" type="submit">Create policy</button></div>
              </form>
            </section>` : html`<p class="fine">Only organization administrators author and publish policy.</p>`}
        </div>`;
    },
  };

  Actions.onSubmit('policy-create', async form => {
    const created = await UI.submit(form, () => {
      const name = form.name.value.trim();
      if (!name) throw new Error('Name is required.');
      return Api.post('/di/policies', { name, description: form.description.value.trim() || null, isDefault: form.isDefault.checked });
    });
    if (!created) return;
    UI.toast('Policy created — now write its first version', 'success');
    Router.go(`${DI}/policies/${enc(created.id)}`);
  });

  Pages.policy = {
    title: () => 'Policy',
    async render(ctx) {
      await Store.getMembers();
      const id = enc(ctx.params.id);
      const [profile, versions] = await Promise.all([Api.get(`/di/policies/${id}`), Api.get(`/di/policies/${id}/versions`)]);
      const canManage = Session.can('policies:manage');
      const draft = versions.find(v => v.state === 'DRAFT');
      const latest = versions[versions.length - 1];
      const selectedId = ctx.query.version || (draft || latest || {}).id;
      const selected = selectedId ? await Api.get(`/di/policy-versions/${enc(selectedId)}`) : null;
      const editing = ctx.query.edit === '1' && canManage;
      const editable = selected && selected.state === 'DRAFT' && canManage;

      return html`
        <div class="page">
          ${backLink(`${DI}/policies`, 'Policies')}
          ${UI.pageHeader(html`${profile.name} ${profile.isDefault ? UI.badge('Default', 'gold') : ''}`, profile.description || 'No description.',
            canManage && !editing ? html`
              ${!profile.isDefault ? html`<button class="btn btn-o btn-sm" data-action="policy-make-default" data-id="${profile.id}" data-testid="make-default">Make default</button>` : ''}
              <a class="btn btn-o btn-sm" href="#${DI}/policies/${id}?edit=1">Edit details</a>` : '')}
          ${editing ? html`
            <section class="card">
              <form data-form="policy-update" data-id="${profile.id}" novalidate>
                <div class="form-grid">
                  ${UI.field({ name: 'name', label: 'Name', value: profile.name, required: true })}
                  ${UI.field({ name: 'description', label: 'Description', value: profile.description || '' })}
                </div>
                ${UI.formError()}
                <div class="form-actions"><button class="btn btn-navy btn-sm" type="submit">Save</button>
                  <a class="btn btn-o btn-sm" href="#${DI}/policies/${id}">Cancel</a></div>
              </form>
            </section>` : ''}
          <section class="card">
            <div class="card-head">
              <h2 class="section-h">Versions</h2>
              ${canManage && !draft && latest ? html`<button class="btn btn-navy btn-sm" data-action="policy-new-draft" data-profile="${profile.id}" data-from="${latest.id}" data-testid="new-draft">New draft from v${latest.version}</button>` : ''}
            </div>
            ${UI.table([
              { label: 'Version', cell: v => html`<a class="cell-link" href="#${DI}/policies/${id}?version=${enc(v.id)}" data-testid="version-link">v${v.version}</a>`, className: 'mono' },
              { label: 'State', cell: v => UI.badge(UI.titleCase(v.state.toLowerCase()), VERSION_KIND[v.state]) },
              { label: 'Criteria', cell: v => v.criteriaCount },
              { label: 'Content hash', cell: v => shortHash(v.contentHash), className: 'mono cell-dim' },
              { label: 'Published', cell: v => (v.publishedAt ? html`${UI.dateTime(v.publishedAt)} · ${who(v.publishedBy)}` : '—'), className: 'cell-dim' },
              { label: 'Retired', cell: v => (v.retiredAt ? UI.dateTime(v.retiredAt) : '—'), className: 'cell-dim' },
            ], versions, { empty: 'No versions yet.', rowAttrs: v => html`data-version="${v.version}" class="${v.id === selectedId ? 'row-selected' : ''}"` })}
          </section>
          ${!versions.length && canManage ? html`
            <section class="card">
              <h2 class="section-h">Version 1 — criteria</h2>
              ${criteriaEditor({ profileId: profile.id, criteria: [] })}
            </section>` : ''}
          ${selected ? html`
            <section class="card" data-testid="version-detail" data-state="${selected.state}">
              <div class="card-head">
                <div>
                  <h2 class="section-h">Version ${selected.version} ${UI.badge(UI.titleCase(selected.state.toLowerCase()), VERSION_KIND[selected.state])}</h2>
                  <div class="cell-dim">${selected.state === 'DRAFT' ? 'Drafts can be edited until published. Publishing fixes the content and its hash permanently.'
                    : html`Content hash <span class="mono">${selected.contentHash}</span>. Published versions are immutable.`}</div>
                </div>
                <div class="page-actions">
                  ${editable ? html`<button class="btn btn-navy btn-sm" data-action="policy-publish" data-id="${selected.id}" data-testid="publish-version">Publish v${selected.version}</button>` : ''}
                  ${canManage && selected.state === 'PUBLISHED' ? html`<button class="btn btn-red btn-sm" data-action="policy-retire" data-id="${selected.id}" data-testid="retire-version">Retire v${selected.version}</button>` : ''}
                </div>
              </div>
              ${editable ? criteriaEditor({ versionId: selected.id, criteria: selected.criteria }) : criteriaTable(selected.criteria)}
            </section>` : ''}
        </div>`;
    },
  };

  function criteriaTable(criteria) {
    return UI.table([
      { label: 'Criterion', cell: c => html`<strong>${c.label}</strong><div class="cell-dim mono">${c.key}</div>${c.rationale ? html`<div class="cell-dim">${c.rationale}</div>` : ''}` },
      { label: 'Kind', cell: c => KIND_LABEL[c.kind] },
      { label: 'Test', cell: c => html`${subjectLabel(c.subject)} <strong>${OP_SYMBOL[c.operator]}</strong> ${fmtOperand(c.operator, c.operand)}` },
      { label: 'Not applicable', cell: c => (c.allowNotApplicable ? 'Satisfies' : html`<span class="cell-dim">Needs information</span>`) },
    ], criteria, { rowAttrs: c => html`data-criterion="${c.key}"` });
  }

  // ── criteria editor ──
  function subjectSelect(value) {
    return html`<select class="input" name="subject" data-testid="crit-subject">
      ${SUBJECT_GROUPS.map(g => html`<optgroup label="${g.label}">${g.items.map(i => html`<option value="${i.value}" ${i.value === value ? raw('selected') : ''}>${i.label}</option>`)}</optgroup>`)}
    </select>`;
  }
  const operandText = c => (c && c.operand !== undefined ? (Array.isArray(c.operand) ? c.operand.join(', ') : String(c.operand)) : '');
  function criterionRow(c = {}) {
    return html`
      <fieldset class="crit-row" data-crit-row>
        <div class="crit-grid">
          <label class="field"><span class="lbl">Label</span><input class="input" name="label" value="${c.label || ''}" data-testid="crit-label" placeholder="e.g. At least 50 units"></label>
          <label class="field"><span class="lbl">Key</span><input class="input mono" name="key" value="${c.key || ''}" data-testid="crit-key" placeholder="units_min"></label>
          <label class="field"><span class="lbl">Kind</span><select class="input" name="kind" data-testid="crit-kind">${KINDS.map(k => html`<option value="${k.value}" ${k.value === (c.kind || 'CONDITION') ? raw('selected') : ''}>${k.label}</option>`)}</select></label>
          <label class="field"><span class="lbl">Subject</span>${subjectSelect(c.subject || 'candidate.proposed_units')}</label>
          <label class="field"><span class="lbl">Test</span><select class="input" name="operator" data-testid="crit-operator">${OPERATORS.map(o => html`<option value="${o.value}" ${o.value === (c.operator || 'gte') ? raw('selected') : ''}>${o.label}</option>`)}</select></label>
          <label class="field"><span class="lbl">Value(s)</span><input class="input" name="operand" value="${operandText(c)}" data-testid="crit-operand" placeholder="50 · R3, R4 · 10, 40"></label>
        </div>
        <div class="crit-grid crit-grid-2">
          <label class="field"><span class="lbl">Rationale (optional)</span><input class="input" name="rationale" value="${c.rationale || ''}"></label>
          <label class="check"><input type="checkbox" name="allowNotApplicable" data-testid="crit-na" ${c.allowNotApplicable ? raw('checked') : ''}> “Not applicable” satisfies this criterion</label>
          <button class="btn btn-o btn-sm" type="button" data-action="crit-remove">Remove</button>
        </div>
      </fieldset>`;
  }
  function criteriaEditor({ versionId, profileId, criteria }) {
    const rows = criteria.length ? criteria : [{}];
    return html`
      <form data-form="criteria-save" data-version="${versionId || ''}" data-profile="${profileId || ''}" data-testid="criteria-editor" novalidate>
        <p class="cell-dim form-hint">Each criterion tests one fact. Hard veto → No go; Hold → Hold; Watch → Watch; Condition → Conditional go. Unknown facts never produce No go. Lists are comma-separated; “between” takes “min, max”.</p>
        <div data-crit-list>${rows.map(c => criterionRow(c))}</div>
        <div class="form-actions"><button class="btn btn-o btn-sm" type="button" data-action="crit-add" data-testid="crit-add">+ Add criterion</button></div>
        ${UI.formError()}
        <div class="form-actions"><button class="btn btn-navy btn-sm" type="submit" data-testid="criteria-save">${versionId ? 'Save draft' : 'Create draft'}</button></div>
      </form>`;
  }

  Actions.onClick('crit-add', el => {
    const list = el.closest('form').querySelector('[data-crit-list]');
    const holder = document.createElement('div');
    mount(holder, criterionRow({}));
    list.appendChild(holder.firstElementChild);
    list.lastElementChild.querySelector('[name="label"]').focus();
  });
  Actions.onClick('crit-remove', el => {
    const list = el.closest('[data-crit-list]');
    if (list.children.length > 1) el.closest('[data-crit-row]').remove();
  });

  function parseOperand(text, operator, subject, at) {
    const numeric = NUMERIC_OPS.has(operator) || (SUBJECT[subject] && SUBJECT[subject].numeric);
    const one = s => {
      const t = s.trim();
      if (!t) throw new Error(`${at}: a value is required`);
      if (!numeric) return t;
      const n = Number(t.replace(/[$,\s]/g, ''));
      if (!Number.isFinite(n)) throw new Error(`${at}: “${t}” is not a number`);
      return n;
    };
    if (operator === 'in' || operator === 'not_in' || operator === 'between') {
      const parts = text.split(',').map(one);
      if (operator === 'between' && parts.length !== 2) throw new Error(`${at}: “between” takes two numbers, min and max`);
      return parts;
    }
    return one(text);
  }
  function readCriteria(form) {
    return [...form.querySelectorAll('[data-crit-row]')].map((row, i) => {
      const v = n => row.querySelector(`[name="${n}"]`);
      const label = v('label').value.trim();
      const at = label || `Criterion ${i + 1}`;
      const key = v('key').value.trim() || label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 64);
      const operator = v('operator').value;
      const subject = v('subject').value;
      return {
        key, label, kind: v('kind').value, subject, operator,
        operand: parseOperand(v('operand').value, operator, subject, at),
        rationale: v('rationale').value.trim() || null,
        allowNotApplicable: v('allowNotApplicable').checked,
      };
    });
  }

  Actions.onSubmit('criteria-save', async form => {
    const { version, profile } = form.dataset;
    const saved = await UI.submit(form, () => {
      const criteria = readCriteria(form);
      return version ? Api.put(`/di/policy-versions/${enc(version)}`, { criteria }) : Api.post(`/di/policies/${enc(profile)}/versions`, { criteria });
    });
    if (!saved) return;
    UI.toast(`Draft v${saved.version} saved`, 'success');
    Router.go(`${DI}/policies/${enc(saved.profileId)}?version=${enc(saved.id)}`);
    App.rerender();
  });

  Actions.onClick('policy-new-draft', async el => {
    const from = await Api.get(`/di/policy-versions/${enc(el.dataset.from)}`);
    const draft = await Api.post(`/di/policies/${enc(el.dataset.profile)}/versions`, { criteria: from.criteria });
    UI.toast(`Draft v${draft.version} created from v${from.version}`, 'success');
    Router.go(`${DI}/policies/${enc(draft.profileId)}?version=${enc(draft.id)}`);
  });
  Actions.onClick('policy-publish', async el => {
    if (!global.confirm('Publish this version? Its criteria become permanent and it can be used for qualification.')) return;
    const v = await Api.post(`/di/policy-versions/${enc(el.dataset.id)}/publish`);
    UI.toast(`v${v.version} published`, 'success');
    App.rerender();
  });
  Actions.onClick('policy-retire', async el => {
    if (!global.confirm('Retire this version? Existing qualifications keep it; it can no longer be used for new ones.')) return;
    const v = await Api.post(`/di/policy-versions/${enc(el.dataset.id)}/retire`);
    UI.toast(`v${v.version} retired`, 'success');
    App.rerender();
  });
  Actions.onClick('policy-make-default', async el => {
    await Api.patch(`/di/policies/${enc(el.dataset.id)}`, { isDefault: true });
    UI.toast('Default policy changed', 'success');
    App.rerender();
  });
  Actions.onSubmit('policy-update', async form => {
    const saved = await UI.submit(form, () => {
      const name = form.name.value.trim();
      if (!name) throw new Error('Name is required.');
      return Api.patch(`/di/policies/${enc(form.dataset.id)}`, { name, description: form.description.value.trim() || null });
    });
    if (!saved) return;
    UI.toast('Policy updated', 'success');
    Router.go(`${DI}/policies/${enc(saved.id)}`);
  });

  // ═══════════ Qualification result ═══════════
  // labels: Map criterionKey → label (from the policy version), optional.
  function qualificationView(q, labels, profileName) {
    const o = OUTCOME[q.outcome] || { label: q.outcome, kind: 'navy', note: '' };
    const loc = q.inputs && q.inputs.locationEvidence;
    return html`
      <div class="qual-result" data-testid="qualification-result" data-outcome="${q.outcome}">
        <div class="qual-banner qual-${o.kind}">
          <div class="qual-outcome" data-testid="qualification-outcome">${o.label}</div>
          <div class="qual-note">${o.note}${q.conditions && q.conditions.length ? html` Conditions: <strong>${q.conditions.map(k => (labels && labels.get(k)) || k).join('; ')}</strong>.` : ''}</div>
          <div class="qual-meta">Policy screen as of <strong>${UI.dateTime(q.asOf)}</strong> · ${profileName || 'Policy'} v${q.policyVersion}
            · hash <span class="mono">${shortHash(q.policyContentHash)}</span>
            ${q.id ? html` · recorded ${UI.dateTime(q.evaluatedAt)} by ${who(q.evaluatedBy)}` : html` · <strong>preview, not recorded</strong>`}</div>
        </div>
        <dl class="kv">
          <div><dt>Gate 0 at this date (site facts then recorded)</dt><dd data-testid="qual-gate0">${q.gate0.status === 'READY_FOR_QUALIFICATION' ? '✓ Ready' : html`Not ready — missing ${q.gate0.missing.join(', ')}`}</dd></div>
          <div><dt>Lifecycle when run</dt><dd>${UI.titleCase(q.runPrecondition.lifecycleStatus.toLowerCase())}</dd></div>
          <div><dt>Location evidence used</dt><dd>${loc ? html`v${loc.version} (recorded ${UI.dateTime(loc.recordedAt)})` : 'None recorded at this date'}</dd></div>
        </dl>
        ${UI.table([
          { label: 'Criterion', cell: c => html`${(labels && labels.get(c.key)) || c.key}<div class="cell-dim">${KIND_LABEL[c.kind]}</div>` },
          { label: 'Test', cell: c => html`${subjectLabel(c.subject)} ${OP_SYMBOL[c.operator]} ${fmtOperand(c.operator, c.operand)}` },
          { label: 'Observed', cell: c => (c.observed ? html`${c.observed.status === 'KNOWN' ? fmtValue(c.observed.value) : UI.titleCase(c.observed.status.toLowerCase())} <span class="cell-dim mono">v${c.observed.version}</span>` : html`<span class="cell-dim">Not recorded</span>`) },
          { label: 'Result', cell: c => html`${UI.badge(UI.titleCase(c.result.toLowerCase()), RESULT_KIND[c.result])}${c.reason ? html`<div class="cell-dim">${REASON[c.reason] || c.reason}</div>` : ''}` },
        ], q.criteria, { rowAttrs: c => html`data-result="${c.key}" data-state="${c.result}"` })}
        <p class="fine">A qualification screens the opportunity against your published policy. It is not an investment decision: it approves, commits and creates nothing, and it never changes the opportunity’s lifecycle.</p>
      </div>`;
  }

  async function labelsFor(versionId) {
    try {
      const v = await Api.get(`/di/policy-versions/${enc(versionId)}`);
      return { labels: new Map(v.criteria.map(c => [c.key, c.label])), version: v };
    } catch (e) { return { labels: new Map(), version: null }; }
  }
  async function profileName(profileId) {
    try { return (await Api.get(`/di/policies/${enc(profileId)}`)).name; } catch (e) { return null; }
  }

  Pages.qualification = {
    title: () => 'Qualification',
    async render(ctx) {
      await Store.getMembers();
      const q = await Api.get(`/di/qualifications/${enc(ctx.params.id)}`);
      const [opp, meta, name] = await Promise.all([
        Api.get(`/di/opportunities/${enc(q.opportunityId)}`), labelsFor(q.policyVersionId), profileName(q.policyProfileId),
      ]);
      return html`
        <div class="page">
          ${backLink(`${DI}/opportunities/${enc(opp.id)}`, opp.name)}
          ${UI.pageHeader(html`Qualification · ${opp.name}`, html`${outcomeBadge(q.outcome)}${q.supersedes ? html` <span class="meta-dim">supersedes an earlier screening — <a class="cell-link" href="#${DI}/qualifications/${enc(q.supersedes)}">view</a></span>` : ''}`)}
          <section class="card">${qualificationView(q, meta.labels, name)}</section>
        </div>`;
    },
  };

  // ═══════════ Opportunity: candidate + screening ═══════════
  function attributeValue(a) {
    if (!a) return html`<span class="cell-dim">Not recorded</span>`;
    if (a.status !== 'KNOWN') return html`<span class="cell-dim">${UI.titleCase(a.status.toLowerCase())}</span>`;
    return fmtValue(a.value);
  }

  function candidateSection(opp, attrs, editing) {
    const a = attrs.attributes || {};
    const canEdit = Session.can('opportunities:update');
    const id = enc(opp.id);
    return html`
      <section class="card" data-testid="candidate">
        <div class="card-head">
          <div><h2 class="section-h">Development candidate</h2>
            <div class="cell-dim">What is proposed on the site. Every change is kept as a new version with its source.</div></div>
          ${canEdit && !editing ? html`<a class="btn btn-o btn-sm" href="#${DI}/opportunities/${id}?edit=candidate" data-testid="edit-candidate">Update candidate</a>` : ''}
        </div>
        ${editing && canEdit ? html`
          <form data-form="candidate-save" data-id="${opp.id}" data-testid="candidate-form" novalidate>
            <div class="facts-grid">
              ${ATTRIBUTES.map(d => {
                const cur = a[d.key];
                return html`
                  <div class="fact-row">
                    <div class="fact-label">${d.label}</div>
                    <label><span class="sr-only">${d.label} status</span>
                      <select class="input" name="status:${d.key}" data-testid="cand-status-${d.key}">
                        <option value="">${cur ? 'Keep current' : 'Not recorded'}</option>
                        ${['KNOWN', 'UNKNOWN', 'NOT_APPLICABLE'].map(s => html`<option value="${s}" ${cur && cur.status === s ? raw('selected') : ''}>${UI.titleCase(s.toLowerCase())}</option>`)}
                      </select></label>
                    <label><span class="sr-only">${d.label} value</span>
                      <input class="input" name="value:${d.key}" data-testid="cand-value-${d.key}" value="${cur && cur.status === 'KNOWN' && cur.value !== null ? String(cur.value) : ''}"
                        ${d.type === 'integer' ? raw('inputmode="numeric"') : ''} placeholder="${d.type === 'integer' ? 'Whole number' : 'Text'}"></label>
                  </div>`;
              })}
            </div>
            ${provenanceFields()}
            ${UI.formError()}
            <div class="form-actions"><button class="btn btn-navy btn-sm" type="submit">Save candidate</button>
              <a class="btn btn-o btn-sm" href="#${DI}/opportunities/${id}">Cancel</a></div>
          </form>` : UI.table([
          { label: 'Attribute', cell: d => d.label },
          { label: 'Value', cell: d => attributeValue(a[d.key]) },
          { label: 'Version', cell: d => (a[d.key] ? `v${a[d.key].version}` : '—'), className: 'mono' },
          { label: 'Source', cell: d => (a[d.key] ? html`${sourceLabel(a[d.key].provenance.sourceType)} · ${who(a[d.key].provenance.recordedBy)}` : '—'), className: 'cell-dim' },
        ], ATTRIBUTES, { rowAttrs: d => html`data-attribute="${d.key}"` })}
      </section>`;
  }

  Actions.onSubmit('candidate-save', async form => {
    const id = form.dataset.id;
    const provenance = readProvenance(form);
    const saved = await UI.submit(form, () => {
      const attributes = {};
      const problems = [];
      for (const d of ATTRIBUTES) {
        const status = form.elements.namedItem(`status:${d.key}`).value;
        if (!status) continue;
        if (status !== 'KNOWN') { attributes[d.key] = { status, value: null, provenance }; continue; }
        const text = form.elements.namedItem(`value:${d.key}`).value.trim();
        if (!text) { problems.push(`${d.label} is Known but has no value`); continue; }
        let value = text;
        if (d.type === 'integer') {
          value = Number(text.replace(/[,\s]/g, ''));
          if (!Number.isInteger(value) || value < 0) { problems.push(`${d.label} must be a whole number of 0 or more`); continue; }
        }
        attributes[d.key] = { status, value, provenance };
      }
      if (problems.length) throw new Error(`${problems.join('; ')}.`);
      if (!Object.keys(attributes).length) throw new Error('Set a status for at least one attribute.');
      return Api.put(`/di/opportunities/${enc(id)}/candidate-attributes`, { attributes });
    });
    if (!saved) return;
    UI.toast('Development candidate saved', 'success');
    Router.go(`${DI}/opportunities/${enc(id)}`);
  });

  function screeningSection(opp, quals, policies) {
    const canRun = Session.can('qualifications:run');
    const ready = opp.status === 'READY_FOR_QUALIFICATION';
    const latest = quals[quals.length - 1];
    const name = pid => ((policies.find(p => p.profile.id === pid) || {}).profile || {}).name || 'Policy';
    return html`
      <section class="card" data-testid="screening">
        <h2 class="section-h">Policy screening</h2>
        ${latest ? html`
          <div class="qual-latest" data-testid="latest-qualification">
            Latest: ${outcomeBadge(latest.outcome)} as of ${UI.dateTime(latest.asOf)} · v${latest.policyVersion}
            <a class="cell-link" href="#${DI}/qualifications/${enc(latest.id)}">View →</a>
          </div>` : html`<p class="cell-dim form-hint">Not screened yet.</p>`}
        ${canRun ? (!ready ? html`<p class="cell-dim" data-testid="screening-blocked">Screening runs only on an opportunity that is Ready for Qualification. Complete Gate 0 and move it there first.</p>`
          : !policies.length ? html`<p class="cell-dim" data-testid="screening-no-policy">No published policy. ${Session.can('policies:manage') ? html`<a class="cell-link" href="#${DI}/policies">Write and publish one</a>.` : 'An organization administrator must publish one.'}</p>`
            : html`
            <form data-form="qualify" data-id="${opp.id}" data-testid="qualify-form" novalidate>
              <div class="form-grid">
                <label class="field"><span class="lbl">As of (facts recorded up to)</span>
                  <input class="input" type="datetime-local" name="asOf" step="1" value="${localNow()}" data-testid="qualify-asof"></label>
                <label class="field"><span class="lbl">Policy</span>
                  <select class="input" name="policyVersionId" data-testid="qualify-policy">
                    ${policies.map((p, i) => html`<option value="${i === 0 && p.profile.isDefault ? '' : p.version.id}">${p.profile.name} v${p.version.version}${i === 0 && p.profile.isDefault ? ' (default)' : ''}</option>`)}
                  </select></label>
              </div>
              ${UI.formError()}
              <div class="form-actions">
                <button class="btn btn-o btn-sm" type="submit" name="mode" value="preview" data-testid="qualify-preview">Preview</button>
                <button class="btn btn-navy btn-sm" type="submit" name="mode" value="record" data-testid="qualify-record">Record screening</button>
              </div>
            </form>
            <div data-testid="qualify-preview-slot"></div>`) : ''}
        ${quals.length ? html`
          <h3 class="sub-h">Screening history</h3>
          ${UI.table([
            { label: 'Outcome', cell: q => html`<a class="cell-link" href="#${DI}/qualifications/${enc(q.id)}">${outcomeBadge(q.outcome)}</a>` },
            { label: 'As of', cell: q => UI.dateTime(q.asOf), className: 'cell-dim' },
            { label: 'Policy', cell: q => `${name(q.policyProfileId)} v${q.policyVersion}` },
            { label: 'Recorded', cell: q => html`${UI.dateTime(q.evaluatedAt)} · ${who(q.evaluatedBy)}`, className: 'cell-dim' },
          ], quals.slice().reverse(), { rowAttrs: q => html`data-qualification="${q.id}"` })}` : ''}
      </section>`;
  }

  Actions.onSubmit('qualify', async (form, event) => {
    const id = form.dataset.id;
    const mode = (event.submitter && event.submitter.value) || 'preview';
    const local = form.asOf.value;
    const result = await UI.submit(form, () => {
      if (!local) throw new Error('Choose the date to screen as of.');
      // Left at its default, the field means "now": use the exact submit time, so
      // facts recorded moments ago are included (the field shows whole minutes).
      const asOf = local === form.asOf.defaultValue ? new Date().toISOString() : new Date(local).toISOString();
      const body = { asOf, dryRun: mode === 'preview' };
      if (form.policyVersionId.value) body.policyVersionId = form.policyVersionId.value;
      return Api.post(`/di/opportunities/${enc(id)}/qualify`, body);
    });
    if (!result) return;
    if (mode === 'record') {
      UI.toast(`Screening recorded: ${(OUTCOME[result.outcome] || {}).label || result.outcome}`, 'success');
      Router.go(`${DI}/qualifications/${enc(result.id)}`);
      return;
    }
    const [meta, name] = await Promise.all([labelsFor(result.policyVersionId), profileName(result.policyProfileId)]);
    const slot = form.parentElement.querySelector('[data-testid="qualify-preview-slot"]');
    if (slot) mount(slot, qualificationView(result, meta.labels, name));
  });

  // ═══════════ Property: location evidence (A3) ═══════════
  async function propertySection(property, ctx) {
    const id = enc(property.id);
    const [current, history] = await Promise.all([
      Api.get(`/di/properties/${id}/location-evidence`),
      ctx.query.locations === '1' ? Api.get(`/di/properties/${id}/location-evidence/history`) : Promise.resolve(null),
    ]);
    const e = current.evidence;
    const canEdit = Session.can('properties:update');
    const editing = ctx.query.edit === 'location' && canEdit;
    // Prefill a first record from the address on file; the user confirms it with a source.
    const seed = e || { city: property.address.city, region: property.address.region, postalCode: property.address.postalCode, country: property.address.country };
    return html`
      <section class="card" data-testid="location-evidence">
        <div class="card-head">
          <div><h2 class="section-h">Location evidence</h2>
            <div class="cell-dim">Policy screening reads these versioned, sourced records as of the screening date — never the editable address above.</div></div>
          <div class="page-actions">
            ${canEdit && !editing ? html`<a class="btn btn-navy btn-sm" href="#${DI}/properties/${id}?edit=location" data-testid="edit-location">Record location</a>` : ''}
            <a class="btn btn-o btn-sm" href="#${DI}/properties/${id}${ctx.query.locations === '1' ? '' : '?locations=1'}">${ctx.query.locations === '1' ? 'Hide history' : 'Location history'}</a>
          </div>
        </div>
        ${editing ? html`
          <form data-form="location-save" data-id="${property.id}" data-testid="location-form" novalidate>
            <p class="cell-dim form-hint">Each save records a complete new snapshot. Leave a field empty if it is not known.</p>
            <div class="form-grid">
              ${UI.field({ name: 'city', label: 'City', value: seed.city || '' })}
              ${UI.field({ name: 'region', label: 'Region / state', value: seed.region || '' })}
              ${UI.field({ name: 'postalCode', label: 'Postal code', value: seed.postalCode || '' })}
              ${UI.field({ name: 'country', label: 'Country', value: seed.country || '' })}
            </div>
            ${provenanceFields()}
            ${UI.formError()}
            <div class="form-actions"><button class="btn btn-navy btn-sm" type="submit">Save location evidence</button>
              <a class="btn btn-o btn-sm" href="#${DI}/properties/${id}">Cancel</a></div>
          </form>` : e ? html`
          <dl class="kv" data-testid="location-current" data-version="${e.version}">
            <div><dt>City</dt><dd>${e.city || html`<span class="cell-dim">Unknown</span>`}</dd></div>
            <div><dt>Region / state</dt><dd data-testid="location-region">${e.region || html`<span class="cell-dim">Unknown</span>`}</dd></div>
            <div><dt>Postal code</dt><dd>${e.postalCode || html`<span class="cell-dim">Unknown</span>`}</dd></div>
            <div><dt>Country</dt><dd>${e.country || html`<span class="cell-dim">Unknown</span>`}</dd></div>
            <div><dt>Version</dt><dd class="mono">v${e.version} · ${sourceLabel(e.provenance.sourceType)} · ${who(e.provenance.recordedBy)} · ${UI.dateTime(e.provenance.recordedAt)}</dd></div>
          </dl>` : html`<p class="cell-dim" data-testid="location-none">No location evidence recorded. Location criteria will report “information required”.</p>`}
        ${history ? UI.table([
          { label: 'Version', cell: h => `v${h.version}`, className: 'mono' },
          { label: 'Location', cell: h => [h.city, h.region, h.postalCode, h.country].map(v => v || '?').join(', ') },
          { label: 'Source', cell: h => html`${sourceLabel(h.provenance.sourceType)}${h.provenance.sourceReference ? html`<div class="cell-dim">${h.provenance.sourceReference}</div>` : ''}`, className: 'cell-dim' },
          { label: 'Recorded', cell: h => html`${UI.dateTime(h.provenance.recordedAt)} · ${who(h.provenance.recordedBy)}`, className: 'cell-dim' },
        ], history, { empty: 'No location evidence recorded yet.' }) : ''}
      </section>`;
  }

  Actions.onSubmit('location-save', async form => {
    const id = form.dataset.id;
    const saved = await UI.submit(form, () => {
      const v = n => form[n].value.trim() || null;
      const body = { city: v('city'), region: v('region'), postalCode: v('postalCode'), country: v('country'), provenance: readProvenance(form) };
      if (!body.city && !body.region && !body.postalCode && !body.country) throw new Error('Enter at least one location field.');
      return Api.put(`/di/properties/${enc(id)}/location-evidence`, body);
    });
    if (!saved) return;
    UI.toast(`Location evidence v${saved.evidence.version} recorded`, 'success');
    Router.go(`${DI}/properties/${enc(id)}`);
  });

  // ═══════════ hooks used by the DI-1 pages ═══════════
  async function opportunitySections(opp, ctx) {
    const id = enc(opp.id);
    const canReadQ = Session.can('qualifications:read');
    const [attrs, quals, policies] = await Promise.all([
      Api.get(`/di/opportunities/${id}/candidate-attributes`),
      canReadQ ? Api.get(`/di/opportunities/${id}/qualifications`) : Promise.resolve([]),
      Session.can('qualifications:run') && Session.can('policies:read') ? publishedPolicies() : Promise.resolve([]),
    ]);
    return html`${candidateSection(opp, attrs, ctx.query.edit === 'candidate')}${canReadQ ? screeningSection(opp, quals, policies) : ''}`;
  }

  global.DI2 = { opportunitySections, propertySection };
})(window);
