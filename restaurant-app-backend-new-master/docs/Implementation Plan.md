# Implementation Plan: Restaurant App Backend (New)

## Context

Rebuilding the restaurant app backend (`Backend`) into `Backend_New` with three key changes:

1. **uv** instead of pip for package management
2. **Custom JWT auth** (access + refresh tokens) instead of `fastapi-users` library — based on the auth reference project at `D:\Vertacx\Maatrum\Backend\document-agent-poc-backend`
3. **Strict adherence to CLAUDE.md** guidelines (TDD, Pydantic, type hints, async, dependency injection)
4. **Rate limiting** on auth endpoints via `slowapi`

Database remains **MongoDB with Beanie ODM**. All original features preserved (stores, menu, quotes, orders, QR codes, CSV/Excel import). No Redis for now.

---

## Consolidated User Model

Original User fields + reference project fields merged:

| Field                   | Source    | Type                        |
| ----------------------- | --------- | --------------------------- |
| `email`                 | both      | `EmailStr`                  |
| `username`              | reference | `str`                       |
| `password_hash`         | reference | `str` (bcrypt)              |
| `is_active`             | both      | `bool` (default True)       |
| `is_verified`           | original  | `bool` (default False)      |
| `is_store_admin`        | original  | `bool` (default False)      |
| `is_super_admin`        | original  | `bool` (default False)      |
| `store`                 | original  | `PydanticObjectId \| None`  |
| `refresh_token_hash`    | reference | `str \| None` (bcrypt hash) |
| `refresh_token_expires` | reference | `datetime \| None`          |
| `created_at`            | reference | `datetime \| None`          |
| `updated_at`            | reference | `datetime \| None`          |
| `last_login`            | reference | `datetime \| None`          |

---

## Phase 1: Project Scaffolding (~17 files)

**Files to create:**

- `pyproject.toml` — uv project manifest with all dependencies
- `.env.example` — environment variable template
- `.gitignore` — standard Python ignores
- `__init__.py` files for all packages: `app/`, `app/api/`, `app/api/v1/`, `app/core/`, `app/models/`, `app/services/`, `app/utils/`, `tests/`, `tests/unit/`, `tests/integration/`

**Key dependencies:**

```
fastapi, uvicorn[standard], motor, beanie, pydantic, pydantic-settings,
python-jose[cryptography], bcrypt, passlib[bcrypt], python-multipart,
python-dotenv, qrcode[pil], pillow, pandas, openpyxl, slowapi, email-validator
Dev: pytest, pytest-asyncio, httpx, ruff, mypy, hypothesis
```

**Config:** `app/core/config.py` — `pydantic-settings` BaseSettings loading from `.env`

- `mongodb_string`, `database_name`, `jwt_secret`, `jwt_algorithm`, `access_token_expire_minutes`, `refresh_token_expire_days`, `frontend_app_url`, `cors_origins`

---

## Phase 2: Database Models & Schemas (2 files)

### `app/models/database.py` — Beanie Document models

- **User** — consolidated model (see table above), replaces `BeanieBaseUser`
- **Store** — same fields as original (name, store_id, email, address, phone, gstin, logo, type, upi_id, admin_username, admin_password, status, store_url, qr_code)
- **MenuCategory** — name, description, image, store, status
- **MenuItem** — name, description, price (int), image, category, store, status
- **Quote** — quote_id, store, items (list[QuoteItem]), total, status, created_at
- **Order** — order_id, quote_id, store, items (list[OrderItem]), total, status, payment_status, payment_method, transaction_id, order_type, created_at
- **QuoteItem / OrderItem** — embedded BaseModel (menu_item, name, price, quantity)

### `app/models/schemas.py` — Pydantic request/response schemas

- Auth: `UserCreate`, `UserLogin`, `UserResponse`, `TokenResponse`, `TokenWithUser`, `RefreshTokenRequest`
- Store: `StoreCreate`, `StoreUpdate`, `StoreResponse`
- Menu: `MenuItemCreate`, `MenuItemUpdate`, `MenuItemResponse`, `MenuCategoryCreate`, `MenuCategoryResponse`
- Quote: `QuoteCreateRequest`, `QuoteClearRequest`, `QuoteItemRemoveRequest`
- Order: `OrderCreateRequest`, `OrderStatusUpdate`, `OrderResponse`

---

## Phase 3: Security & Auth Dependencies (2 files + 1 test file)

### `app/core/security.py` — pure functions, no DB access

- `get_password_hash(password) -> str`
- `verify_password(plain, hashed) -> bool`
- `create_access_token(subject, secret, algorithm, expires_minutes) -> str`
- `verify_access_token(token, secret, algorithm) -> dict`
- `create_refresh_token() -> str` (secrets.token_urlsafe)
- `get_token_hash(token) -> str` (bcrypt hash for storage)
- `verify_token_hash(token, hashed) -> bool`

### `app/api/dependencies.py` — FastAPI dependency injection

- `get_current_user(credentials) -> User` — decode JWT, lookup user
- `get_current_active_user(user) -> User` — check is_active
- `get_current_store_admin(user) -> User` — check is_store_admin
- `get_current_super_admin(user) -> User` — check is_super_admin

### `tests/unit/test_security.py` — TDD: write first, then implement security.py

- Password hash roundtrip, token creation/verification, refresh token hash roundtrip
- Property-based test with Hypothesis

---

## Phase 4: Service Layer (5 files)

### `app/services/user_service.py`

- `create_user`, `authenticate_user`, `store_refresh_token`, `get_user_by_refresh_token`, `revoke_refresh_token`, `get_user_by_id`, `get_user_by_email`

### `app/services/store_service.py`

- `create_store` (validates uniqueness, hashes admin password, generates slug/QR, creates admin user), `get_store`, `get_stores`, `update_store`, `patch_store`

### `app/services/menu_service.py`

- `get_menu_items`, `get_menu_categories`, `get_items_by_category`, `create_menu_item`, `update_menu_item`, `patch_menu_item`, `create_menu_category`

### `app/services/order_service.py`

- `create_order`, `get_orders_by_store`, `get_today_orders`, `get_order_by_id`, `get_orders_by_date`, `get_orders_by_date_range`, `filter_orders`, `update_order_status`

### `app/services/quote_service.py`

- `create_or_update_quote`, `clear_quote`, `remove_item_from_quote`

---

## Phase 5: Utilities (2 files + 1 test file)

### `app/utils/qr_code.py`

- `generate_store_id(store_name) -> str` — slug generation
- `generate_qr_code(data) -> str` — base64 QR code
- Ported from original `app/utils.py`

### `app/utils/menu_import.py`

- `MenuImporter` class — CSV/Excel import logic
- Ported from original `app/menu_import.py`

### `tests/unit/test_qr_code.py` — TDD: write first

---

## Phase 6: API Route Handlers (5 files)

### `app/api/v1/auth.py` — rate-limited auth endpoints

| Endpoint                     | Rate Limit | Description                          |
| ---------------------------- | ---------- | ------------------------------------ |
| `POST /api/v1/auth/register` | 3/min      | Register new user → returns tokens   |
| `POST /api/v1/auth/login`    | 5/min      | Login → returns tokens + user        |
| `POST /api/v1/auth/refresh`  | 10/min     | Refresh tokens (rotation)            |
| `POST /api/v1/auth/logout`   | —          | Revoke refresh token (requires auth) |
| `GET /api/v1/auth/me`        | —          | Get current user (requires auth)     |

### `app/api/v1/store.py` — all store endpoints (10 endpoints, same as original)

### `app/api/v1/menu.py` — all menu endpoints (8 endpoints, same as original)

### `app/api/v1/orders.py` — all order endpoints (8 endpoints, same as original)

### `app/api/v1/quotes.py` — all quote endpoints (3 endpoints, same as original)

All endpoints prefixed under `/api/v1/`.

---

## Phase 7: App Entry Point (2 files)

### `app/main.py`

- FastAPI app with async lifespan (Motor client + Beanie init)
- CORS middleware
- slowapi rate limiting middleware
- Router registration (auth, store, menu, orders, quotes)
- `/health` endpoint

### `main.py` (root)

- `uvicorn.run("app.main:app", ...)`

---

## Phase 8: Integration Tests (6 files)

### `tests/conftest.py` — shared fixtures

- `httpx.AsyncClient` with `ASGITransport`
- Test MongoDB setup/teardown
- Helper fixtures (test user, test store)

### `tests/integration/test_auth.py` — full auth flow tests

### `tests/integration/test_store.py` — store CRUD tests

### `tests/integration/test_menu.py` — menu CRUD tests

### `tests/integration/test_orders.py` — order flow tests

### `tests/integration/test_quotes.py` — quote flow tests

---

## Key Architectural Differences from Original

| Aspect            | Original (Backend)          | New (Backend_New)                           |
| ----------------- | --------------------------- | ------------------------------------------- |
| Auth library      | `fastapi-users`             | Custom JWT + refresh tokens                 |
| User model        | `BeanieBaseUser` subclass   | Plain Beanie `Document`                     |
| API prefix        | root (`/auth/jwt/login`)    | versioned (`/api/v1/auth/login`)            |
| Package manager   | pip + requirements.txt      | uv + pyproject.toml                         |
| Config            | `os.getenv()` scattered     | `pydantic-settings` centralized             |
| Code organization | All in `app/` flat          | Layered: models → services → routes         |
| Rate limiting     | None                        | slowapi on auth endpoints                   |
| Refresh tokens    | None (1-hour JWT only)      | Opaque tokens, bcrypt-hashed, with rotation |
| User fields       | No refresh_token/last_login | Consolidated with refresh_token, last_login |

---

## File Count Summary

| Category                        | Count                                              |
| ------------------------------- | -------------------------------------------------- |
| Package markers (`__init__.py`) | 10                                                 |
| Config/setup files              | 3 (`pyproject.toml`, `.env.example`, `.gitignore`) |
| Core modules                    | 2 (`config.py`, `security.py`)                     |
| Models                          | 2 (`database.py`, `schemas.py`)                    |
| Services                        | 5                                                  |
| Utilities                       | 2                                                  |
| API routes                      | 5                                                  |
| Dependencies                    | 1 (`dependencies.py`)                              |
| Entry points                    | 2 (`main.py`, `app/main.py`)                       |
| Test files                      | 9 (1 conftest + 3 unit + 5 integration)            |
| **Total**                       | **~41 files**                                      |

---

## Implementation Order

```
Phase 1 (scaffolding)      → start here
Phase 2 (models/schemas)   → depends on Phase 1
Phase 3 (security + deps)  → TDD: test first, then implement
Phase 4 (services)         → depends on Phases 2, 3
Phase 5 (utilities)        → TDD: test first, then implement
Phase 6 (routes)           → depends on Phases 4, 5
Phase 7 (app entry point)  → depends on Phase 6
Phase 8 (integration tests)→ depends on Phase 7
```

---

## Verification

1. `uv run ruff format --check .` — formatting passes
2. `uv run ruff check .` — linting passes
3. `uv run mypy .` — type checking passes
4. `uv run pytest tests/unit/` — unit tests pass
5. `uv run pytest tests/integration/` — integration tests pass (requires local MongoDB)
6. Manual: `uv run python main.py` → hit `/health`, register, login, refresh, CRUD operations
