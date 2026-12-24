from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import Enum

from beanie import PydanticObjectId
from beanie.operators import In

from app.core.config import get_settings
from app.core.security import (
    get_password_hash,
    verify_password,
    verify_token_hash,
)
from app.models.database import User, UserRole
from app.models.schemas import UserCreate
from app.services.media_service import cleanup_media_url

STAFF_ROLES: tuple[UserRole, ...] = ("captain", "kot")


class AuthFailureReason(Enum):
    USER_NOT_FOUND = "user_not_found"
    INVALID_PASSWORD = "invalid_password"
    USER_INACTIVE = "user_inactive"


@dataclass
class AuthResult:
    success: bool
    user: User | None = None
    failure_reason: AuthFailureReason | None = None


async def create_user(user_data: UserCreate) -> User:
    now = datetime.now(UTC)
    user = User(
        email=user_data.email,
        username=user_data.username,
        password_hash=get_password_hash(user_data.password),
        is_active=True,
        created_at=now,
    )
    await user.insert()
    return user


async def authenticate_user(username: str, password: str) -> AuthResult:
    user = await User.find_one(User.username == username)
    if user is None:
        return AuthResult(
            success=False, failure_reason=AuthFailureReason.USER_NOT_FOUND
        )

    if not verify_password(password, user.password_hash):
        return AuthResult(
            success=False, failure_reason=AuthFailureReason.INVALID_PASSWORD
        )

    if not user.is_active:
        return AuthResult(success=False, failure_reason=AuthFailureReason.USER_INACTIVE)

    user.last_login = datetime.now(UTC)
    await user.save()

    return AuthResult(success=True, user=user)


async def store_refresh_token(user: User, token_hash: str) -> None:
    settings = get_settings()
    user.refresh_token_hash = token_hash
    user.refresh_token_expires = datetime.now(UTC) + timedelta(
        days=settings.refresh_token_expire_days
    )
    user.updated_at = datetime.now(UTC)
    await user.save()


async def get_user_by_refresh_token(plain_token: str) -> User | None:
    now = datetime.now(UTC)
    users = await User.find(
        User.refresh_token_hash != None,  # noqa: E711
        User.refresh_token_expires > now,  # type: ignore[operator]
        User.is_active == True,  # noqa: E712
    ).to_list()

    for user in users:
        if user.refresh_token_hash and verify_token_hash(
            plain_token, user.refresh_token_hash
        ):
            return user
    return None


async def revoke_refresh_token(user: User) -> None:
    user.refresh_token_hash = None
    user.refresh_token_expires = None
    user.updated_at = datetime.now(UTC)
    await user.save()


async def get_user_by_id(user_id: str) -> User | None:
    try:
        return await User.get(PydanticObjectId(user_id))
    except Exception:
        return None


async def get_user_by_email(email: str) -> User | None:
    return await User.find_one(User.email == email)


async def get_user_by_username(username: str) -> User | None:
    return await User.find_one(User.username == username)


async def super_admin_exists() -> bool:
    count = await User.find(
        User.is_super_admin == True,  # noqa: E712
    ).count()
    return count > 0


async def create_super_admin(user_data: UserCreate) -> User:
    now = datetime.now(UTC)
    user = User(
        email=user_data.email,
        username=user_data.username,
        password_hash=get_password_hash(user_data.password),
        is_active=True,
        is_super_admin=True,
        created_at=now,
    )
    await user.insert()
    return user


async def create_staff_user(
    username: str,
    password: str,
    name: str,
    role: UserRole,
    store: PydanticObjectId,
) -> User:
    now = datetime.now(UTC)
    user = User(
        email=f"{username}@staff.internal",
        username=username,
        name=name,
        password_hash=get_password_hash(password),
        is_active=True,
        is_store_admin=False,
        is_super_admin=False,
        role=role,
        store=store,
        created_at=now,
    )
    await user.insert()
    return user


async def create_customer_user(
    name: str,
    email: str,
    phone: str,
    username: str,
    password: str,
    profile_image: str | None = None,
) -> User:
    now = datetime.now(UTC)
    user = User(
        email=email,
        username=username,
        password_hash=get_password_hash(password),
        name=name,
        phone=phone,
        is_active=True,
        is_super_admin=False,
        is_store_admin=False,
        role="customer",
        profile_image=profile_image,
        created_at=now,
    )
    await user.insert()
    return user


async def create_delivery_partner_user(
    name: str,
    email: str,
    phone: str,
    username: str,
    password: str,
    profile_image: str | None = None,
) -> User:
    now = datetime.now(UTC)
    user = User(
        email=email,
        username=username,
        password_hash=get_password_hash(password),
        is_active=False,
        is_super_admin=False,
        is_store_admin=False,
        role="delivery_partner",
        profile_image=profile_image,
        created_at=now,
    )
    await user.insert()
    return user


async def get_store_staff(store: PydanticObjectId) -> list[User]:
    return await User.find(
        User.store == store,
        In(User.role, list(STAFF_ROLES)),
    ).to_list()


async def set_user_active(user: User, is_active: bool) -> User:
    user.is_active = is_active
    user.updated_at = datetime.now(UTC)
    await user.save()
    return user


async def delete_user(user: User) -> None:
    profile_image = user.profile_image
    await user.delete()
    await cleanup_media_url(profile_image)
