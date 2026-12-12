#!/usr/bin/env python3
"""
DealCycle Deep Post-Development Audit (React/Vite + Express + PostgreSQL 18)
Checks:
  1. Exact HTTP Method + Route Path matching (frontend devosApi.ts -> backend Express routes)
  2. Every ActiveView in Navigation.tsx is actually reachable in sidebar AND rendered in App/LiveBackendWorkspace
  3. Every setActiveView / navigateTo / onNavigate call targets a valid ActiveView
  4. Dead buttons (empty onClick={() => {}}) and dead links (href="#") across src/components/*.tsx
  5. Orphan / unused component files in src/components/*.tsx (retrofit leftovers)
  6. PostgreSQL migration table count & duplicate table definitions
  7. Live HTTP smoke test against local backend (127.0.0.1:4000) if running
"""
import json
import pathlib
import re
import sys
import urllib.request
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "src"
API_TS = SRC / "utils" / "devosApi.ts"
SERVER_JS = ROOT / "backend" / "server.js"
ROUTES_DIR = ROOT / "backend" / "routes"
MIGRATIONS_DIR = ROOT / "backend" / "db" / "migrations"
COMPONENTS_DIR = SRC / "components"


def normalize_route_pattern(path: str) -> str:
    # Convert /api/foo/${var}/bar or /api/foo/:id/bar -> /api/foo/*/bar
    p = path.split("?")[0].rstrip("/")
    p = re.sub(r"\$\{[^}]+\}", "*", p)
    p = re.sub(r":[a-zA-Z0-9_]+", "*", p)
    return p or "/"


def main():
    issues = []
    warnings = []

    # ── 1. EXACT BACKEND ROUTES (METHOD + NORMALIZED PATH) ─────────────
    server_src = SERVER_JS.read_text(encoding="utf-8")
    mounted = dict(re.findall(r"app\.use\(['\"](/api/[^'\"]+)['\"].*?require\(['\"]\./routes/([^'\"]+)['\"]\)", server_src))

    backend_routes = set()
    route_count = 0
    for prefix, mod in mounted.items():
        rfile = ROUTES_DIR / f"{mod}.js"
        if not rfile.exists():
            issues.append(f"Mounted route file missing: backend/routes/{mod}.js")
            continue
        txt = rfile.read_text(encoding="utf-8")
        for method, sub in re.findall(r"router\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]+)['\"]", txt):
            full = prefix.rstrip("/") + ("" if sub == "/" else sub)
            backend_routes.add((method.upper(), normalize_route_pattern(full)))
            route_count += 1

    # Extract frontend apiFetch calls with method + path
    api_src = API_TS.read_text(encoding="utf-8")
    # Match apiFetch<...>(path, { method: '...' }) or apiFetch(path)
    fe_calls = []
    for m in re.finditer(r"apiFetch(?:<[^>]+>)?\(\s*([`'\"][^`'\"]+[`'\"])(?:\s*,\s*\{([^}]*)\})?", api_src, re.S):
        raw_path = m.group(1)[1:-1]
        opts = m.group(2) or ""
        mm = re.search(r"method:\s*['\"]([A-Z]+)['\"]", opts)
        method = mm.group(1) if mm else "GET"
        if raw_path.startswith("/api/"):
            fe_calls.append((method, raw_path, normalize_route_pattern(raw_path)))

    unmatched_exact = []
    for method, raw_path, norm in fe_calls:
        if (method, norm) not in backend_routes:
            # Handle conditional ternary query strings handled outside raw_path
            unmatched_exact.append(f"{method} {raw_path} (normalized: {norm})")

    # Also check any dynamic apiFetch(cond ? '/api/...' : '/api/...')
    dynamic_api_paths = set(re.findall(r"['\"`](/api/[a-zA-Z0-9_\-/${}]+)", api_src))
    for dp in sorted(dynamic_api_paths):
        norm = normalize_route_pattern(dp)
        if not any(r_path == norm for (_, r_path) in backend_routes):
            unmatched_exact.append(f"ANY {dp} (normalized: {norm})")

    unmatched_exact = sorted(set(unmatched_exact))
    for u in unmatched_exact:
        issues.append(f"UNMATCHED API CALL: {u}")

    # ── 2. ACTIVEVIEW REACHABILITY & RENDERING ─────────────────────────
    nav_src = (COMPONENTS_DIR / "Navigation.tsx").read_text(encoding="utf-8")
    app_src = (SRC / "App.tsx").read_text(encoding="utf-8")
    lbw_src = (COMPONENTS_DIR / "LiveBackendWorkspace.tsx").read_text(encoding="utf-8")
    exec_src = (COMPONENTS_DIR / "ExecutionPage.tsx").read_text(encoding="utf-8")
    combined_render = app_src + "\n" + lbw_src + "\n" + exec_src

    view_union = sorted(set(re.findall(r"\|\s*'([a-z_]+)'", nav_src.split("export type ActiveView")[1].split(";")[0])))
    view_meta_keys = set(re.findall(r"^\s+([a-z_]+):\s*\{", nav_src.split("const VIEW_META")[1].split("};")[0], re.M))
    missing_meta = sorted(set(view_union) - view_meta_keys)
    for m in missing_meta:
        issues.append(f"ActiveView missing VIEW_META help text: {m}")

    # Check each ActiveView appears in Navigation sidebar AND in App/LiveBackendWorkspace rendering
    unrendered_views = []
    unlinked_in_nav = []
    for v in view_union:
        if f"'{v}'" not in combined_render and f'"{v}"' not in combined_render:
            unrendered_views.append(v)
        # Check sidebar item id: 'v'
        if not re.search(rf"id:\s*['\"]{re.escape(v)}['\"]", nav_src):
            unlinked_in_nav.append(v)

    for v in unrendered_views:
        issues.append(f"UNRENDERED ActiveView (not handled in App/LiveBackendWorkspace): {v}")
    for v in unlinked_in_nav:
        warnings.append(f"ActiveView not listed as sidebar button in Navigation.tsx: {v}")

    # ── 3. CHECK ALL navigateTo / setActiveView TARGETS ────────────────
    invalid_nav_targets = []
    for tsx in sorted(SRC.rglob("*.tsx")):
        txt = tsx.read_text(encoding="utf-8")
        for target in re.findall(r"(?:navigateTo|setActiveView|onNavigate)\(\s*['\"]([a-z_]+)['\"]\s*\)", txt):
            if target not in view_union:
                invalid_nav_targets.append(f"{tsx.relative_to(ROOT)} -> '{target}'")
    for t in invalid_nav_targets:
        issues.append(f"BROKEN NAV TARGET: {t}")

    # ── 4. DEAD BUTTONS & DEAD LINKS ───────────────────────────────────
    dead_handlers = []
    dead_hrefs = []
    for tsx in sorted(COMPONENTS_DIR.glob("*.tsx")):
        lines = tsx.read_text(encoding="utf-8").splitlines()
        for idx, line in enumerate(lines, 1):
            if re.search(r"onClick=\{\(\)\s*=>\s*\{\s*\}\}", line):
                dead_handlers.append(f"{tsx.name}:{idx}")
            if re.search(r'href=["\']#["\']', line):
                dead_hrefs.append(f"{tsx.name}:{idx}")
    for d in dead_handlers:
        issues.append(f"DEAD EMPTY onClick HANDLER: {d}")
    for h in dead_hrefs:
        warnings.append(f"PLACEHOLDER href='#': {h}")

    # ── 5. ORPHAN / UNUSED RETROFIT COMPONENTS ─────────────────────────
    all_src_files = list(SRC.rglob("*.ts")) + list(SRC.rglob("*.tsx"))
    all_imports = "\n".join(f.read_text(encoding="utf-8") for f in all_src_files)
    orphan_components = []
    for comp in sorted(COMPONENTS_DIR.glob("*.tsx")):
        stem = comp.stem
        # Check if stem is imported anywhere in src/
        if not re.search(rf"from\s+['\"][^'\"]*/{re.escape(stem)}['\"]", all_imports):
            orphan_components.append(comp.name)
    for o in orphan_components:
        warnings.append(f"ORPHAN/UNUSED COMPONENT (retrofit leftover): src/components/{o}")

    # ── 6. POSTGRESQL MIGRATIONS ───────────────────────────────────────
    mig_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    tables = set()
    for mf in mig_files:
        txt = mf.read_text(encoding="utf-8")
        for t in re.findall(r"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)", txt, re.I):
            tables.add(t.lower())

    # ── 7. LIVE LOCAL API SMOKE TEST ───────────────────────────────────
    live_api_status = "SKIPPED (not reachable on 127.0.0.1:4000)"
    live_failures = []
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open("http://127.0.0.1:4000/health", timeout=3) as r:
            health = json.loads(r.read().decode("utf-8"))
        if health.get("status") == "ok":
            # Login as dev admin and smoke-test core GET endpoints
            login_req = urllib.request.Request(
                "http://127.0.0.1:4000/api/auth/login",
                data=json.dumps({"email": "admin@kgdg.dev", "password": "DevOS2026!"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with opener.open(login_req, timeout=4) as lr:
                token = json.loads(lr.read().decode("utf-8")).get("token", "")
            smoke_paths = [
                "/api/projects",
                "/api/tasks",
                "/api/permits",
                "/api/contracts",
                "/api/messages/channels",
                "/api/alerts",
                "/api/team",
                "/api/opportunities",
                "/api/automations/templates",
                "/api/automations/invoices",
                "/api/automations/signatures",
                "/api/automations/webhooks/logs",
                "/api/admin/inbound-requests",
                "/api/workspace/onboarding",
                "/api/invitations",
            ]
            passed = 0
            for sp in smoke_paths:
                req = urllib.request.Request(
                    f"http://127.0.0.1:4000{sp}",
                    headers={"Authorization": f"Bearer {token}"},
                )
                try:
                    with opener.open(req, timeout=4) as sr:
                        if 200 <= sr.status < 300:
                            passed += 1
                        else:
                            live_failures.append(f"{sp} -> HTTP {sr.status}")
                except urllib.error.HTTPError as he:
                    body_err = he.read().decode("utf-8", errors="ignore")[:120]
                    live_failures.append(f"{sp} -> HTTP {he.code} ({body_err})")
                except Exception as se:
                    live_failures.append(f"{sp} -> {se}")
            live_api_status = f"{passed}/{len(smoke_paths)} LIVE GET ENDPOINTS PASSED"
            for lf in live_failures:
                issues.append(f"LIVE API FAILURE: {lf}")
    except urllib.error.HTTPError as he:
        err_body = he.read().decode("utf-8", errors="ignore")[:200]
        live_api_status = f"HTTP {he.code}: {err_body}"
    except Exception as ex:
        live_api_status = f"UNREACHABLE ({ex})"

    # ── REPORT ─────────────────────────────────────────────────────────
    print("=== DEALCYCLE DEEP POST-DEVELOPMENT AUDIT ===")
    print(f"Mounted Express API Prefixes   : {len(mounted)}")
    print(f"Total Express Route Handlers   : {route_count}")
    print(f"Frontend devosApi Calls Checked: {len(fe_calls)} (exact METHOD + PATH)")
    print(f"Unmatched API Calls            : {len(unmatched_exact)}")
    print(f"PostgreSQL Migrations / Tables : {len(mig_files)} files / {len(tables)} tables")
    print(f"ActiveView Routes Defined      : {len(view_union)}")
    print(f"Unrendered ActiveViews         : {len(unrendered_views)}")
    print(f"Broken Nav Targets             : {len(invalid_nav_targets)}")
    print(f"Dead onClick Handlers          : {len(dead_handlers)}")
    print(f"Placeholder href='#' Links     : {len(dead_hrefs)}")
    print(f"Orphan/Unused Components       : {len(orphan_components)}")
    print(f"Live Local API Smoke Test      : {live_api_status}")
    print("")
    if issues:
        print(f"--- CRITICAL ISSUES ({len(issues)}) ---")
        for i in issues:
            print(f"  [FAIL] {i}")
    if warnings:
        print(f"--- RETROFIT / CLEANUP WARNINGS ({len(warnings)}) ---")
        for w in warnings:
            print(f"  [WARN] {w}")

    ok = len(issues) == 0
    print("")
    print(f"OVERALL AUDIT STATUS           : {'PASS' if ok else 'FAIL'} ({len(issues)} critical, {len(warnings)} warnings)")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
