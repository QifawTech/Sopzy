# PhonePe UPI Payment Gateway Integration

## Context

The restaurant app backend has a complete order system with `payment_method`, `payment_status`, and `transaction_id` fields but no actual payment gateway. The user wants to integrate PhonePe so that customers see UPI app options (GPay, PhonePe, etc.), get redirected to their chosen app, complete payment, and return to the restaurant app with a success confirmation.

**Approach**: Use the official `phonepe_sdk` Python package with Standard Checkout flow (which shows UPI app options). Sandbox credentials for development.

---

## Payment Flow

```
1. POST /api/v1/orders/create  (existing — payment_method: "online")
2. POST /api/v1/payments/initiate  {order_id}  → returns checkout_url
3. Frontend redirects user to checkout_url (PhonePe page with UPI apps)
4. User selects GPay/PhonePe/etc → completes payment
5. PhonePe redirects user → {frontend_url}/shop/{store_id}/payment-status?orderId=...
6. GET /api/v1/payments/status/{order_id}  → returns payment_status
7. POST /api/v1/payments/webhook  (PhonePe calls this async to confirm)
```

---

## Files to Modify

### 1. `pyproject.toml` — Add phonepe_sdk dependency

Add to `[project] dependencies`:

```
"phonepe_sdk",
```

Add custom index for uv:

```toml
[[tool.uv.index]]
url = "https://phonepe.mycloudrepo.io/public/repositories/phonepe-pg-sdk-python"
name = "phonepe"
```

Add `phonepe.*` to mypy `ignore_missing_imports` overrides.

### 2. `app/core/config.py` — Add PhonePe settings

```python
# PhonePe Payment Gateway
phonepe_client_id: str = ""
phonepe_client_secret: str = ""
phonepe_client_version: int = 1
phonepe_env: str = "SANDBOX"           # "SANDBOX" or "PRODUCTION"
phonepe_callback_username: str = ""
phonepe_callback_password: str = ""
phonepe_redirect_base_url: str = ""  # built dynamically: {frontend_url}/shop/{store_id}/payment-status
```

### 3. `.env.example` — Add PhonePe env vars

### 4. `app/models/schemas.py` — Add 3 payment schemas

```python
class PaymentInitiateRequest(BaseModel):
    order_id: str

class PaymentInitiateResponse(BaseModel):
    checkout_url: str
    merchant_order_id: str

class PaymentStatusResponse(BaseModel):
    order_id: str
    payment_status: str
    transaction_id: str | None = None
    state: str | None = None
```

---

## New Files

### 5. `app/services/payment_service.py` — PhonePe SDK wrapper

Three functions:

| Function                            | Purpose                                                                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_get_phonepe_client()`             | Lazy singleton via SDK's `get_instance()`                                                                                                                   |
| `initiate_payment(order_id)`        | Lookup order → get store's store_id → validate (exists, unpaid, online) → build redirect_url with store context → call `client.pay()` → return checkout_url |
| `check_payment_status(order_id)`    | Call `client.get_order_status()` → update Order in DB → return status                                                                                       |
| `handle_webhook(auth_header, body)` | Call `client.validate_callback()` → update Order payment_status/transaction_id                                                                              |

Key details:

- Amount converted to paise: `int(round(order.order_total * 100))`
- Redirect URL built dynamically: `{frontend_url}/shop/{store.store_id}/payment-status?orderId={order_id}` — includes store context for multi-tenant routing
- `initiate_payment` validates: order exists, not already paid, payment_method is "online"
- `handle_webhook` is idempotent (ignores duplicate COMPLETED webhooks)
- PhonePe SDK imports are lazy (inside functions) to avoid import-time issues
- SDK calls are synchronous — acceptable for now, can wrap in `asyncio.to_thread()` later if needed

### 6. `app/api/v1/payments.py` — 3 endpoints

| Endpoint                             | Method | Auth                                       | Purpose                        |
| ------------------------------------ | ------ | ------------------------------------------ | ------------------------------ |
| `/api/v1/payments/initiate`          | POST   | None (validated via order_id)              | Returns PhonePe checkout_url   |
| `/api/v1/payments/status/{order_id}` | GET    | None                                       | Frontend polls after redirect  |
| `/api/v1/payments/webhook`           | POST   | PhonePe Basic Auth (via validate_callback) | Receives payment confirmations |

### 7. `app/main.py` — Register payments router

Add `payments` to imports and `app.include_router(payments.router, prefix="/api/v1", tags=["payments"])`.

---

## Implementation Order

1. `pyproject.toml` + `uv sync`
2. `app/core/config.py` + `.env.example`
3. `app/models/schemas.py`
4. `app/services/payment_service.py`
5. `app/api/v1/payments.py`
6. `app/main.py`
7. Run ruff format, ruff check, mypy

## Verification

1. `uv run ruff format --check .` — passes
2. `uv run ruff check .` — passes
3. `uv run mypy app/ --ignore-missing-imports` — passes
4. Start server: `uv run python main.py`
5. Create an order with `payment_method: "online"`
6. Call `POST /api/v1/payments/initiate` with the order_id → get checkout_url
7. Open checkout_url in browser → see PhonePe checkout with UPI options
8. For webhook testing: use ngrok to expose local server

## Sources

- [PhonePe Python SDK - GitHub](https://github.com/PhonePe/phonepe-pg-sdk-python)
- [PhonePe Python SDK Integration Steps](https://developer.phonepe.com/payment-gateway/backend-sdk/python-be-sdk/integration-steps)
- [PhonePe Standard Checkout API](https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-integration-website)
- [PhonePe Webhook Handling](https://developer.phonepe.com/payment-gateway/backend-sdk/php-be-sdk/sdk-reference-php/webhook-handling)
