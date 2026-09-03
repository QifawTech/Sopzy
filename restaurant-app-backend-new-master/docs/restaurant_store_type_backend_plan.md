# Restaurant Store Type — Backend Plan

Status: **Draft for review** · Scope: backend only · Companion to `frontend_react/docs/restaurant_store_type_frontend_plan.md`

This plan is the backend counterpart to the frontend plan. Every section maps to a
frontend need; section numbers loosely track the frontend doc. It is grounded in the
current codebase (Beanie/MongoDB, FastAPI) — file paths and line references are to the
code as it exists today.

---

## 1. Overview

Add a `restaurant` store type with three fulfillment methods — **dine-in** (captain POS),
**takeaway** and **delivery** (customer web) — all converging on a single **KOT (kitchen)
queue** with live status. This mirrors the existing **theatre** pattern
(`theatre_service` on the order, a per-store-type validator, WS broadcast), so we clone
that structure rather than invent a new one.

The backend work splits into four capabilities:

1. **Roles** — introduce store-scoped `captain` and `kot` staff roles alongside the
   existing `store_admin` / `super_admin`.
2. **Staff management** — CRUD endpoints so a store admin can create/list/deactivate
   captain & KOT users for its own store.
3. **Order model** — a `restaurant_service` object + top-level `customer_phone`,
   with per-store-type validation.
4. **Realtime status** — a new `order_updated` WS event and a status-transition path
   that non-admin staff (KOT) are allowed to drive.

Existing theatre / other stores are unaffected — every change is additive and gated on
`store.type == "restaurant"` or the new roles.

---

## 2. Current backend state (what exists vs. what's missing)

Grounded findings from the current code:

| Concern | Today | Gap |
| --- | --- | --- |
| Roles | Two booleans on `User`: `is_store_admin`, `is_super_admin` (`app/models/database.py:9-25`). No `role` field. | No `captain` / `kot` concept. |
| Auth deps | `get_current_store_admin`, `get_current_super_admin` (`app/api/dependencies.py:50-69`). JWT `sub` = user id, **no role claim**. | No multi-role gate; no store-scoped staff gate. |
| Staff users | Only the store admin, created inline in `create_store` (`app/services/store_service.py:86-95`). `create_user` (`user_service.py:30-40`) makes a plain user. | No staff CRUD endpoints. |
| `/auth/me` | Returns `UserResponse` (`auth.py:34-45,192-196`) with the two booleans + `store`. | No `role` in the response. |
| Order model | Has `theatre_service`, `order_type` (default `"pos"`), `status` (default `"pending"`), `payment_status` (default `"unpaid"`) (`database.py:129-146`). | **No `restaurant_service`, no `customer_phone`, no `table_number`.** |
| Order status | Free-form `str`; `update_order_status` (`order_service.py:235-248`) saves but **does not broadcast**. | No `rejected`; no `order_updated` event. |
| Status PATCH endpoint | `PATCH /orders/{order_id}/status` gated to `get_current_store_admin` (`orders.py:65-77`). | KOT/captain can't call it; not store-scoped for staff. |
| WS | `_broadcast_order_event(order, event)` emits `new_order` (on create) and `payment_updated` (`order_service.py:158,186-190`; `payment_service.py:261-326`). WS auth requires `is_store_admin` (`dependencies.py:72-88`, `ws.py:18-25`). | No `order_updated`; KOT/captain can't open the socket. |

> ⚠️ **Frontend-plan correction:** the frontend plan (§2.2) assumes `Order` already
> carries `customer_phone` ("mobile needs no new field"). It does **not** — there is no
> `customer_phone` on the backend `Order` or `OrderCreateRequest`. This plan adds it.

---

## 3. Open questions — backend decisions

Answering the frontend plan's §8, from the backend's authority:

1. **Role source (Q1)** — **`/auth/me` and `/login` will return an explicit `role`
   string.** We add a `role` field to `User` and a `resolve_role()` fallback that derives
   it from the existing booleans for legacy users. Frontend consumes `role` directly.
   **No `customer` role:** customers never authenticate — `POST /orders/create` is public
   (`orders.py:23-24`) — so every stored `User` is an admin or staff. A user with no role
   and no admin flags resolves to `None` and is denied by `require_roles` (see §4.1).
2. **Reject status (Q2)** — **Add `rejected`.** Kitchen refusal ≠ customer/admin
   cancellation; distinct value gives clean reporting. Validated on the status-update
   input only (see §7) to avoid touching legacy stored values.
3. **`order_updated` WS event (Q3)** — **Yes.** Event name `order_updated`, payload =
   the full `OrderPayload` (identical shape to `new_order`). Emitted from
   `update_order_status` and any status change.
4. **Dine-in payment (Q4)** — **Pay-later.** Order is created `payment_status:"unpaid"`.
   Settlement is in-app later via the existing `PATCH /orders/{id}/status` with
   `{ payment_status: "paid" }` (extended to allow the settling role). No new payment
   endpoint needed for cash/counter settlement.
5. **Staff ownership (Q5)** — **store_admin owns it for its own store; super_admin is a
   support fallback.** Enforced server-side: a store_admin may only create `captain`/`kot`
   and only for its own `store_id`.
6. **`order_type` vs method (Q6)** — **Keep `order_type: "pos" | "website"` as the
   channel; put `dine_in | takeaway | delivery` in `restaurant_service.method`.** No
   overloading of `order_type`.
7. **Table numbers (Q7)** — **Free-text `table_number: str` for v1.** A configurable
   per-store table list (like `TheatreScreen`) is a later enhancement, out of scope.
8. **Delivery map (Q8)** — backend stores `location: { lat, lng, address? }` on the
   service; provider choice (Leaflet/OSM vs Google) is a frontend Phase-4 concern.
9. **KOT device auth (Q9)** — a KOT **user account** (shared or per-person is an
   operational choice); backend treats it as a normal store-scoped `kot` user. WS + status
   endpoints authorize by role + `user.store`, so either model works unchanged.

---

## 4. Data model changes (`app/models/database.py`)

### 4.1 `User` — add a role

```python
from typing import Literal

UserRole = Literal["super_admin", "store_admin", "captain", "kot"]

class User(Document):
    ...
    role: UserRole | None = None   # authoritative for new users; None ⇒ derive from booleans
```

Keep `is_store_admin` / `is_super_admin` for back-compat. New staff are created with an
explicit `role` and both booleans `False` (captain/kot are **not** store admins).

Add a resolver (used by `_user_to_response` and the role dependency) — pure, unit-testable.
It returns `None` when a user has neither an explicit role nor an admin flag; there is no
`customer` role because customers never log in:

```python
def resolve_role(user: User) -> UserRole | None:
    if user.role:
        return user.role
    if user.is_super_admin:
        return "super_admin"
    if user.is_store_admin:
        return "store_admin"
    return None   # not staff/admin → denied by require_roles; not a real logged-in case
```

> No data migration required — legacy admins resolve via the booleans. Optionally backfill
> `role` on existing docs with a one-off script for cleanliness.

### 4.2 `Order` — restaurant service + customer phone

Mirror `theatre_service` (`database.py:120-146`):

```python
RestaurantMethod = Literal["dine_in", "takeaway", "delivery"]

class RestaurantLocation(BaseModel):
    lat: float
    lng: float
    address: str | None = None

class RestaurantService(BaseModel):
    method: RestaurantMethod
    table_number: str | None = None          # required for dine_in
    location: RestaurantLocation | None = None  # delivery only (Phase 4)

class Order(Document):
    ...
    customer_phone: str | None = None
    restaurant_service: RestaurantService | None = None
```

### 4.3 Order status

Status stays a stored `str` (legacy-safe). Add a validated enum used **only** for
status-update input (§7):

```python
OrderStatus = Literal[
    "pending", "confirmed", "preparing", "ready",
    "delivered", "cancelled", "rejected",
]
```

---

## 5. Schema changes (`app/models/schemas.py`)

- **`UserResponse`** (`:33-50`) — add `role: str | None`. Populate via `resolve_role(user)`
  in `_user_to_response` (`auth.py:34-45`); `None` only for the non-occurring no-role case.
- **`OrderCreateRequest`** (`:218-231`) — add `customer_phone: str | None = None` and
  `restaurant_service: RestaurantService | None = None`.
- **`OrderPayload`** (`:303-317`) — add the same two fields so `new_order` /
  `order_updated` WS payloads carry them.
- **`OrderStatusUpdate`** (`:233-236`) — type `status` as `OrderStatus | None` so
  `rejected` is accepted and typos are rejected.
- **New staff schemas:**
  ```python
  class StaffCreate(BaseModel):
      username: str = Field(..., min_length=3, max_length=50)
      password: str = Field(..., min_length=8, max_length=128)
      role: Literal["captain", "kot"]
      store_id: str | None = None   # super_admin may target a store; store_admin uses own

  class StaffResponse(BaseModel):
      id: str
      username: str
      role: str
      is_active: bool
      store: str | None = None
      created_at: datetime | None = None
  ```

---

## 6. Roles & auth (Phase 1)

### 6.1 Role dependency factory (`app/api/dependencies.py`)

```python
def require_roles(*allowed: UserRole):
    async def checker(user: User = Depends(get_current_active_user)) -> User:
        role = resolve_role(user)              # may be None
        if role != "super_admin" and role not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient role")
        return user
    return checker
```

`super_admin` is always allowed (superset); a `None` role never matches, so it is denied. Existing `get_current_store_admin` /
`get_current_super_admin` stay for endpoints that don't need the new roles.

### 6.2 WS auth — allow store-scoped staff

Generalize `authenticate_ws_store_admin` (`dependencies.py:72-88`) →
`authenticate_ws_store_member`: accept `store_admin | captain | kot` whose
`user.store == store_id`. `ws.py:18-25` already checks `str(user.store) != store_id`;
keep that store-scope guard.

### 6.3 Login / me

`_user_to_response` includes `role`; no token change needed (role is looked up from the
DB user each request, which keeps deactivation immediate).

---

## 7. Staff management endpoints (Phase 1)

New router `app/api/v1/staff.py` (or extend `store.py`), service in `user_service.py`.

| Endpoint | Auth | Behavior |
| --- | --- | --- |
| `POST /store-admin/staff` | `require_roles("store_admin")` (+super) | Create a `captain`/`kot` for the caller's `store_id` (super_admin may pass `store_id`). |
| `GET  /store-admin/staff` | `require_roles("store_admin")` (+super) | List staff (`captain`/`kot`) for the caller's store. |
| `PATCH /store-admin/staff/{id}` | `require_roles("store_admin")` (+super) | Deactivate/reactivate (`is_active`). |
| `DELETE /store-admin/staff/{id}` | `require_roles("store_admin")` (+super) | Remove a staff user. |

**Server-enforced guardrails (authoritative — do not rely on the frontend):**

- A `store_admin` may only create roles ∈ `{captain, kot}` — never `store_admin`/`super_admin`.
- A `store_admin` may only target/list/modify users whose `store == caller.store`.
- Staff users are created with `is_store_admin=False`, `is_super_admin=False`,
  `store=<store_id>`, `role=<captain|kot>`.

New `create_staff_user()` in `user_service.py` mirrors `create_user` (`:30-40`) but sets
`role` + `store` and reuses the existing username/email uniqueness checks.

---

## 8. Order create — restaurant service validation (Phase 2 & 3)

### 8.1 Per-store-type dispatch (`app/services/order_service.py`)

`create_order` (`:141-159`) currently calls `validate_theatre_service` unconditionally
(`:150`). Refactor to dispatch on `store.type`:

```python
if store.type == THEATRE_STORE_TYPE:
    validate_theatre_service(store.type, data.theatre_service)
    ...
elif store.type == RESTAURANT_STORE_TYPE:
    validate_restaurant_service(store.type, data.restaurant_service)
else:
    # reject any service object on plain stores
```

### 8.2 `validate_restaurant_service` — mirror `validate_theatre_service` (`:44-88`)

```python
RESTAURANT_STORE_TYPE = "restaurant"

def validate_restaurant_service(store_type, svc: RestaurantService | None) -> None:
    if store_type != RESTAURANT_STORE_TYPE:
        if svc is not None:
            raise HTTPException(400, "Restaurant service only allowed for restaurant stores")
        return
    if svc is None:
        raise HTTPException(400, "Restaurant service details are required for restaurant stores")
    if svc.method == "dine_in" and not svc.table_number:
        raise HTTPException(400, "Table number is required for dine-in")
    if svc.method == "delivery" and svc.location is None:
        raise HTTPException(400, "Delivery location is required")   # Phase 4
```

Unit-testable without a DB (same pattern as the existing `TestValidateTheatreService`).

- `charges`/GST logic is unaffected — the delivery-fee gate is theatre-specific
  (`compute_order_charges`), so restaurant orders simply carry `delivery_fee = 0` unless
  we later add a restaurant delivery fee.
- `_order_to_payload` (`:103-119`) passes through `customer_phone` + `restaurant_service`.

---

## 9. Order lifecycle + `order_updated` event (Phase 2)

### 9.1 Broadcast on status change (`order_service.py:235-248`)

Add a broadcast to `update_order_status` (it currently only saves):

```python
    for key, value in update_data.items():
        setattr(order, key, value)
    await order.save()
    await _broadcast_order_event(order, "order_updated")   # NEW
    return order
```

`new_order` already fires for **all** orders in `create_order` (`:158`) regardless of
`order_type`, so dine-in/takeaway/delivery all reach the KOT board with no change — the
"website-only" filtering the frontend plan mentions (§6) is a *frontend printer* concern.

### 9.2 Who may change status (`app/api/v1/orders.py:65-77`)

Change the status PATCH gate from `get_current_store_admin` to
`require_roles("store_admin", "kot", "captain")`, and **add a store-scope check** for
non-admin staff (verify `order.store == user.store`) so a KOT user can only act on its own
store's orders. Transitions map to statuses:

```
KOT accept     → preparing      KOT mark ready → ready
KOT reject     → rejected       served/handed  → delivered
```

Payment settlement (dine-in pay-later) reuses the same endpoint with
`{ payment_status: "paid" }`.

---

## 10. Realtime contract (for the frontend `useOrderQueue` hook)

| Event | When | Payload |
| --- | --- | --- |
| `new_order` | order created (all methods) | `OrderPayload` (now incl. `customer_phone`, `restaurant_service`) |
| `order_updated` | any status / payment_status change | `OrderPayload` with the new `status` |
| `payment_updated` | existing PhonePe callbacks | `OrderPayload` (unchanged) |

Socket endpoint unchanged (`/ws/store/{store_id}/orders`); WS auth widened to store staff
(§6.2). The manager is multi-listener, so the KOT hook coexists with the existing printer.

---

## 11. File-by-file change list

### New files
| File | Purpose | Phase |
| --- | --- | --- |
| `app/api/v1/staff.py` | staff CRUD router | 1 |
| `tests/unit/test_user_roles.py` | `resolve_role`, role guardrails | 1 |
| `tests/integration/test_staff.py` | staff endpoints + authz | 1 |
| `tests/unit/test_restaurant_service.py` | `validate_restaurant_service` | 2 |
| `tests/integration/test_restaurant_orders.py` | restaurant order create + status flow | 2–3 |

### Modified files
| File | Change | Phase |
| --- | --- | --- |
| `app/models/database.py` | `User.role`, `resolve_role`, `RestaurantService`/`RestaurantLocation`, `Order.customer_phone` + `restaurant_service`, `RESTAURANT_STORE_TYPE`, `OrderStatus` | 1–2 |
| `app/models/schemas.py` | `role` on `UserResponse`; `customer_phone`+`restaurant_service` on `OrderCreateRequest`/`OrderPayload`; `OrderStatusUpdate.status: OrderStatus`; `StaffCreate`/`StaffResponse` | 1–3 |
| `app/api/dependencies.py` | `require_roles()`; `authenticate_ws_store_member` | 1–2 |
| `app/services/user_service.py` | `create_staff_user`, `get_store_staff`, deactivate/delete | 1 |
| `app/api/v1/auth.py` | `_user_to_response` sets `role` | 1 |
| `app/services/order_service.py` | store-type dispatch + `validate_restaurant_service`; broadcast `order_updated`; payload passthrough | 2 |
| `app/api/v1/orders.py` | status PATCH role gate + store-scope check | 2 |
| `app/api/v1/ws.py` | use `authenticate_ws_store_member` | 2 |
| `app/main.py` | register `staff` router (`init_beanie` needs no change — no new collection) | 1 |

---

## 12. Testing (per CLAUDE.md T-1..T-6)

- **Unit (no DB):** `resolve_role` truth table; `validate_restaurant_service`
  (dine-in-without-table, non-restaurant-with-service, delivery-without-location, happy
  paths) — mirror `TestValidateTheatreService`.
- **Integration:** staff create authz (store_admin can't create `store_admin`; can't
  target another store; super_admin can); restaurant order create for each method;
  status transition emits `order_updated`; KOT user limited to own store.
- Gates: `ruff format`, `ruff check`, `mypy`, `pytest` all green on changed files.

---

## 13. Phasing (mirrors the frontend)

1. **Phase 1 — Foundation:** ✅ **IMPLEMENTED** — `User.role` + `resolve_role`, `role` in
   `/me` & `/login`, `require_roles`, staff CRUD + guardrails. *No behavior change for
   existing stores.* (Staff users get a synthetic `{username}@staff.internal` email since
   the model requires a unique email but the staff form collects none.)
2. **Phase 2 — Kitchen + Dine-in:** ✅ **IMPLEMENTED** — `restaurant_service` model +
   `validate_restaurant_service`, store-type dispatch in `create_order`, `order_updated`
   event, status-transition role gate (`store_admin`/`captain`/`kot` + store scope), WS
   auth widened to store members. **Behavior change:** like theatre stores, `restaurant`
   stores now *require* a `restaurant_service` on every order — orders without one get 400.
3. **Phase 3 — Takeaway:** no new backend surface beyond Phase 2 — customer web reuses the
   same `create_order` + online payment; ensure `customer_phone`/`restaurant_service`
   flow through.
4. **Phase 4 — Delivery (later):** enforce `location`, optional restaurant delivery-fee
   config, own-delivery status; aggregator (Swiggy/Zomato) integration is a separate
   workstream.

---

## 14. Resolved decisions & remaining assumptions

**Resolved:**

- **No `customer` role.** Customers never authenticate (public `POST /orders/create`), so
  every `User` is an admin or staff. `resolve_role` returns `None` for the non-occurring
  no-role case, which `require_roles` denies.
- **Dine-in settlement** uses `PATCH /orders/{id}/status { payment_status: "paid" }` — no
  dedicated cashier endpoint. Confirmed sufficient.
- **`rejected` validated on input only** (API rejects unknown status values; stored field
  stays a plain `str`, no migration of existing orders). Can be tightened to a full stored
  migration later if needed.

**Still to confirm:**

- Restaurant delivery fee: out of scope for now (delivery is Phase 4) — the existing
  theatre-only `delivery_fee` gate stays theatre-specific.
