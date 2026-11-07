"""Voice Agent business logic: slug -> Store, spoken name -> MenuItem, order assembly.

Design rules that must not be relaxed:

1. Prices always come from the MenuItem, never from the caller's payload.
   A name the menu does not have is rejected, never priced at 0.
2. Orders are created through order_service.create_order, so numbering,
   GST/fee maths and the KOT WebSocket broadcast are the same as the POS.
3. Messages the agent must SAY OUT LOUD are raised as HTTP 400. The agent's
   action router replaces 404 with a generic sentence, so a 404 is only for
   misconfiguration (unknown restaurant, unknown order id).
4. No payment-gateway credential may ever appear in a response here.
"""

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.core.config import now_ist
from app.models.database import (
    Coupon,
    MenuCategory,
    MenuItem,
    Order,
    OrderItem,
    Quote,
    QuoteItem,
    RestaurantService,
    Store,
    TheatreService,
)
from app.models.schemas import OrderStatusUpdate
from app.services import order_service, quote_service

logger = logging.getLogger(__name__)

# Order.order_type marker, so voice orders are identifiable in reports later.
VOICE_ORDER_TYPE = "voice"

# Working defaults (integration_plan.md B8). Phone orders are paid on collection.
# Must NEVER be "upi_qr": the cash pipeline and collect-payment both match "upi",
# so a "upi_qr" order would land in the cash box (AGENTS.md lesson 6).
VOICE_PAYMENT_METHOD = "cash"
VOICE_ORDER_STATUS = "pending"

# Sopzy only stores prep time once the kitchen accepts (Order.prep_minutes).
# Until then the agent still has to say something, so this is the placeholder.
VOICE_ORDER_PREP_MINUTES = 25

UNCANCELLABLE_STATUSES = (
    "preparing",
    "ready",
    "handed_over",
    "delivered",
    "cancelled",
    "rejected",
)


def _normalize(name: str) -> str:
    """Lowercase, trim, collapse internal whitespace. Nothing more.

    This is the whole of the matching rule: capitals and extra spaces are
    ignored, everything else must match exactly. No fuzzy, partial or
    substring matching -- those would let the agent invent a menu item.
    """
    return " ".join((name or "").strip().lower().split())


# --- Store resolution ---------------------------------------------------------


async def resolve_store(restaurant_id: str | None) -> Store:
    """Slug -> active Store. Slugs only: ObjectIds are deliberately not accepted."""
    if not restaurant_id or not restaurant_id.strip():
        raise HTTPException(status_code=404, detail="restaurantId is required.")

    store = await Store.find_one(Store.store_id == restaurant_id.strip())
    if store is None or store.status is False:
        raise HTTPException(status_code=404, detail="Restaurant not found.")
    return store


async def list_voice_restaurants() -> list[dict[str, str]]:
    """Every active store (integration_plan.md B7)."""
    stores = await Store.find(Store.status == True).to_list()  # noqa: E712
    # B7: plan-based filtering goes here -- join StoreSubscription (active, not
    # expired) -> SubscriptionPlan.has_voice_agent once that flag exists.
    return [{"id": s.store_id, "name": s.name} for s in stores]


# --- Menu ---------------------------------------------------------------------


async def _category_name_map(
    store_oid: PydanticObjectId,
) -> dict[PydanticObjectId, str]:
    """Active categories only, one query per request.

    MenuItem.category is an ObjectId but the agent filters and speaks the
    category *name*, so the map is built once and passed down.
    """
    categories = await MenuCategory.find(
        MenuCategory.store == store_oid,
        MenuCategory.status == True,  # noqa: E712
    ).to_list()
    return {c.id: c.category_name for c in categories}


def _serialise_item(item: MenuItem, category_name: str) -> dict:
    return {
        "id": str(item.id),
        "name": item.name,
        "category": category_name or "",
        "price": item.price,
        "currency": "INR",
        "availability": True,
        "description": item.description or "",
    }


async def get_menu(
    store: Store,
    category: str | None = None,
    search: str | None = None,
) -> list[dict]:
    cat_names = await _category_name_map(store.id)

    items = await MenuItem.find(
        MenuItem.store == store.id,
        MenuItem.status == True,  # noqa: E712
    ).to_list()

    out: list[dict] = []
    wanted_cat = _normalize(category) if category else None
    wanted_search = _normalize(search) if search else None

    for item in items:
        # Same rule as menu_service.get_public_menu_items: uncategorised items
        # are shown, items in a deactivated category are not.
        if item.category is not None and item.category not in cat_names:
            continue
        name_of_cat = cat_names.get(item.category, "") if item.category else ""

        if wanted_cat and _normalize(name_of_cat) != wanted_cat:
            continue
        # Substring is correct here and only here: `search` is a browse filter
        # from get_item_details. It cannot set a price or create an order line.
        if wanted_search and wanted_search not in _normalize(item.name):
            continue

        out.append(_serialise_item(item, name_of_cat))

    return out


async def get_menu_item(store: Store, item_id: str) -> dict:
    if not PydanticObjectId.is_valid(item_id):
        raise HTTPException(status_code=404, detail="Menu item not found.")

    item = await MenuItem.find_one(
        MenuItem.id == PydanticObjectId(item_id),
        MenuItem.store == store.id,
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found.")

    cat_names = await _category_name_map(store.id)
    category_name = cat_names.get(item.category, "") if item.category else ""
    return _serialise_item(item, category_name)


async def _match_item(store: Store, raw_name: str) -> MenuItem:
    """Strict name -> MenuItem. Every failure is a 400 the agent can speak."""
    wanted = _normalize(raw_name)
    if not wanted:
        raise HTTPException(status_code=400, detail="An item name is required.")

    all_items = await MenuItem.find(MenuItem.store == store.id).to_list()
    candidates = [item for item in all_items if _normalize(item.name) == wanted]

    if not candidates:
        raise HTTPException(
            status_code=400,
            detail=f"{raw_name} is not on the menu at {store.name}.",
        )

    available = [item for item in candidates if item.status]
    if not available:
        raise HTTPException(
            status_code=400, detail=f"{candidates[0].name} is not available today."
        )
    if len(available) > 1:
        raise HTTPException(
            status_code=400,
            detail=(
                f"More than one menu item is named '{raw_name}'. "
                "Please ask staff to place this order."
            ),
        )
    return available[0]


async def get_item_price(store: Store, item_name: str) -> dict:
    item = await _match_item(store, item_name)
    return {"name": item.name, "price": item.price}


# --- Order assembly -----------------------------------------------------------


async def resolve_order_items(store: Store, items: list) -> list[OrderItem]:
    """Requested lines -> OrderItem lines priced from the menu.

    Each element of `items` carries .name, .quantity and .special_instructions.
    """
    if not items:
        raise HTTPException(
            status_code=400, detail="Order must contain at least one item."
        )

    resolved: list[OrderItem] = []
    for line in items:
        quantity = getattr(line, "quantity", None)
        if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity < 1:
            raise HTTPException(
                status_code=400,
                detail=f"Quantity for {line.name} must be at least 1.",
            )

        menu_item = await _match_item(store, line.name)

        # special_instructions is dropped on purpose: OrderItem has no field for
        # it, and adding one would modify app/models/database.py, which this
        # change does not touch. Recorded in implementation_plan.md section 11.
        resolved.append(
            OrderItem(
                item_id=str(menu_item.id),
                item_name=menu_item.name,
                item_price=menu_item.price,
                quantity=quantity,
                row_total=menu_item.price * quantity,
            )
        )

    return resolved


def build_service_fields(
    store: Store,
    order_type: str | None,
    table_number: str | None,
) -> tuple[RestaurantService | None, TheatreService | None]:
    """Service objects order_service's validators demand, driven by store.type."""
    store_type = (store.type or "").strip().lower()

    if store_type == "theatre":
        # validate_theatre_service requires the object; "self" needs nothing else.
        return None, TheatreService(service="self")

    if store_type != "restaurant":
        # cafe returns early in validate_restaurant_service; every other type
        # (tea_shop, food court stall, ...) raises if the object is present.
        return None, None

    requested = (order_type or "takeaway").strip().lower()

    if requested == "delivery":
        raise HTTPException(
            status_code=400,
            detail=(
                "Phone delivery orders aren't supported yet. I can make this a "
                "collection order instead, or put you through to our staff."
            ),
        )

    if requested == "dine_in":
        if not table_number or not str(table_number).strip():
            raise HTTPException(
                status_code=400,
                detail=(
                    "Table number is required for dine-in orders. Please ask the "
                    "customer which table they are at."
                ),
            )
        return (
            RestaurantService(method="dine_in", table_number=str(table_number).strip()),
            None,
        )

    # Anything unrecognised is treated as a collection order.
    return RestaurantService(method="takeaway"), None


async def create_voice_order(
    store: Store,
    items: list,
    customer_name: str | None = None,
    customer_phone: str | None = None,
    order_type: str | None = None,
    table_number: str | None = None,
) -> Order:
    # Both gates run before anything is written, so a rejected call leaves no
    # orphan quote behind.
    order_items = await resolve_order_items(store, items)
    restaurant_service, theatre_service = build_service_fields(
        store, order_type, table_number
    )

    # create_order requires a quote_id, so the quote is created first -- the same
    # two-step the POS does.
    quote = await quote_service.create_or_update_quote(
        Quote(
            quote_id=None,
            store=store.id,
            items=[
                QuoteItem(
                    item_id=i.item_id,
                    item_name=i.item_name,
                    item_price=i.item_price,
                    quantity=i.quantity,
                )
                for i in order_items
            ],
            quote_total=sum(i.row_total for i in order_items),
            user_id=customer_phone or "voice-agent",
        )
    )

    # customer_name has nowhere to go: Order has customer_phone but no customer
    # name field. Dropped, recorded in implementation_plan.md section 11.
    order = Order(
        quote_id=quote.quote_id,
        store=store.id,
        items=order_items,
        order_total=0,  # overwritten by create_order via compute_order_charges
        payment_method=VOICE_PAYMENT_METHOD,
        status=VOICE_ORDER_STATUS,
        order_type=VOICE_ORDER_TYPE,
        customer_phone=customer_phone,
        restaurant_service=restaurant_service,
        theatre_service=theatre_service,
    )

    # taken_by stays None: there is no staff user behind a phone call.
    return await order_service.create_order(order)


def _estimated_time(order: Order) -> str:
    return f"{order.prep_minutes or VOICE_ORDER_PREP_MINUTES} min"


async def get_voice_order(store: Store, order_id: str) -> dict:
    # Store-scoped lookup: a valid token still cannot read another store's order.
    order = await order_service.get_order_by_id(str(store.id), order_id)
    return {
        "order_id": order.order_id,
        "status": order.status,
        "items": [
            {"name": i.item_name, "quantity": i.quantity, "price": i.item_price}
            for i in order.items
        ],
        "total": order.order_total,
        "estimated_time": _estimated_time(order),
    }


async def cancel_voice_order(
    store: Store, order_id: str, reason: str | None = None
) -> dict:
    order = await order_service.get_order_by_id(str(store.id), order_id)

    if order.status in UNCANCELLABLE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=(
                f"This order is already {order.status} and can no longer be cancelled."
            ),
        )

    # `reason` is accepted and ignored: Order has no cancellation reason field
    # and adding one would modify database.py. Recorded in section 11.
    await order_service.update_order_status(
        order.order_id,
        OrderStatusUpdate(status="cancelled"),
        allowed_store=store.id,
    )

    return {
        "order_id": order.order_id,
        "status": "cancelled",
        # Nothing was charged -- payment_status is "unpaid" at creation.
        "refund": "not_applicable",
    }


# --- Payment info -------------------------------------------------------------


def payment_info(store: Store) -> dict:
    """Static, spoken payment guidance (integration_plan.md B5).

    HARD RULE: no PhonePe field may ever be added here -- not
    phonepe_client_id, phonepe_client_secret, phonepe_callback_username or
    phonepe_callback_password. PaymentConfig is deliberately not imported by
    this module, so there is nothing to leak by accident.
    """
    return {
        "payment_methods": ["Cash", "UPI", "Card"],
        "instructions": (
            "Pay when you collect your order - cash, or scan our UPI QR at the counter."
        ),
    }


# --- Top selling items --------------------------------------------------------

# Rolling window the agent speaks about. 30 days keeps the list current without
# letting one old favourite dominate forever (owner's choice).
TOP_SELLING_WINDOW_DAYS = 30
# Clamp the caller's limit: 1..25. A bad value must never dump the whole menu.
TOP_SELLING_MIN = 1
TOP_SELLING_MAX = 25
TOP_SELLING_DEFAULT = 5


async def top_selling_items(store: Store, limit: int = TOP_SELLING_DEFAULT) -> list[str]:
    """Best seller NAMES for ONE store over the last 30 days, ranked by quantity.

    Same aggregation as the admin dashboard (dashboard_service.top_items_pipeline)
    but scoped to this store and date-windowed. Like the dashboard it has no
    order-status filter, so held/unpaid orders count too (AGENTS.md lesson 5).
    """
    if not isinstance(limit, int) or isinstance(limit, bool):
        limit = TOP_SELLING_DEFAULT
    limit = max(TOP_SELLING_MIN, min(limit, TOP_SELLING_MAX))

    end_dt = now_ist()
    start_dt = end_dt - timedelta(days=TOP_SELLING_WINDOW_DAYS)

    pipeline: list[dict[str, Any]] = [
        {
            "$match": {
                "store": store.id,
                "created_at": {"$gte": start_dt, "$lte": end_dt},
            }
        },
        {"$unwind": "$items"},
        {
            "$group": {
                "_id": "$items.item_name",
                "quantity_sold": {"$sum": "$items.quantity"},
                "revenue": {"$sum": "$items.row_total"},
            }
        },
        {"$sort": {"quantity_sold": -1}},
        {"$limit": limit},
    ]

    collection: Any = Order.get_motor_collection()
    rows = await collection.aggregate(pipeline).to_list(length=limit)
    return [row["_id"] for row in rows]


# --- Greeting -----------------------------------------------------------------

# Menu size is rounded DOWN to the nearest 10 so the agent can say "over 40"
# without ever overstating the count. Below this floor the count is not spoken
# at all (see GREETING_MENU_FLOOR), because "over 0 dishes" would be absurd.
GREETING_MENU_ROUND = 10
GREETING_MENU_FLOOR = 10
# How many best sellers the opening line names. Three is enough to sound rich
# without turning the greeting into a list the caller has to sit through.
GREETING_TOP_COUNT = 3

# Per-language greeting wording. This lives HERE, in the restaurant's own API,
# not in the voice platform -- every client owns the wording its callers hear,
# so a future non-Sopzy client is never bound to phrasing baked into the agent.
# Each language has four parts, assembled in order; {tenant} is the store name,
# {count} the rounded menu size, {items} the comma-joined best sellers. The
# "count" and "top" parts are included only when there is a real value for them.
# Non-English wording below should be checked by a native speaker before go-live.
GREETING_PARTS: dict[str, dict[str, str]] = {
    "english": {
        "welcome": "Welcome to {tenant}!",
        "count": " We have over {count} dishes on our menu.",
        "top": " Our most popular right now are {items}.",
        "cta": " What would you like to order?",
    },
    "tamil": {
        "welcome": "ஹாய்! நான் Sopzy ஓட voice assistant பேசுறேன். {tenant}-க்கு வந்ததுக்கு ரொம்ப thanks!",
        "count": " எங்ககிட்ட {count}-க்கும் மேல item இருக்கு.",
        "top": " இப்போ எங்க restaurant-ல இருக்குற signature dish சொல்றேன், உங்களுக்கு புடிச்சிருக்கான்னு பாருங்க: {items}.",
        "cta": " இதுல இருந்து என்ன order பண்றீங்க?",
    },
    "telugu": {
        "welcome": "నమస్కారం! {tenant} కి స్వాగతం.",
        "count": " మా దగ్గర {count}కి పైగా వంటకాలు ఉన్నాయి.",
        "top": " ప్రస్తుతం ఎక్కువగా అమ్ముడవుతున్నవి: {items}.",
        "cta": " మీరు ఏమి ఆర్డర్ చేయాలనుకుంటున్నారు?",
    },
    "kannada": {
        "welcome": "ನಮಸ್ಕಾರ! {tenant} ಗೆ ಸ್ವಾಗತ.",
        "count": " ನಮ್ಮಲ್ಲಿ {count}ಕ್ಕೂ ಹೆಚ್ಚು ಖಾದ್ಯಗಳಿವೆ.",
        "top": " ಈಗ ಹೆಚ್ಚು ಮಾರಾಟವಾಗುತ್ತಿರುವವು: {items}.",
        "cta": " ನೀವು ಏನು ಆರ್ಡರ್ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?",
    },
    "malayalam": {
        "welcome": "നമസ്കാരം! {tenant} ലേക്ക് സ്വാഗതം.",
        "count": " ഞങ്ങളുടെ പക്കൽ {count}ൽ അധികം വിഭവങ്ങൾ ഉണ്ട്.",
        "top": " ഇപ്പോൾ ഏറ്റവും കൂടുതൽ വിറ്റഴിയുന്നവ: {items}.",
        "cta": " നിങ്ങൾ എന്ത് ഓർഡർ ചെയ്യാൻ ആഗ്രഹിക്കുന്നു?",
    },
    "hindi": {
        "welcome": "नमस्ते! {tenant} में आपका स्वागत है।",
        "count": " हमारे पास {count} से अधिक व्यंजन हैं।",
        "top": " अभी सबसे ज़्यादा बिकने वाले: {items}।",
        "cta": " आप क्या ऑर्डर करना चाहेंगे?",
    },
}


async def build_greeting(store: Store, lang: str = "english") -> dict:
    """A ready-to-speak opening line for ONE store, in the requested language.

    The voice platform passes the caller's language (``lang``) and speaks the
    returned ``greeting`` verbatim -- it holds no wording of its own. Unknown or
    unsupported languages fall back to English rather than failing.

    Two guards keep the line honest:
      * ``menu_count`` is rounded DOWN to the nearest 10 and dropped below
        GREETING_MENU_FLOOR, so the count clause is spoken only for a menu big
        enough to round to something ("over 40"), never "over 0".
      * the best-sellers clause is spoken only when there are recent sales.

    ``menu_count`` and ``top_selling`` are returned alongside the sentence for
    any caller that wants the raw figures, but ``greeting`` is the main output.
    """
    menu = await get_menu(store)
    top = await top_selling_items(store, GREETING_TOP_COUNT)

    menu_count = (len(menu) // GREETING_MENU_ROUND) * GREETING_MENU_ROUND
    if menu_count < GREETING_MENU_FLOOR:
        menu_count = 0  # too small to speak -- see docstring

    parts = GREETING_PARTS.get((lang or "english").strip().lower(), GREETING_PARTS["english"])
    text = parts["welcome"].format(tenant=store.name)
    if menu_count:
        text += parts["count"].format(count=menu_count)
    if top:
        text += parts["top"].format(items=", ".join(top))
    text += parts["cta"]

    return {
        "restaurant_name": store.name,
        "language": (lang or "english").strip().lower(),
        "menu_count": menu_count,
        "top_selling": top,
        "greeting": text,
    }


# --- Discovery (cross-store "find a dish near me") ----------------------------
#
# Used by the outside-the-store voice agent ("Sopzy Discovery" tenant), NOT by
# the in-store ordering agent. These functions span ALL visible stores, whereas
# everything above is scoped to one resolved Store. See VOICE_DISCOVERY_PLAN.md.

DISCOVER_DEFAULT_LIMIT = 5
DISCOVER_MAX_LIMIT = 10
# Distance bands (km): a nearer band always beats a farther one; popularity and
# price only break ties WITHIN a band. A store with no usable coordinates (or
# when the caller sent no location) lands in the farthest band, so it is still
# returned, just after every store we could place on the map.
DISCOVER_NEAR_KM = 2.0
DISCOVER_MID_KM = 5.0
DISCOVER_UNKNOWN_BAND = 3
# Serviceability gate: the farthest a store can be and still count as food the
# customer could actually get. Beyond this it is DROPPED, not ranked low --
# the bands have no upper bound, so without this a store in another city sits
# in the same "far" band as one 6 km away and can outrank it on popularity
# (a Chennai store really did surface 4th for a caller in Madurai).
#
# 10 km is deliberately looser than the 4-5 km the big delivery apps gate at:
# Sopzy's stores are still sparse, and an empty answer is worse for the caller
# than a slightly far one. Tighten it as coverage grows -- it is one number.
# Straight-line (see _haversine_km), so the real road distance is always a bit
# MORE than this; that makes the gate conservative, which is the safe direction.
DISCOVER_MAX_KM = 10.0
# Popularity window, matching top_selling_items / the admin dashboard.
DISCOVER_WINDOW_DAYS = 30


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in km between two lat/lng points."""
    from math import asin, cos, radians, sin, sqrt

    earth_km = 6371.0
    d_lat = radians(lat2 - lat1)
    d_lng = radians(lng2 - lng1)
    a = (
        sin(d_lat / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lng / 2) ** 2
    )
    return 2 * earth_km * asin(sqrt(a))


def _clean_coord(lat: Any, lng: Any) -> tuple[float | None, float | None]:
    """Parse and sanity-check a caller-supplied coordinate pair.

    The values arrive from the phone via the voice platform's context bag and
    are untrusted: anything that is not a real on-Earth coordinate becomes
    (None, None), which simply turns distance sorting off for this call rather
    than raising. Bad GPS must never crash a lookup.
    """
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError):
        return None, None
    if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0):
        return None, None
    return lat_f, lng_f


async def _dish_order_counts(wanted: str) -> dict[PydanticObjectId, int]:
    """Orders per store, in the last 30 days, that contained the dish.

    "Popularity" for the ranking. Counts ORDERS (not units), matched case-
    insensitively against items.item_name. Like top_selling_items it has no
    order-status filter, so held/unpaid orders count too (AGENTS.md lesson 5).
    """
    import re

    end_dt = now_ist()
    start_dt = end_dt - timedelta(days=DISCOVER_WINDOW_DAYS)
    pattern = re.escape(wanted)

    pipeline: list[dict[str, Any]] = [
        {
            "$match": {
                "created_at": {"$gte": start_dt, "$lte": end_dt},
                "items.item_name": {"$regex": pattern, "$options": "i"},
            }
        },
        {"$group": {"_id": "$store", "order_count": {"$sum": 1}}},
    ]
    collection: Any = Order.get_motor_collection()
    rows = await collection.aggregate(pipeline).to_list(length=None)
    return {row["_id"]: row["order_count"] for row in rows}


async def _customer_perks(customer_id: Any) -> dict[PydanticObjectId, dict]:
    """This customer's usable coupons, grouped by the store that funds them.

    Returns {store_oid: {"meal": <rupees or 0>, "delivery": bool, "rank": int}}.
    Only `unused` coupons that have not passed their expiry count; an expired
    row is skipped but NOT rewritten here, because discovery is a read path and
    must not mutate a coupon as a side effect of someone naming a dish
    (coupon_service.my_coupons owns that transition).

    `rank` drives the ordering: a meal coupon (real money, Rs 200) outranks a
    free-delivery one, and holding both outranks either alone. A bad or absent
    customer id is not an error -- it simply means no perks, so a caller that
    sent nothing gets exactly today's behaviour.
    """
    if not customer_id or not PydanticObjectId.is_valid(str(customer_id)):
        return {}

    coupons = await Coupon.find(
        Coupon.customer == PydanticObjectId(str(customer_id)),
        Coupon.status == "unused",
    ).to_list()

    now = datetime.now(UTC)
    perks: dict[PydanticObjectId, dict] = {}
    for coupon in coupons:
        if coupon.store is None:
            continue
        expires = _aware_dt(coupon.expires_at)
        if expires is not None and expires < now:
            continue
        entry = perks.setdefault(coupon.store, {"meal": 0.0, "delivery": False})
        if coupon.kind == "meal":
            # Keep the best meal coupon if a store somehow funded more than one.
            entry["meal"] = max(entry["meal"], float(coupon.value or 0.0))
        elif coupon.kind == "delivery":
            entry["delivery"] = True

    for entry in perks.values():
        entry["rank"] = (2 if entry["meal"] else 0) + (1 if entry["delivery"] else 0)
    return perks


def _aware_dt(value: datetime | None) -> datetime | None:
    """Mongo hands back naive datetimes; treat them as UTC so compares are safe.

    Same rule as wallet_service._aware, repeated rather than imported to keep
    this module free of a wallet dependency it otherwise has no use for.
    """
    if value is None:
        return None
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def _perk_phrase(entry: dict | None) -> str:
    """The coupon clause for one shop, in plain English, or "" for no coupon.

    Plain words and plain digits on purpose: the agent translates this line into
    the caller's language, and the rupee figure is the part it must not invent.
    """
    if not entry:
        return ""
    bits: list[str] = []
    if entry.get("meal"):
        bits.append(f"a Rs {_money(entry['meal'])} food coupon")
    if entry.get("delivery"):
        bits.append("a free delivery coupon")
    return " and ".join(bits)


async def discover_dish(
    dish: str,
    lat: Any = None,
    lng: Any = None,
    limit: int = DISCOVER_DEFAULT_LIMIT,
    customer: Any = None,
) -> dict:
    """Visible stores that sell a dish, the caller's coupon stores first.

    Matching is SUBSTRING and case-insensitive (so "biriyani" finds "Chicken
    Biriyani") -- the opposite of the strict exact-match used for ordering,
    because here we are browsing, not pricing an order line. Visibility reuses
    the customer app's own rules so discovery can never surface a store the app
    itself hides.

    `customer` is optional and is this customer's id, forwarded by the voice
    platform from the per-call context bag. Given one, a store where they hold
    an unused coupon is ranked ABOVE every store where they do not, even a much
    nearer one (owner's call), and the coupon is named in `summary` so the agent
    says it out loud. Sent nothing, this behaves exactly as it did before.
    """
    # Canonical app-visibility rules; one source of truth, imported locally to
    # avoid an api<-service import cycle at module load (customer.py does the
    # same with order_service).
    from app.api.v1.customer import _in_app, _is_counter

    wanted = _normalize(dish)
    if not wanted:
        raise HTTPException(status_code=400, detail="A dish name is required.")

    if not isinstance(limit, int) or isinstance(limit, bool):
        limit = DISCOVER_DEFAULT_LIMIT
    limit = max(1, min(limit, DISCOVER_MAX_LIMIT))

    lat_f, lng_f = _clean_coord(lat, lng)

    # Active items whose name contains the dish.
    items = await MenuItem.find(MenuItem.status == True).to_list()  # noqa: E712
    matched = [
        i for i in items if i.store is not None and wanted in _normalize(i.name)
    ]
    if not matched:
        return {
            "dish": dish,
            "found": 0,
            "shops": [],
            "summary": _dish_summary(dish, []),
        }

    store_ids = {i.store for i in matched}
    fetched = await Store.find({"_id": {"$in": list(store_ids)}}).to_list()
    stores = {s.id: s for s in fetched}

    popularity = await _dish_order_counts(wanted)
    perks = await _customer_perks(customer)

    shops: list[dict] = []
    for sid in store_ids:
        store = stores.get(sid)
        if store is None or store.status is False:
            continue
        if not _in_app(store) or _is_counter(store):
            continue

        its = [i for i in matched if i.store == sid]
        cheapest = min(i.price for i in its)

        distance = None
        if lat_f is not None and store.lat is not None and store.lng is not None:
            distance = round(_haversine_km(lat_f, lng_f, store.lat, store.lng), 1)

        # Stage 1, the serviceability gate: too far is not "ranked last", it is
        # not an option. Dropping it here is what keeps the ranking below from
        # ever having to weigh a store in another city.
        #
        # A store whose distance we could not work out (the caller sent no
        # location, or the store has no coordinates) is KEPT on purpose: we
        # cannot show it is too far, and silently hiding a store because its
        # owner never set a pin would lose them real orders. Those already sort
        # last via _distance_key.
        if distance is not None and distance > DISCOVER_MAX_KM:
            continue

        perk = perks.get(sid)
        shops.append(
            {
                "store_id": store.store_id,
                "name": store.name,
                "distance_km": distance,
                "order_count": popularity.get(sid, 0),
                "cheapest": cheapest,
                "items": sorted(i.name for i in its),
                # "" when this customer holds no coupon here. The app reads
                # these three to badge the shop card; the agent speaks `perk`.
                "perk": _perk_phrase(perk),
                "meal_coupon": float(perk["meal"]) if perk else 0.0,
                "delivery_coupon": bool(perk["delivery"]) if perk else False,
            }
        )

    def _distance_key(distance: float | None) -> float:
        # Unknown distance sorts last, exactly as DISCOVER_UNKNOWN_BAND did.
        return float("inf") if distance is None else distance

    # coupon desc -> distance asc (nearest first) -> popularity desc -> cheapest asc.
    #
    # The coupon outranks DISTANCE here, which is a deliberate reversal of the
    # old "a nearer store always beats a farther one": a store the customer holds
    # a coupon for is surfaced first even when a closer store also sells the
    # dish (owner's decision). Both coupons beat a meal coupon alone, which
    # beats free delivery alone -- see _customer_perks for the rank. Among
    # stores with the same perk rank the previous order is untouched, so with no
    # customer (every rank 0) this sorts exactly as it always did.
    def _rank_of(shop: dict) -> int:
        meal = shop.get("meal_coupon") or 0
        delivery = shop.get("delivery_coupon") or False
        return (2 if meal else 0) + (1 if delivery else 0)

    shops.sort(
        key=lambda s: (
            -_rank_of(s),
            _distance_key(s["distance_km"]),
            -s["order_count"],
            s["cheapest"],
        )
    )

    top = shops[:limit]
    return {
        "dish": dish,
        "found": len(shops),
        "shops": top,
        "summary": _dish_summary(dish, top),
    }


def _dish_summary(dish: str, shops: list[dict]) -> str:
    """One speakable line naming the shops, for the agent to read out.

    The voice platform only reads a list's LENGTH when a tool has no
    success_template ("2 shops"), which told the agent nothing it could say.
    This endpoint therefore returns the sentence itself and the tool's
    success_template is just "{summary}".

    Deliberately plain English and plain digits: the agent translates it into
    the caller's language, and the numbers are what must not be invented.
    """
    if not shops:
        return f"No shop near the customer sells {dish}."

    parts: list[str] = []
    for shop in shops:
        bits = [shop["name"]]
        if shop["distance_km"] is not None:
            bits.append(f"{shop['distance_km']} km away")
        if shop["cheapest"]:
            bits.append(f"cheapest {_money(shop['cheapest'])} rupees")
        if shop.get("perk"):
            bits.append(f"and the customer has {shop['perk']} to use there")
        parts.append(", ".join(bits))

    one = len(shops) == 1
    noun, verb = ("shop", "sells") if one else ("shops", "sell")
    # The ordering claim has to match the order actually used, and now it does:
    # the sort is distance ascending, so "nearest first" is literally true.
    # Popularity and price survive only as tie-breaks and decide nothing unless
    # two shops sit at the same distance, or no location was sent and every
    # distance is unknown. With a coupon in play the stores really are
    # offers-first, so that case says so -- see the sort in discover_dish.
    if one:
        order = ""
    elif any(s.get("perk") for s in shops):
        order = ", your offers first"
    else:
        order = ", nearest first"
    return (
        f"{len(shops)} {noun} near the customer {verb} {dish}{order}: "
        + "; ".join(parts)
        + "."
    )


def _money(value: float) -> str:
    """150.0 -> '150'; 150.5 -> '150.50'. Avoids the agent saying 'point zero'."""
    return str(int(value)) if float(value).is_integer() else f"{value:.2f}"


# The outside-the-store opening line. Kept here (not in the voice platform) for
# the same reason build_greeting is: the client owns the wording its callers
# hear. Two variants per language -- with the caller's name and without.
DISCOVER_GREETING_PARTS: dict[str, dict[str, str]] = {
    "english": {
        "named": "Hello {name}! What would you like to eat today?",
        "plain": "Hello! What would you like to eat today?",
    },
    "tamil": {
        "named": "ஹாய் {name}! நான் Sopzy voice assistant. இன்னிக்கி என்ன சாப்பிடலாம்னு இருக்கீங்க? என்ன dish-னு மட்டும் சொல்லுங்க, நான் best shops-ஆ recommend பண்றேன்.",
        "plain": "ஹாய்! நான் Sopzy voice assistant. இன்னிக்கி என்ன சாப்பிடலாம்னு இருக்கீங்க? என்ன dish-னு மட்டும் சொல்லுங்க, நான் best shops-ஆ recommend பண்றேன்.",
    },
    "telugu": {
        "named": "నమస్కారం {name}! ఈ రోజు ఏమి తినాలనుకుంటున్నారు?",
        "plain": "నమస్కారం! ఈ రోజు ఏమి తినాలనుకుంటున్నారు?",
    },
    "kannada": {
        "named": "ನಮಸ್ಕಾರ {name}! ಇಂದು ಏನು ತಿನ್ನಲು ಇಷ್ಟಪಡುತ್ತೀರಿ?",
        "plain": "ನಮಸ್ಕಾರ! ಇಂದು ಏನು ತಿನ್ನಲು ಇಷ್ಟಪಡುತ್ತೀರಿ?",
    },
    "malayalam": {
        "named": "നമസ്കാരം {name}! ഇന്ന് എന്ത് കഴിക്കാനാണ് ആഗ്രഹം?",
        "plain": "നമസ്കാരം! ഇന്ന് എന്ത് കഴിക്കാനാണ് ആഗ്രഹം?",
    },
    "hindi": {
        "named": "नमस्ते {name}! आज आप क्या खाना चाहेंगे?",
        "plain": "नमस्ते! आज आप क्या खाना चाहेंगे?",
    },
}


async def discover_greeting(name: str | None = None, lang: str = "english") -> dict:
    """A ready-to-speak opening line for the discovery agent, in `lang`.

    No DB access, so it never fails: the voice platform fetches this once at
    connect and speaks `greeting` verbatim. Falls back to English for an
    unknown language and to the nameless variant when no name was sent.
    """
    lang_key = (lang or "english").strip().lower()
    parts = DISCOVER_GREETING_PARTS.get(lang_key, DISCOVER_GREETING_PARTS["english"])

    clean_name = (name or "").strip()
    text = parts["named"].format(name=clean_name) if clean_name else parts["plain"]

    return {"language": lang_key, "greeting": text}
