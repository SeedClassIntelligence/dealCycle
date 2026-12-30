// ══════════════════════════════════════════════════════════════
// utils/drawPackageReport.ts
// Bank-Grade White-Paper Lender Draw & CPA Cost-Certification PDF Report
// Opens an institutional AIA G702/G703 formatted print/PDF packet
// with zero dark-mode artifacts and 4-party certification sign-offs.
// ══════════════════════════════════════════════════════════════

import { BRAND } from '../config/brandConfig';

export interface DrawPackageReportInput {
  project: any;
  latestDraw: any | null;
  waterfallMode: 'EQUITY_FIRST' | 'PARI_PASSU';
  waterfallAllocations: Array<{ name: string; type: string; committed: number; drawShare: number; pctOfDraw: number }>;
  totalSources: number;
  committedSources: number;
  totalPaid: number;
  anticipatedFinalCost: number;
  remainingCostToComplete: number;
  isInBalance: boolean;
  balanceDelta: number;
  totalEligibleBasis: number;
  eligibleBasisLines: any[];
  missingContractsCount: number;
  openCorrectionsCount: number;
  priorUnconditionalWaiver: boolean;
  titleDateDownClear: boolean;
  billedPct: number;
  inspectorPct: number;
  retainagePct: number;
}

function usd(n: number | undefined | null): string {
  return '$' + Math.round(Number(n || 0)).toLocaleString();
}

function escHtml(v: any): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openBankGradeDrawPackagePdf(input: DrawPackageReportInput) {
  const {
    project,
    latestDraw,
    waterfallMode,
    waterfallAllocations,
    totalSources,
    committedSources,
    totalPaid,
    anticipatedFinalCost,
    remainingCostToComplete,
    isInBalance,
    balanceDelta,
    totalEligibleBasis,
    eligibleBasisLines,
    missingContractsCount,
    openCorrectionsCount,
    priorUnconditionalWaiver,
    titleDateDownClear,
    billedPct,
    inspectorPct,
    retainagePct,
  } = input;

  const drawLabel = latestDraw
    ? `Draw #${latestDraw.draw_number} (${latestDraw.status}) — ${usd(latestDraw.total_requested)}`
    : `Illustrative Next Draw Preview — ${usd(2500000)}`;
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const totalOriginal = eligibleBasisLines.reduce((s, l) => s + Number(l.original_budget || 0), 0);
  const totalCommitted = eligibleBasisLines.reduce((s, l) => s + Number(l.committed_cost || 0), 0);
  const totalRetainage = eligibleBasisLines.reduce((s, l) => s + Number(l.retainageHeld || 0), 0);

  const waterfallRows = waterfallAllocations
    .map(
      (w) => `
      <tr>
        <td><strong>${escHtml(w.name)}</strong><div class="sub">${escHtml(w.type)}</div></td>
        <td class="num">${usd(w.committed)}</td>
        <td class="num"><strong>${usd(w.drawShare)}</strong></td>
        <td class="num">${w.pctOfDraw}%</td>
      </tr>`
    )
    .join('');

  const costCertRows = eligibleBasisLines
    .map(
      (l) => `
      <tr>
        <td class="mono">${escHtml(l.cost_code || l.code || '—')}</td>
        <td><strong>${escHtml(l.name)}</strong><div class="sub">${escHtml(l.category || '')}</div></td>
        <td class="num">${usd(l.original_budget)}</td>
        <td class="num">${usd(l.committed_cost)}</td>
        <td class="num">${usd(l.paid_to_date)}</td>
        <td class="num">${l.pctDrawn}%</td>
        <td class="num">${usd(l.retainageHeld)}</td>
        <td class="center"><span class="pill ${l.eligibleBasis ? 'pill-pass' : 'pill-muted'}">${
          l.eligibleBasis ? 'Sec. 42 Eligible' : 'Ineligible (Land)'
        }</span></td>
      </tr>`
    )
    .join('');

  const variance = billedPct - inspectorPct;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(project?.name || 'Project')} — Lender Draw &amp; Cost-Certification Package</title>
  <style>
    @page { size: letter portrait; margin: 0.55in; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 28px;
      font-size: 11px;
      line-height: 1.45;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 14px;
      margin-bottom: 18px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
    }
    .toolbar button {
      background: #0f172a;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      padding: 7px 14px;
      font-weight: 700;
      font-size: 11px;
      cursor: pointer;
    }
    .toolbar button.sec { background: #ffffff; color: #0f172a; border: 1px solid #94a3b8; margin-left: 8px; }
    @media print { .toolbar { display: none !important; } body { padding: 0; } }
    .header {
      border-bottom: 3px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .brand { font-size: 10px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #047857; }
    h1 { margin: 3px 0 2px; font-size: 18px; color: #0f172a; }
    .meta { font-size: 10px; color: #475569; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; }
    .kpi.pass { border-color: #10b981; background: #ecfdf5; }
    .kpi.fail { border-color: #ef4444; background: #fef2f2; }
    .kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; font-weight: 700; }
    .kpi-val { font-size: 15px; font-weight: 800; margin-top: 3px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .kpi-sub { font-size: 9.5px; color: #64748b; margin-top: 2px; }
    h2 {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0f172a;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 4px;
      margin: 16px 0 8px;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
    th { text-align: left; background: #f1f5f9; color: #334155; font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 8px; border-bottom: 1px solid #cbd5e1; }
    td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    tfoot td { font-weight: 800; background: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
    .num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .center { text-align: center; }
    .sub { font-size: 9px; color: #64748b; }
    .pill { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 700; text-transform: uppercase; }
    .pill-pass { background: #d1fae5; color: #065f46; }
    .pill-warn { background: #fef3c7; color: #92400e; }
    .pill-fail { background: #fee2e2; color: #991b1b; }
    .pill-muted { background: #e2e8f0; color: #475569; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .sig-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-top: 16px; page-break-inside: avoid; }
    .sig-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; }
    .sig-line { border-bottom: 1px solid #334155; height: 28px; margin: 12px 0 6px; }
    .footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>Institutional Draw Package Preview</strong> — Print to PDF for Bank / Syndicator / CPA submission</div>
    <div>
      <button onclick="window.print()">Print / Save as PDF</button>
      <button class="sec" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="header">
    <div>
      <div class="brand">${escHtml(BRAND.fullName)} · Institutional Lender &amp; CPA Draw Package (AIA G702/G703 Summary)</div>
      <h1>${escHtml(project?.name || 'Development Project')}</h1>
      <div class="meta">${escHtml(project?.city || project?.location || '')} · ${escHtml(project?.program || project?.type || 'LIHTC Construction')} · ${escHtml(drawLabel)}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div><strong>Prepared:</strong> ${escHtml(generatedAt)}</div>
      <div><strong>Waterfall Rule:</strong> ${waterfallMode === 'EQUITY_FIRST' ? 'Equity-First' : 'Pari Passu'}</div>
      <div><strong>Hard Cost Retainage:</strong> ${retainagePct}%</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi ${isInBalance ? 'pass' : 'fail'}">
      <div class="kpi-label">Loan-in-Balance Covenant</div>
      <div class="kpi-val">${isInBalance ? 'IN BALANCE' : 'DEFICIENCY'}</div>
      <div class="kpi-sub">Buffer: ${balanceDelta >= 0 ? '+' : ''}${usd(balanceDelta)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Committed Capital Stack</div>
      <div class="kpi-val">${usd(committedSources)}</div>
      <div class="kpi-sub">of ${usd(totalSources)} Total Sources</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Paid to Date / Remaining</div>
      <div class="kpi-val">${usd(totalPaid)}</div>
      <div class="kpi-sub">${usd(remainingCostToComplete)} Cost to Complete</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">LIHTC Eligible Basis (Sec. 42)</div>
      <div class="kpi-val">${usd(totalEligibleBasis)}</div>
      <div class="kpi-sub">Forecast TDC: ${usd(anticipatedFinalCost)}</div>
    </div>
  </div>

  <div class="two-col">
    <div>
      <h2>1. Funding Source Draw Waterfall (${waterfallMode === 'EQUITY_FIRST' ? 'Equity-First' : 'Pari Passu'})</h2>
      <table>
        <thead>
          <tr><th>Funding Source</th><th class="num">Total Stack</th><th class="num">This Draw</th><th class="num">Share</th></tr>
        </thead>
        <tbody>${waterfallRows || '<tr><td colspan="4">No capital sources configured.</td></tr>'}</tbody>
      </table>
    </div>
    <div>
      <h2>2. 4-Point Pre-Funding Compliance Gate Attestation</h2>
      <table>
        <thead><tr><th>Compliance Gate</th><th class="center">Status</th></tr></thead>
        <tbody>
          <tr>
            <td><strong>1. Contract Coverage &amp; Permit Clearance</strong><div class="sub">${missingContractsCount} missing contract(s) · ${openCorrectionsCount} open city correction(s)</div></td>
            <td class="center"><span class="pill ${missingContractsCount === 0 ? 'pill-pass' : 'pill-fail'}">${missingContractsCount === 0 ? 'CLEAR' : 'HOLD'}</span></td>
          </tr>
          <tr>
            <td><strong>2. Prior-Draw Unconditional Lien Waivers</strong><div class="sub">Confirms all subcontractors paid from prior disbursement</div></td>
            <td class="center"><span class="pill ${priorUnconditionalWaiver ? 'pill-pass' : 'pill-fail'}">${priorUnconditionalWaiver ? 'VERIFIED' : 'PENDING'}</span></td>
          </tr>
          <tr>
            <td><strong>3. Title Date-Down Endorsement</strong><div class="sub">Zero mechanics’ liens or title clouds since last wire</div></td>
            <td class="center"><span class="pill ${titleDateDownClear ? 'pill-pass' : 'pill-fail'}">${titleDateDownClear ? 'CLEAR' : 'PENDING'}</span></td>
          </tr>
          <tr>
            <td><strong>4. Inspector Work-in-Place % vs. Billed %</strong><div class="sub">Billed: ${billedPct}% vs. Inspector Verified: ${inspectorPct}%</div></td>
            <td class="center"><span class="pill ${variance > 0 ? 'pill-warn' : 'pill-pass'}">${variance > 0 ? `OVERBILLED +${variance}%` : 'ALIGNED'}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <h2>3. AIA G702/G703 Anticipated Cost Report (ACR) &amp; CPA LIHTC Eligible Basis Schedule</h2>
  <table>
    <thead>
      <tr>
        <th>Code</th>
        <th>Budget Line</th>
        <th class="num">Original Budget</th>
        <th class="num">Committed</th>
        <th class="num">Paid to Date</th>
        <th class="num">% Drawn</th>
        <th class="num">Retainage (${retainagePct}%)</th>
        <th class="center">IRC Sec. 42 Basis</th>
      </tr>
    </thead>
    <tbody>${costCertRows}</tbody>
    <tfoot>
      <tr>
        <td colspan="2">TOTAL ANTICIPATED COST REPORT</td>
        <td class="num">${usd(totalOriginal)}</td>
        <td class="num">${usd(totalCommitted)}</td>
        <td class="num">${usd(totalPaid)}</td>
        <td class="num">${totalOriginal > 0 ? Math.round((totalPaid / totalOriginal) * 100) : 0}%</td>
        <td class="num">${usd(totalRetainage)}</td>
        <td class="center">${usd(totalEligibleBasis)} Eligible</td>
      </tr>
    </tfoot>
  </table>

  <h2>4. Institutional Disbursement &amp; Cost-Certification Sign-Off</h2>
  <div class="sig-grid">
    <div class="sig-box">
      <strong>Borrower / Sponsor Authorized Representative</strong>
      <div class="sub">Certifies all invoices, conditional waivers, and ACR forecasts are true and accurate.</div>
      <div class="sig-line"></div>
      <div class="sub">Signature &amp; Date</div>
    </div>
    <div class="sig-box">
      <strong>Independent Inspecting Architect / Field Inspector</strong>
      <div class="sub">Certifies Work-in-Place (${inspectorPct}%) and materials stored on site.</div>
      <div class="sig-line"></div>
      <div class="sub">Signature &amp; Date</div>
    </div>
    <div class="sig-box">
      <strong>Construction Lender Credit / Draw Officer</strong>
      <div class="sub">Approves Loan-in-Balance test, Title Date-Down, and wire release authorization.</div>
      <div class="sig-line"></div>
      <div class="sub">Signature &amp; Date</div>
    </div>
    <div class="sig-box">
      <strong>LIHTC Syndicator / Cost-Certification CPA</strong>
      <div class="sub">Reviews IRC Section 42 Eligible Basis allocation and equity installment release.</div>
      <div class="sig-line"></div>
      <div class="sub">Signature &amp; Date</div>
    </div>
  </div>

  <div class="footer">
    <span>Generated from live PostgreSQL 18 ledger · ${escHtml(BRAND.fullName)} (${escHtml(BRAND.domain)})</span>
    <span>Immutable Audit Ledger Active · ${escHtml(generatedAt)}</span>
  </div>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1020,height=860');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
  } else {
    // Fallback download if popup blocked
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Draw_Package_${(project?.name || 'Project').replace(/[^a-z0-9]+/gi, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
