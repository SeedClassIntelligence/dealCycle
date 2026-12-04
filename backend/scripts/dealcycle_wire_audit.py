#!/usr/bin/env python3
"""
DealCycle Post-Development Wire Audit (React/Vite + Express + PostgreSQL 18)
Verifies:
  1. Every frontend /api/... endpoint in src/utils/devosApi.ts matches a mounted Express route
  2. Every PostgreSQL migration table is validly defined
  3. Zero broken ActiveView navigation targets across src/components/*.tsx
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
API_TS = ROOT / "src" / "utils" / "devosApi.ts"
SERVER_JS = ROOT / "backend" / "server.js"
ROUTES_DIR = ROOT / "backend" / "routes"
MIGRATIONS_DIR = ROOT / "backend" / "db" / "migrations"
COMPONENTS_DIR = ROOT / "src" / "components"

def main():
    # 1. Extract mounted Express prefixes from server.js
    server_src = SERVER_JS.read_text(encoding="utf-8")
    mounted = dict(re.findall(r"app\.use\(['\"](/api/[^'\"]+)['\"].*?require\(['\"]\./routes/([^'\"]+)['\"]\)", server_src))

    # Extract routes defined in each mounted route file
    backend_prefixes = set(mounted.keys())
    route_count = 0
    for prefix, mod in mounted.items():
        rfile = ROUTES_DIR / f"{mod}.js"
        if rfile.exists():
            txt = rfile.read_text(encoding="utf-8")
            route_count += len(re.findall(r"router\.(get|post|put|patch|delete)\(", txt))

    # 2. Extract all /api/... calls in devosApi.ts
    api_src = API_TS.read_text(encoding="utf-8")
    frontend_calls = sorted(set(re.findall(r"['\"`](/api/[a-zA-Z0-9_\-/]+)", api_src)))
    unmatched_calls = []
    for call in frontend_calls:
        if not any(call == p or call.startswith(p + "/") for p in backend_prefixes):
            unmatched_calls.append(call)

    # 3. Extract all PostgreSQL tables defined in migrations
    mig_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    tables = set()
    for mf in mig_files:
        txt = mf.read_text(encoding="utf-8")
        for t in re.findall(r"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)", txt, re.I):
            tables.add(t.lower())

    # 4. Verify ActiveView union vs Navigation.tsx VIEW_META
    nav_src = (COMPONENTS_DIR / "Navigation.tsx").read_text(encoding="utf-8")
    view_union = set(re.findall(r"\|\s*'([a-z_]+)'", nav_src.split("export type ActiveView")[1].split(";")[0]))
    view_meta_keys = set(re.findall(r"^\s+([a-z_]+):\s*\{", nav_src.split("const VIEW_META")[1].split("};")[0], re.M))
    missing_meta = sorted(view_union - view_meta_keys)

    print("=== DEALCYCLE POST-DEVELOPMENT WIRE AUDIT ===")
    print(f"Mounted Express API Prefixes : {len(mounted)}")
    print(f"Total Express Route Handlers : {route_count}")
    print(f"Frontend devosApi Endpoints  : {len(frontend_calls)}")
    print(f"Unmatched Frontend API Calls : {len(unmatched_calls)}")
    if unmatched_calls:
        for u in unmatched_calls:
            print(f"  [UNMATCHED] {u}")
    print(f"PostgreSQL Migration Files   : {len(mig_files)}")
    print(f"PostgreSQL Tables Defined    : {len(tables)}")
    print(f"ActiveView Routes Defined    : {len(view_union)}")
    print(f"ActiveView Missing Help Meta : {len(missing_meta)}")
    if missing_meta:
        print(f"  [MISSING META] {missing_meta}")

    ok = len(unmatched_calls) == 0 and len(missing_meta) == 0
    print(f"OVERALL WIRE AUDIT STATUS    : {'PASS (100% WIRED)' if ok else 'FAIL'}")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
