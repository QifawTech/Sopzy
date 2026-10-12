from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.errors import DuplicateKeyError
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.api.dependencies import (
    get_current_active_user,
    get_current_super_admin,
    require_roles,
)
from app.core.config import get_settings
from app.core.security import create_access_token, create_refresh_token, verify_password
from app.models.database import (
    CustomerAddress,
    DeliveryPartner,
    Order,
    User,
    resolve_role,
)
from app.models.schemas import (
    CustomerAddressCreate,
    CustomerAddressResponse,
    CustomerProfileUpdate,
    CustomerRegister,
    DeliveryPartnerRegister,
    DeliveryPartnerResponse,
    DeliveryPartnerUpdate,
    PaginatedResponse,
    RefreshTokenRequest,
    RefreshTokenResponse,
    TokenResponse,
    UserLogin,
    UserResponse,
)
from app.services.user_service import (
    AuthFailureReason,
    authenticate_user,
    create_customer_user,
    create_delivery_partner_user,
    get_user_by_email,
    get_user_by_refresh_token,
    get_user_by_username,
    store_refresh_token,
)
from app.services.order_service import create_customer_order

router = APIRouter()
limiter = Limiter(key_func=get_remote_address)


def _user_to_response(user: User) -> UserResponse:
    return UserResponse(
        id=str(user.id),
        email=user.email,
        username=user.username,
        name=user.name,
        phone=user.phone,
        is_active=user.is_active,
        is_verified=user.is_verified,
        is_store_admin=user.is_store_admin,
        is_super_admin=user.is_super_admin,
        role=resolve_role(user.role, user.is_super_admin, user.is_store_admin),
        store=str(user.store) if user.store else None,
        profile_image=user.profile_image,
        created_at=user.created_at,
    )


@router.post("/customer/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register_customer(
    request: Request,
    customer_data: CustomerRegister,
) -> UserResponse:
    if await get_user_by_email(customer_data.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )
    if await get_user_by_username(customer_data.username):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )
    try:
        user = await create_customer_user(
            name=customer_data.name,
            email=customer_data.email,
            phone=customer_data.phone,
            username=customer_data.username,
            password=customer_data.password,
            profile_image=customer_data.profile_image,
        )
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email or username already exists",
        )
    return _user_to_response(user)


@router.post("/customer/login", response_model=TokenResponse)
@limiter.limit("5/minute")
async def login_customer(
    request: Request,
    user_login: UserLogin,
) -> TokenResponse:
    auth_result = await authenticate_user(user_login.username, user_login.password)
    if not auth_result.success:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    user = auth_result.user
    assert user is not None
    if user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a customer account",
        )
    settings = get_settings()
    access_token = create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    plain_refresh, hashed_refresh = create_refresh_token()
    await store_refresh_token(user, hashed_refresh)
    return TokenResponse(
        access_token=access_token,
        refresh_token=plain_refresh,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.post("/delivery/register", response_model=DeliveryPartnerResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("3/minute")
async def register_delivery_partner(
    request: Request,
    partner_data: DeliveryPartnerRegister,
) -> DeliveryPartnerResponse:
    if await get_user_by_email(partner_data.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )
    if await get_user_by_username(partner_data.username):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )
    try:
        user = await create_delivery_partner_user(
            name=partner_data.name,
            email=partner_data.email,
            phone=partner_data.phone,
            username=partner_data.username,
            password=partner_data.password,
            profile_image=partner_data.profile_image,
        )
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email or username already exists",
        )

    now = datetime.now(UTC)
    partner = DeliveryPartner(
        user_id=user.id,
        name=partner_data.name,
        email=partner_data.email,
        phone=partner_data.phone,
        profile_image=partner_data.profile_image,
        vehicle_type=partner_data.vehicle_type,
        vehicle_name=partner_data.vehicle_name,
        aadhar_number=partner_data.aadhar_number,
        aadhar_image=partner_data.aadhar_image,
        driving_license_number=partner_data.driving_license_number,
        driving_license_image=partner_data.driving_license_image,
        is_active=False,
        is_approved=False,
        created_at=now,
        updated_at=now,
    )
    await partner.insert()

    return DeliveryPartnerResponse(
        id=str(partner.id),
        user_id=str(user.id),
        name=partner.name,
        email=partner.email,
        phone=partner.phone,
        profile_image=partner.profile_image,
        vehicle_type=partner.vehicle_type,
        vehicle_name=partner.vehicle_name,
        aadhar_number=partner.aadhar_number,
        aadhar_image=partner.aadhar_image,
        driving_license_number=partner.driving_license_number,
        driving_license_image=partner.driving_license_image,
        is_active=partner.is_active,
        is_approved=partner.is_approved,
        rejection_reason=partner.rejection_reason,
        created_at=partner.created_at,
    )


@router.post("/delivery/login", response_model=TokenResponse)
@limiter.limit("100/minute")
async def login_delivery_partner(
    request: Request,
    user_login: UserLogin,
) -> TokenResponse:
    user = await User.find_one(User.username == user_login.username)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    if user.role != "delivery_partner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a delivery partner account",
        )

    if not verify_password(user_login.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    # For delivery partners: allow login regardless of is_active flag
    # Access is controlled by is_approved in the DeliveryPartner document
    if not user.is_active:
        user.is_active = True
        user.updated_at = datetime.now(UTC)
        await user.save()

    settings = get_settings()
    access_token = create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    plain_refresh, hashed_refresh = create_refresh_token()
    await store_refresh_token(user, hashed_refresh)
    return TokenResponse(
        access_token=access_token,
        refresh_token=plain_refresh,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.get("/delivery/profile", response_model=DeliveryPartnerResponse)
async def get_delivery_partner_profile(
    current_user: User = Depends(get_current_active_user),
) -> DeliveryPartnerResponse:
    if current_user.role != "delivery_partner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a delivery partner account",
        )
    partner = await DeliveryPartner.find_one(DeliveryPartner.user_id == current_user.id)
    if not partner:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery partner profile not found",
        )
    return DeliveryPartnerResponse(
        id=str(partner.id),
        user_id=str(partner.user_id),
        name=partner.name,
        email=partner.email,
        phone=partner.phone,
        profile_image=partner.profile_image,
        vehicle_type=partner.vehicle_type,
        vehicle_name=partner.vehicle_name,
        aadhar_number=partner.aadhar_number,
        aadhar_image=partner.aadhar_image,
        driving_license_number=partner.driving_license_number,
        driving_license_image=partner.driving_license_image,
        is_active=partner.is_active,
        is_approved=partner.is_approved,
        is_available=partner.is_available,
        rejection_reason=partner.rejection_reason,
        created_at=partner.created_at,
    )


# --- Super Admin Endpoints for Delivery Partner Management ---


@router.get("/admin/delivery-partners", response_model=PaginatedResponse[DeliveryPartnerResponse])
async def list_delivery_partners(
    page: int = 1,
    limit: int = 10,
    _current_user: User = Depends(get_current_super_admin),
) -> PaginatedResponse[DeliveryPartnerResponse]:
    skip = (page - 1) * limit
    total = await DeliveryPartner.find_all().count()
    partners = await DeliveryPartner.find_all().sort("-created_at").skip(skip).limit(limit).to_list()
    return PaginatedResponse(
        items=[
            DeliveryPartnerResponse(
                id=str(p.id),
                user_id=str(p.user_id),
                name=p.name,
                email=p.email,
                phone=p.phone,
                profile_image=p.profile_image,
                vehicle_type=p.vehicle_type,
                vehicle_name=p.vehicle_name,
                aadhar_number=p.aadhar_number,
                aadhar_image=p.aadhar_image,
                driving_license_number=p.driving_license_number,
                driving_license_image=p.driving_license_image,
                is_active=p.is_active,
                is_approved=p.is_approved,
                rejection_reason=p.rejection_reason,
                created_at=p.created_at,
            )
            for p in partners
        ],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/admin/delivery-partners/{partner_id}", response_model=DeliveryPartnerResponse)
async def get_delivery_partner(
    partner_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> DeliveryPartnerResponse:
    from beanie import PydanticObjectId

    partner = await DeliveryPartner.get(PydanticObjectId(partner_id))
    if not partner:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery partner not found",
        )
    return DeliveryPartnerResponse(
        id=str(partner.id),
        user_id=str(partner.user_id),
        name=partner.name,
        email=partner.email,
        phone=partner.phone,
        profile_image=partner.profile_image,
        vehicle_type=partner.vehicle_type,
        vehicle_name=partner.vehicle_name,
        aadhar_number=partner.aadhar_number,
        aadhar_image=partner.aadhar_image,
        driving_license_number=partner.driving_license_number,
        driving_license_image=partner.driving_license_image,
        is_active=partner.is_active,
        is_approved=partner.is_approved,
        rejection_reason=partner.rejection_reason,
        created_at=partner.created_at,
    )


@router.patch("/admin/delivery-partners/{partner_id}", response_model=DeliveryPartnerResponse)
async def update_delivery_partner(
    partner_id: str,
    updates: DeliveryPartnerUpdate,
    current_user: User = Depends(get_current_super_admin),
) -> DeliveryPartnerResponse:
    from beanie import PydanticObjectId

    partner = await DeliveryPartner.get(PydanticObjectId(partner_id))
    if not partner:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery partner not found",
        )
    partner.is_active = updates.is_active
    partner.is_approved = updates.is_approved
    partner.rejection_reason = updates.rejection_reason
    if updates.is_approved and not partner.approved_at:
        partner.approved_at = datetime.now(UTC)
        partner.approved_by = current_user.id
    partner.updated_at = datetime.now(UTC)
    await partner.save()

    user = await User.get(partner.user_id)
    if user:
        user.is_active = updates.is_active
        user.updated_at = datetime.now(UTC)
        await user.save()

    return DeliveryPartnerResponse(
        id=str(partner.id),
        user_id=str(partner.user_id),
        name=partner.name,
        email=partner.email,
        phone=partner.phone,
        profile_image=partner.profile_image,
        vehicle_type=partner.vehicle_type,
        vehicle_name=partner.vehicle_name,
        aadhar_number=partner.aadhar_number,
        aadhar_image=partner.aadhar_image,
        driving_license_number=partner.driving_license_number,
        driving_license_image=partner.driving_license_image,
        is_active=partner.is_active,
        is_approved=partner.is_approved,
        rejection_reason=partner.rejection_reason,
        created_at=partner.created_at,
    )


# --- Super Admin: customers + any order ---


@router.get("/admin/customers", response_model=PaginatedResponse[UserResponse])
async def list_customers(
    q: str = "",
    page: int = 1,
    limit: int = 10,
    _current_user: User = Depends(get_current_super_admin),
) -> PaginatedResponse[UserResponse]:
    from beanie.operators import Or, RegEx

    skip = (page - 1) * limit
    query = User.find(User.role == "customer")
    if q.strip():
        query = User.find(
            User.role == "customer",
            Or(
                RegEx(User.name, f".*{q.strip()}.*", "i"),
                RegEx(User.username, f".*{q.strip()}.*", "i"),
                RegEx(User.email, f".*{q.strip()}.*", "i"),
                RegEx(User.phone, f".*{q.strip()}.*", "i"),
            ),
        )
    total = await query.count()
    users = await query.sort("-created_at").skip(skip).limit(limit).to_list()
    return PaginatedResponse(
        items=[_user_to_response(u) for u in users],
        total=total,
        page=page,
        limit=limit,
    )


@router.get("/admin/customers/{customer_id}")
async def get_customer_detail(
    customer_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    from beanie import PydanticObjectId

    from app.services.wallet_service import wallet_balance

    try:
        user = await User.get(PydanticObjectId(customer_id))
    except Exception:
        user = None
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )
    addresses = await CustomerAddress.find(
        CustomerAddress.user_id == user.id
    ).to_list()
    orders = (
        await Order.find(Order.user_id == str(user.id))
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    for o in orders:
        o.delivery_otp = None
    try:
        balance = await wallet_balance(user)
    except Exception:
        balance = 0.0
    return {
        "profile": _user_to_response(user),
        "addresses": [
            {
                "id": str(a.id),
                "label": a.label,
                "address": a.address,
                "phone": a.phone,
                "lat": a.lat,
                "lng": a.lng,
            }
            for a in addresses
        ],
        "orders": [o.model_dump(mode="json", by_alias=True) for o in orders],
        "wallet_balance": balance,
    }


@router.get("/admin/orders/{order_id}", response_model=Order)
async def get_any_order(
    order_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> Order:
    from beanie import PydanticObjectId

    order: Order | None = None
    try:
        order = await Order.get(PydanticObjectId(order_id))
    except Exception:
        order = await Order.find_one(Order.order_id == order_id)
    if order is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )
    order.delivery_otp = None
    return order


@router.get("/admin/delivery-partners/{partner_id}/orders", response_model=list[Order])
async def get_partner_orders(
    partner_id: str,
    _current_user: User = Depends(get_current_super_admin),
) -> list[Order]:
    from beanie import PydanticObjectId

    try:
        partner_oid = PydanticObjectId(partner_id)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery partner not found",
        )
    orders = (
        await Order.find(Order.delivery_partner_id == partner_oid)
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    for o in orders:
        o.delivery_otp = None
    return orders


@router.post("/customer/fcm-token")
async def save_customer_token(
    data: dict,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    from app.services.push_service import add_fcm_token

    await add_fcm_token(current_user, str(data.get("fcm_token") or ""))
    return {"message": "Token saved"}


@router.post("/delivery/fcm-token")
async def save_delivery_token(
    data: dict,
    current_user: User = Depends(require_roles("delivery_partner")),
) -> dict:
    from app.services.push_service import add_fcm_token

    await add_fcm_token(current_user, str(data.get("fcm_token") or ""))
    return {"message": "Token saved"}


# --- Customer app ordering (pilot) ---


@router.post("/customer/orders", response_model=Order)
async def place_customer_order(
    data: Order,
    current_user: User = Depends(require_roles("customer")),
) -> Order:
    return await create_customer_order(data, current_user)


@router.post("/customer/shop-checkout")
async def shop_checkout(
    data: Order,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    """UPI first, like scanner: cart parked, order born only on success.
    Cash keeps the old order-first path (/customer/orders)."""
    import hashlib
    import secrets

    from app.core.config import get_settings as _gs
    from app.core.config import now_ist
    from app.models.database import TspPayment
    from app.services import tsp_service
    from app.services.wallet_service import wallet_balance

    settings = _gs()
    if not settings.phonepe_tsp_platform_mid:
        raise HTTPException(status_code=400, detail="Online pay off")
    priced = await create_customer_order(data, current_user, insert=False)
    total = round(float(priced.order_total or 0), 2)
    if total < 1:
        raise HTTPException(status_code=400, detail="Bad amount")
    try:
        requested_wallet = round(max(0.0, float(data.wallet_amount or 0.0)), 2)
    except Exception:
        requested_wallet = 0.0
    balance = 0.0
    if requested_wallet > 0:
        try:
            balance = await wallet_balance(current_user)
        except Exception:
            balance = 0.0
    wallet_use = round(min(requested_wallet, balance, total), 2)
    charge = round(total - wallet_use, 2)
    key = hashlib.md5(
        f"{current_user.id}|{priced.store}|{priced.order_total}|{requested_wallet}".encode()
    ).hexdigest()[:16]
    if charge < 1:
        # Wallet covers it all. No gateway hop, born paid now.
        from app.services.order_service import _next_order_number
        from app.services.wallet_service import apply_wallet, issue_for_order
        from app.services.order_service import _broadcast_order_event

        if not priced.order_id:
            from app.models.database import Store as _Store

            st = await _Store.get(priced.store)
            priced.order_id = await _next_order_number(st, app=True)  # type: ignore[arg-type]
        priced.payment_status = "paid"
        priced.upi_amount = 0.0
        await priced.insert()
        if wallet_use > 0:
            applied = await apply_wallet(current_user, wallet_use, priced)
            if applied > 0:
                priced.wallet_amount = applied
                priced.order_total = round(max(0.0, float(priced.order_total) - applied), 2)
                priced.amount_collected = priced.order_total
                await priced.save()
        if priced.coupon_code or priced.delivery_coupon_code:
            from app.models.database import Coupon
            from app.services.coupon_service import burn_coupon

            for code in (priced.coupon_code, priced.delivery_coupon_code):
                if not code:
                    continue
                coupon = await Coupon.find_one(Coupon.code == code)
                if coupon is not None and coupon.status == "unused":
                    await burn_coupon(coupon, priced)
        await issue_for_order(priced)
        await _broadcast_order_event(priced, "new_order")
        await _broadcast_order_event(priced, "payment_updated")
        return {"state": "COMPLETED", "order_id": priced.order_id or ""}
    from datetime import timedelta

    window = now_ist() - timedelta(minutes=10)
    dup = await TspPayment.find_one(
        TspPayment.kind == "app_cart",
        TspPayment.state == "PENDING",
        TspPayment.created_at >= window,  # type: ignore[operator]
    )
    if dup is not None and (dup.payload or {}).get("cart_key") == key and dup.redirect_url:
        return {"redirect_url": dup.redirect_url, "ref": dup.ref}
    ref = f"TSP-APPC-{secrets.token_hex(4).upper()}"
    redirect = f"{settings.frontend_app_url}/tsp-return?ref={ref}&app=1"
    pay = await tsp_service.create_payment(
        ref, round(charge * 100), settings.phonepe_tsp_platform_mid, redirect
    )
    now = now_ist()
    try:
        await TspPayment(
            ref=ref, kind="app_cart", store=priced.store,
            amount=charge, mid=settings.phonepe_tsp_platform_mid,
            state="PENDING", redirect_url=pay["redirect_url"],
            pg_order_id=pay.get("order_id") or "",
            payload={
                "user": str(current_user.id),
                "order": priced.model_dump(mode="json"),
                "requested_wallet": wallet_use,
                "cart_key": key,
            },
            created_at=now, updated_at=now,
        ).insert()
    except Exception:
        existing = await TspPayment.find_one(TspPayment.ref == ref)
        if existing is not None and existing.redirect_url:
            return {"redirect_url": existing.redirect_url, "ref": ref}
        raise
    return {"redirect_url": pay["redirect_url"], "ref": ref}


@router.get("/customer/tsp-order/{ref}")
async def shop_order_by_ref(
    ref: str,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    """Order id for my paid app-cart checkout. Nothing until COMPLETED."""
    from app.models.database import TspPayment

    rec = await TspPayment.find_one(TspPayment.ref == ref)
    if rec is None or rec.state != "COMPLETED":
        raise HTTPException(status_code=404, detail="Not paid yet")
    if str((rec.payload or {}).get("user") or "") != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not your payment")
    p = rec.payload or {}
    if p.get("order"):
        return {"order_id": p["order"], "store": str(rec.store or "")}
    if p.get("order_ids_born"):
        return {"order_id": p["order_ids_born"][0], "store": str(rec.store or "")}
    raise HTTPException(status_code=404, detail="Order not found")


@router.get("/customer/orders", response_model=list[Order])
async def my_customer_orders(
    current_user: User = Depends(require_roles("customer")),
) -> list[Order]:
    orders = (
        await Order.find(Order.user_id == str(current_user.id))
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    for o in orders:
        o.delivery_otp = None
    return orders


@router.get("/customer/orders/{order_id}", response_model=Order)
async def my_customer_order_detail(
    order_id: str,
    current_user: User = Depends(require_roles("customer")),
) -> Order:
    order = await Order.find_one(
        Order.order_id == order_id, Order.user_id == str(current_user.id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    order.delivery_otp = None
    return order


@router.get("/customer/me", response_model=UserResponse)
async def get_customer_me(
    current_user: User = Depends(require_roles("customer")),
) -> UserResponse:
    return _user_to_response(current_user)


async def _rotate_tokens(user: User) -> RefreshTokenResponse:
    from app.core.security import create_access_token, create_refresh_token

    settings = get_settings()
    access_token = create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    plain_refresh, hashed_refresh = create_refresh_token()
    await store_refresh_token(user, hashed_refresh)
    return RefreshTokenResponse(
        access_token=access_token,
        refresh_token=plain_refresh,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.post("/customer/refresh", response_model=RefreshTokenResponse)
@limiter.limit("10/minute")
async def refresh_customer_token(
    request: Request,
    refresh_request: RefreshTokenRequest,
) -> RefreshTokenResponse:
    user = await get_user_by_refresh_token(refresh_request.refresh_token)
    if user is None or user.role != "customer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )
    return await _rotate_tokens(user)


@router.post("/delivery/refresh", response_model=RefreshTokenResponse)
@limiter.limit("10/minute")
async def refresh_delivery_token(
    request: Request,
    refresh_request: RefreshTokenRequest,
) -> RefreshTokenResponse:
    user = await get_user_by_refresh_token(refresh_request.refresh_token)
    if user is None or user.role != "delivery_partner":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )
    return await _rotate_tokens(user)


@router.patch("/customer/me", response_model=UserResponse)
async def update_customer_me(
    data: CustomerProfileUpdate,
    current_user: User = Depends(require_roles("customer")),
) -> UserResponse:
    if data.name is not None:
        current_user.name = data.name
    if data.phone is not None:
        current_user.phone = data.phone
    if data.profile_image is not None:
        current_user.profile_image = data.profile_image or None
    current_user.updated_at = datetime.now(UTC)
    await current_user.save()
    return _user_to_response(current_user)


def _address_to_response(a: CustomerAddress) -> CustomerAddressResponse:
    return CustomerAddressResponse(
        id=str(a.id),
        label=a.label,
        flat=a.flat,
        address=a.address,
        landmark=a.landmark,
        phone=a.phone,
        lat=a.lat,
        lng=a.lng,
    )


@router.get("/customer/addresses", response_model=list[CustomerAddressResponse])
async def list_customer_addresses(
    current_user: User = Depends(require_roles("customer")),
) -> list[CustomerAddressResponse]:
    items = await CustomerAddress.find(CustomerAddress.user_id == current_user.id).to_list()
    return [_address_to_response(a) for a in items]


@router.post("/customer/addresses", response_model=CustomerAddressResponse, status_code=status.HTTP_201_CREATED)
async def add_customer_address(
    data: CustomerAddressCreate,
    current_user: User = Depends(require_roles("customer")),
) -> CustomerAddressResponse:
    existing = await CustomerAddress.find(CustomerAddress.user_id == current_user.id).count()
    if existing >= 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Max 5 saved addresses")
    now = datetime.now(UTC)
    item = CustomerAddress(
        user_id=current_user.id,
        label=data.label,
        flat=data.flat,
        address=data.address,
        landmark=data.landmark,
        phone=data.phone,
        lat=data.lat,
        lng=data.lng,
        created_at=now,
    )
    await item.insert()
    return _address_to_response(item)


@router.delete("/customer/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_customer_address(
    address_id: str,
    current_user: User = Depends(require_roles("customer")),
) -> None:
    from beanie import PydanticObjectId

    item = await CustomerAddress.find_one(
        CustomerAddress.id == PydanticObjectId(address_id),
        CustomerAddress.user_id == current_user.id,
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found")
    await item.delete()
    return None
