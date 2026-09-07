from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.errors import DuplicateKeyError
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.api.dependencies import (
    get_current_active_user,
    get_current_super_admin,
)
from app.core.config import get_settings
from app.core.security import create_access_token, create_refresh_token, verify_password
from app.models.database import (
    DeliveryPartner,
    User,
    resolve_role,
)
from app.models.schemas import (
    CustomerRegister,
    DeliveryPartnerRegister,
    DeliveryPartnerResponse,
    DeliveryPartnerUpdate,
    PaginatedResponse,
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
    get_user_by_username,
    store_refresh_token,
)

router = APIRouter()
limiter = Limiter(key_func=get_remote_address)


def _user_to_response(user: User) -> UserResponse:
    return UserResponse(
        id=str(user.id),
        email=user.email,
        username=user.username,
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
