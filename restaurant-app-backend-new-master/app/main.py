from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import motor.motor_asyncio
from beanie import init_beanie
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api.v1 import (
    ads,
    auth,
    banners,
    cafe,
    customer,
    customer_auth,
    dashboard,
    delivery,
    foodcourt,
    franchise,
    global_categories,
    menu,
    orders,
    payments,
    plans,
    quotes,
    referrals,
    settlements,
    shop_guest,
    staff,
    store,
    store_pages,
    theatre_screens,
    tsp,
    uploads,
    voice_agent,
    wallet,
    wishlist,
    ws,
)
from app.core.config import get_settings
from app.models.database import (
    Ad,
    Banner,
    Coupon,
    CustomerAddress,
    DeliveryTrip,
    Franchise,
    FranchiseCommission,
    GlobalCategory,
    HallBill,
    ScratchCard,
    WalletTxn,
    DeliveryPartner,
    PlatformSettings,
    RiderReferral,
    Settlement,
    MenuCategory,
    MenuItem,
    Order,
    OrderGroup,
    PaymentConfig,
    Quote,
    StorePage,
    StoreSubscription,
    SubscriptionPlan,
    TheatreScreen,
    TspPayment,
    User,
)
from app.models.database import Store as StoreModel
from app.models.database import Wishlist as WishlistModel


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    import asyncio
    import logging

    settings = get_settings()
    client: motor.motor_asyncio.AsyncIOMotorClient = (  # type: ignore[type-arg]
        motor.motor_asyncio.AsyncIOMotorClient(
            settings.mongodb_string, uuidRepresentation="standard"
        )
    )
    db = client[settings.database_name]
    await init_beanie(
        database=db,  # type: ignore[arg-type]
        document_models=[
            User,
            Ad,
            Franchise,
            FranchiseCommission,
            StoreModel,
            MenuItem,
            MenuCategory,
            Quote,
            Order,
            SubscriptionPlan,
            PaymentConfig,
            StoreSubscription,
            StorePage,
            Banner,
            GlobalCategory,
            HallBill,
            TheatreScreen,
            TspPayment,
            DeliveryPartner,
            CustomerAddress,
            OrderGroup,
            DeliveryTrip,
            ScratchCard,
            WalletTxn,
            Coupon,
            PlatformSettings,
            RiderReferral,
            Settlement,
            WishlistModel,
        ],
    )

    # Background loop: rider requests unanswered in 60s go to next rider.
    async def _sweep_rider_requests() -> None:
        from app.services.order_service import sweep_stale_rider_requests

        while True:
            try:
                await asyncio.sleep(20)
                await sweep_stale_rider_requests()
            except asyncio.CancelledError:
                break
            except Exception:
                logging.getLogger(__name__).exception("Rider sweep failed")

    sweep_task = asyncio.create_task(_sweep_rider_requests())
    try:
        yield
    finally:
        sweep_task.cancel()


app = FastAPI(
    lifespan=lifespan,
    title="Restaurant App API",
    description="API for Restaurant App",
    version="0.1.0",
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please try again later."},
    )


app.state.limiter = auth.limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_handler)  # type: ignore[arg-type]
app.add_middleware(SlowAPIMiddleware)

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(ads.router, prefix="/api/v1", tags=["ads"])
app.include_router(banners.router, prefix="/api/v1", tags=["banners"])
app.include_router(customer_auth.router, prefix="/api/v1", tags=["customer-delivery"])
app.include_router(delivery.router, prefix="/api/v1", tags=["delivery"])
app.include_router(referrals.router, prefix="/api/v1", tags=["referrals"])
app.include_router(settlements.router, prefix="/api/v1", tags=["settlements"])
app.include_router(foodcourt.router, prefix="/api/v1", tags=["food-court"])
app.include_router(global_categories.router, prefix="/api/v1", tags=["global-categories"])
app.include_router(customer.router, prefix="/api/v1", tags=["customer-search"])
app.include_router(staff.router, prefix="/api/v1", tags=["staff"])
app.include_router(store.router, prefix="/api/v1", tags=["store"])
app.include_router(franchise.router, prefix="/api/v1", tags=["franchise"])
app.include_router(menu.router, prefix="/api/v1", tags=["menu"])
app.include_router(orders.router, prefix="/api/v1", tags=["orders"])
app.include_router(quotes.router, prefix="/api/v1", tags=["quotes"])
app.include_router(shop_guest.router, prefix="/api/v1", tags=["shop-guest"])
app.include_router(payments.router, prefix="/api/v1", tags=["payments"])
app.include_router(dashboard.router, prefix="/api/v1", tags=["dashboard"])
app.include_router(plans.router, prefix="/api/v1", tags=["plans"])
app.include_router(store_pages.router, prefix="/api/v1", tags=["store-pages"])
app.include_router(tsp.router, prefix="/api/v1", tags=["tsp"])
app.include_router(theatre_screens.router, prefix="/api/v1", tags=["theatre-screens"])
app.include_router(uploads.router, prefix="/api/v1", tags=["uploads"])
app.include_router(wallet.router, prefix="/api/v1", tags=["wallet"])
app.include_router(wishlist.router, prefix="/api/v1", tags=["wishlist"])
app.include_router(cafe.router, prefix="/api/v1/cafe", tags=["cafe"])
app.include_router(voice_agent.router, prefix="/api/v1", tags=["voice-agent"])
app.include_router(ws.router)


@app.get("/")
async def health_check() -> dict[str, str]:
    return {
        "status": "healthy",
        "service": "restaurant-app",
        "version": "0.1.0",
    }