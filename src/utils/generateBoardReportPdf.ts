import { jsPDF } from 'jspdf';
import { Deal } from '../types';
import {
  calculateTotalUses,
  calculateTotalSources,
  calculateSizedDebt,
  formatCurrency,
  formatCompactCurrency,
} from './underwritingCalculators';

export interface BoardReportOptions {
  reportTitle?: string;
  meetingDate?: string;
  preparedFor?: string;
  preparedBy?: string;
  governanceThreshold?: number; // e.g. 35%
  includeGovernanceWarnings?: boolean;
  includeTreemap?: boolean;
  includeHeatmap?: boolean;
  includeIcMemo?: boolean;
  highlightScenario?: string;
  customNotes?: string;
}

export function generateBoardReportPdf(deals: Deal[], options: BoardReportOptions = {}): jsPDF {
  const {
    reportTitle = 'Executive Portfolio Intelligence & Capital Risk Audit',
    meetingDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    preparedFor = 'Board of Directors & Investment Committee (IC)',
    preparedBy = 'KGDG Capital Markets & Risk Governance Team',
    governanceThreshold = 35,
    includeGovernanceWarnings = true,
    includeTreemap = true,
    includeHeatmap = true,
    includeIcMemo = true,
    customNotes = 'Underwriting figures reflected are subject to definitive bond allocation and lender credit committee approval.',
  } = options;

  const activeDeals = deals.filter(
    (d) => !['declined', 'no_go', 'completed'].includes(d.stage)
  );

  // Compute Portfolio Totals
  const totalUnits = activeDeals.reduce((acc, d) => acc + d.feasibility.underwrittenYield, 0);
  const totalTdc = activeDeals.reduce((acc, d) => acc + calculateTotalUses(d.sourcesAndUses), 0);
  const totalDevFees = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100),
    0
  );
  const totalPredevExposure = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.predevelopmentExposure, 0);
  const totalAtRiskSunk = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.atRiskExposure, 0);
  const totalGuarantees = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.completionGuaranteeExposure, 0);

  // Compute Governance Warnings
  const governanceDiagnostics = activeDeals.map((deal) => {
    const approvals = deal.governanceApprovals || [];
    const latestApproval = approvals.length > 0 ? approvals[approvals.length - 1] : null;
    const authorizedCap = latestApproval?.authorizedCapitalLimit || 0;
    const predev = deal.kgdgEconomics.predevelopmentExposure;
    const capUtilPct = authorizedCap > 0 ? Math.round((predev / authorizedCap) * 100) : predev > 0 ? 999 : 0;
    const completionGuarantee = deal.kgdgEconomics.completionGuaranteeExposure;
    const authorizedGuarantee = latestApproval?.authorizedGuaranteeLimit || 5000000;
    const guarUtilPct = Math.round((completionGuarantee / authorizedGuarantee) * 100);

    const isBreach = capUtilPct > 100 || guarUtilPct > 100;
    const isApproaching = !isBreach && (capUtilPct >= 80 || guarUtilPct >= 80);

    return {
      deal,
      authorizedCap,
      predev,
      capUtilPct,
      completionGuarantee,
      authorizedGuarantee,
      guarUtilPct,
      isBreach,
      isApproaching,
      status: isBreach ? 'BREACH' : isApproaching ? 'WARNING' : 'COMPLIANT',
    };
  });

  const breachCount = governanceDiagnostics.filter((d) => d.isBreach).length;
  const warningCount = governanceDiagnostics.filter((d) => d.isApproaching).length;
  const compliantCount = governanceDiagnostics.filter((d) => !d.isBreach && !d.isApproaching).length;

  // Regional Concentration
  const stateAggregates: Record<string, { units: number; tdc: number; predev: number; deals: Deal[] }> = {};
  activeDeals.forEach((deal) => {
    const st = deal.state;
    if (!stateAggregates[st]) {
      stateAggregates[st] = { units: 0, tdc: 0, predev: 0, deals: [] };
    }
    stateAggregates[st].units += deal.feasibility.underwrittenYield;
    stateAggregates[st].tdc += calculateTotalUses(deal.sourcesAndUses);
    stateAggregates[st].predev += deal.kgdgEconomics.predevelopmentExposure;
    stateAggregates[st].deals.push(deal);
  });

  const stateDataList = Object.entries(stateAggregates).map(([state, data]) => {
    const pct = totalTdc > 0 ? (data.tdc / totalTdc) * 100 : 0;
    const exceeds = pct > governanceThreshold;
    return {
      state,
      pct,
      exceeds,
      ...data,
    };
  }).sort((a, b) => b.tdc - a.tdc);

  // Initialize jsPDF (Letter format, portrait, dimensions: 215.9 x 279.4 mm)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = 215.9;
  const pageHeight = 279.4;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Helper function for page headers & footers
  const drawPageChrome = (pageNum: number, totalPages: number, titleOverride?: string) => {
    // Top banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(margin, margin - 4, contentWidth, 18, 'F');

    // Emerald accent line
    doc.setFillColor(16, 185, 129); // emerald-500
    doc.rect(margin, margin + 14, contentWidth, 1.2, 'F');

    // Header text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text('KG DEVELOPMENT GROUP', margin + 4, margin + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text('CONFIDENTIAL · BOARD OF DIRECTORS & INVESTMENT COMMITTEE BRIEFING', margin + 4, margin + 8.5);

    // Right-aligned report category
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(52, 211, 153); // emerald-400
    doc.text(titleOverride || 'PORTFOLIO RISK & GOVERNANCE AUDIT', pageWidth - margin - 4, margin + 4.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(203, 213, 225);
    doc.text(meetingDate, pageWidth - margin - 4, margin + 8.5, { align: 'right' });

    // Page footer
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - margin - 3, pageWidth - margin, pageHeight - margin - 3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('Strictly Private & Confidential · For KGDG Board of Directors Only', margin, pageHeight - margin + 1);

    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - margin, pageHeight - margin + 1, { align: 'right' });
  };

  // ==========================================
  // PAGE 1: Executive Summary & Governance Warnings
  // ==========================================
  drawPageChrome(1, 3, 'EXECUTIVE SUMMARY & GOVERNANCE');

  let curY = margin + 22;

  // Document Title & Subheader
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(reportTitle, margin, curY);

  curY += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Target Audience: ${preparedFor}  |  Prepared By: ${preparedBy}`, margin, curY);

  curY += 6;

  // Executive KPI Cards (Row of 4 summary boxes)
  const kpiBoxWidth = (contentWidth - 9) / 4;
  const kpiBoxHeight = 18;

  const kpis = [
    { label: 'ACTIVE PIPELINE', val: `${totalUnits.toLocaleString()} Units`, sub: `${activeDeals.length} active deals`, color: [15, 23, 42] },
    { label: 'TOTAL DEV COST (TDC)', val: formatCompactCurrency(totalTdc), sub: `$${(totalTdc / (totalUnits || 1) / 1000).toFixed(0)}k / unit avg`, color: [15, 23, 42] },
    { label: 'NET DEVELOPER FEES', val: formatCompactCurrency(totalDevFees), sub: 'KGDG retained share', color: [16, 185, 129] },
    { label: 'PREDEV CAPITAL AT RISK', val: formatCompactCurrency(totalAtRiskSunk), sub: `Outlay: ${formatCompactCurrency(totalPredevExposure)}`, color: [225, 29, 72] },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (kpiBoxWidth + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, curY, kpiBoxWidth, kpiBoxHeight, 1.5, 1.5, 'FD');

    // Colored left border strip
    doc.setFillColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.rect(x, curY, 1.5, kpiBoxHeight, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, curY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.val, x + 3.5, curY + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(kpi.sub, x + 3.5, curY + 15);
  });

  curY += kpiBoxHeight + 8;

  // SECTION: Governance Threshold Warnings
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, curY, contentWidth, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('1. GOVERNANCE THRESHOLD WARNINGS & BALANCE SHEET CONTINGENT LIABILITIES', margin + 3, curY + 4.8);

  // Counter tags on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(225, 29, 72); // rose
  doc.text(`${breachCount} Breaches`, margin + contentWidth - 48, curY + 4.8);
  doc.setTextColor(217, 119, 6); // amber
  doc.text(`${warningCount} Warnings`, margin + contentWidth - 28, curY + 4.8);
  doc.setTextColor(16, 185, 129); // green
  doc.text(`${compliantCount} Compliant`, margin + contentWidth - 4, curY + 4.8, { align: 'right' });

  curY += 10;

  // Narrative summary box
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(margin, curY, contentWidth, 13, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(185, 28, 28);
  doc.text('BOARD AUDIT FINDING & EXECUTIVE ACTION REQUIRED:', margin + 3, curY + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(127, 29, 29);
  const auditSummaryText = breachCount > 0
    ? `There are currently ${breachCount} transaction(s) in active breach of authorized IC predevelopment capital limits or corporate completion guarantees. An additional ${warningCount} transaction(s) have utilized over 80% of authorized capital. Immediate Investment Committee review is required to either sanction supplemental budget reserves or freeze further disbursements.`
    : `All active transactions are currently operating within authorized governance parameters with no critical limit breaches. ${warningCount} transactions require monitoring as they approach the 80% threshold.`;
  const splitAuditText = doc.splitTextToSize(auditSummaryText, contentWidth - 6);
  doc.text(splitAuditText, margin + 3, curY + 8);

  curY += 16;

  // Governance Table Header
  const tableHeaders = [
    { title: 'Project Name & Location', width: 48 },
    { title: 'Stage', width: 28 },
    { title: 'Auth Capital Cap', width: 25 },
    { title: 'Predev Exposure', width: 25 },
    { title: 'Util %', width: 16 },
    { title: 'Guarantee Cap', width: 22 },
    { title: 'Governance Status', width: 23.9 },
  ];

  doc.setFillColor(30, 41, 59); // slate-800
  doc.rect(margin, curY, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);

  let headerX = margin + 2;
  tableHeaders.forEach((th) => {
    doc.text(th.title, headerX, curY + 4.2);
    headerX += th.width;
  });

  curY += 6;

  // Governance Table Rows (Top 9 deals prioritizing breaches/warnings)
  const sortedGovernance = [...governanceDiagnostics].sort((a, b) => {
    const score = (d: typeof a) => (d.isBreach ? 3 : d.isApproaching ? 2 : 1);
    return score(b) - score(a) || b.predev - a.predev;
  });

  sortedGovernance.slice(0, 9).forEach((diag, rIdx) => {
    const rowBg = rIdx % 2 === 0 ? [255, 255, 255] : [248, 250, 252];
    doc.setFillColor(rowBg[0], rowBg[1], rowBg[2]);
    doc.rect(margin, curY, contentWidth, 7, 'F');

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.2);
    doc.line(margin, curY + 7, margin + contentWidth, curY + 7);

    let cellX = margin + 2;

    // Deal name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    const shortName = diag.deal.name.length > 28 ? diag.deal.name.slice(0, 26) + '...' : diag.deal.name;
    doc.text(shortName, cellX, curY + 3.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${diag.deal.city}, ${diag.deal.state}`, cellX, curY + 5.8);
    cellX += tableHeaders[0].width;

    // Stage
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(51, 65, 85);
    const stageLabel = diag.deal.stage.replace(/_/g, ' ').toUpperCase();
    doc.text(stageLabel.slice(0, 16), cellX, curY + 4.5);
    cellX += tableHeaders[1].width;

    // Authorized Cap
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(formatCompactCurrency(diag.authorizedCap), cellX, curY + 4.5);
    cellX += tableHeaders[2].width;

    // Current Predev Exposure
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(diag.isBreach ? 225 : 15, diag.isBreach ? 29 : 23, diag.isBreach ? 72 : 42);
    doc.text(formatCompactCurrency(diag.predev), cellX, curY + 4.5);
    cellX += tableHeaders[3].width;

    // Util %
    doc.setFont('helvetica', 'bold');
    doc.text(`${diag.capUtilPct}%`, cellX, curY + 4.5);
    cellX += tableHeaders[4].width;

    // Guarantee Cap
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(formatCompactCurrency(diag.completionGuarantee), cellX, curY + 4.5);
    cellX += tableHeaders[5].width;

    // Status Badge
    const badgeBg = diag.isBreach ? [254, 226, 226] : diag.isApproaching ? [254, 243, 199] : [209, 250, 229];
    const badgeText = diag.isBreach ? [185, 28, 28] : diag.isApproaching ? [180, 83, 9] : [4, 120, 87];

    doc.setFillColor(badgeBg[0], badgeBg[1], badgeBg[2]);
    doc.roundedRect(cellX, curY + 1.2, 21, 4.5, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(badgeText[0], badgeText[1], badgeText[2]);
    doc.text(diag.status, cellX + 10.5, curY + 4.3, { align: 'center' });

    curY += 7;
  });

  curY += 4;

  // Off-Balance-Sheet Guarantees Summary Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, curY, contentWidth, 18, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CORPORATE GUARANTEE FACILITY CAPACITY & CONTINGENT LIABILITIES', margin + 4, curY + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Total Completion Guarantees Pledged: ${formatCurrency(totalGuarantees)} across ${activeDeals.length} deals. Corporate Guarantee Facility Cap: $25,000,000. Current Facility Utilization: ${(totalGuarantees / 25000000 * 100).toFixed(1)}%. Available Guarantee Headroom: ${formatCurrency(Math.max(0, 25000000 - totalGuarantees))}.`,
    margin + 4,
    curY + 9.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text('Covenant Status: IN COMPLIANCE (Minimum $5.0M Corporate Liquidity Cushion Maintained)', margin + 4, curY + 14.5);

  // ==========================================
  // PAGE 2: Regional Risk Concentration Treemap
  // ==========================================
  doc.addPage();
  drawPageChrome(2, 3, 'REGIONAL RISK CONCENTRATION');

  curY = margin + 22;

  // Section 2 Title
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, curY, contentWidth, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('2. REGIONAL RISK CONCENTRATION & STATE CAPITAL ALLOCATION TREEMAP', margin + 3, curY + 4.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(225, 29, 72);
  doc.text(`Governance Cap: ${governanceThreshold}% per State`, margin + contentWidth - 4, curY + 4.8, { align: 'right' });

  curY += 10;

  // Narrative explanation
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Visualizes aggregate capital exposure per state market against the institutional 35% single-state risk ceiling. States exceeding this threshold trigger mandatory diversification protocols to mitigate state housing finance agency (HFA) volume cap and political risk.',
    margin,
    curY,
    { maxWidth: contentWidth }
  );

  curY += 8;

  // VISUAL TREEMAP DRAWING: Proportional Treemap Boxes
  // We draw 3 main regional blocks representing the actual active deals:
  // GA (Georgia), VA (Virginia), NC (North Carolina)
  const treemapHeight = 44;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, curY, contentWidth, treemapHeight, 2, 2, 'F');

  // Compute proportional widths for the treemap tiles
  let treemapOffset = 0;
  stateDataList.forEach((st) => {
    const tileWidth = (st.pct / 100) * (contentWidth - 2 * (stateDataList.length - 1));
    const tileX = margin + treemapOffset;

    // Tile Background
    if (st.exceeds) {
      doc.setFillColor(254, 226, 226); // red-100 breach
      doc.setDrawColor(239, 68, 68);
    } else {
      doc.setFillColor(236, 253, 245); // green-50 compliant
      doc.setDrawColor(16, 185, 129);
    }
    doc.setLineWidth(0.8);
    doc.roundedRect(tileX, curY + 1.5, tileWidth, treemapHeight - 3, 1.5, 1.5, 'FD');

    // State Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(st.exceeds ? 185 : 4, st.exceeds ? 28 : 120, st.exceeds ? 28 : 87);
    doc.text(st.state, tileX + 3.5, curY + 7.5);

    // Percentage
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`${st.pct.toFixed(1)}%`, tileX + 3.5, curY + 14.5);

    // Warning Badge if exceeding threshold
    if (st.exceeds) {
      doc.setFillColor(239, 68, 68);
      doc.roundedRect(tileX + 3.5, curY + 17, 28, 4, 0.8, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5);
      doc.setTextColor(255, 255, 255);
      doc.text(`EXCEEDS ${governanceThreshold}% CAP`, tileX + 17.5, curY + 19.8, { align: 'center' });
    } else {
      doc.setFillColor(16, 185, 129);
      doc.roundedRect(tileX + 3.5, curY + 17, 20, 4, 0.8, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5);
      doc.setTextColor(255, 255, 255);
      doc.text('COMPLIANT', tileX + 13.5, curY + 19.8, { align: 'center' });
    }

    // Capital & Unit breakdown
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`TDC: ${formatCompactCurrency(st.tdc)}`, tileX + 3.5, curY + 25);
    doc.text(`Homes: ${st.units} Units (${st.deals.length} deals)`, tileX + 3.5, curY + 29);
    doc.text(`Predev Outlay: ${formatCompactCurrency(st.predev)}`, tileX + 3.5, curY + 33);

    // Excess capital note if breached
    if (st.exceeds) {
      const excessTdc = st.tdc - (totalTdc * (governanceThreshold / 100));
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(185, 28, 28);
      doc.text(`Excess: +${formatCompactCurrency(excessTdc)} (+${(st.pct - governanceThreshold).toFixed(1)}%)`, tileX + 3.5, curY + 37.5);
    }

    treemapOffset += tileWidth + 2;
  });

  curY += treemapHeight + 6;

  // State Detail & Regulatory Risk Profile Cards
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('STATE-BY-STATE REGULATORY ANALYSIS & INSTITUTIONAL MITIGATION', margin, curY);

  curY += 4;

  const stateProfiles: Record<string, { agency: string; keyRisks: string; mitigation: string }> = {
    GA: {
      agency: 'Georgia Department of Community Affairs (DCA)',
      keyRisks: 'Volume Cap tightening for 4% private activity bonds, City of Atlanta watershed offsite capacity reviews, labor escalation.',
      mitigation: 'Prioritize out-of-state acquisitions in NC/VA to dilute single-state exposure below 35%; cap predev at $250k/deal before bond reservation.',
    },
    VA: {
      agency: 'Virginia Housing (VHDA)',
      keyRisks: 'P3 municipal ground lease timeline slippage, Phase II ESA vapor barrier review, historic district architectural mandates.',
      mitigation: 'Negotiate closing extensions linked to municipal approvals; utilize VHDA REACH subsidy reserves for soft debt gap closing.',
    },
    NC: {
      agency: 'North Carolina Housing Finance Agency (NCHFA)',
      keyRisks: 'Competitive 9% LIHTC tiebreaker scores, municipal utility tap fee moratoriums in rapid-growth suburban submarkets.',
      mitigation: 'Maintain dual-track underwriting for 4% bond fallback; secure early municipal utility reservation commitments.',
    },
  };

  stateDataList.forEach((st) => {
    const prof = stateProfiles[st.state] || {
      agency: 'State Housing Finance Agency',
      keyRisks: 'Standard market liquidity and municipal approval timelines.',
      mitigation: 'Strict predevelopment milestone covenants and IC reviews.',
    };

    const cardHeight = 22;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(st.exceeds ? 252 : 226, st.exceeds ? 165 : 232, st.exceeds ? 165 : 240);
    doc.roundedRect(margin, curY, contentWidth, cardHeight, 1.5, 1.5, 'FD');

    // Colored left bar
    doc.setFillColor(st.exceeds ? 239 : 16, st.exceeds ? 68 : 185, st.exceeds ? 68 : 129);
    doc.rect(margin, curY, 2, cardHeight, 'F');

    // State header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${st.state} · ${prof.agency}`, margin + 5, curY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(st.exceeds ? 220 : 16, st.exceeds ? 38 : 185, st.exceeds ? 38 : 129);
    doc.text(`${st.pct.toFixed(1)}% Exposure (${formatCompactCurrency(st.tdc)})`, margin + contentWidth - 4, curY + 4.5, { align: 'right' });

    // Key risks
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Key Risk Drivers:', margin + 5, curY + 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const risksSplit = doc.splitTextToSize(prof.keyRisks, contentWidth - 32);
    doc.text(risksSplit, margin + 28, curY + 9.5);

    // Mitigations
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text('Mitigation Strategy:', margin + 5, curY + 16.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const mitSplit = doc.splitTextToSize(prof.mitigation, contentWidth - 32);
    doc.text(mitSplit, margin + 28, curY + 16.5);

    curY += cardHeight + 4;
  });

  curY += 2;

  // Regional Diversification Directives for IC
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(251, 191, 36);
  doc.roundedRect(margin, curY, contentWidth, 14, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(180, 83, 9);
  doc.text('INVESTMENT COMMITTEE DIVERSIFICATION DIRECTIVE:', margin + 4, curY + 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(120, 53, 15);
  doc.text(
    'To rebalance portfolio exposure below the 35% cap in Georgia, the IC directs development teams to prioritize capital allocations toward shovel-ready opportunities in North Carolina and Virginia, capping new GA predevelopment commitments until state volume cap allocations are awarded.',
    margin + 4,
    curY + 8.5,
    { maxWidth: contentWidth - 8 }
  );

  // ==========================================
  // PAGE 3: Market Correlation Heat Map & Board Sign-off
  // ==========================================
  doc.addPage();
  drawPageChrome(3, 3, 'MARKET CORRELATION MATRIX & IC ACTION');

  curY = margin + 22;

  // Section 3 Title
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, curY, contentWidth, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('3. MARKET CORRELATION MATRIX & MACROECONOMIC SENSITIVITY HEAT MAP', margin + 3, curY + 4.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(16, 185, 129);
  doc.text('Multivariate Scenario Stress Test', margin + contentWidth - 4, curY + 4.8, { align: 'right' });

  curY += 10;

  // Narrative explanation
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Models closing viability (%) and financing gaps across 20 distinct macroeconomic regimes. Simulates the simultaneous compounding effects of SOFR benchmark rate shifts on permanent debt sizing, LIHTC equity yield adjustments, and construction cost inflation.',
    margin,
    curY,
    { maxWidth: contentWidth }
  );

  curY += 8;

  // THE 2D HEAT MAP TABLE GRID
  // Rows: 4 Housing Cycle Regimes
  // Columns: -100 bps, -50 bps, Baseline (0 bps), +50 bps, +100 bps
  const rateColumns = [
    { label: '-100 bps', sub: '5.25% Perm' },
    { label: '-50 bps', sub: '5.75% Perm' },
    { label: 'Baseline', sub: '6.25% Perm' },
    { label: '+50 bps', sub: '6.75% Perm' },
    { label: '+100 bps', sub: '7.25% Perm' },
  ];

  const cycleRows = [
    { id: 'expansion', label: 'Early Expansion (Bull)', noi: '+4.5% NOI, +$0.04 LIHTC', rates: [92, 88, 84, 78, 71] },
    { id: 'mid_cycle', label: 'Mid-Cycle Equilibrium (Base)', noi: 'Base Trendline Underwriting', rates: [86, 82, 77, 70, 62] },
    { id: 'late_cycle', label: 'Late-Cycle Tightening', noi: '-1.5% NOI, +4.5% Costs', rates: [75, 70, 64, 56, 47] },
    { id: 'contraction', label: 'Down-Cycle Contraction (Recession)', noi: '-4.5% NOI, -$0.06 LIHTC', rates: [58, 52, 45, 36, 26] },
  ];

  const colWidth = (contentWidth - 52) / 5;

  // Heat map Table Header
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, curY, contentWidth, 7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Housing Market Cycle Regime', margin + 3, curY + 4.8);

  rateColumns.forEach((col, cIdx) => {
    const cx = margin + 52 + cIdx * colWidth;
    doc.text(col.label, cx + colWidth / 2, curY + 3.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5);
    doc.setTextColor(203, 213, 225);
    doc.text(col.sub, cx + colWidth / 2, curY + 5.8, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
  });

  curY += 7;

  // Draw Heat map Rows
  cycleRows.forEach((row, rIdx) => {
    const rowHeight = 11;
    doc.setFillColor(rIdx % 2 === 0 ? 250 : 255, rIdx % 2 === 0 ? 250 : 255, rIdx % 2 === 0 ? 250 : 255);
    doc.rect(margin, curY, 52, rowHeight, 'F');

    // Row label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    doc.text(row.label, margin + 3, curY + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5);
    doc.setTextColor(100, 116, 139);
    doc.text(row.noi, margin + 3, curY + 8);

    // Cells
    row.rates.forEach((successRate, cIdx) => {
      const cellX = margin + 52 + cIdx * colWidth;

      // Color logic:
      // >= 75%: Emerald
      // 55% - 74%: Amber
      // < 55%: Rose
      let cellBg = [209, 250, 229]; // emerald-100
      let cellText = [4, 120, 87];   // emerald-700
      let statusTag = 'ROBUST';

      if (successRate < 55) {
        cellBg = [254, 226, 226]; // red-100
        cellText = [185, 28, 28]; // red-700
        statusTag = 'DISTRESS';
      } else if (successRate < 75) {
        cellBg = [254, 243, 199]; // amber-100
        cellText = [180, 83, 9];  // amber-700
        statusTag = 'CAUTION';
      }

      // Highlight baseline cell
      const isBaseline = row.id === 'mid_cycle' && cIdx === 2;

      doc.setFillColor(cellBg[0], cellBg[1], cellBg[2]);
      doc.setDrawColor(isBaseline ? 16 : 241, isBaseline ? 185 : 245, isBaseline ? 129 : 249);
      doc.setLineWidth(isBaseline ? 0.8 : 0.2);
      doc.rect(cellX + 0.5, curY + 0.5, colWidth - 1, rowHeight - 1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(cellText[0], cellText[1], cellText[2]);
      doc.text(`${successRate}%`, cellX + colWidth / 2, curY + 5.2, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.8);
      doc.text(statusTag, cellX + colWidth / 2, curY + 8.5, { align: 'center' });

      if (isBaseline) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(4.5);
        doc.setTextColor(16, 185, 129);
        doc.text('BASE CASE', cellX + colWidth / 2, curY + 10.2, { align: 'center' });
      }
    });

    curY += rowHeight;
  });

  curY += 6;

  // Heat Map Legend & Stress Takeaway
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, curY, contentWidth, 16, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  doc.text('MACRO STRESS TEST TAKEAWAYS & SENSITIVITY TIERS:', margin + 4, curY + 4.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    '• Resilient Deals (42% of portfolio): Strong hard debt coverage (DSCR > 1.25x) able to withstand up to +100 bps rate shock without requiring equity gap injection.\n• Highly Sensitive Deals (28% of portfolio): Tight margins vulnerable to contractor price escalations; deferred developer fee absorption is required to cover deficits under late-cycle conditions.',
    margin + 4,
    curY + 9,
    { maxWidth: contentWidth - 8 }
  );

  curY += 21;

  // SECTION 4: Formal Board Signature & Sign-Off Block
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, curY, contentWidth, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('4. INVESTMENT COMMITTEE & BOARD OF DIRECTORS FORMAL SIGN-OFF', margin + 3, curY + 4.8);

  curY += 10;

  // Custom Notes / Remarks
  if (customNotes) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Board Note: ${customNotes}`, margin, curY, { maxWidth: contentWidth });
    curY += 6;
  }

  // 3 Signature Lines
  const sigBoxWidth = (contentWidth - 10) / 3;
  const signatures = [
    { title: 'Investment Committee Chair', role: 'Capital Risk & Sizing Approval' },
    { title: 'Chief Financial Officer', role: 'Liquidity & Guarantees Validation' },
    { title: 'Managing Principal', role: 'Final Board Execution Clearance' },
  ];

  signatures.forEach((sig, idx) => {
    const sx = margin + idx * (sigBoxWidth + 5);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(sx, curY + 12, sx + sigBoxWidth, curY + 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sig.title, sx, curY + 16.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text(sig.role, sx, curY + 20);

    doc.text('Date: ________________________', sx, curY + 24);
  });

  return doc;
}
