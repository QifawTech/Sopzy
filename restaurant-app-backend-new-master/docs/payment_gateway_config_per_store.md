# Move PhonePe Credentials from Global Config to Per-Store

## Context

The app is SaaS/multi-tenant — each store is a separate merchant with their own PhonePe account. Currently PhonePe credentials are stored globally in `.env`/`config.py`. They need to move into the Store document so each store admin can configure their own payment gateway.

---

## Files to Modify

### 1. `app/models/database.py` — Add PhonePe fields to Store

Add 6 optional fields to `Store`:

```python
payment_gateway: str = "phonepe"
phonepe_client_id: str | None = None
phonepe_client_secret: str | None = None
phonepe_client_version: int | None = None
phonepe_env: str | None = None
phonepe_callback_username: str | None = None
phonepe_callback_password: str | None = None
```

### 2. `app/models/schemas.py` — Add payment config schema + update StoreUpdate

Add new schema:

```python
class PaymentConfigUpdate(BaseModel):
    payment_gateway: str = "phonepe"
    phonepe_client_id: str
    phonepe_client_secret: str
    phonepe_client_version: int = 1
    phonepe_env: str = "SANDBOX"
    phonepe_callback_username: str
    phonepe_callback_password: str
```

### 3. `app/services/store_service.py` — Add `update_payment_config` function

```python
async def update_payment_config(store_id: str, config: PaymentConfigUpdate) -> Store:
    # find store, set fields, save
```

### 4. `app/api/v1/store.py` — Add payment config endpoint + exclude secrets from responses

Add endpoint:

- `PATCH /store/{store_id}/payment-config` (store admin auth) — saves PhonePe credentials

Update `get_store_public` to keep excluding sensitive fields (already does — manual dict).

Update `get_store_admin` to exclude `phonepe_client_secret` and `phonepe_callback_password` from response — return a dict instead of raw `Store`. Or better: return full Store but document that the admin panel needs all fields. The admin already sees `admin_password` hash via this endpoint, so returning PhonePe config is consistent. Keep as-is.

Update `list_stores` — already returns a manual dict without sensitive fields. No change needed.

### 5. `app/services/payment_service.py` — Read credentials from Store instead of global config

- Remove `_get_phonepe_client()` singleton (can't cache per-store)
- Add `_get_phonepe_client_for_store(store: Store)` that reads credentials from the Store document
- Validate that store has PhonePe configured, raise 400 if not
- Update `initiate_payment()` — already fetches store, pass it to new client function
- Update `check_payment_status()` — needs to fetch store from order, pass to client function
- Update `handle_webhook()` — needs to fetch store from order, use store's callback credentials

### 6. `app/core/config.py` — Remove PhonePe settings

Remove all 6 `phonepe_*` fields from `Settings` class.

### 7. `.env` and `.env.example` — Remove PhonePe env vars

Remove all `PHONEPE_*` lines.

---

## Implementation Order

1. `app/models/database.py` — add fields to Store
2. `app/models/schemas.py` — add PaymentConfigUpdate schema
3. `app/services/store_service.py` — add update_payment_config
4. `app/api/v1/store.py` — add payment config endpoint
5. `app/services/payment_service.py` — refactor to use store credentials
6. `app/core/config.py` — remove PhonePe settings
7. `.env.example` — remove PhonePe vars

## Verification

1. `uv run ruff format --check .` — passes
2. `uv run ruff check .` — passes
3. `uv run mypy app/ --ignore-missing-imports` — passes
4. Test flow:
   - `PATCH /store/{store_id}/payment-config` with PhonePe credentials (store admin token)
   - Create order → `POST /payments/initiate` → verify it uses store's credentials
   - `GET /store/{store_id}` (public) — verify no PhonePe fields leaked
