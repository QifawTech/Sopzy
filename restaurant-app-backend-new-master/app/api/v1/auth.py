from fastapi import APIRouter, Depends, HTTPException, Request, status
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.api.dependencies import get_current_active_user
from app.core.config import get_settings
from app.core.security import create_access_token, create_refresh_token
from app.models.database import User, resolve_role
from app.models.schemas import (
    RefreshTokenRequest,
    RefreshTokenResponse,
    TokenWithUser,
    UserCreate,
    UserLogin,
    UserResponse,
)
from app.services.user_service import (
    AuthFailureReason,
    authenticate_user,
    create_super_admin,
    create_user,
    get_user_by_email,
    get_user_by_refresh_token,
    get_user_by_username,
    revoke_refresh_token,
    store_refresh_token,
    super_admin_exists,
)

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
        is_franchise_admin=user.is_franchise_admin,
        role=resolve_role(user.role, user.is_super_admin, user.is_store_admin),
        store=str(user.store) if user.store else None,
        franchise_id=str(user.franchise_id) if user.franchise_id else None,
        profile_image=user.profile_image,
        created_at=user.created_at,
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("3/minute")
async def register(
    request: Request,
    user_data: UserCreate,
) -> UserResponse:
    existing_email = await get_user_by_email(user_data.email)
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    existing_username = await get_user_by_username(user_data.username)
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )

    user = await create_user(user_data)
    return _user_to_response(user)


@router.post(
    "/register-super-admin",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("1/minute")
async def register_super_admin(
    request: Request,
    user_data: UserCreate,
) -> UserResponse:
    if await super_admin_exists():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A super admin already exists",
        )

    existing_email = await get_user_by_email(user_data.email)
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    existing_username = await get_user_by_username(user_data.username)
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )

    user = await create_super_admin(user_data)
    return _user_to_response(user)


@router.post("/login", response_model=TokenWithUser)
@limiter.limit("5/minute")
async def login(
    request: Request,
    user_login: UserLogin,
) -> TokenWithUser:
    settings = get_settings()
    auth_result = await authenticate_user(user_login.username, user_login.password)

    if not auth_result.success:
        if auth_result.failure_reason == AuthFailureReason.USER_INACTIVE:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account is inactive",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )

    user = auth_result.user
    assert user is not None

    # Food court counter waiting for approval stays frozen.
    if user.store:
        from app.models.database import Store as _Store

        shop = await _Store.get(user.store)
        if (
            shop is not None
            and shop.food_court_id is not None
            and shop.approval == "pending"
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Waiting for food court approval",
            )

    access_token = create_access_token(
        subject=str(user.id),
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )

    plain_refresh, hashed_refresh = create_refresh_token()
    await store_refresh_token(user, hashed_refresh)

    return TokenWithUser(
        access_token=access_token,
        refresh_token=plain_refresh,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
        user=_user_to_response(user),
    )


@router.post("/logout")
async def logout(
    current_user: User = Depends(get_current_active_user),
) -> dict[str, str]:
    await revoke_refresh_token(current_user)
    return {"message": "Successfully logged out"}


@router.post("/refresh", response_model=RefreshTokenResponse)
@limiter.limit("10/minute")
async def refresh_access_token(
    request: Request,
    refresh_request: RefreshTokenRequest,
) -> RefreshTokenResponse:
    settings = get_settings()
    user = await get_user_by_refresh_token(refresh_request.refresh_token)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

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


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: User = Depends(get_current_active_user),
) -> UserResponse:
    return _user_to_response(current_user)
