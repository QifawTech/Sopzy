from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.api.dependencies import get_current_store_admin, require_roles
from app.core.config import get_settings
from app.models.database import HallBill, Order, Store, User

router = APIRouter()

class BillLineIn(BaseModel):
    store: str
    item_id: str = ""
    item_name: str = ""
    price: float = 0
    quantity: int = 1
    serve_mode: str = "dine_in"


class BillCreate(BaseModel):
    lines: list[BillLineIn]
    payment_method: str = "cash"
    cash_amount: float | None = None
    upi_amount: float | None = None
    source: str = "pos"
    cart_key: str = ""


class CounterAcceptIn(BaseModel):
    minutes: int = Field(ge=5, le=90)




def _court_dict(s: Store) -> dict:
    return {
        "id": str(s.id),
        "name": s.name,
        "store_id": s.store_id,
        "logo": s.logo,
        "type": s.type,
        "revenue_percent": s.revenue_percent,
        "approval": s.approval,
    }


async def next_hall_token(hall_id: object) -> str:
    """Atomic daily sequential token per food court: T-001, T-002...
    Guarantees zero duplicate tokens even under concurrent QR orders."""
    from datetime import datetime
    from beanie import PydanticObjectId
    from pymongo import ReturnDocument
    from app.core.config import now_ist

    today = now_ist().date()
    key = f"{hall_id}:{today.isoformat()}"
    coll = HallBill.get_motor_collection().database["hall_token_counters"]

    # 1. Fast path: atomic increment if already initialized today
    doc = await coll.find_one_and_update(
        {"_id": key},
        {"$inc": {"seq": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if doc is not None:
        return f"T-{doc['seq']:03d}"

    # 2. First token today: count existing bills to avoid colliding with earlier bills
    start = datetime.combine(today, datetime.min.time())
    hid = PydanticObjectId(str(hall_id)) if PydanticObjectId.is_valid(str(hall_id)) else hall_id
    n = await HallBill.find(
        HallBill.hall == hid, HallBill.created_at >= start  # type: ignore[operator]
    ).count()

    try:
        await coll.insert_one({"_id": key, "seq": n})
    except Exception:
        # Another concurrent request already initialized in the race
        pass

    # 3. Increment atomically
    doc = await coll.find_one_and_update(
        {"_id": key},
        {"$inc": {"seq": 1}},
        return_document=ReturnDocument.AFTER,
    )
    seq = doc["seq"] if doc else (n + 1)
    return f"T-{seq:03d}"


async def _hall_or_403(hall_id: str, user: User) -> Store:
    from beanie import PydanticObjectId

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None or hall.type != "food_court":
        raise HTTPException(status_code=404, detail="Food court not found")
    role = user.role or (
        "super_admin" if user.is_super_admin else "store_admin"
    )
    if role != "super_admin" and str(user.store) != str(hall.id):
        raise HTTPException(status_code=403, detail="Not your food court")
    return hall


@router.get("/food-courts/code/{code}")
async def lookup_court_code(code: str) -> dict:
    """Signup step: show hall name for a code. No auth (name only)."""
    hall = await Store.find_one(
        Store.type == "food_court",
        Store.court_code == code.strip().upper(),
    )
    if hall is None:
        raise HTTPException(status_code=404, detail="Invalid code")
    return {"id": str(hall.id), "name": hall.name}


class CounterCreate(BaseModel):
    name: str
    email: str
    phone: str
    admin_username: str
    admin_password: str
    revenue_percent: float = 0
    logo: str | None = None


@router.post("/food-courts/{hall_id}/counters")
async def hall_create_counter(
    hall_id: str,
    data: CounterCreate,
    request: Request,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Hall admin births a counter: active at once, % set on the spot."""
    from app.services.store_service import create_store
    from app.models.schemas import StoreCreate

    hall = await _hall_or_403(hall_id, current_user)
    payload = StoreCreate(
        name=data.name,
        email=data.email,
        address=hall.address,
        phone=data.phone,
        gstin=hall.gstin,
        fssai_number=hall.fssai_number or "",
        logo=data.logo,
        type="restaurant",
        admin_username=data.admin_username,
        admin_password=data.admin_password,
    )
    settings = get_settings()
    url = settings.frontend_app_url
    try:
        host = request.headers.get("origin") or request.headers.get("referer")
        if host:
            url = host.rstrip("/")
    except Exception:
        pass
    store, _, _ = await create_store(payload, url, "basic")
    store.food_court_id = hall.id
    store.revenue_percent = max(0, min(100, data.revenue_percent))
    store.approval = "active"
    await store.save()
    return {"id": str(store.id), "message": "Counter created"}


@router.get("/food-courts/{hall_id}/counters")
async def list_counters(
    hall_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    hall = await _hall_or_403(hall_id, current_user)
    counters = await Store.find(Store.food_court_id == hall.id).to_list()
    return [_court_dict(c) for c in counters]


@router.get("/food-courts/{hall_id}/requests")
async def list_requests(
    hall_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    """Self-signup counters waiting for % + approval."""
    hall = await _hall_or_403(hall_id, current_user)
    pending = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "pending"
    ).to_list()
    return [_court_dict(c) for c in pending]


class ApproveRequest(BaseModel):
    revenue_percent: float


@router.post("/food-courts/{hall_id}/approve/{store_id}")
async def approve_counter(
    hall_id: str,
    store_id: str,
    data: ApproveRequest,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    hall = await _hall_or_403(hall_id, current_user)
    from beanie import PydanticObjectId

    if not PydanticObjectId.is_valid(store_id):
        raise HTTPException(status_code=404, detail="Counter not found")
    counter = await Store.find_one(
        Store.id == PydanticObjectId(store_id),
        Store.food_court_id == hall.id,
    )
    if counter is None:
        raise HTTPException(status_code=404, detail="Counter not found")
    counter.revenue_percent = max(0, min(100, data.revenue_percent))
    counter.approval = "active"
    await counter.save()
    return {"message": "Counter approved"}


@router.get("/food-courts/mine")
async def my_court(
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Counter asks: which hall am I in (frozen if pending)."""
    if not current_user.store:
        raise HTTPException(status_code=404, detail="No store")
    me = await Store.get(current_user.store)
    if me is None or not me.food_court_id:
        raise HTTPException(status_code=404, detail="Not in a food court")
    hall = await Store.get(me.food_court_id)
    return {
        "hall": _court_dict(hall) if hall else None,
        "approval": me.approval,
        "revenue_percent": me.revenue_percent,
    }


@router.get("/food-courts/public")
async def public_halls() -> list[dict]:
    halls = await Store.find(
        Store.type == "food_court", Store.status == True  # noqa: E712
    ).to_list()
    out = []
    for h in halls:
        counters = await Store.find(
            Store.food_court_id == h.id,
            Store.approval == "active",
            Store.status == True,  # noqa: E712
        ).to_list()
        out.append(
            {
                "id": str(h.id),
                "name": h.name,
                "logo": h.logo,
                "address": h.address,
                "counters": [
                    {"id": str(c.id), "name": c.name, "logo": c.logo}
                    for c in counters
                ],
            }
        )
    return out


@router.post("/food-courts/{hall_id}/app-bills")
async def app_bill(
    hall_id: str,
    data: BillCreate,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    """App order at a hall: one cart, one payment, one token."""
    from datetime import datetime

    from app.core.config import now_ist
    from beanie import PydanticObjectId

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None or hall.type != "food_court":
        raise HTTPException(status_code=404, detail="Food court not found")
    if not data.lines:
        raise HTTPException(status_code=400, detail="Empty bill")
    counters = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "active"
    ).to_list()
    by_id = {str(c.id): c for c in counters}
    total = 0.0
    lines = []
    for ln in data.lines:
        c = by_id.get(ln.store)
        if c is None:
            raise HTTPException(status_code=400, detail="Counter not in hall")
        if ln.quantity < 1 or ln.price < 0:
            raise HTTPException(status_code=400, detail="Bad line")
        mode = ln.serve_mode if ln.serve_mode in ("dine_in", "takeaway") else "dine_in"
        lines.append(
            {
                "store": c.id,
                "store_name": c.name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": mode,
                "collected": False,
            }
        )
        total += ln.price * ln.quantity
    token = await next_hall_token(hall.id)
    bill = HallBill(
        hall=hall.id,
        token=token,
        lines=lines,  # type: ignore[arg-type]
        total=round(total, 2),
        payment_method="upi_online",
        upi_amount=round(total, 2),
        source="pos",
        billed_by=current_user.id,
        created_at=now_ist(),
    )
    await bill.insert()
    return {"token": bill.token, "total": bill.total, "id": str(bill.id)}


@router.get("/food-courts/bills/{bill_id}")
async def get_bill(
    bill_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """One bill: hall admin of own hall, its counters, super admin."""
    bill = await HallBill.get(bill_id)
    if bill is None:
        raise HTTPException(status_code=404, detail="Bill not found")
    role = current_user.role or (
        "super_admin" if current_user.is_super_admin else "store_admin"
    )
    if role != "super_admin":
        if not current_user.store:
            raise HTTPException(status_code=403, detail="No store")
        me = await Store.get(current_user.store)
        if me is None:
            raise HTTPException(status_code=403, detail="No store")
        if me.type == "food_court":
            if str(bill.hall) != str(me.id):
                raise HTTPException(status_code=403, detail="Not your hall bill")
        elif not me.food_court_id or str(bill.hall) != str(me.food_court_id):
            raise HTTPException(status_code=403, detail="Not your hall bill")
    hall = await Store.get(bill.hall)
    counters = await Store.find(Store.food_court_id == bill.hall).to_list()
    percents = {str(c.id): float(c.revenue_percent or 0) for c in counters}
    d = _bill_dict(bill, percents)
    d["hall_name"] = hall.name if hall else ""
    return d


@router.post("/food-courts/{hall_id}/guest-checkout")
async def guest_checkout(hall_id: str, data: BillCreate) -> dict:
    """UPI first: checkout only, cart parked. Bill + token born on success."""
    import secrets
    from datetime import datetime

    from app.core.config import now_ist
    from beanie import PydanticObjectId

    from app.models.database import TspPayment

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None or hall.type != "food_court":
        raise HTTPException(status_code=404, detail="Food court not found")
    if not data.lines:
        raise HTTPException(status_code=400, detail="Empty bill")
    counters = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "active"
    ).to_list()
    by_id = {str(c.id): c for c in counters}
    total = 0.0
    lines = []
    for ln in data.lines:
        c = by_id.get(ln.store)
        if c is None:
            raise HTTPException(status_code=400, detail="Counter not in hall")
        if ln.quantity < 1 or ln.price < 0:
            raise HTTPException(status_code=400, detail="Bad line")
        mode = ln.serve_mode if ln.serve_mode in ("dine_in", "takeaway") else "dine_in"
        lines.append(
            {
                "store": str(c.id),
                "store_name": c.name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": mode,
                "collected": False,
            }
        )
        total += ln.price * ln.quantity
    from app.core.config import get_settings as _gs

    settings = _gs()
    if not settings.phonepe_tsp_platform_mid:
        raise HTTPException(status_code=400, detail="Online pay off")
    # Same cart tapped twice: reuse the live checkout, never a twin bill.
    if data.cart_key:
        from datetime import timedelta

        window = now_ist() - timedelta(minutes=10)
        dup = await TspPayment.find_one(
            TspPayment.kind == "hall",
            TspPayment.store == hall.id,
            TspPayment.state == "PENDING",
            TspPayment.created_at >= window,  # type: ignore[operator]
        )
        if dup is not None:
            try:
                import json as _json

                if (dup.payload or {}).get("cart_key") == data.cart_key and dup.redirect_url:
                    return {"redirect_url": dup.redirect_url, "ref": dup.ref}
            except Exception:
                pass
    from app.services import tsp_service

    ref = f"TSP-HALLC-{secrets.token_hex(4).upper()}"
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}"
    pay = await tsp_service.create_payment(
        ref, round(total * 100), settings.phonepe_tsp_platform_mid, redirect
    )
    now = now_ist()
    await TspPayment(
        ref=ref, kind="hall", store=hall.id,
        amount=round(total, 2), mid=settings.phonepe_tsp_platform_mid,
        state="PENDING", redirect_url=pay["redirect_url"],
        pg_order_id=pay.get("order_id") or "",
        payload={"hall": str(hall.id), "lines": lines, "total": round(total, 2), "cart_key": data.cart_key or ""},
        created_at=now, updated_at=now,
    ).insert()
    return {"redirect_url": pay["redirect_url"], "ref": ref}


@router.post("/food-courts/{hall_id}/guest-bills")
async def guest_bill(hall_id: str, data: BillCreate) -> dict:
    """Browser cash: unpaid token. UPI goes via guest-checkout."""
    from datetime import datetime

    from app.core.config import now_ist
    from beanie import PydanticObjectId

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None or hall.type != "food_court":
        raise HTTPException(status_code=404, detail="Food court not found")
    if not data.lines:
        raise HTTPException(status_code=400, detail="Empty bill")
    counters = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "active"
    ).to_list()
    by_id = {str(c.id): c for c in counters}
    total = 0.0
    lines = []
    for ln in data.lines:
        c = by_id.get(ln.store)
        if c is None:
            raise HTTPException(status_code=400, detail="Counter not in hall")
        if ln.quantity < 1 or ln.price < 0:
            raise HTTPException(status_code=400, detail="Bad line")
        mode = ln.serve_mode if ln.serve_mode in ("dine_in", "takeaway") else "dine_in"
        lines.append(
            {
                "store": c.id,
                "store_name": c.name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": mode,
                "collected": False,
            }
        )
        total += ln.price * ln.quantity
    token = await next_hall_token(hall.id)
    bill = HallBill(
        hall=hall.id,
        token=token,
        lines=lines,  # type: ignore[arg-type]
        total=round(total, 2),
        payment_method="cash",
        payment_status="pending",
        source="scanner",
        created_at=now_ist(),
    )
    await bill.insert()
    return {"token": bill.token, "total": bill.total, "id": str(bill.id)}


@router.post("/food-courts/{hall_id}/scanner-bills")
async def scanner_bill(
    hall_id: str,
    data: BillCreate,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    """Scanner order: unpaid token reserved. Desk taps Paid, kitchens fire."""
    from datetime import datetime

    from app.core.config import now_ist
    from beanie import PydanticObjectId

    hall = None
    if PydanticObjectId.is_valid(hall_id):
        hall = await Store.get(hall_id)
    if hall is None or hall.type != "food_court":
        raise HTTPException(status_code=404, detail="Food court not found")
    if not data.lines:
        raise HTTPException(status_code=400, detail="Empty bill")
    counters = await Store.find(
        Store.food_court_id == hall.id, Store.approval == "active"
    ).to_list()
    by_id = {str(c.id): c for c in counters}
    total = 0.0
    lines = []
    for ln in data.lines:
        c = by_id.get(ln.store)
        if c is None:
            raise HTTPException(status_code=400, detail="Counter not in hall")
        if ln.quantity < 1 or ln.price < 0:
            raise HTTPException(status_code=400, detail="Bad line")
        mode = ln.serve_mode if ln.serve_mode in ("dine_in", "takeaway") else "dine_in"
        lines.append(
            {
                "store": c.id,
                "store_name": c.name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": mode,
                "collected": False,
            }
        )
        total += ln.price * ln.quantity
    token = await next_hall_token(hall.id)
    bill = HallBill(
        hall=hall.id,
        token=token,
        lines=lines,  # type: ignore[arg-type]
        total=round(total, 2),
        payment_method=data.payment_method if data.payment_method in ("cash", "upi") else "cash",
        payment_status="pending",
        source="scanner",
        created_at=now_ist(),
    )
    await bill.insert()
    out: dict = {"token": bill.token, "total": bill.total, "id": str(bill.id)}
    if bill.payment_method == "upi":
        # Browser checkout link. Paid ping fires kitchens.
        from app.core.config import get_settings as _gs
        from app.models.database import TspPayment

        settings = _gs()
        if settings.phonepe_tsp_platform_mid:
            from app.services import tsp_service

            ref = f"TSP-HALL-{bill.id}"
            redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}"
            pay = await tsp_service.create_payment(
                ref, round(total * 100), settings.phonepe_tsp_platform_mid,
                redirect,
            )
            now = now_ist()
            await TspPayment(
                ref=ref, kind="hall", store=hall.id,
                amount=round(total, 2), mid=settings.phonepe_tsp_platform_mid,
                state="PENDING", created_at=now, updated_at=now,
            ).insert()
            out["redirect_url"] = pay["redirect_url"]
            out["ref"] = ref
    return out


@router.post("/food-courts/bills/{bill_id}/mark-paid")
async def mark_bill_paid(
    bill_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Desk: cash received. Kitchens fire."""
    bill = await HallBill.get(bill_id)
    if bill is None:
        raise HTTPException(status_code=404, detail="Bill not found")
    if not current_user.store:
        raise HTTPException(status_code=403, detail="No store")
    me = await Store.get(current_user.store)
    if me is None or me.type != "food_court" or str(bill.hall) != str(me.id):
        raise HTTPException(status_code=403, detail="Not your hall bill")
    bill.payment_status = "paid"
    if bill.payment_method == "cash":
        bill.cash_amount = round(bill.total, 2)
    elif bill.payment_method == "upi":
        bill.upi_amount = round(bill.total, 2)
    await bill.save()
    return {"message": "Paid"}


@router.get("/food-courts/super-admin/all")
async def super_all_courts(
    current_user: User = Depends(require_roles("super_admin")),
) -> list[dict]:
    halls = await Store.find(Store.type == "food_court").to_list()
    return [
        {**_court_dict(h), "court_code": h.court_code} for h in halls
    ]




@router.post("/food-courts/{hall_id}/bills")
async def create_bill(
    hall_id: str,
    data: BillCreate,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Bill desk: multi-counter cart, one payment, one token, frozen split."""
    from datetime import datetime

    from app.core.config import now_ist

    hall = await _hall_or_403(hall_id, current_user)
    if not data.lines:
        raise HTTPException(status_code=400, detail="Empty bill")
    counters = await Store.find(Store.food_court_id == hall.id).to_list()
    by_id = {str(c.id): c for c in counters if c.approval == "active"}
    total = 0.0
    lines = []
    for ln in data.lines:
        c = by_id.get(ln.store)
        if c is None:
            raise HTTPException(
                status_code=400, detail=f"Counter not in hall: {ln.store}"
            )
        if ln.quantity < 1 or ln.price < 0:
            raise HTTPException(status_code=400, detail="Bad line")
        mode = ln.serve_mode if ln.serve_mode in ("dine_in", "takeaway") else "dine_in"
        lines.append(
            {
                "store": c.id,
                "store_name": c.name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": mode,
                "collected": False,
            }
        )
        total += ln.price * ln.quantity
    token = await next_hall_token(hall.id)
    method = data.payment_method if data.payment_method in ("cash", "upi", "split") else "cash"
    cash_amount = None
    upi_amount = None
    if method == "split":
        cash_amount = round(max(0, data.cash_amount or 0), 2)
        upi_amount = round(max(0, total - cash_amount), 2)
    elif method == "upi":
        upi_amount = round(total, 2)
    else:
        cash_amount = round(total, 2)
    bill = HallBill(
        hall=hall.id,
        token=token,
        lines=lines,  # type: ignore[arg-type]
        total=round(total, 2),
        payment_method=method,
        cash_amount=cash_amount,
        upi_amount=upi_amount,
        source=data.source if data.source in ("pos", "scanner") else "pos",
        billed_by=current_user.id,
        created_at=now_ist(),
    )
    await bill.insert()
    return {"token": bill.token, "total": bill.total, "id": str(bill.id)}


def _bill_dict(bill: HallBill, percents: dict[str, float]) -> dict:
    per_store: dict[str, dict] = {}
    for ln in bill.lines:
        sid = str(ln.store)
        row = per_store.setdefault(
            sid,
            {
                "store": sid,
                "store_name": ln.store_name,
                "subtotal": 0.0,
                "percent": percents.get(sid, 0),
                "hall_cut": 0.0,
                "counter_gets": 0.0,
            },
        )
        row["subtotal"] = round(row["subtotal"] + ln.price * ln.quantity, 2)
    for row in per_store.values():
        row["hall_cut"] = round(row["subtotal"] * row["percent"] / 100, 2)
        row["counter_gets"] = round(row["subtotal"] - row["hall_cut"], 2)
    return {
        "id": str(bill.id),
        "token": bill.token,
        "total": bill.total,
        "payment_method": bill.payment_method,
        "cash_amount": bill.cash_amount,
        "upi_amount": bill.upi_amount,
        "payment_status": bill.payment_status,
        "source": bill.source,
        "created_at": bill.created_at.isoformat() if bill.created_at else None,
        "done": all(ln.collected for ln in bill.lines),
        "lines": [
            {
                "store": str(ln.store),
                "store_name": ln.store_name,
                "item_id": ln.item_id,
                "item_name": ln.item_name,
                "price": ln.price,
                "quantity": ln.quantity,
                "serve_mode": ln.serve_mode,
                "collected": ln.collected,
            }
            for ln in bill.lines
        ],
        "split": list(per_store.values()),
    }


async def _percents(hall_id) -> dict[str, float]:
    counters = await Store.find(Store.food_court_id == hall_id).to_list()
    return {str(c.id): float(c.revenue_percent or 0) for c in counters}


@router.get("/food-courts/{hall_id}/bills/today")
async def today_bills(
    hall_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    from datetime import datetime

    from app.core.config import now_ist

    hall = await _hall_or_403(hall_id, current_user)
    today = now_ist().date()
    start = datetime.combine(today, datetime.min.time())
    bills = (
        await HallBill.find(
            HallBill.hall == hall.id, HallBill.created_at >= start  # type: ignore[operator]
        )
        .sort("-created_at")
        .to_list()
    )
    percents = await _percents(hall.id)
    return [_bill_dict(b, percents) for b in bills]


@router.get("/food-courts/counter/inbox")
async def counter_inbox(
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    """Counter sees today's tokens with its items. Pending counters: none."""
    from datetime import datetime

    from app.core.config import now_ist

    if not current_user.store:
        raise HTTPException(status_code=404, detail="No store")
    me = await Store.get(current_user.store)
    if me is None or not me.food_court_id or me.approval != "active":
        return []
    today = now_ist().date()
    start = datetime.combine(today, datetime.min.time())
    bills = (
        await HallBill.find(
            HallBill.hall == me.food_court_id,
            HallBill.payment_status == "paid",
            HallBill.created_at >= start,  # type: ignore[operator]
        )
        .sort("-created_at")
        .to_list()
    )
    mine = [
        b
        for b in bills
        if any(str(ln.store) == str(me.id) for ln in b.lines)
    ]
    percents = await _percents(me.food_court_id)
    return [_bill_dict(b, percents) for b in mine]


@router.post("/food-courts/bills/{bill_id}/collect")
async def collect_lines(
    bill_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Counter ticks its own lines collected after handover."""
    if not current_user.store:
        raise HTTPException(status_code=404, detail="No store")
    bill = await HallBill.get(bill_id)
    if bill is None:
        raise HTTPException(status_code=404, detail="Bill not found")
    me = await Store.get(current_user.store)
    if me is None or not me.food_court_id:
        raise HTTPException(status_code=403, detail="Not a counter")
    if str(bill.hall) != str(me.food_court_id):
        raise HTTPException(status_code=403, detail="Not your hall bill")
    for ln in bill.lines:
        if str(ln.store) == str(me.id):
            ln.collected = True
    await bill.save()
    return {"message": "Collected"}


async def _counter_order_context(order_id: str, current_user: User):
    if not current_user.store:
        raise HTTPException(status_code=404, detail="No store")
    me = await Store.get(current_user.store)
    if me is None or not me.food_court_id or me.approval != "active":
        raise HTTPException(status_code=403, detail="Not a counter")
    order = await Order.find_one(
        Order.order_id == order_id, Order.hall == me.food_court_id
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    mine = [
        i
        for i in order.items
        if i.counter is not None and str(i.counter) == str(me.id)
    ]
    if not mine:
        raise HTTPException(status_code=403, detail="Not your counter's order")
    return me, order, mine


async def _sync_counter_progress(order: Order, by_user_id):
    """Move the hall order to preparing once every live counter accepted.

    The hall never accepts; it only assembles and hands over. If every line is
    rejected, the whole order is rejected with a full refund.
    """
    from app.core.config import now_ist
    from app.services.order_service import (
        _broadcast_order_event,
        reject_customer_order,
        request_nearest_rider,
    )

    if order.status in ("cancelled", "rejected", "handed_over", "delivered"):
        return order
    active = [
        i for i in order.items if i.counter is not None and i.status != "rejected"
    ]
    if not active:
        return await reject_customer_order(
            order.order_id, by_user_id=by_user_id, allowed_store=None
        )

    all_accepted = all(i.counter_status in ("accepted", "ready") for i in active)
    if all_accepted:
        order.prep_minutes = max([i.prep_minutes or 0 for i in active] or [0]) or None
        if order.status in ("pending", "confirmed"):
            order.status = "preparing"
            order.updated_at = now_ist()
            if order.prep_minutes:
                from datetime import timedelta

                order.ready_by = now_ist() + timedelta(minutes=order.prep_minutes)
            await order.save()
            await _broadcast_order_event(order, "order_updated")
            await request_nearest_rider(order)
            if order.user_id:
                from app.services.push_service import send_to_user

                await send_to_user(
                    order.user_id,
                    "Order accepted",
                    f"{order.order_id} is being prepared",
                    {"order_id": order.order_id or ""},
                )
            return order

    order.updated_at = now_ist()
    await order.save()
    await _broadcast_order_event(order, "order_updated")
    return order


@router.get("/food-courts/counter/app-orders")
async def counter_app_orders(
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    """Combined hall delivery orders, reduced to this counter's lines."""
    from datetime import datetime

    from app.core.config import now_ist

    if not current_user.store:
        raise HTTPException(status_code=404, detail="No store")
    me = await Store.get(current_user.store)
    if me is None or not me.food_court_id or me.approval != "active":
        return []
    today = now_ist().date()
    start = datetime.combine(today, datetime.min.time())
    orders = (
        await Order.find(
            Order.hall == me.food_court_id,
            Order.order_type == "app",
            Order.created_at >= start,  # type: ignore[operator]
        )
        .sort("-created_at")
        .to_list()
    )
    out: list[dict] = []
    for o in orders:
        mine = [
            i
            for i in o.items
            if i.counter is not None and str(i.counter) == str(me.id)
        ]
        if not mine:
            continue
        active = [i for i in mine if i.status != "rejected"]
        loc = o.restaurant_service.location if o.restaurant_service else None
        out.append(
            {
                "id": str(o.id),
                "order_id": o.order_id,
                "status": o.status,
                "payment_status": o.payment_status,
                "created_at": o.created_at.isoformat() if o.created_at else None,
                "customer_phone": o.customer_phone,
                "address": loc.address if loc else None,
                "my_total": round(sum(i.row_total for i in active), 2),
                "order_total": o.order_total,
                "prep_minutes": o.prep_minutes,
                "accepted": bool(active)
                and all(i.counter_status in ("accepted", "ready") for i in active),
                "ready": bool(active) and all(i.counter_status == "ready" for i in active),
                "items": [
                    {
                        "item_id": i.item_id,
                        "item_name": i.item_name,
                        "item_price": i.item_price,
                        "quantity": i.quantity,
                        "row_total": i.row_total,
                        "variant": i.variant,
                        "addons": [a.model_dump() for a in (i.addons or [])],
                        "status": i.status,
                        "counter_status": i.counter_status,
                        "prep_minutes": i.prep_minutes,
                    }
                    for i in mine
                ],
            }
        )
    return out


@router.post("/food-courts/counter/app-orders/{order_id}/accept")
async def counter_app_order_accept(
    order_id: str,
    data: CounterAcceptIn,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Counter accepts only its own lines and promises a prep time."""
    me, order, mine = await _counter_order_context(order_id, current_user)
    if order.status in ("ready", "handed_over", "delivered", "cancelled", "rejected"):
        raise HTTPException(status_code=400, detail="Order can no longer be accepted")
    active = [i for i in mine if i.status != "rejected"]
    if not active:
        raise HTTPException(status_code=400, detail="No active items for your counter")
    for item in active:
        if item.counter_status != "ready":
            item.counter_status = "accepted"
        item.prep_minutes = data.minutes
    await _sync_counter_progress(order, current_user.id)
    return {"message": "Accepted", "order_id": order_id, "minutes": data.minutes}


@router.post("/food-courts/counter/app-orders/{order_id}/reject")
async def counter_app_order_reject(
    order_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Reject this counter's lines. Full refund if no other counter remains."""
    from types import SimpleNamespace

    from app.services.order_service import refund_order_items

    me, order, mine = await _counter_order_context(order_id, current_user)
    if order.status in ("handed_over", "delivered", "cancelled", "rejected"):
        raise HTTPException(status_code=400, detail="Order can no longer be rejected")
    active = [i for i in mine if i.status != "rejected"]
    if not active:
        raise HTTPException(status_code=400, detail="No active items for your counter")

    others = [
        i
        for i in order.items
        if i.counter is not None
        and i.status != "rejected"
        and str(i.counter) != str(me.id)
    ]
    lines = [
        SimpleNamespace(
            item_id=i.item_id, variant=i.variant, quantity=i.quantity
        )
        for i in active
    ]
    for item in active:
        item.status = "rejected"
        item.counter_status = "rejected"
    await order.save()

    if not others:
        await _sync_counter_progress(order, current_user.id)
        return {"message": "Order rejected", "order_id": order_id, "full_refund": True}

    updated = await refund_order_items(
        order_id,
        lines=lines,
        reason=f"{me.name} rejected items",
        by_user_id=current_user.id,
        allowed_store=None,
    )
    await _sync_counter_progress(updated, current_user.id)
    if updated.user_id:
        from app.services.push_service import send_to_user

        await send_to_user(
            updated.user_id,
            "Some items rejected",
            f"{updated.order_id}: {me.name} items were rejected. Refund recorded.",
            {"order_id": updated.order_id or ""},
        )
    return {"message": "Items rejected", "order_id": order_id, "full_refund": False}


@router.post("/food-courts/counter/app-orders/{order_id}/ready")
async def counter_app_order_ready(
    order_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Counter packs its accepted lines and hands the bag to the hall."""
    me, order, mine = await _counter_order_context(order_id, current_user)
    if order.status in ("handed_over", "delivered", "cancelled", "rejected"):
        raise HTTPException(status_code=400, detail="Order can no longer be packed")
    active = [i for i in mine if i.status != "rejected"]
    if not active:
        raise HTTPException(status_code=400, detail="No active items for your counter")
    if any(i.counter_status not in ("accepted", "ready") for i in active):
        raise HTTPException(status_code=400, detail="Accept your items first")
    if order.status == "ready":
        return {"message": "Already packed", "order_id": order_id}
    for item in active:
        item.counter_status = "ready"
    await _sync_counter_progress(order, current_user.id)
    return {"message": "Marked ready", "order_id": order_id}


@router.get("/food-courts/{hall_id}/app-orders")
async def hall_app_orders(
    hall_id: str,
    current_user: User = Depends(get_current_store_admin),
) -> list[dict]:
    """Customer-app delivery orders for the hall packing desk."""
    from datetime import datetime

    from app.core.config import now_ist

    hall = await _hall_or_403(hall_id, current_user)
    today = now_ist().date()
    start = datetime.combine(today, datetime.min.time())
    orders = (
        await Order.find(
            Order.hall == hall.id,
            Order.order_type == "app",
            Order.created_at >= start,  # type: ignore[operator]
        )
        .sort("-created_at")
        .to_list()
    )
    out: list[dict] = []
    for o in orders:
        active = [i for i in o.items if i.status != "rejected"]
        grouped: dict[str, dict] = {}
        for i in active:
            key = str(i.counter) if i.counter else ""
            if key not in grouped:
                grouped[key] = {
                    "id": key or None,
                    "name": i.counter_name or "Counter",
                    "total": 0.0,
                    "accepted": True,
                    "ready": True,
                }
            grouped[key]["total"] = round(grouped[key]["total"] + i.row_total, 2)
            if i.counter_status not in ("accepted", "ready"):
                grouped[key]["accepted"] = False
            if i.counter_status != "ready":
                grouped[key]["ready"] = False
        loc = o.restaurant_service.location if o.restaurant_service else None
        out.append(
            {
                "id": str(o.id),
                "order_id": o.order_id,
                "status": o.status,
                "payment_status": o.payment_status,
                "delivery_accepted": o.delivery_accepted,
                "delivery_partner_id": (
                    str(o.delivery_partner_id) if o.delivery_partner_id else None
                ),
                "created_at": o.created_at.isoformat() if o.created_at else None,
                "customer_phone": o.customer_phone,
                "address": loc.address if loc else None,
                "order_total": o.order_total,
                "delivery_fee": o.delivery_fee,
                "prep_minutes": o.prep_minutes,
                "all_accepted": bool(grouped)
                and all(c["accepted"] for c in grouped.values()),
                "all_ready": bool(grouped)
                and all(c["ready"] for c in grouped.values()),
                "counters": list(grouped.values()),
                "items": [
                    {
                        "item_id": i.item_id,
                        "item_name": i.item_name,
                        "item_price": i.item_price,
                        "quantity": i.quantity,
                        "row_total": i.row_total,
                        "variant": i.variant,
                        "addons": [a.model_dump() for a in (i.addons or [])],
                        "status": i.status,
                        "counter": str(i.counter) if i.counter else None,
                        "counter_name": i.counter_name,
                        "counter_status": i.counter_status,
                    }
                    for i in active
                ],
            }
        )
    return out


@router.get("/food-courts/{hall_id}/payouts")
async def hall_payouts(
    hall_id: str,
    days: int = 7,
    current_user: User = Depends(get_current_store_admin),
) -> dict:
    """Split table: per counter subtotal, %, hall cut, counter gets."""
    from datetime import datetime, timedelta

    from app.core.config import now_ist

    hall = await _hall_or_403(hall_id, current_user)
    since = now_ist() - timedelta(days=max(1, min(days, 90)))
    bills = await HallBill.find(
        HallBill.hall == hall.id,
        HallBill.payment_status == "paid",
        HallBill.created_at >= since,  # type: ignore[operator]
    ).to_list()
    percents = await _percents(hall.id)
    per_store: dict[str, dict] = {}
    total = 0.0
    hall_cut = 0.0

    def add_row(store_id: str, store_name: str, subtotal: float) -> None:
        nonlocal total, hall_cut
        percent = float(percents.get(store_id, 0.0))
        cut = round(subtotal * percent / 100, 2)
        agg = per_store.setdefault(
            store_id,
            {
                "store": store_id,
                "store_name": store_name,
                "subtotal": 0.0,
                "percent": percent,
                "hall_cut": 0.0,
                "counter_gets": 0.0,
            },
        )
        agg["subtotal"] = round(agg["subtotal"] + subtotal, 2)
        agg["hall_cut"] = round(agg["hall_cut"] + cut, 2)
        agg["counter_gets"] = round(agg["counter_gets"] + subtotal - cut, 2)
        total = round(total + subtotal, 2)
        hall_cut = round(hall_cut + cut, 2)

    for b in bills:
        d = _bill_dict(b, percents)
        for row in d["split"]:
            add_row(row["store"], row["store_name"], row["subtotal"])

    # Combined app orders pay the hall once; split those lines by counter.
    app_orders = await Order.find(
        Order.hall == hall.id,
        Order.order_type == "app",
        Order.payment_status == "paid",
        Order.created_at >= since,  # type: ignore[operator]
    ).to_list()
    for o in app_orders:
        by_counter: dict[str, dict] = {}
        for item in o.items:
            if item.counter is None or item.status == "rejected":
                continue
            key = str(item.counter)
            entry = by_counter.setdefault(
                key, {"name": item.counter_name or "Counter", "subtotal": 0.0}
            )
            entry["subtotal"] = round(entry["subtotal"] + item.row_total, 2)
        for key, entry in by_counter.items():
            add_row(key, entry["name"], entry["subtotal"])

    from beanie import PydanticObjectId

    store_ids = [
        PydanticObjectId(store_id)
        for store_id in per_store
        if PydanticObjectId.is_valid(store_id)
    ]
    store_logos: dict[str, str | None] = {}
    if store_ids:
        stores = await Store.find({"_id": {"$in": store_ids}}).to_list()
        store_logos = {str(store.id): store.logo for store in stores}
    rows = list(per_store.values())
    for row in rows:
        row["store_logo"] = store_logos.get(row["store"])

    return {
        "bills": len(bills),
        "app_orders": len(app_orders),
        "total": round(total, 2),
        "hall_cut": round(hall_cut, 2),
        "counters_pay": round(total - hall_cut, 2),
        "rows": rows,
    }
