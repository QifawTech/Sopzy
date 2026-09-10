# Sopzy — Agent Handoff

SaaS restaurant/cafe POS. Owner works daily: develop locally, ship to production
with scripts. Read this whole file before doing anything.

## Repo layout

- `restaurant-app-backend-new-master/` — FastAPI + MongoDB (Motor/Beanie). Run root: `app.main:app`.
- `restaurant-app-react-frontend-master/` — React + Vite + Tailwind + recharts.
- `customer_app/`, `delivery_app/` — Flutter apps. Out of the daily flow; touch only when asked.
- Root scripts (PowerShell, cross-platform via `pwsh`): `dev-backend.ps1`,
  `dev-frontend.ps1`, `deploy-frontend.ps1`, `deploy-backend.ps1`, `deploy-all.ps1`.

## How the owner works (follow strictly)

1. **Explain first, then wait for an explicit "yes".** For any change: say what you
   found, what you propose, which files. Do nothing until he confirms.
2. **Minimal diffs.** Only the files needed. Never refactor unrelated code.
3. **Verify by running.** Backend change → hit the local API. Frontend change →
   `npx tsc --noEmit`. Deploy change → syntax-check + (for backend) full deploy proof.
4. **Revert on request.** Keep changes isolated so `git checkout -- <file>` restores
   prior behavior. If he says "revert", do it, no debate.
5. **Simple language.** Short sentences, concrete numbers, no jargon. Show proof
   (command output), not claims.
6. **Never commit/push unless explicitly asked.** Never print secrets.

## Daily commands

```powershell
.\dev-backend.ps1     # terminal 1: API http://localhost:8000 (self-checks uv, Mongo, port, venv)
.\dev-frontend.ps1    # terminal 2: app http://localhost:5173 (writes localhost .env itself)
.\deploy-all.ps1      # ship frontend + backend to production
.\deploy-frontend.ps1 # frontend only (S3 + CloudFront)
.\deploy-backend.ps1  # backend only (ECR + ECS, ends with API health proof)
```

- MongoDB must run on `127.0.0.1:27017` before the backend starts.
- Local ports: backend `8000`, frontend `5173`. Production backend is `8080` on ECS.
- One backend at a time (port 8000). Stuck process: `Stop-Process -Name python -Force` (Windows).
- Local test login: `testcafe` / `testcafe` (exists in LOCAL db only, store `6a9d3a5406ca642cf1f24dac`).
- Never hand-edit any `.env`. Dev scripts write localhost values; deploy scripts
  force production values. Never `npm run build` by hand for production.

## Production (AWS account 359238618631, region ap-south-2)

- Frontend: `https://www.sopzy.in` ← S3 `restaurant-app-frontend-new/` + CloudFront
  `E2IKTKE55IIYPW` (invalidation takes 5–10 min to propagate — not a failure).
- Backend: `https://api.sopzy.in/` ← ECS cluster `restaurant-app-cluster`,
  service `restaurant-app-task-service-1`, task family `restaurant-app-task`,
  ECR repo `restaurant-app-backend`.
- Backend prod env (Mongo Atlas URI, JWT secret, etc.) lives in the **ECS task
  definition**, not in any file. Local `.env` is gitignored and never shipped
  (Docker image copies only `app/`).
- Deploy flow: zip source → S3 `restaurant-app-build-artifacts-359238618631/build.zip`
  (CodeBuild's source) → CodeBuild project `restaurant-app-backend-build` with
  deterministic `IMAGE_TAG` override → verify tag in ECR → new task revision →
  rolling deploy → API health check.

## Paid-for lessons (do not regress)

1. **Zip separators.** `Compress-Archive` writes `app\main.py`. Linux extractors keep
   that literally → no `app/` dir → Docker `COPY app` fails. `deploy-backend.ps1`
   rewrites entries to forward slashes and verifies `app/main.py` pre-upload.
2. **CodeBuild's YAML parser is fragile.** No `(...)` subshells or `!` in
   `buildspec.yml` commands — both caused `YAML_FILE_ERROR` failed builds. Keep
   commands to `echo/cd/test -f`-free simple forms; `if [ ... ]; then ...; fi`
   without `!` is OK (used for IMAGE_TAG fallback).
3. **Deterministic image tag.** The tag is generated in `deploy-backend.ps1` and
   passed via `--environment-variables-override`. Never guess "latest tag" from ECR.
4. **Cash accounting.** `cash_amount` stores TENDERED cash (includes change).
   Dashboard cash leg must use `order_total` for pure-cash orders
   (see `dashboard_service.py` cash pipeline). UPI leg uses `upi_amount`.
5. **Dashboard has no status filter.** Held/unpaid orders count in sales and splits.
   Known; changing it reshapes all dashboard numbers — owner's call.
6. **Latent `upi` vs `upi_qr` mismatch.** `collect-payment` and the cash pipeline
   match `"upi"`; the create schema allows `"upi_qr"`. Frontend currently sends
   `"upi"`, so it works — but a `"upi_qr"` order would land in the cash box.
7. **Docker layout.** Image must keep `app` importable: `COPY app /code/app` +
   `WORKDIR /code` + `CMD uvicorn app.main:app`. `WORKDIR /app` + `main:app`
   breaks `from app.api...` imports.

## Mac notes

- Install: `xcode-select --install`, brew, `brew install python@3.12 uv node awscli
  powershell`, MongoDB via `mongodb/brew` tap + `brew services start`, then
  `aws configure` (region `ap-south-2`) and `git clone`.
- Run everything with `pwsh` (`pwsh -File .\dev-backend.ps1` or `./script` from pwsh).
- venv python is `.venv/bin/python` here (scripts handle it via `--python` flag).
