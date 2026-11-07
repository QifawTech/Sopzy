"""Voice Agent HTTP surface. Thin: every decision lives in voice_agent_service.

Response shapes here are fixed by what the Voice Agent parses:
  * /restaurants must be a BARE ARRAY with the key "id" (its sync parser
    rejects a wrapper object and rejects "restaurant_id").
  * the create-order response must carry "order_id" at the TOP LEVEL, because
    the tool's spoken template is "... the order ID is {order_id}."
  * restaurantId (camelCase) in the query string, restaurant_id (snake_case)
    in the create-order body. That is what the agent sends; both are honoured
    exactly as sent.

Auth is attached to the router, not to individual routes, so a route added
later cannot accidentally be public.
"""

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel

from app.api.v1.auth import limiter
from app.core.voice_auth import require_voice_agent_token
from app.services import voice_agent_service

router = APIRouter(
    prefix="/voice-agent",
    tags=["voice-agent"],
    dependencies=[Depends(require_voice_agent_token)],
)


class VoiceOrderItemIn(BaseModel):
    name: str
    quantity: int = 1
    special_instructions: str | None = None


class VoiceOrderIn(BaseModel):
    items: list[VoiceOrderItemIn]
    customer_name: str | None = None
    customer_phone: str | None = None
    order_type: str | None = None  # dine_in | takeaway | delivery
    table_number: str | None = None
    restaurant_id: str | None = None  # snake_case in the BODY


@router.get("/restaurants")
@limiter.limit("30/minute")
async def list_restaurants(request: Request) -> list[dict[str, str]]:
    # Bare array, key "id". Do not wrap this.
    return await voice_agent_service.list_voice_restaurants()


@router.get("/menu")
@limiter.limit("120/minute")
async def get_menu(
    request: Request,
    restaurantId: str | None = Query(None),  # noqa: N803 - the agent sends camelCase
    category: str | None = Query(None),
    search: str | None = Query(None),
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    items = await voice_agent_service.get_menu(store, category=category, search=search)
    return {"success": True, "items": items}


@router.get("/menu/{item_id}")
@limiter.limit("120/minute")
async def get_menu_item(
    request: Request,
    item_id: str,
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    item = await voice_agent_service.get_menu_item(store, item_id)
    return {"success": True, "item": item}


@router.get("/price")
@limiter.limit("120/minute")
async def get_price(
    request: Request,
    item_name: str = Query(...),
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    priced = await voice_agent_service.get_item_price(store, item_name)
    return {"success": True, **priced}


@router.post("/orders")
@limiter.limit("60/minute")
async def create_order(
    request: Request,
    payload: VoiceOrderIn,
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    store = await voice_agent_service.resolve_store(
        payload.restaurant_id or restaurantId
    )
    order = await voice_agent_service.create_voice_order(
        store,
        items=payload.items,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        order_type=payload.order_type,
        table_number=payload.table_number,
    )
    return {
        "success": True,
        "order_id": order.order_id,  # must stay top level
        "total": order.order_total,
        "status": order.status,
        "estimated_time": voice_agent_service._estimated_time(order),
        "items_count": len(order.items),
    }


@router.get("/orders/{order_id}")
@limiter.limit("60/minute")
async def get_order(
    request: Request,
    order_id: str,
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    order = await voice_agent_service.get_voice_order(store, order_id)
    return {"success": True, **order}


@router.delete("/orders/{order_id}")
@limiter.limit("60/minute")
async def cancel_order(
    request: Request,
    order_id: str,
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    # The agent omits the body when the caller gave no reason, so a missing or
    # unparseable body is normal here, not an error.
    reason = None
    try:
        body = await request.json()
        if isinstance(body, dict):
            reason = body.get("reason")
    except Exception:
        reason = None

    store = await voice_agent_service.resolve_store(restaurantId)
    result = await voice_agent_service.cancel_voice_order(store, order_id, reason)
    return {"success": True, **result}


@router.get("/top-selling")
@limiter.limit("60/minute")
async def top_selling(
    request: Request,
    restaurantId: str | None = Query(None),  # noqa: N803 - the agent sends camelCase
    limit: int = Query(5),
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    items = await voice_agent_service.top_selling_items(store, limit)
    return {"success": True, "items": items}


@router.get("/greeting")
@limiter.limit("60/minute")
async def greeting(
    request: Request,
    restaurantId: str | None = Query(None),  # noqa: N803 - the agent sends camelCase
    lang: str = Query("english"),
) -> dict:
    # Fetched once at session start. Returns "greeting": a ready-to-speak opening
    # line in the requested language (lang), which the voice agent speaks as-is.
    # "restaurant_name", "menu_count" and "top_selling" are returned too for any
    # caller that wants the raw figures. Unknown languages fall back to English.
    store = await voice_agent_service.resolve_store(restaurantId)
    return {"success": True, **await voice_agent_service.build_greeting(store, lang)}


@router.get("/payment-info")
@limiter.limit("60/minute")
async def get_payment_info(
    request: Request,
    restaurantId: str | None = Query(None),  # noqa: N803
) -> dict:
    store = await voice_agent_service.resolve_store(restaurantId)
    return {"success": True, **voice_agent_service.payment_info(store)}


# --- Discovery (outside-the-store "Sopzy Discovery" agent) --------------------
# These two are the ONLY /voice-agent routes that are not scoped to one store:
# they span every visible store to answer "who near me sells this dish". lat/lng
# are typed as plain strings (not float) on purpose -- they come from the phone
# via the voice platform's context bag and may be absent or junk; the service
# sanitises them and simply drops distance sorting rather than returning 422.


@router.get("/discover/dish")
@limiter.limit("120/minute")
async def discover_dish(
    request: Request,
    q: str = Query(..., description="The dish the customer asked for"),
    lat: str | None = Query(None),
    lng: str | None = Query(None),
    limit: int = Query(5, ge=1, le=10),
    customer: str | None = Query(
        None, description="Customer id, to rank their coupon stores first"
    ),
) -> dict:
    # `customer` is typed as a plain string for the same reason lat/lng are: it
    # arrives from the phone via the platform's context bag and may be absent or
    # junk. The service treats anything that is not a real id as "no coupons"
    # rather than returning 422.
    return await voice_agent_service.discover_dish(q, lat, lng, limit, customer)


@router.get("/discover/greeting")
@limiter.limit("120/minute")
async def discover_greeting(
    request: Request,
    name: str | None = Query(None),
    lang: str = Query("english"),
) -> dict:
    # Fetched once at connect by the discovery agent and spoken verbatim. No
    # store, no DB -- just the opening line in the requested language.
    return {"success": True, **await voice_agent_service.discover_greeting(name, lang)}
