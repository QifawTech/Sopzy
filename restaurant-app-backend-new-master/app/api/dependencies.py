import logging
from collections.abc import Awaitable, Callable

from fastapi import Depends, HTTPException, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.security import verify_access_token
from app.models.database import User, UserRole, resolve_role

logger = logging.getLogger(__name__)
security = HTTPBearer()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> User:
    settings = get_settings()
    token = credentials.credentials
    payload = verify_access_token(token, settings.jwt_secret, settings.jwt_algorithm)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    user = await User.get(user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


async def get_current_active_user(
    user: User = Depends(get_current_user),
) -> User:
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


async def get_current_store_admin(
    user: User = Depends(get_current_active_user),
) -> User:
    if not user.is_store_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Store admin access required",
        )
    return user


async def get_current_super_admin(
    user: User = Depends(get_current_active_user),
) -> User:
    if not user.is_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super admin access required",
        )
    return user


async def get_current_franchise_admin(
    user: User = Depends(get_current_active_user),
) -> User:
    if not user.is_franchise_admin or not user.franchise_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Franchise admin access required",
        )
    return user


def require_roles(
    *allowed: UserRole,
) -> Callable[[User], Awaitable[User]]:
    async def checker(user: User = Depends(get_current_active_user)) -> User:
        role = resolve_role(user.role, user.is_super_admin, user.is_store_admin)
        if role != "super_admin" and role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role",
            )
        return user

    return checker


async def verify_store_scope(
    store_id: str,
    user: User = Depends(require_roles("store_admin", "captain", "kot")),
) -> User:
    role = resolve_role(user.role, user.is_super_admin, user.is_store_admin)
    if role != "super_admin" and str(user.store) != store_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized for this store",
        )
    return user


WS_STORE_MEMBER_ROLES: tuple[UserRole, ...] = ("store_admin", "captain", "kot")


async def authenticate_ws_store_member(websocket: WebSocket, token: str) -> User | None:
    settings = get_settings()
    payload = verify_access_token(token, settings.jwt_secret, settings.jwt_algorithm)
    if payload is None:
        logger.warning("WebSocket auth failed: invalid token")
        return None

    user_id = payload.get("sub")
    if not user_id:
        return None

    user = await User.get(user_id)
    if user is None or not user.is_active:
        logger.warning("WebSocket auth failed: user not found or inactive")
        return None

    role = resolve_role(user.role, user.is_super_admin, user.is_store_admin)
    if role not in WS_STORE_MEMBER_ROLES:
        logger.warning("WebSocket auth failed: role %s not permitted", role)
        return None

    return user
