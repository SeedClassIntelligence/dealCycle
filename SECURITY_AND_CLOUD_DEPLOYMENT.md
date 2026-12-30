# DealCycle Institutional Security, Managed Cloud Hosting & Email DNS Runbook

## 1. Live Security Controls Enforced in Production
- **Full-Site Invite-Only Passcode Wall:** Every public and private route on `dealcycle.co` requires a verified access passcode before rendering UI or making API requests.
- **Strict Per-User JWT + RBAC (`OPEN_ACCESS_MODE = false`):** Zero hardcoded admin passwords or automatic guest logins exist in the frontend bundle. Users authenticate per account via bcrypt-12 hashed credentials (`POST /api/auth/login`), self-serve isolated tenant provisioning (multi-tenant only), or 7-day admin invitations (`?invite=`).
- **PostgreSQL 18 Tenant Isolation:** Every project, pipeline deal, CRM organization, budget line, draw, contract, permit, invoice, document asset, and audit event is strictly scoped by `organization_id` resolved server-side from verified memberships.
- **Immutable Financial Audit Ledger:** `audit_events` is protected by PostgreSQL `NO UPDATE` / `NO DELETE` triggers plus canonical SHA-256 hash chaining (`GET /api/audit/verify` and `GET /api/audit/export.csv`).
- **Zero-Data-Retention (ZDR) AI Routing:** Cycle AI routes through OpenRouter ZDR providers with strict tenant project isolation.

---

## 2. Move Backend + PostgreSQL Off Local PC to Managed Cloud (10 Minutes)
The repository includes production container and platform manifests:
- `backend/Dockerfile` (Node 22 Alpine, non-root user, `/health` check)
- `railway.json` (1-click Railway deployment)
- `render.yaml` (1-click Render Blueprint with Managed PostgreSQL)

### Option A — Railway (Fastest 1-Click Setup)
1. Create a new Railway project → **Deploy from GitHub repo** (`SeedClassIntelligence/dealCycle`, branch `SeedClassIntelligence-DEALCYCLE-1`). Railway auto-detects `railway.json` + `backend/Dockerfile`.
2. Add a **Managed PostgreSQL** service inside the same Railway project (enables automated daily backups + SSL).
3. Copy these environment variables onto the `dealcycle-api` service:
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`
   - `PORT=4000`
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `FRONTEND_URL=https://dealcycle.co,https://www.dealcycle.co`
   - `FEEDBACK_FROM_EMAIL=development@dealcycle.co`
   - `JWT_SECRET=<64-char random hex>`
   - `JWT_EXPIRES_IN=12h`
   - `SITE_ACCESS_PASSCODE=DEALCYCLE-849`
   - `KGDG_ACCESS_PASSCODE=KGDG-5710`
   - `CENSUS_API_KEY=<existing key>`
4. Migrate your existing local Postgres data once:
   ```powershell
   pg_dump "$env:LOCAL_DATABASE_URL" --no-owner --no-acl | psql "$env:RAILWAY_DATABASE_URL"
   ```
5. In Cloudflare DNS (`dealcycle.co`), replace the `api.dealcycle.co` tunnel CNAME with a proxied CNAME pointing to your Railway custom domain (`api.dealcycle.co` added in Railway service settings). Stop the local Windows tunnel once live.

---

## 3. Enable Durable Cloud Document Storage (Cloudflare R2)
`backend/services/objectStorage.js` natively supports Cloudflare R2 / AWS S3 using SigV4 signing:
1. Create an R2 bucket in Cloudflare (e.g., `dealcycle-vault-prod`, private access only).
2. Create an R2 API Token (Object Read & Write scoped to `dealcycle-vault-prod`).
3. Add these 4 env vars to your cloud backend:
   - `R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com`
   - `R2_BUCKET=dealcycle-vault-prod`
   - `R2_ACCESS_KEY_ID=<key>`
   - `R2_SECRET_ACCESS_KEY=<secret>`
4. Verify in **Team & Role Admin → Audit Ledger → Infrastructure Readiness**: Document Storage flips automatically from `Local Storage (R2/S3 Ready)` to `CLOUDFLARE-R2`.

---

## 4. Authenticate Outbound Email (`development@dealcycle.co` SPF / DKIM / DMARC)
`backend/services/emailService.js` natively supports **Resend** (`RESEND_API_KEY`) or **Postmark** (`POSTMARK_API_TOKEN`):
1. Add `dealcycle.co` in Resend → copy the provided `DKIM` TXT, `SPF` TXT/MX (`send.dealcycle.co`), and add `_dmarc.dealcycle.co` TXT (`v=DMARC1; p=quarantine; rua=mailto:development@dealcycle.co`).
2. Add the DNS records in Cloudflare DNS (`DNS only` / gray cloud for mail records).
3. Set `RESEND_API_KEY=re_...` on the backend service.
4. Verify in **Team & Role Admin → Infrastructure Readiness**: Outbound Email Auth flips automatically to `RESEND Live`.
