"""
Build Stage 2 for the DealCycle Evergreen Executive Briefing Suite:
  1. Synthesize natural, executive neural voiceover using local Kokoro-82M
     (`npx --yes hyperframes tts --voice am_michael --speed 1.02`) for every beat.
  2. Mix a subtle, clean ambient bed (-24 dB under narration, zero distraction).
  3. Assemble 3 fast-start 1920x1080 HD MP4s (each engineered to stay under
     Cloudflare Pages' 25 MiB static asset limit so all 3 stream free globally):
       - public/dealcycle-executive-briefing.mp4  (Full Executive Briefing & 3 Live UI Demos)
       - public/dealcycle-highlight-4m.mp4        (Left-Early Live Software Walkthrough Reel)
       - public/dealcycle-preview-60s.mp4         (60-Second Registration Page UI Preview)
  4. Write exact real chapter start timestamps to:
       src/config/webinarChapters.json
"""
import json
import math
import os
import shutil
import struct
import subprocess
import wave
from pathlib import Path

ROOT = Path(r"c:\Users\SEEDN\Downloads\kgdg-development-intelligence-platform")
SUITE = ROOT / "video" / "webinar-suite"
SLIDES = SUITE / "slides"
FRAMED = SUITE / "framed"
AUDIO_DIR = SUITE / "audio"
TEXT_DIR = SUITE / "scripts"
CLIPS_DIR = SUITE / "clips"
PUBLIC = ROOT / "public"

for d in (AUDIO_DIR, TEXT_DIR, CLIPS_DIR, PUBLIC):
    d.mkdir(parents=True, exist_ok=True)

VOICE = "am_michael"
SPEED = "1.02"

# (seg_id, chapter_key, chapter_label, image_path, narration_text, in_highlight)
BRIEFING_SEGMENTS = [
    # CHAPTER 1: HOOK & INDUSTRY PROBLEM
    (
        "01_hook_title",
        "hook",
        "The Hook & Frankenstein Tech Stack",
        SLIDES / "slide_01_title.png",
        "Welcome to The Connected Development Pipeline: How Top Developers Eliminate Spreadsheet Blind Spots from Land Feasibility to Stabilization. "
        "My name is Michael, presenting this executive briefing on behalf of the DealCycle team. "
        "This session is built specifically for managing partners, VPs of development, directors of acquisitions, and development managers who build multifamily, workforce, and affordable housing — "
        "and want one disciplined operating system without disrupting QuickBooks, Yardi, or their existing field tools. "
        "There is no hype here. Over the next several minutes, we are going to walk straight through the operational framework, click through three live workflow demos captured directly inside DealCycle dot co, break down the real return on investment, and answer the four toughest questions every principal and CFO asks.",
        False,
    ),
    (
        "02_frankenstein",
        "hook",
        "The Hook & Frankenstein Tech Stack",
        SLIDES / "slide_02_frankenstein.png",
        "Start with the quiet tax sitting inside almost every development shop today: what we call the Frankenstein Tech Stack. "
        "Teams pay fifteen to fifty thousand dollars a year for Dealpath or a CRM to track sourcing — which stops cold the day a deal closes. "
        "Then analysts move into fragile, thirty-tab Excel pro formas where one broken formula silently shifts a funding gap by two million dollars. "
        "Next, partner agreements live inside DocuSign and buried Outlook threads. Construction moves into Procore, which was engineered for general contractors in the field, not for developers managing LIHTC capital stacks, tax-exempt bond tests, and state allocation agencies. "
        "Finally, draws live inside Rabbet, Northspyre, or manual email zip files. "
        "All in, a firm running just a few active builds spends forty thousand to one hundred twenty thousand dollars a year — often per seat, which punishes you for inviting your architect, civil engineer, lender, syndicator, and CPA into the same room. "
        "Worse than the license bill is the carry cost. Developers routinely spend four to nine months and one hundred fifty to four hundred thousand dollars on pre-development before discovering a state QAP cap, a Davis-Bacon wage trigger, or a missing basis boost. "
        "And once design starts, a single architect or civil engineer stalling plan-check corrections without a binding performance SLA costs one hundred to three hundred thousand dollars every single month in interest carry and construction escalation.",
        False,
    ),

    # CHAPTER 2: THE 3-PILLAR FRAMEWORK
    (
        "03_pillars",
        "framework",
        "The 3-Pillar DealCycle Framework",
        SLIDES / "slide_03_pillars.png",
        "Solving that problem does not mean buying a sixth point tool. It requires three structural shifts inside one PostgreSQL 18 operating system built developer-first across all fifty states. "
        "Pillar One is Persistent Deal Context. Every parcel address, seller contact, federal HUD QCT or DDA determination, Census tract report, and uploaded state QAP lives permanently on the deal record — never stranded on one analyst's laptop when staff turns over. "
        "Pillar Two is Living Capital Stacks. Your Excel pro forma does not die at closing. Import and export native Excel dot-xlsx workbooks, compare versions side-by-side, graduate a closed deal in one click into live Anticipated Cost Reports, block duplicate vendor invoices at the database level, and gate lender draws behind mandatory lien waivers. "
        "Pillar Three is Institutional Accountability. Every mutual NDA, every architect and civil engineer MOU with CAD and Revit IP ownership, every direct e-signature, every municipal plan-check correction, every ten-day Notice to Cure, and every captured Outlook or Gmail conversation sits inside one immutable audit trail — with unlimited users included.",
        False,
    ),
    (
        "04_funnel_overview",
        "framework",
        "The 3-Pillar DealCycle Framework",
        FRAMED / "03_funnel_dev.png",
        "Here is what that looks like inside the live DealCycle workspace. You are looking at the Guided Lifecycle Funnel — the visual command map that connects both sides of every transaction. "
        "At the top, users switch cleanly between the six-step Developer Funnel on the borrower side and the four-step Lender, Syndicator, and CPA Funnel on the capital side. "
        "Notice two details that drive immediate team adoption: in the top header bar, every single page and sub-tab includes a Play Audio Guide walkthrough, right beside a searchable Self-Service Help Center. "
        "Now let's run through all three live platform workflows, step by step.",
        False,
    ),

    # CHAPTER 3: LIVE DEMO 1 — SITE SCREENING -> LIHTC & QAP
    (
        "05_demo1_card",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        SLIDES / "slide_04_demo1_card.png",
        "Live Workflow Demo One: Taking a raw property opportunity from initial intake through deterministic four percent and nine percent LIHTC underwriting, Excel round-trip verification, live federal demographics, and multi-state QAP analysis — in minutes instead of weeks.",
        True,
    ),
    (
        "06_pipeline",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "05_pipeline.png",
        "Everything enters through the twelve-stage Deal Pipeline. Notice the Copy Public Intake Link button at the top right. You can hand that front-door link to brokers, landowners, faith-based organizations, or municipalities so new sites submit directly into your pipeline with property address, parcel number, unit concept, and attached PDFs. "
        "There is no unit floor or cap — filter optionally if your firm has a minimum unit target, or evaluate everything from ten to five thousand units. "
        "Test leads and dead deals can be cleanly removed anytime with confirmation and an audit log, and winning deals promote straight from pre-development into active construction in a single click.",
        True,
    ),
    (
        "07_feasibility_top",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "06_feasibility_top.png",
        "Clicking into Feasibility Studio launches DealCycle's deterministic Internal Revenue Code Section 42 underwriting engine. "
        "Unlike black-box AI calculators that guess math, every total development cost, eligible basis, qualified basis, fifteen percent developer fee cap, permanent loan DSCR calculation, and funding gap executes in deterministic server code. "
        "Adjust one-bedroom and two-bedroom unit counts, hard cost per square foot, land basis, four percent or nine percent credit rate, syndicator equity pricing, interest rate, amortization, or toggle the one-hundred-thirty-percent QCT or DDA basis boost — and your Pencil Test scorecard updates immediately on the right.",
        True,
    ),
    (
        "08_feasibility_map",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "07_feasibility_map.png",
        "Directly below the pencil test sits the automated Federal GIS Entitlement Lookup. Enter any United States street address and DealCycle queries official federal APIs in parallel — checking HUD Qualified Census Tracts, HUD Difficult Development Areas for the thirty-percent basis boost, the FEMA National Flood Hazard Layer, and Federal Opportunity Zone status in seconds.",
        False,
    ),
    (
        "09_feasibility_sensitivity",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "08_feasibility_sensitivity.png",
        "Scrolling into the Executive Feasibility Package, look at the toolbar controls: Import Excel dot-xlsx, Export a three-sheet Excel dot-xlsx workbook, Save Version, and Compare Versions. "
        "When an investment committee asks what changed the funding gap between version two last month and version three today, you open Compare Versions and see every delta side-by-side in PostgreSQL. "
        "Tab One also gives you Low, Base, and High hard-cost sensitivity, a six-check Pencil Test verifying the post-2025 twenty-five-percent federal bond test, a one-variable gap-mover table, a construction schedule delay carry simulator showing exact monthly interest and general conditions burn, regional cost-per-square-foot presets, and live historical cost benchmarks pulled straight from your organization's prior projects.",
        True,
    ),
    (
        "10_feasibility_twin",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "09_feasibility_twin.png",
        "Tab Two is the nine-percent plus four-percent Twin Phase Splitter. Enter your state's annual nine-percent per-applicant credit cap, rate, and pricing. Leave Phase A units at zero to automatically size the largest competitive nine-percent phase that fits under the cap, while placing the remaining units into Phase B with four-percent credits and tax-exempt bonds — and compare the combined twin structure directly against running all units on four percent, or a two-phase nine-percent strategy.",
        False,
    ),
    (
        "11_feasibility_cashflow",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "10_feasibility_cashflow.png",
        "Tab Three handles long-term underwriting from year one through year thirty: rent and expense escalation, replacement reserves, Income Averaging constrained to sixty percent AMI or below, Project-Based Vouchers, subordinated property management fees, Federal and State Historic Tax Credits with automatic IRC Section 50(c) basis reduction, four-milestone equity installment timing, syndicator delivery adjusters, and the critical fifteen-year deferred developer fee payoff test.",
        False,
    ),
    (
        "12_market_census",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "11_market_census.png",
        "Moving to Market and QAP Intelligence, Tab One runs live US Census ACS five-year tract demographics for any address in the country — pulling population, median household income, median gross rent, renter share, rent-burdened households, and unemployment rate. It pairs those facts with HUD AMI rent discount comparisons, projected lease-up absorption timelines, comparable properties, and a Property Management per-unit-per-month operating expense validation workflow.",
        False,
    ),
    (
        "13_market_qap",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "12_market_qap.png",
        "Because most growing developers operate across multiple states, Tab Two gives you an Upload-Any-State QAP Analyzer built as a dual-panel verification screen. "
        "The original state QAP PDF sits directly on the left while the editable extracted fields — per-applicant credit cap, per-unit cost cap, developer fee limit, bond cap, basis boost rules, deadlines, and scoring highlights — sit on the right. Your team inspects and corrects any nuance against the source PDF before saving permanently to PostgreSQL.",
        True,
    ),
    (
        "14_market_conflicts",
        "demo1",
        "Demo 1: Site Screening → LIHTC & QAP",
        FRAMED / "13_market_conflicts.png",
        "Tab Three is the Multi-Funding Conflict Detector alongside your zoning and entitlement hearing log. Toggle HOME, HOME-ARP, CDBG, Housing Trust Fund, Historic Tax Credits, Project-Based Vouchers, and Tax-Exempt Bonds — and DealCycle immediately surfaces regulatory clashes like federal Davis-Bacon prevailing wage triggers, Section 50(c) basis cuts, Subsidy Layering Reviews, and bond volume caps before you lock your capital stack.",
        False,
    ),

    # CHAPTER 4: LIVE DEMO 2 — LIVING CAPITAL STACKS, ACR & DRAWS
    (
        "15_demo2_card",
        "demo2",
        "Demo 2: Living Capital Stacks & Draws",
        SLIDES / "slide_05_demo2_card.png",
        "Live Workflow Demo Two: Tracking hard and soft costs, living capital stacks, duplicate-invoice protection, and lender draw schedules — while keeping QuickBooks Online or Yardi as your system of record for accounting.",
        True,
    ),
    (
        "16_capital_draws",
        "demo2",
        "Demo 2: Living Capital Stacks & Draws",
        FRAMED / "14_capital_draws.png",
        "Once a deal closes and enters active execution, Capital and Draws connects your balanced Sources and Uses stack directly to an exact-decimal Anticipated Cost Report. "
        "Track original budget, approved and pending change orders, committed contracts, funded-to-date draws, and remaining balance to finish — flagging variances and cost overruns early while you still have contingency and value-engineering runway to protect project IRR and your paid developer fee.",
        True,
    ),
    (
        "17_invoices",
        "demo2",
        "Demo 2: Living Capital Stacks & Draws",
        FRAMED / "16_invoices.png",
        "Inside Automations and Invoices, architects, civil engineers, plumbers, electricians, and general contractors submit invoices straight into the deal tied to an ACR cost code. "
        "PostgreSQL enforces a unique constraint blocking duplicate vendor invoice numbers automatically. Once approved, click Export QuickBooks or Yardi CSV to transfer an entire clean batch straight into your accounting software with zero double-entry — and optionally trigger HMAC-signed outbound webhooks to n8n, Make, Zapier, or Slack.",
        True,
    ),
    (
        "18_lender_desk",
        "demo2",
        "Demo 2: Living Capital Stacks & Draws",
        FRAMED / "15_lender_desk.png",
        "On the capital side, construction lenders, equity syndicators, and CPA cost-certification reviewers step into their own dedicated Lender and Syndicator Desk. "
        "Instead of chasing scattered email attachments, they inspect standardized draw packages, loan-in-balance checks, capital stack waterfalls, and hard lien waiver compliance gates — ensuring Conditional Lien Waivers clear prior to funding and Unconditional Waivers clear prior to the next draw cycle.",
        False,
    ),

    # CHAPTER 5: LIVE DEMO 3 — PARTNER ACCOUNTABILITY, PERMITS, EMAILS & PORTFOLIO
    (
        "19_demo3_card",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        SLIDES / "slide_06_demo3_card.png",
        "Live Workflow Demo Three: Holding architects, civil engineers, and subcontractors accountable from day one — eliminating third-party e-signature fees, stalled municipal permits, buried Outlook threads, and disjointed executive reporting.",
        True,
    ),
    (
        "20_templates_esign",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "17_templates_esign.png",
        "Open Tab Four of Automations and Invoices: Legal and Starter Templates. Right alongside six operational CSV sheets like AIA G702/G703 Schedules of Values and thirty-party closing checklists, DealCycle ships with five e-sign-ready partner accountability agreements: "
        "a Mutual NDA and Non-Circumvention Agreement, an Architect and Civil Engineer MOU and Performance SLA locking in ten-business-day plan-check turnaround and native CAD and Revit IP file ownership upon payment, a Partner Onboarding Compliance Packet covering W-9, GL, and E-and-O insurance, a Formal Ten-Day Notice to Cure, and a Master Subcontractor Agreement. "
        "You can also upload your own firm templates permanently into PostgreSQL. And notice there is no download, sign offline, and re-upload loop — click Send to Partner to create an execution envelope immediately.",
        True,
    ),
    (
        "21_esign_envelopes",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "18_esign_envelopes.png",
        "Every envelope generates a unique, zero-login partner signing link. Your architect, engineer, or subcontractor opens that link directly in any browser, reviews the full agreement, types or draws their signature, and executes under the U.S. ESIGN Act and UETA. "
        "DealCycle captures their IP address, UTC timestamp, and cryptographic SHA-256 hash — giving both sides an instant downloadable executed PDF certificate with zero per-envelope DocuSign fees.",
        False,
    ),
    (
        "22_permits_cure",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "19_permits_cure.png",
        "Now look at the Municipal Permit Tracker. Every permit moves cleanly from Draft to Under Review, Corrections Open, and Approved, with numbered city plan-check correction items tracked right beneath the table. "
        "And here is the feature built directly from real stalled builds: if a civil engineer or architect drags past their committed deadline, click Issue 10-Day Notice to Cure in the header. DealCycle auto-populates the permit name, jurisdiction, and every open city correction item into a formal SHA-256 Notice to Cure envelope, copies the partner's direct link, and gives you a one-click email button putting them cleanly on a documented ten-day clock.",
        True,
    ),
    (
        "23_sow_contracts",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "20_sow_contracts.png",
        "That same discipline runs inside the Contract-Gated SOW Task Board. Any task linked to a partner with a missing or unsigned contract is flagged blocked so work never proceeds uncovered — and the instant that contract is executed, linked SOW tasks automatically unblock.",
        False,
    ),
    (
        "24_messages_email",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "21_messages_email.png",
        "Because real estate teams still receive critical updates in Outlook and Gmail, Messages bridges internal and external communication in one place. "
        "Inside any project channel, tag internal messages directly to an SOW task, click Import Email to upload a dot-eml file or paste an entire Outlook or Gmail thread tagged with a blue EMAIL badge, or click the unique copyable BCC-to-Deal email address in the header so forwarded emails from architects, city planners, and lenders archive straight into the project record automatically.",
        True,
    ),
    (
        "25_renderings_portfolio",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "22_renderings.png",
        "For pre-development alignment with city councils, neighborhood groups, and syndicators, the dedicated Renderings and Site Plans Studio lets you upload any two-dimensional site plan, CAD export, or elevation and generate perspectives across seven architectural camera angles — from Site Aerial and Street Frontage to Courtyard Daytime and Courtyard Dusk — organized inside one lightbox board gallery.",
        False,
    ),
    (
        "26_portfolio_rollup",
        "demo3",
        "Demo 3: Partner SLAs, Permits & Portfolio",
        FRAMED / "23_portfolio.png",
        "And at the executive level, your Portfolio dashboard rolls up every active development project across all fifty states — live unit totals, affordable counts, combined budget, phase progress bars, and open risk alerts — so managing partners walk into weekly pipeline and capital partner meetings with live numbers instead of three-day-old slide decks.",
        True,
    ),

    # CHAPTER 6: ROI & COMPETITIVE MATRIX
    (
        "27_roi",
        "roi",
        "ROI & Case Study Breakdown",
        SLIDES / "slide_07_roi.png",
        "Let's ground this in real development economics using an illustrative two-hundred-four-unit four-percent LIHTC bond build. "
        "Moving preliminary LIHTC, Census, and QAP screening from two to three weeks of manual spreadsheets down to roughly fifteen minutes saves forty-plus analyst hours per evaluated site — letting your acquisitions team screen four times as many parcels without adding headcount. "
        "Automating monthly invoice collection, duplicate-bill checks, lien waiver gates, and QuickBooks or Yardi CSV batch export recovers roughly fifteen hours per month on every active build. "
        "Most importantly, catching a single funding-layer conflict before closing or preventing even one month of stalled plan-check carry protects one hundred thousand to three hundred thousand dollars — while consolidating a forty-to-one-hundred-twenty-thousand-dollar legacy stack down to one soft-cost-eligible operating system with unlimited users.",
        False,
    ),
    (
        "28_compare",
        "roi",
        "ROI & Case Study Breakdown",
        FRAMED / "02_compare.png",
        "Across all fifteen enterprise development capabilities on our public comparison page — versus Rabbet, Northspyre, Dealpath, and Procore — every legacy tool leaves major blind spots either before closing or after closing. DealCycle covers the full land-to-stabilization lifecycle under one roof.",
        False,
    ),

    # CHAPTER 7: OFFER, Q&A & NEXT STEP
    (
        "29_offer",
        "offer",
        "Deployment Options & Executive Q&A",
        SLIDES / "slide_08_offer.png",
        "There are two straightforward ways to deploy DealCycle, both with unlimited users and zero geographic lock-in across all fifty states. "
        "Option One is Multi-Tenant SaaS on dealcycle.co — giving your team and unlimited external partners the full platform, sized by active builds so costs sit cleanly inside each project's soft-cost budget. Standard plans are nine hundred fifty dollars a month for one to two active builds, sixteen hundred fifty for three to five builds, and twenty-seven fifty for six to ten — plus a thirty percent full-platform discount for verified five-oh-one-c-three nonprofits. For the next five firms joining from this briefing, our Year-One Founding Partner pilot locks the Growth tier at nine hundred ninety dollars a month — forty percent off Year One before renewing at standard rates. "
        "Option Two is our Managed Private Single-Tenant Edition — built for established development groups, housing authorities, and syndicators who want proprietary internal infrastructure branded exclusively to their firm on their own domain with an isolated PostgreSQL 18 database — thirty-five thousand dollars setup, twenty-five thousand for founding anchor partners, plus twenty-five hundred to three thousand dollars a month for managed hosting and updates.",
        True,
    ),
    (
        "30_qa",
        "offer",
        "Deployment Options & Executive Q&A",
        SLIDES / "slide_09_qa.png",
        "Before we wrap, here are direct answers to the four questions every managing partner, VP of development, and CFO asks us. "
        "First: do we have to throw away our existing Excel models? No. DealCycle reads and writes standard Excel dot-xlsx workbooks and tracks version-to-version diffs so you enhance the underwriting your team already trusts. "
        "Second: does this force us to switch off QuickBooks or Yardi? Not at all. Keep your accounting ledger intact — DealCycle handles deal-level approvals, duplicate-bill blocking, and waiver gating, then exports clean accounting-ready CSV batches. "
        "Third: will non-technical team members and outside engineers actually adopt it? Yes. Outside partners don't even need an account to execute NDAs or SLAs via direct signing links or BCC emails from Outlook — and inside the workspace, every screen includes a spoken Audio Guide and a role-based Self-Service Help Center. "
        "Fourth: is our deal data safe from competitors and outside AI training? Every workspace is isolated in PostgreSQL 18, Cycle AI runs with strict Zero-Data-Retention routing that denies data collection, and our Private Single-Tenant Edition gives your firm a completely dedicated database.",
        False,
    ),
    (
        "31_cta",
        "offer",
        "Deployment Options & Executive Q&A",
        SLIDES / "slide_10_cta.png",
        "The lowest-friction next step is our free twenty-minute Custom Portfolio Sandbox and Deal Migration Demo. "
        "Click the button right beside this video to book a slot, send us one active property address or Excel pro forma you are evaluating today, and we will load it into a private DealCycle sandbox so your team can inspect real numbers live. "
        "Don't forget to download the one-page Development Tech Stack Audit Checklist PDF linked right below this player, and drop any question about your state QAP or single-tenant branding into the Q-and-A box. "
        "Thank you for investing your time with us today — we look forward to helping you build.",
        False,
    ),
]

PREVIEW_SEGMENTS = [
    (
        "p01",
        SLIDES / "slide_01_title.png",
        "Managing multifamily or LIHTC deals across Excel, Dealpath, DocuSign, Procore, and Rabbet costs up to one hundred twenty thousand dollars a year — and one missed deadline can stall a permit for months.",
    ),
    (
        "p02",
        FRAMED / "06_feasibility_top.png",
        "Inside this executive briefing, watch DealCycle's live UI take a raw U.S. address straight into deterministic four-percent and nine-percent LIHTC underwriting, nine-plus-four twin splitting, Excel round-trip, and dual-panel QAP PDF analysis.",
    ),
    (
        "p03",
        FRAMED / "14_capital_draws.png",
        "See how living capital stacks connect to ACR budgets, duplicate-invoice blocking, QuickBooks and Yardi exports, and dedicated Lender Draw gates.",
    ),
    (
        "p04",
        FRAMED / "19_permits_cure.png",
        "And see Day-One partner accountability — zero-login SHA-256 signing links for NDAs and CAD-IP MOUs, plus a one-click ten-day Notice to Cure straight from stalled permits.",
    ),
    (
        "p05",
        SLIDES / "slide_10_cta.png",
        "Register on the right to enter the full briefing room immediately and download the free one-page Development Tech Stack Audit Checklist PDF.",
    ),
]


_KOKORO_INSTANCE = None
_KOKORO_CHECKED = False


def _get_kokoro():
    global _KOKORO_INSTANCE, _KOKORO_CHECKED
    if _KOKORO_CHECKED:
        return _KOKORO_INSTANCE
    _KOKORO_CHECKED = True
    try:
        from kokoro_onnx import Kokoro
        home = Path.home()
        search_roots = [home / ".cache" / "hyperframes", home / ".hyperframes", home / "AppData" / "Local" / "hyperframes"]
        onnx_file = None
        voices_file = None
        for root in search_roots:
            if not root.exists():
                continue
            for f in root.rglob("*.onnx"):
                if "kokoro" in f.name.lower():
                    onnx_file = f
                    break
            for f in root.rglob("voices*.bin"):
                voices_file = f
                break
            if not voices_file:
                for f in root.rglob("voices*.json"):
                    voices_file = f
                    break
            if onnx_file and voices_file:
                break
        if onnx_file and voices_file:
            print(f"  [kokoro-fast] Loading cached model once: {onnx_file.name} + {voices_file.name}")
            _KOKORO_INSTANCE = Kokoro(str(onnx_file), str(voices_file))
    except Exception as e:
        print(f"  [kokoro-fast] Fallback to CLI ({e})")
    return _KOKORO_INSTANCE


def _split_sentences(text: str, max_chars: int = 260):
    import re
    parts = re.split(r'(?<=[.!?])\s+', text.strip())
    chunks = []
    buf = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if len(buf) + len(p) + 1 <= max_chars:
            buf = f"{buf} {p}".strip()
        else:
            if buf:
                chunks.append(buf)
            buf = p
    if buf:
        chunks.append(buf)
    return chunks


def synth_kokoro(seg_id: str, text: str) -> Path:
    import sys
    wav_path = AUDIO_DIR / f"{seg_id}.wav"
    if wav_path.exists() and wav_path.stat().st_size > 4000:
        print(f"  [cache] {wav_path.name}")
        return wav_path
    kokoro = _get_kokoro()
    if kokoro is not None:
        import numpy as np
        import soundfile as sf
        chunks = _split_sentences(text, max_chars=260)
        pieces = []
        sr = 24000
        pause = np.zeros(int(sr * 0.22), dtype=np.float32)
        print(f"  [tts-fast] {seg_id} ({len(text.split())} words, {len(chunks)} chunks)...")
        for ch in chunks:
            samples, sr = kokoro.create(ch, voice=VOICE, speed=float(SPEED), lang="en-us")
            pieces.append(samples.astype(np.float32))
            pieces.append(pause)
        full = np.concatenate(pieces) if pieces else np.zeros(sr, dtype=np.float32)
        sf.write(str(wav_path), full, sr)
        return wav_path

    txt_path = TEXT_DIR / f"{seg_id}.txt"
    txt_path.write_text(text.strip(), encoding="utf-8")
    env = dict(os.environ)
    env["HYPERFRAMES_PYTHON"] = sys.executable
    cmd = [
        "npx.cmd" if os.name == "nt" else "npx",
        "--yes",
        "hyperframes",
        "tts",
        f"--text-file={txt_path}",
        "--voice",
        VOICE,
        "--speed",
        SPEED,
        "--output",
        str(wav_path),
    ]
    print(f"  [tts-cli] {seg_id} ({len(text.split())} words)...")
    res = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=300)
    if res.returncode != 0 or not wav_path.exists():
        raise RuntimeError(f"Kokoro TTS failed for {seg_id}:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    return wav_path


def get_duration(media_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        text=True,
    ).strip()
    return float(out)


def generate_ambient_bed(out_wav: Path, duration_s: float):
    """Subtle, warm, executive A-minor / A-major9 harmonic bed at low volume for ducked mix."""
    sr = 22050
    n = int(sr * (duration_s + 2.0))
    chords = [
        (110.0, 164.81, 220.0, 261.63),  # Am
        (87.31, 130.81, 174.61, 220.0),  # F
        (130.81, 196.0, 261.63, 329.63), # C
        (98.0, 146.83, 196.0, 246.94),   # G
    ]
    bar_s = 8.0
    buf = bytearray()
    for i in range(n):
        t = i / sr
        c_idx = int(t / bar_s) % len(chords)
        ct = t % bar_s
        env = 0.85 + 0.15 * math.sin(2.0 * math.pi * ct / bar_s)
        freqs = chords[c_idx]
        s = sum(math.sin(2.0 * math.pi * f * t) for f in freqs) / len(freqs)
        if t < 1.5:
            s *= t / 1.5
        if t > duration_s - 2.0:
            s *= max(0.0, (duration_s - t) / 2.0)
        val = int(max(-1.0, min(1.0, s * env * 0.25)) * 32767)
        buf += struct.pack("<h", val)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(buf))
    print(f"[OK] Ambient bed: {out_wav.name} ({duration_s:.1f}s)")


def assemble_video(name: str, items: list, out_mp4: Path, crf: int = 30, audio_bitrate: str = "64k", write_chapters_json: Path = None):
    """
    items: list of dicts {seg_id, chapter_key, chapter_label, image, wav}
    Encodes crisp 1920x1080 H.264/AAC fast-start MP4 with subtle ambient underscore (-25 dB).
    """
    concat_vid = CLIPS_DIR / f"{name}_vid.txt"
    concat_aud = CLIPS_DIR / f"{name}_aud.txt"
    vid_lines = []
    aud_lines = []
    pad_s = 0.65

    # Generate short silence gap WAV
    sil_wav = AUDIO_DIR / "_silence_gap.wav"
    if not sil_wav.exists():
        subprocess.run(
            ["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", str(pad_s), str(sil_wav)],
            check=True,
            capture_output=True,
        )

    chapters = []
    seen_ch = set()
    cursor = 0.0

    for it in items:
        img = it["image"]
        if not img.exists():
            print(f"  [WARN] Missing image {img}, falling back to slide_01_title.png")
            img = SLIDES / "slide_01_title.png"
        # Normalize each wav to 24kHz mono PCM for rock-solid concat
        norm_wav = AUDIO_DIR / f"{it['seg_id']}_norm.wav"
        if not norm_wav.exists():
            subprocess.run(
                [
                    "ffmpeg", "-y", "-i", str(it["wav"]),
                    "-ar", "24000", "-ac", "1", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                    str(norm_wav),
                ],
                check=True,
                capture_output=True,
            )
        dur = get_duration(norm_wav)
        slot_dur = dur + pad_s

        ck = it.get("chapter_key")
        if ck and ck not in seen_ch:
            seen_ch.add(ck)
            chapters.append({
                "key": ck,
                "label": it["chapter_label"],
                "startSeconds": round(cursor),
            })

        img_posix = str(img).replace("\\", "/").replace("'", "'\\''")
        wav_posix = str(norm_wav).replace("\\", "/").replace("'", "'\\''")
        sil_posix = str(sil_wav).replace("\\", "/").replace("'", "'\\''")

        vid_lines.append(f"file '{img_posix}'")
        vid_lines.append(f"duration {slot_dur:.3f}")
        aud_lines.append(f"file '{wav_posix}'")
        aud_lines.append(f"file '{sil_posix}'")
        cursor += slot_dur

    # ffmpeg concat demuxer requires repeating the final image without duration
    last_img = str(items[-1]["image"]).replace("\\", "/").replace("'", "'\\''")
    vid_lines.append(f"file '{last_img}'")

    concat_vid.write_text("\n".join(vid_lines) + "\n", encoding="utf-8")
    concat_aud.write_text("\n".join(aud_lines) + "\n", encoding="utf-8")

    # Concatenate normalized speech first
    voice_full = CLIPS_DIR / f"{name}_voice.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_aud), "-c", "copy", str(voice_full)],
        check=True,
        capture_output=True,
    )
    total_dur = get_duration(voice_full)
    bed_wav = CLIPS_DIR / f"{name}_bed.wav"
    generate_ambient_bed(bed_wav, total_dur)

    # Encode crisp stillimage-tuned 1920x1080 H.264 MP4 + mixed narration & subtle music bed
    print(f"[ENCODE] {out_mp4.name} ({total_dur/60:.2f} min, {len(items)} segments)...")
    cmd = [
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", str(concat_vid),
        "-i", str(voice_full),
        "-i", str(bed_wav),
        "-filter_complex", "[1:a]volume=1.0[v];[2:a]volume=0.075[b];[v][b]amix=inputs=2:duration=first:dropout_transition=2[aout]",
        "-map", "0:v:0",
        "-map", "[aout]",
        "-c:v", "libx264",
        "-tune", "stillimage",
        "-preset", "medium",
        "-crf", str(crf),
        "-r", "12",
        "-g", "24",
        "-pix_fmt", "yuv420p",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2",
        "-c:a", "aac",
        "-b:a", audio_bitrate,
        "-ac", "1",
        "-movflags", "+faststart",
        "-shortest",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    size_mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"[DONE] {out_mp4.name}: {size_mb:.2f} MB · {total_dur:.1f}s ({total_dur/60:.2f} min)")

    if write_chapters_json:
        write_chapters_json.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "totalDurationSeconds": round(total_dur),
            "chapters": chapters,
        }
        write_chapters_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"[OK] Wrote chapters manifest: {write_chapters_json}")


def main():
    print("=== SYNTHESIZING BRIEFING VOICEOVER (KOKORO-82M: am_michael) ===")
    full_items = []
    highlight_items = []
    for seg_id, ck, clabel, img, text, in_hl in BRIEFING_SEGMENTS:
        wav = synth_kokoro(seg_id, text)
        item = {"seg_id": seg_id, "chapter_key": ck, "chapter_label": clabel, "image": img, "wav": wav}
        full_items.append(item)
        if in_hl:
            highlight_items.append(item)

    print("\n=== SYNTHESIZING 60-SEC PREVIEW VOICEOVER ===")
    preview_items = []
    for seg_id, img, text in PREVIEW_SEGMENTS:
        wav = synth_kokoro(seg_id, text)
        preview_items.append({"seg_id": seg_id, "image": img, "wav": wav})

    print("\n=== ASSEMBLING 3 HD MP4 DELIVERABLES ===")
    assemble_video(
        "executive_briefing",
        full_items,
        SUITE / "dealcycle-executive-briefing.mp4",
        crf=30,
        audio_bitrate="64k",
        write_chapters_json=ROOT / "src" / "config" / "webinarChapters.json",
    )
    assemble_video(
        "highlight_reel",
        highlight_items,
        SUITE / "dealcycle-highlight-4m.mp4",
        crf=28,
        audio_bitrate="80k",
    )
    assemble_video(
        "preview_60s",
        preview_items,
        SUITE / "dealcycle-preview-60s.mp4",
        crf=26,
        audio_bitrate="96k",
    )

    # Copy to public/ only if under Cloudflare Pages' 24.5 MiB safety ceiling
    for fname in ("dealcycle-executive-briefing.mp4", "dealcycle-highlight-4m.mp4", "dealcycle-preview-60s.mp4"):
        src = SUITE / fname
        mb = src.stat().st_size / (1024 * 1024)
        if mb < 24.5:
            shutil.copy2(src, PUBLIC / fname)
            print(f"[PUBLIC OK] Copied {fname} ({mb:.2f} MB) -> public/")
        else:
            print(f"[WARN] {fname} is {mb:.2f} MB (>24.5 MB CF Pages limit); needs lower bitrate pass!")

    print("\n=== ALL 3 EVERGREEN WEBINAR MP4s COMPLETE ===")


if __name__ == "__main__":
    main()
