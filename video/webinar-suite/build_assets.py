"""
Build Stage 1 for the DealCycle Evergreen Executive Briefing Suite:
  1. Generate polished 1-page printable PDF Lead Magnet:
     public/DealCycle_Tech_Stack_Audit_Checklist.pdf
  2. Capture real 1920x1080 HD live UI screenshots from https://dealcycle.co
     (unlocking private workspace gate with DEALCYCLE-849 — real screens, zero mockups)
  3. Render crisp 1920x1080 architectural executive slide title/diagram/ROI/Q&A cards
     plus framed lower-third callout overlays onto every captured UI screen.
"""
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(r"c:\Users\SEEDN\Downloads\kgdg-development-intelligence-platform")
OUT_DIR = ROOT / "video" / "webinar-suite"
UI_DIR = OUT_DIR / "ui"
SLIDE_DIR = OUT_DIR / "slides"
FRAMED_DIR = OUT_DIR / "framed"
PDF_OUT = ROOT / "public" / "DealCycle_Tech_Stack_Audit_Checklist.pdf"

for d in (OUT_DIR, UI_DIR, SLIDE_DIR, FRAMED_DIR, PDF_OUT.parent):
    d.mkdir(parents=True, exist_ok=True)

CHECKLIST_HTML = """<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: letter; margin: 0.42in 0.48in; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; font-size: 9.2pt; line-height: 1.36; }
  .top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
  .brand { font-size: 16pt; font-weight: 900; letter-spacing: -0.03em; color: #0f172a; }
  .brand span { color: #059669; }
  .tag { font-size: 7.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #059669; margin-bottom: 2px; }
  .meta { text-align: right; font-size: 7.8pt; color: #475569; }
  h1 { font-size: 15.5pt; font-weight: 800; line-height: 1.18; letter-spacing: -0.02em; margin-bottom: 4px; }
  .intro { font-size: 8.8pt; color: #334155; margin-bottom: 12px; }
  .section { margin-bottom: 11px; }
  .sh { background: #0f172a; color: #ffffff; padding: 5px 10px; font-size: 8.2pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; display: flex; justify-content: space-between; border-radius: 4px; margin-bottom: 5px; }
  .sh span { color: #34d399; }
  .item { display: flex; align-items: flex-start; gap: 8px; padding: 4.5px 6px; border-bottom: 1px solid #e2e8f0; }
  .item:last-child { border-bottom: none; }
  .box { width: 12px; height: 12px; border: 1.6px solid #0f172a; border-radius: 2px; flex-shrink: 0; margin-top: 2px; }
  .item strong { color: #0f172a; }
  .risk { color: #be123c; font-size: 7.8pt; font-weight: 600; }
  .scoregrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
  .scard { border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 7px 9px; background: #f8fafc; }
  .scard .num { font-size: 10pt; font-weight: 800; color: #0f172a; }
  .scard.hi { border-color: #be123c; background: #fff1f2; }
  .scard.hi .num { color: #be123c; }
  .scard.ok { border-color: #059669; background: #ecfdf5; }
  .scard.ok .num { color: #059669; }
  .scard p { font-size: 7.5pt; color: #334155; margin-top: 2px; }
  .cta { margin-top: 11px; background: #0f172a; color: #f8fafc; padding: 9px 14px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; border-left: 5px solid #10b981; }
  .cta strong { font-size: 9pt; color: #34d399; }
  .cta div { font-size: 7.8pt; color: #cbd5e1; }
  .cta .url { font-family: Consolas, monospace; font-size: 9pt; font-weight: 700; color: #ffffff; text-align: right; }
</style>
</head>
<body>
  <div class="top">
    <div>
      <div class="tag">Executive Pre-Briefing Worksheet · Free Audit</div>
      <div class="brand">DealCycle<span>.co</span></div>
    </div>
    <div class="meta">
      <div><strong>The Connected Development Pipeline</strong></div>
      <div>dealcycle.co/?webinar=live · development@dealcycle.co</div>
    </div>
  </div>

  <h1>Development Tech Stack Audit Checklist (15 Blind Spots)</h1>
  <p class="intro">Score your organization honestly before joining the Executive Briefing. Check every box where your team currently relies on manual spreadsheets, disconnected tools, or Outlook/Gmail threads. Each unchecked safeguard exposes an average LIHTC or multifamily build to <strong>$150k–$400k</strong> in avoidable friction, carry interest, or rework.</p>

  <div class="section">
    <div class="sh">1. Pre-Development, Underwriting &amp; Persistent Deal Context <span>5 Checks</span></div>
    <div class="item"><div class="box"></div><div><strong>Single Source From Lead to Closing:</strong> Do parcel APNs, zoning, seller contacts, and HUD QCT/DDA flags flow straight into underwriting without re-typing? <span class="risk">(Risk: Lost site context at IC)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>15-Minute 4%/9% &amp; Twin Screening:</strong> Can an analyst run a 4%, 9%, or 9%+4% Twin split plus the Post-2025 25% Bond Test in under 15 minutes? <span class="risk">(Risk: Months burned on dead sites)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Excel (.xlsx) Version Diffing:</strong> When a pro forma gap jumps by $1.8M between v3 and v4, can you diff every changed line item in one click with a timestamp? <span class="risk">(Risk: Silent formula errors)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Dual-Panel Multi-State QAP Verification:</strong> When entering a new state, can you inspect the QAP PDF side-by-side against extracted credit/cost/bond caps? <span class="risk">(Risk: Disqualified application)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Automated Funding Conflict Checks:</strong> Does your system flag Davis-Bacon, IRC §50(c) basis reductions, and bond caps when layering HOME/CDBG/HTC/PBVs? <span class="risk">(Risk: Surprise 12–18% hard-cost hit)</span></div></div>
  </div>

  <div class="section">
    <div class="sh">2. Living Capital Stacks, ACR Budgets &amp; Lender Draws <span>5 Checks</span></div>
    <div class="item"><div class="box"></div><div><strong>Pro Forma Linked to Active ACR:</strong> Are your closed underwriting assumptions directly connected to live Anticipated Cost Reports (ACR) and change orders? <span class="risk">(Risk: Late variance discovery)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Automated Duplicate-Invoice Blocking:</strong> Does your database hard-block a vendor from submitting the same invoice number twice across draw cycles? <span class="risk">(Risk: Overpayment &amp; audit flags)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Hard Lien Waiver Disbursement Gates:</strong> Are Conditional and Prior-Draw Unconditional Lien Waivers enforced before a draw package clears for lender review? <span class="risk">(Risk: 14–30 day draw holds)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Zero Double-Entry Accounting Export:</strong> Do approved vendor invoices and cost codes export straight into QuickBooks Online or Yardi in one CSV batch? <span class="risk">(Risk: 15+ hrs/mo manual re-keying)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Dedicated Lender / Syndicator / CPA Room:</strong> Do capital partners inspect draw packages, loan-in-balance tests &amp; waterfalls without email zip files? <span class="risk">(Risk: Slow equity installments)</span></div></div>
  </div>

  <div class="section">
    <div class="sh">3. Partner Accountability, Permitting &amp; Institutional Memory <span>5 Checks</span></div>
    <div class="item"><div class="box"></div><div><strong>Upfront NDA &amp; CAD/Revit IP Protection:</strong> Does every architect and civil engineer sign an MOU granting native CAD/Revit file ownership upon payment? <span class="risk">(Risk: Design-file hostage stalls)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Zero-Login Direct E-Signature Workflow:</strong> Can partners execute NDAs, SLAs, and waivers via a browser link (SHA-256 sealed) without DocuSign fees or re-uploads? <span class="risk">(Risk: 2-week signature drag)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Contract-Gated SOW Task Board:</strong> Are scope-of-work tasks flagged blocked whenever a partner's contract or COI is missing, auto-unblocking upon execution? <span class="risk">(Risk: Uninsured/uncovered work)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Permit Correction Log + 10-Day Cure Clock:</strong> Can your PM issue a formal SHA-256 10-Day Notice to Cure straight from overdue city plan-check items? <span class="risk">(Risk: $100k–$300k/mo carry slip)</span></div></div>
    <div class="item"><div class="box"></div><div><strong>Captured External Email Trail + Unlimited Seats:</strong> Are Outlook/Gmail threads archived directly in the deal room, with all 20–30 stakeholders invited at $0/seat? <span class="risk">(Risk: Institutional amnesia)</span></div></div>
  </div>

  <div class="scoregrid">
    <div class="scard ok"><div class="num">0 – 3 Gaps Checked</div><p><strong>Institutional Grade.</strong> Focus on AI speed, multi-state QAP reuse &amp; historical cost benchmarking.</p></div>
    <div class="scard"><div class="num">4 – 8 Gaps Checked</div><p><strong>Frankenstein Stack Creep.</strong> You're losing 15–30 hrs/mo and risking silent Excel or draw friction.</p></div>
    <div class="scard hi"><div class="num">9 – 15 Gaps Checked</div><p><strong>High Carry-Cost Exposure.</strong> One stalled permit or missed cap pays for a unified OS 10× over.</p></div>
  </div>

  <div class="cta">
    <div>
      <strong>Want a Free Active Deal Migration Sandbox?</strong><br />
      Send us one real Excel pro forma or U.S. site address — we'll load it into a private sandbox and walk your team through it live in 20 minutes (no disruption to QuickBooks or Yardi).
    </div>
    <div class="url">dealcycle.co/?webinar=live<br />Multi-Tenant &amp; Private Single-Tenant</div>
  </div>
</body>
</html>
"""

SLIDE_CSS = """
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; font-family: 'Segoe UI', system-ui, sans-serif; }
  .dark {
    width: 1920px; height: 1080px; position: relative;
    background-color: #090f1d;
    background-image: linear-gradient(to right, rgba(30,41,59,0.55) 1px, transparent 1px),
                      linear-gradient(to bottom, rgba(30,41,59,0.55) 1px, transparent 1px);
    background-size: 64px 64px;
    color: #f8fafc;
    padding: 96px 136px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .light {
    width: 1920px; height: 1080px; position: relative;
    background-color: #f8fafc;
    background-image: linear-gradient(to right, #e2e8f0 1px, transparent 1px),
                      linear-gradient(to bottom, #e2e8f0 1px, transparent 1px);
    background-size: 64px 64px;
    color: #0f172a;
    padding: 96px 136px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .bar-top { display: flex; justify-content: space-between; align-items: center; font-size: 26px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
  .pill-em { background: rgba(16,185,129,0.16); color: #34d399; border: 2px solid rgba(16,185,129,0.45); padding: 10px 22px; border-radius: 999px; }
  .pill-em-l { background: #ecfdf5; color: #059669; border: 2px solid #059669; padding: 10px 22px; border-radius: 999px; }
  .pill-rs { background: rgba(244,63,94,0.16); color: #fb7185; border: 2px solid rgba(244,63,94,0.45); padding: 10px 22px; border-radius: 999px; }
  .mono { font-family: Consolas, 'Cascadia Mono', monospace; }
  .mid { display: flex; flex-direction: column; gap: 34px; }
  .h1 { font-size: 86px; font-weight: 900; line-height: 1.04; letter-spacing: -0.035em; max-width: 1620px; }
  .h1-xl { font-size: 112px; font-weight: 900; line-height: 1.0; letter-spacing: -0.04em; }
  .sub { font-size: 36px; font-weight: 500; line-height: 1.38; color: #cbd5e1; max-width: 1460px; }
  .light .sub { color: #334155; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; margin-top: 8px; }
  .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 36px; margin-top: 8px; }
  .card { background: #0f172a; border: 2px solid #1e293b; border-radius: 22px; padding: 36px; display: flex; flex-direction: column; gap: 14px; }
  .light .card { background: #ffffff; border: 2px solid #cbd5e1; color: #0f172a; box-shadow: 0 18px 40px rgba(15,23,42,0.08); }
  .card-em { border-color: #10b981; border-width: 3px; }
  .card-rs { border-color: #f43f5e; border-width: 3px; }
  .ctitle { font-size: 34px; font-weight: 800; line-height: 1.2; }
  .cdesc { font-size: 27px; font-weight: 500; line-height: 1.4; color: #94a3b8; }
  .light .cdesc { color: #475569; }
  .cnum { font-family: Consolas, monospace; font-size: 62px; font-weight: 800; color: #34d399; }
  .light .cnum { color: #059669; }
  .cnum-rs { font-family: Consolas, monospace; font-size: 62px; font-weight: 800; color: #fb7185; }
  .foot { display: flex; justify-content: space-between; align-items: center; border-top: 2px solid #1e293b; padding-top: 22px; font-size: 26px; color: #64748b; font-weight: 600; }
  .light .foot { border-top-color: #cbd5e1; color: #475569; }
  .accent-strip { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: #10b981; }
  .accent-strip-rs { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; background: #f43f5e; }
  table.roi { width: 100%; border-collapse: collapse; background: #0f172a; border: 2px solid #1e293b; border-radius: 20px; overflow: hidden; font-size: 29px; }
  table.roi th { text-align: left; padding: 22px 30px; background: #020617; color: #94a3b8; font-size: 24px; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 2px solid #1e293b; }
  table.roi td { padding: 24px 30px; border-bottom: 1px solid #1e293b; color: #e2e8f0; }
  table.roi tr:last-child td { border-bottom: none; background: rgba(16,185,129,0.12); color: #ffffff; font-weight: 800; }
"""

SLIDES = {
    "slide_01_title": """
    <div class="dark">
      <div class="bar-top">
        <span class="pill-em mono">Executive Briefing &amp; Live Workflow Demo</span>
        <span class="mono" style="color:#94a3b8">DEALCYCLE.CO · POSTGRESQL 18</span>
      </div>
      <div class="mid">
        <div class="h1">The Connected Development Pipeline</div>
        <div class="sub">How Top Developers Eliminate <strong style="color:#ffffff">Spreadsheet Blind Spots</strong> from Land Feasibility to Stabilization — <span style="color:#34d399;font-weight:700">without disrupting QuickBooks, Yardi, or field tools.</span></div>
        <div class="grid3">
          <div class="card"><div class="cnum">01</div><div class="ctitle">Persistent Deal Context</div><div class="cdesc">Site address, Census ACS, HUD QCT/DDA &amp; QAP rules flow straight into underwriting.</div></div>
          <div class="card"><div class="cnum">02</div><div class="ctitle">Living Capital Stacks</div><div class="cdesc">4%/9% LIHTC &amp; Twin models connected to ACR budgets, waivers &amp; lender draws.</div></div>
          <div class="card"><div class="cnum">03</div><div class="ctitle">Partner Accountability</div><div class="cdesc">Direct ?sign= NDAs/SLAs, 10-day permit cure clocks &amp; email thread capture.</div></div>
        </div>
      </div>
      <div class="foot"><span>For Managing Partners · VPs of Development · Directors of Acquisitions</span><span class="mono" style="color:#34d399">3 Live Platform Walkthroughs Included</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_02_frankenstein": """
    <div class="dark">
      <div class="bar-top">
        <span class="pill-rs mono">Chapter 01 · The Industry Problem</span>
        <span class="mono" style="color:#94a3b8">HIDDEN COST AUDIT</span>
      </div>
      <div class="mid">
        <div class="h1">The “Frankenstein Tech Stack” Bleeds <span style="color:#fb7185">$150k–$400k</span> Per Stalled Deal</div>
        <div class="grid2">
          <div class="card card-rs">
            <div class="cnum-rs">$40k–$120k/yr</div>
            <div class="ctitle">5 Disconnected Point Tools</div>
            <div class="cdesc">Dealpath for sourcing ($15k–$50k) · Fragile 30-tab Excel models · DocuSign + Outlook PDFs · Procore (GC-first, $10k–$80k) · Rabbet / Northspyre for draws ($10k–$40k).</div>
          </div>
          <div class="card card-rs">
            <div class="cnum-rs">$100k–$300k/mo</div>
            <div class="ctitle">Carry Interest on Unchecked Delays</div>
            <div class="cdesc">Context breaks at every handoff across 20–30 parties. One architect or civil engineer stalling plan-check without an SLA or CAD-IP clause freezes groundbreaking for months.</div>
          </div>
        </div>
      </div>
      <div class="foot"><span>Per-seat fees punish collaboration — pushing teams straight back into Outlook attachments.</span><span class="mono" style="color:#fb7185">BROKEN HANDOFFS</span></div>
      <div class="accent-strip-rs"></div>
    </div>
    """,
    "slide_03_pillars": """
    <div class="light">
      <div class="bar-top">
        <span class="pill-em-l mono">Chapter 02 · The DealCycle Framework</span>
        <span class="mono" style="color:#475569">THREE OPERATIONAL SHIFTS</span>
      </div>
      <div class="mid">
        <div class="h1">One Developer-First Operating System Across All 50 States</div>
        <div class="grid3">
          <div class="card card-em">
            <div class="cnum">PILLAR 1</div>
            <div class="ctitle">Persistent Deal Context</div>
            <div class="cdesc">12 gated pre-dev stages. Parcel data, US Census ACS demographics, HUD QCT/DDA boosts, and uploaded state QAP PDFs live with the deal forever — never trapped on one analyst's laptop.</div>
          </div>
          <div class="card card-em">
            <div class="cnum">PILLAR 2</div>
            <div class="ctitle">Living Capital Stacks</div>
            <div class="cdesc">Import/export Excel .xlsx workbooks, compare versions, graduate closed deals in 1 click into ACR budgets, block duplicate invoices, and gate draws behind Lien Waivers.</div>
          </div>
          <div class="card card-em">
            <div class="cnum">PILLAR 3</div>
            <div class="ctitle">Institutional Accountability</div>
            <div class="cdesc">Every NDA, CAD/Revit IP MOU, ?sign= SHA-256 signature, permit correction, 10-day Notice to Cure, and Outlook/Gmail thread is logged inside the immutable PostgreSQL record.</div>
          </div>
        </div>
      </div>
      <div class="foot"><span>Unlimited Users · Zero Per-Seat Penalties · Clean CSV Export to QuickBooks &amp; Yardi</span><span class="mono" style="color:#059669">BUILT-IN ZERO-DATA-RETENTION AI</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_04_demo1_card": """
    <div class="light">
      <div class="bar-top">
        <span class="pill-em-l mono">Live Workflow Demo 1 of 3</span>
        <span class="mono" style="color:#475569">RAW SITE → FEASIBILITY &amp; QAP</span>
      </div>
      <div class="mid">
        <div class="h1-xl">Site Screening to <span style="color:#059669">LIHTC Pencil Test</span></div>
        <div class="sub">Real DealCycle UI walkthrough: Guided Funnel → 12-Stage Pipeline → Deterministic 4%/9% &amp; 9%+4% Twin Underwriting → 15–30 Yr Cash Flow + HTC → Excel .xlsx Round-Trip → Live US Census ACS &amp; Dual-Panel State QAP PDF Reviewer.</div>
      </div>
      <div class="foot"><span>Actual live screenshots captured directly from dealcycle.co</span><span class="mono" style="color:#059669">NO MOCKUPS · LIVE POSTGRESQL 18</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_05_demo2_card": """
    <div class="light">
      <div class="bar-top">
        <span class="pill-em-l mono">Live Workflow Demo 2 of 3</span>
        <span class="mono" style="color:#475569">CAPITAL STACKS, ACR &amp; DRAWS</span>
      </div>
      <div class="mid">
        <div class="h1-xl">Living Budgets &amp; <span style="color:#059669">Lender Draw Gates</span></div>
        <div class="sub">Real DealCycle UI walkthrough: Sources &amp; Uses Capital Stack → Anticipated Cost Report (ACR) &amp; Change Orders → Duplicate-Invoice Blocker + QuickBooks/Yardi CSV Export → Dedicated Lender, Syndicator &amp; CPA Review Desk.</div>
      </div>
      <div class="foot"><span>Protects QuickBooks &amp; Yardi workflows — eliminates manual re-keying</span><span class="mono" style="color:#059669">HARD 422 LIEN WAIVER GATES</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_06_demo3_card": """
    <div class="light">
      <div class="bar-top">
        <span class="pill-em-l mono">Live Workflow Demo 3 of 3</span>
        <span class="mono" style="color:#475569">ACCOUNTABILITY, PERMITS &amp; PORTFOLIO</span>
      </div>
      <div class="mid">
        <div class="h1-xl">Partner SLAs, <span style="color:#059669">10-Day Cure</span> &amp; Portfolio Control</div>
        <div class="sub">Real DealCycle UI walkthrough: 5 Built-In Legal Agreements &amp; Direct ?sign= E-Sign → Municipal Permit Tracker &amp; 1-Click 10-Day Notice to Cure → SOW Contract Gating → Outlook/Gmail .eml &amp; BCC Capture → Renderings Studio &amp; Executive Portfolio.</div>
      </div>
      <div class="foot"><span>Eliminates DocuSign fees and the download → sign → re-upload loop</span><span class="mono" style="color:#059669">ESIGN / UETA · SHA-256 SEALED</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_07_roi": """
    <div class="dark">
      <div class="bar-top">
        <span class="pill-em mono">Chapter 06 · Illustrative Case Study &amp; ROI</span>
        <span class="mono" style="color:#94a3b8">204-UNIT 4% LIHTC / BOND BUILD</span>
      </div>
      <div class="mid">
        <div class="h1">One Caught Delay or Variance Pays for DealCycle <span style="color:#34d399">10× Over</span></div>
        <table class="roi">
          <thead>
            <tr><th>Development Bottleneck</th><th>Legacy Frankenstein Stack</th><th>With DealCycle OS</th><th>Estimated Impact</th></tr>
          </thead>
          <tbody>
            <tr><td>Prelim LIHTC + Census + QAP Screen</td><td>2–3 weeks manual spreadsheets</td><td style="color:#34d399">~15 min deterministic + PDF diff</td><td class="mono" style="color:#34d399">40+ hrs / site saved</td></tr>
            <tr><td>Monthly Draw Package &amp; Lien Waivers</td><td>18–25 hrs chasing PDFs &amp; bills</td><td style="color:#34d399">Dup-bill guard + QBO/Yardi CSV</td><td class="mono" style="color:#34d399">~15 hrs / mo / build</td></tr>
            <tr><td>Architect / Civil Permit Resubmittal</td><td>No SLA · Months of drift</td><td style="color:#34d399">CAD-IP MOU + 10-Day Cure Clock</td><td class="mono" style="color:#34d399">$100k–$300k/mo carry protected</td></tr>
            <tr><td>Software Stack (3 Active Builds, 25 Users)</td><td>$40,000 – $120,000 / year</td><td style="color:#34d399">Unlimited users · Soft-cost eligible</td><td class="mono" style="color:#34d399">60%–80% lower annual cost</td></tr>
          </tbody>
        </table>
      </div>
      <div class="foot"><span>*Illustrative benchmarks based on typical 120–204 unit multifamily / LIHTC carrying costs and published competitor pricing.</span><span class="mono" style="color:#34d399">PROTECT IRR &amp; DEV FEE</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_08_offer": """
    <div class="dark">
      <div class="bar-top">
        <span class="pill-em mono">Chapter 07 · Two Ways to Deploy</span>
        <span class="mono" style="color:#94a3b8">UNLIMITED USERS · ZERO PER-SEAT FEES</span>
      </div>
      <div class="mid">
        <div class="h1">Start With a Free <span style="color:#34d399">Custom Portfolio Sandbox</span></div>
        <div class="grid2">
          <div class="card card-em">
            <div class="mono" style="font-size:22px;color:#34d399;font-weight:700">OPTION 1 · MULTI-TENANT SAAS (DEALCYCLE.CO)</div>
            <div class="cnum">$990 / mo</div>
            <div class="ctitle">Founding Partner Year-1 Intro (40% Off Growth · 5 Slots)</div>
            <div class="cdesc">Up to 5 active builds, renews at standard Yr 2. List (full platform, unlimited users, soft-cost eligible): <strong>$950/mo</strong> (1–2 builds) · <strong>$1,650/mo</strong> (3–5) · <strong>$2,750/mo</strong> (6–10) · <strong>30% off</strong> for verified 501(c)(3) nonprofits.</div>
          </div>
          <div class="card">
            <div class="mono" style="font-size:22px;color:#38bdf8;font-weight:700">OPTION 2 · MANAGED PRIVATE SINGLE-TENANT</div>
            <div class="cnum" style="color:#38bdf8">$2.5k–$3k/mo</div>
            <div class="ctitle">Dedicated Branded OS (+ $35k Setup · $25k Anchor)</div>
            <div class="cdesc">Your brand, your domain (os.yourfirm.com), isolated PostgreSQL 18 DB across all 50 states, up to 10 active builds, internal-use only (no resale / source-code buyout scoped separately).</div>
          </div>
        </div>
      </div>
      <div class="foot"><span>Zero-Risk Step: Send 1 active Excel pro forma or address — we import &amp; walk through it free in 20 min.</span><span class="mono" style="color:#34d399">DEVELOPMENT@DEALCYCLE.CO</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_09_qa": """
    <div class="light">
      <div class="bar-top">
        <span class="pill-em-l mono">Executive Q&amp;A · Top 4 Questions</span>
        <span class="mono" style="color:#475569">STRAIGHT ANSWERS</span>
      </div>
      <div class="mid">
        <div class="h1">What Every Managing Partner &amp; CFO Asks</div>
        <div class="grid2">
          <div class="card"><div class="ctitle">1. “Do we have to abandon our Excel models?”</div><div class="cdesc">No. Native Excel (.xlsx) round-trip imports your existing assumptions, exports a 3-sheet workbook, and diffs saved versions side-by-side.</div></div>
          <div class="card"><div class="ctitle">2. “Does this replace QuickBooks or Yardi?”</div><div class="cdesc">No. Keep your accounting ledger. DealCycle approves invoices, blocks duplicates, verifies waivers, and exports clean CSV import batches.</div></div>
          <div class="card"><div class="ctitle">3. “Will non-technical partners actually use it?”</div><div class="cdesc">Yes. External partners sign NDAs/SLAs via zero-login ?sign= links and BCC emails straight from Outlook. Inside, every tab has an Audio Guide &amp; Help Center.</div></div>
          <div class="card"><div class="ctitle">4. “Is our data private &amp; safe from AI training?”</div><div class="cdesc">Strict PostgreSQL 18 tenant isolation + Zero-Data-Retention AI (data_collection: deny) — or choose Private Single-Tenant for a dedicated database.</div></div>
        </div>
      </div>
      <div class="foot"><span>Have a question about your state QAP or pipeline? Drop it in the Q&amp;A box beside this player.</span><span class="mono" style="color:#059669">LIVE RESPONSES VIA EMAIL</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
    "slide_10_cta": """
    <div class="dark">
      <div class="bar-top">
        <span class="pill-em mono">Your Next Step</span>
        <span class="mono" style="color:#94a3b8">20-MINUTE LIVE DEAL MIGRATION</span>
      </div>
      <div class="mid" style="align-items:center;text-align:center;">
        <div class="h1-xl">DEALCYCLE<span style="color:#10b981">.CO</span></div>
        <div class="sub" style="text-align:center;">Bring <strong style="color:#ffffff">one active property address or Excel pro forma</strong>. We’ll load it into a private sandbox and walk your team through it live — Multi-Tenant or Private Single-Tenant.</div>
        <div style="margin-top:18px;padding:28px 56px;background:#10b981;color:#020617;border-radius:16px;font-size:36px;font-weight:900;">
          Click “Book Free Deal Migration Sandbox” Beside This Video
        </div>
        <div class="mono" style="font-size:28px;color:#34d399;margin-top:8px;">dealcycle.co/?webinar=live &nbsp;·&nbsp; development@dealcycle.co</div>
      </div>
      <div class="foot"><span>Download the 1-Page Development Tech Stack Audit Checklist PDF below this player</span><span class="mono" style="color:#34d399">THANK YOU FOR WATCHING</span></div>
      <div class="accent-strip"></div>
    </div>
    """,
}


def frame_ui_screenshot(page, raw_img: Path, out_img: Path, chapter_tag: str, callout_title: str, callout_sub: str):
    """Wraps a real 1920x1080 live UI screenshot in a crisp executive lower-third annotation bar."""
    import base64
    b64 = base64.b64encode(raw_img.read_bytes()).decode("ascii")
    html = f"""<!doctype html><html><body style="margin:0;width:1920px;height:1080px;overflow:hidden;position:relative;background:#020617;font-family:'Segoe UI',system-ui,sans-serif;">
      <img src="data:image/png;base64,{b64}" style="width:1920px;height:1080px;object-fit:cover;object-position:top center;display:block;" />
      <div style="position:absolute;left:0;right:0;bottom:0;height:152px;background:linear-gradient(to top, rgba(2,6,23,0.97) 68%, rgba(2,6,23,0));display:flex;align-items:flex-end;padding:0 52px 24px 52px;">
        <div style="display:flex;align-items:center;justify-content:space-between;width:100%;border-left:6px solid #10b981;padding-left:24px;">
          <div>
            <div style="font-family:Consolas,monospace;font-size:19px;font-weight:700;color:#34d399;letter-spacing:0.08em;text-transform:uppercase;">{chapter_tag}</div>
            <div style="font-size:32px;font-weight:800;color:#ffffff;line-height:1.18;margin-top:2px;">{callout_title}</div>
            <div style="font-size:21px;color:#cbd5e1;margin-top:2px;">{callout_sub}</div>
          </div>
          <div style="font-family:Consolas,monospace;font-size:20px;font-weight:700;color:#94a3b8;background:rgba(15,23,42,0.9);border:1px solid #334155;padding:10px 18px;border-radius:10px;white-space:nowrap;">LIVE UI · dealcycle.co</div>
        </div>
      </div>
    </body></html>"""
    page.set_content(html, wait_until="load")
    page.screenshot(path=str(out_img))


def click_nav(page, label_text: str, wait_s: float = 1.4):
    loc = page.locator("aside button", has_text=label_text).first
    loc.click(timeout=10000)
    time.sleep(wait_s)
    page.evaluate("window.scrollTo(0, 0)")
    time.sleep(0.3)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # 1. Generate 1-page printable Lead Magnet PDF
        pdf_page = browser.new_page()
        pdf_page.set_content(CHECKLIST_HTML, wait_until="load")
        pdf_page.pdf(path=str(PDF_OUT), format="Letter", print_background=True, margin={"top": "0.38in", "bottom": "0.35in", "left": "0.45in", "right": "0.45in"})
        pdf_page.close()
        print(f"[OK] Generated PDF: {PDF_OUT} ({PDF_OUT.stat().st_size:,} bytes)")

        # 2. Render all 10 executive slide plates (1920x1080)
        sp = browser.new_page(viewport={"width": 1920, "height": 1080})
        for name, body in SLIDES.items():
            html = f"<!doctype html><html><head><meta charset='utf-8'><style>{SLIDE_CSS}</style></head><body>{body}</body></html>"
            sp.set_content(html, wait_until="load")
            out = SLIDE_DIR / f"{name}.png"
            sp.screenshot(path=str(out))
            print(f"[OK] Slide: {out.name}")

        # 3. Capture real live 1080p UI screens from https://dealcycle.co
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = ctx.new_page()
        page.goto("https://dealcycle.co/", wait_until="networkidle", timeout=45000)
        time.sleep(1.5)
        page.screenshot(path=str(UI_DIR / "01_landing.png"))
        print("[OK] UI: 01_landing.png")

        # Compare page
        page.locator("header button", has_text="Why DealCycle").first.click()
        time.sleep(1.0)
        page.evaluate("window.scrollTo(0, 120)")
        time.sleep(0.4)
        page.screenshot(path=str(UI_DIR / "02_compare.png"))
        print("[OK] UI: 02_compare.png")

        # Enter platform & unlock private workspace passcode (DEALCYCLE-849)
        page.locator("header button", has_text="Launch DealCycle").first.click()
        time.sleep(1.2)
        pw_input = page.locator("input[type='password']").first
        if pw_input.count() > 0 and pw_input.is_visible():
            pw_input.fill("DEALCYCLE-849")
            page.locator("button[type='submit']").first.click()
            time.sleep(2.5)
        print("[OK] Unlocked DealCycle live workspace")

        # Guided Funnel (Developer)
        page.screenshot(path=str(UI_DIR / "03_funnel_dev.png"))
        print("[OK] UI: 03_funnel_dev.png")

        # Guided Funnel (Lender toggle if visible)
        lender_btn = page.locator("button", has_text="Lender").first
        try:
            lender_btn.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "04_funnel_lender.png"))
            print("[OK] UI: 04_funnel_lender.png")
        except Exception as e:
            print("[WARN] 04_funnel_lender:", e)

        # Deal Pipeline
        click_nav(page, "Deal Pipeline", 1.8)
        page.screenshot(path=str(UI_DIR / "05_pipeline.png"))
        print("[OK] UI: 05_pipeline.png")

        # Feasibility Studio (Top Pencil Test)
        click_nav(page, "Feasibility Studio", 2.0)
        page.screenshot(path=str(UI_DIR / "06_feasibility_top.png"))
        print("[OK] UI: 06_feasibility_top.png")

        # Feasibility Studio (HUD/FEMA Map scroll)
        page.evaluate("window.scrollTo(0, 820)")
        time.sleep(0.6)
        page.screenshot(path=str(UI_DIR / "07_feasibility_map.png"))
        print("[OK] UI: 07_feasibility_map.png")

        # Feasibility Studio (Executive Package Sensitivity)
        page.evaluate("window.scrollTo(0, 1480)")
        time.sleep(0.6)
        page.screenshot(path=str(UI_DIR / "08_feasibility_sensitivity.png"))
        print("[OK] UI: 08_feasibility_sensitivity.png")

        # 9% + 4% Twin tab
        try:
            page.locator("button", has_text="9% + 4% Twin").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "09_feasibility_twin.png"))
            print("[OK] UI: 09_feasibility_twin.png")
        except Exception as e:
            print("[WARN] 09_feasibility_twin:", e)

        # 15-30 Yr Cash Flow & HTC tab
        try:
            page.locator("button", has_text="Cash Flow").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "10_feasibility_cashflow.png"))
            print("[OK] UI: 10_feasibility_cashflow.png")
        except Exception as e:
            print("[WARN] 10_feasibility_cashflow:", e)

        # Market & QAP Intel
        click_nav(page, "Market & QAP Intel", 1.8)
        page.screenshot(path=str(UI_DIR / "11_market_census.png"))
        print("[OK] UI: 11_market_census.png")
        try:
            page.locator("button", has_text="State QAP").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "12_market_qap.png"))
            print("[OK] UI: 12_market_qap.png")
        except Exception as e:
            print("[WARN] 12_market_qap:", e)
        try:
            page.locator("button", has_text="Conflict").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "13_market_conflicts.png"))
            print("[OK] UI: 13_market_conflicts.png")
        except Exception as e:
            print("[WARN] 13_market_conflicts:", e)

        # Capital & Draws
        click_nav(page, "Capital & Draws", 1.8)
        page.screenshot(path=str(UI_DIR / "14_capital_draws.png"))
        print("[OK] UI: 14_capital_draws.png")

        # Lender & Syndicator Desk
        click_nav(page, "Lender & Syndicator Desk", 1.8)
        page.screenshot(path=str(UI_DIR / "15_lender_desk.png"))
        print("[OK] UI: 15_lender_desk.png")

        # Automations & Invoices
        click_nav(page, "Automations & Invoices", 1.8)
        try:
            page.locator("button", has_text="Vendor Invoices").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "16_invoices.png"))
            print("[OK] UI: 16_invoices.png")
        except Exception as e:
            print("[WARN] 16_invoices:", e)
        try:
            page.locator("button", has_text="Templates").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "17_templates_esign.png"))
            print("[OK] UI: 17_templates_esign.png")
        except Exception as e:
            print("[WARN] 17_templates_esign:", e)
        try:
            page.locator("button", has_text="Native E-Signatures").first.click(timeout=4000)
            time.sleep(0.8)
            page.screenshot(path=str(UI_DIR / "18_esign_envelopes.png"))
            print("[OK] UI: 18_esign_envelopes.png")
        except Exception as e:
            print("[WARN] 18_esign_envelopes:", e)

        # Permit Tracker + open 10-Day Notice to Cure inline card
        click_nav(page, "Permits", 1.8)
        page.evaluate("window.scrollTo(0, 260)")
        time.sleep(0.5)
        try:
            page.locator("button", has_text="10-Day Notice").first.click(timeout=4000)
            time.sleep(0.6)
        except Exception:
            pass
        page.screenshot(path=str(UI_DIR / "19_permits_cure.png"))
        print("[OK] UI: 19_permits_cure.png")

        # SOW Tasks
        click_nav(page, "SOW Tasks", 1.6)
        page.screenshot(path=str(UI_DIR / "20_sow_contracts.png"))
        print("[OK] UI: 20_sow_contracts.png")

        # Messages + open Import Email inline drawer
        click_nav(page, "Messages", 1.6)
        try:
            page.locator("button", has_text="Import Email").first.click(timeout=4000)
            time.sleep(0.5)
        except Exception:
            pass
        page.screenshot(path=str(UI_DIR / "21_messages_email.png"))
        print("[OK] UI: 21_messages_email.png")

        # Renderings & Site Plans Studio
        click_nav(page, "Renderings & Site Plans", 1.6)
        page.screenshot(path=str(UI_DIR / "22_renderings.png"))
        print("[OK] UI: 22_renderings.png")

        # Executive Portfolio
        click_nav(page, "Portfolio", 1.6)
        page.screenshot(path=str(UI_DIR / "23_portfolio.png"))
        print("[OK] UI: 23_portfolio.png")

        # Self-Service Help Center
        click_nav(page, "Help & Guide", 1.6)
        page.screenshot(path=str(UI_DIR / "24_help_guide.png"))
        print("[OK] UI: 24_help_guide.png")

        # 4. Generate framed lower-third annotated versions of every UI capture
        ANNOTATIONS = {
            "01_landing.png": ("DEALCYCLE.CO · OVERVIEW", "One Operating System From Raw Land to Stabilized Building", "Multi-tenant SaaS or dedicated Private Single-Tenant Edition across all 50 states."),
            "02_compare.png": ("MARKET COMPARISON · 15/15 COVERAGE", "Replaces Dealpath, Excel, DocuSign, Procore & Rabbet", "Unlimited users per active build — billable directly to project soft-cost budgets."),
            "03_funnel_dev.png": ("GUIDED LIFECYCLE · DEVELOPER FUNNEL", "6-Step Borrower Command Map (Live PostgreSQL 18)", "Every team member sees exactly where the deal stands — plus top-bar Audio Guides."),
            "05_pipeline.png": ("DEMO 1 · PRE-DEVELOPMENT PIPELINE", "12 Gated Pre-Dev Stages & Public Property Intake", "Capture land leads via shareable intake link, underwrite, promote in 1 click, or cleanly delete."),
            "06_feasibility_top.png": ("DEMO 1 · DETERMINISTIC LIHTC ENGINE", "Instant 4% & 9% Pencil Test & Sources / Uses", "Adjust unit mix, hard $/SF, credit pricing, and permanent debt — deterministic math, zero broken links."),
            "07_feasibility_map.png": ("DEMO 1 · AUTOMATED FEDERAL GIS", "Live HUD QCT/DDA (130% Boost), FEMA Flood & OZ Lookup", "Enter any U.S. property address to verify basis boost eligibility and floodplain status instantly."),
            "08_feasibility_sensitivity.png": ("DEMO 1 · EXCEL ROUND-TRIP & SENSITIVITY", "Import/Export .xlsx Workbooks, Version Diff & Delay Carry Sim", "Test Low/Base/High hard costs and compare saved PostgreSQL versions side-by-side."),
            "09_feasibility_twin.png": ("DEMO 1 · 9% + 4% TWIN SPLITTER", "Auto-Size Competitive 9% Phase Under State Annual Caps", "Pair Phase A (9% credits) with Phase B (4% tax-exempt bonds) on one site in seconds."),
            "10_feasibility_cashflow.png": ("DEMO 1 · LONG-TERM MODELING & HTC", "15–30 Year Cash Flow, Income Averaging, PBVs & HTC §50(c)", "Includes 15-year deferred developer fee payoff test and subordinated property management fees."),
            "11_market_census.png": ("DEMO 1 · LIVE MARKET INTELLIGENCE", "US Census ACS Tract Demographics, AMI Discounts & Lease-Up", "Verify local household income, rent burden, absorption timelines, and PM PUPM sign-off."),
            "12_market_qap.png": ("DEMO 1 · MULTI-STATE QAP ANALYZER", "Dual-Panel State QAP PDF Viewer & Editable Extraction", "Inspect any state's QAP PDF on the left while verifying credit, cost & bond caps on the right."),
            "13_market_conflicts.png": ("DEMO 1 · REGULATORY CONFLICT DETECTOR", "Catch Davis-Bacon, IRC §50(c) & Bond-Cap Clashes Early", "Toggle HOME, CDBG, HTF, HTC, PBV & tax-exempt bonds to flag subsidy layering issues upfront."),
            "14_capital_draws.png": ("DEMO 2 · LIVING CAPITAL STACKS & ACR", "Sources & Uses Connected to Live Construction Budgets", "Track anticipated cost reports (ACR), change orders, contingency, and draw readiness in real time."),
            "15_lender_desk.png": ("DEMO 2 · CAPITAL PARTNER REVIEW DESK", "Dedicated Workspace for Lenders, Syndicators & CPAs", "Review equity waterfalls, loan-in-balance checks, and hard 422 Lien Waiver gates — no zip files."),
            "16_invoices.png": ("DEMO 2 · VENDOR INVOICES & ACCOUNTING", "PostgreSQL Duplicate-Invoice Guard + QuickBooks / Yardi CSV", "Architects, engineers & GCs submit bills directly; approved batches export cleanly to accounting."),
            "17_templates_esign.png": ("DEMO 3 · PARTNER ONBOARDING AGREEMENTS", "5 E-Sign Ready Legal Templates + Custom Firm Uploads", "Mutual NDA, Architect/Civil MOU (CAD/Revit IP + 10-Day Cure), Onboarding Packet & Subcontractor MSA."),
            "18_esign_envelopes.png": ("DEMO 3 · NATIVE SHA-256 E-SIGNATURES", "Direct ?sign= Partner Links — Zero Login, $0 DocuSign Fees", "Partners sign in 60 seconds; both sides immediately download a sealed ESIGN/UETA PDF certificate."),
            "19_permits_cure.png": ("DEMO 3 · PERMIT SLA ENFORCEMENT", "Plan-Check Corrections + 1-Click 10-Day Notice to Cure", "Put stalled civil engineers or architects on a formal SHA-256 documented cure clock instantly."),
            "20_sow_contracts.png": ("DEMO 3 · CONTRACT-GATED EXECUTION", "SOW Task Kanban Auto-Unblocks on Contract Execution", "Tasks missing a signed agreement stay flagged blocked so work never proceeds uncovered."),
            "21_messages_email.png": ("DEMO 3 · INTERNAL + EXTERNAL MESSAGING", "Outlook / Gmail .eml Import & Unique BCC-to-Deal Address", "Forward or import external city, architect, and lender email threads directly into the project record."),
            "22_renderings.png": ("DEMO 3 · CYCLE VISION ARCHITECTURAL STUDIO", "Turn 2D Site Plans Into 7 Multi-Angle Architectural Views", "Site Aerial, Street Frontage, Courtyard Day/Dusk & 4-Angle presentation packs for city council."),
            "23_portfolio.png": ("DEMO 3 · EXECUTIVE PORTFOLIO ROLLUP", "Live Multi-Project Units, Budgets, Phases & Risk Alerts", "One executive home across every active build — across all 50 states, unlimited users."),
            "24_help_guide.png": ("TEAM ADOPTION · ZERO TRAINING FRICTION", "Self-Service Help Center + Per-Tab Spoken Audio Guides", "Role-based quick-start walkthroughs, FAQ search, and built-in Zero-Data-Retention Cycle AI."),
        }
        for fname, (tag, title, sub) in ANNOTATIONS.items():
            raw = UI_DIR / fname
            if raw.exists():
                frame_ui_screenshot(sp, raw, FRAMED_DIR / fname, tag, title, sub)
                print(f"[OK] Framed: {fname}")

        browser.close()
    print("\n=== STAGE 1 ASSETS COMPLETE ===")


if __name__ == "__main__":
    main()
