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

## Production (AWS account 053672718028, region ap-south-2)

- Company AWS team user `Asmi_aws1` manages the account; our user is
  `Rasheed_aws1` (admin via `aws_engineers` group). Old account 359238618631 is
  empty — do not use it.
- Frontend: `https://www.sopzy.in` = **AWS Amplify Hosting** app `restaurant-app-frontend`
  (appId `d2t455m585li5s`, branch `main`, region `ap-south-1`). Domain `www.sopzy.in`
  → Amplify-managed CloudFront `d1p4io3fv3ygop.cloudfront.net` (not listed in the
  CloudFront API — that's normal). Deploy = `deploy-frontend.ps1` builds locally,
  zips `dist/`, uploads via `aws amplify create-deployment` + `start-deployment`.
  Legacy S3 bucket `restaurant-app-frontend-new-053672718028` is unused.
- Backend: `https://api.sopzy.in/` ← ALB `restaurant-app-alb` → ECS cluster
  `restaurant-app-cluster`, service `restaurant-app-task-service-1`, task family
  `restaurant-app-backend`, container `restaurant-app-container:8080`, ECR repo
  `restaurant-app-backend` (`053672718028.dkr.ecr.ap-south-2.amazonaws.com`).
  Cert `*.sopzy.in` in ACM ap-south-2. Log group `/ecs/restaurant-app-backend`.
- Backend prod env (Mongo Atlas URI, JWT secret, `MENU_IMAGES_BUCKET`, PhonePe, voice
  token, etc.) lives in the **ECS task definition**, not in any file. Local `.env`
  is gitignored and never shipped (Docker image copies only `app/`).
- Images bucket: `restaurant-app-menu-files-053672718028` (public-read via bucket
  policy; task role `restaurant-app-task-role` → policy `restaurant-app-s3-access`).
  Old bucket name `restaurant-app-menu-files` no longer exists (name taken globally,
  cannot recreate). DB URLs were rewritten to the suffixed bucket on 2026-12-21.
- Deploy flow (no CodeBuild project exists in this account): `deploy-backend.ps1`
  builds Docker locally → `aws ecr get-login-password` → `docker push` tag+latest →
  verify tag in ECR → register task def from current revision with exact tag →
  update ECS service → wait rollout → API health check. Docker must be running.
  Both deploy scripts verify `aws sts get-caller-identity` account is `053672718028`.

## Paid-for lessons (do not regress)

1. **Zip separators.** `Compress-Archive` writes `app\main.py`. Linux extractors keep
   that literally → no `app/` dir → Docker `COPY app` fails. `deploy-backend.ps1`
   rewrites entries to forward slashes and verifies `app/main.py` pre-upload.
2. **CodeBuild's YAML parser is fragile.** No `(...)` subshells or `!` in
   `buildspec.yml` commands — both caused `YAML_FILE_ERROR` failed builds. Keep
   commands to `echo/cd/test -f`-free simple forms; `if [ ... ]; then ...; fi`
   without `!` is OK (used for IMAGE_TAG fallback).
3. **Deterministic image tag.** The tag is generated in `deploy-backend.ps1`, used for
   the local Docker build/push, and written into the task definition. Never guess
   "latest tag" from ECR. CodeBuild is retired in the new account (buildspec.yml is
   kept updated in case the AWS team recreates the project).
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

## Settlements (locked rules)

- Customer pays items + GST + delivery + GST on the delivery fee **plus** the
  online payment gateway fee and GST on that fee. Says "settlements change: ..."
  to revise.
- Delivery GST: super admin sets `delivery_gst_percent` (default 18%). It applies
  only when the customer pays a delivery fee; free delivery and delivery coupons
  have zero delivery GST. `delivery_fee` stays the full rider gross, so rider
  payout is unchanged. Store settlements are unchanged. Delivery GST is included
  in `order_total`, so dashboard gross sales include it.
- Gateway fee is grossed up so the gateway settles exactly the order amount.
  Super admin sets `pg_fee_percent` (default 0%) and `gateway_gst_percent`
  (default 18%). Fee applies only to the online amount after coupon/wallet.
- Store: items + GST − 10% commission − 18% GST on commission − transfer fee
  (+GST) − refunds. No PG deduction from new store settlements.
- Rider: delivery fee − 10% commission − TDS (0 now). No PG/transfer deductions;
  Sopzy absorbs the rider transfer fee.
- One `Settlement` per store child + one per rider/group. Rates snapshotted at
  payment. Pending rows refresh refunds, repricing and rider assignment on read.
  Legacy PG columns stay for history only and are not shown/applied.
- Files: `app/services/settlement_service.py`, `app/api/v1/settlements.py`,
  `Settlement` in `app/models/database.py`; UI `/admin/settlements` and
  `/store-admin/settlements`.

## Mac notes

- Install: `xcode-select --install`, brew, `brew install python@3.12 uv node awscli
  powershell`, MongoDB via `mongodb/brew` tap + `brew services start`, then
  `aws configure` (region `ap-south-2`) and `git clone`.
- Run everything with `pwsh` (`pwsh -File .\dev-backend.ps1` or `./script` from pwsh).
- venv python is `.venv/bin/python` here (scripts handle it via `--python` flag).
