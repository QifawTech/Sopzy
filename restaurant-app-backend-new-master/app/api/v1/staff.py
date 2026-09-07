from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies import require_roles
from app.models.database import User, resolve_role
from app.models.schemas import StaffCreate, StaffResponse, StaffUpdate
from app.services.user_service import (
    STAFF_ROLES,
    create_staff_user,
    delete_user,
    get_store_staff,
    get_user_by_id,
    get_user_by_username,
    set_user_active,
)

router = APIRouter()


def _staff_to_response(user: User) -> StaffResponse:
    return StaffResponse(
        id=str(user.id),
        username=user.username,
        name=user.name,
        role=resolve_role(user.role, user.is_super_admin, user.is_store_admin),
        is_active=user.is_active,
        store=str(user.store) if user.store else None,
        created_at=user.created_at,
    )


def _resolve_scope_store(
    current_user: User, requested_store_id: str | None
) -> PydanticObjectId:
    role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    if role == "super_admin":
        if not requested_store_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="store_id is required for super admin",
            )
        return PydanticObjectId(requested_store_id)

    if current_user.store is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Store admin is not linked to a store",
        )
    if (
        requested_store_id
        and PydanticObjectId(requested_store_id) != current_user.store
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot manage staff for another store",
        )
    return current_user.store


async def _get_scoped_staff(user_id: str, current_user: User) -> User:
    target = await get_user_by_id(user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Staff user not found")

    target_role = resolve_role(
        target.role, target.is_super_admin, target.is_store_admin
    )
    if target_role not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Target user is not a staff member",
        )

    caller_role = resolve_role(
        current_user.role, current_user.is_super_admin, current_user.is_store_admin
    )
    if caller_role != "super_admin" and target.store != current_user.store:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot manage staff for another store",
        )
    return target


@router.post(
    "/store-admin/staff",
    response_model=StaffResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_staff(
    data: StaffCreate,
    current_user: User = Depends(require_roles("store_admin")),
) -> StaffResponse:
    store = _resolve_scope_store(current_user, data.store_id)
    if await get_user_by_username(data.username):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )
    user = await create_staff_user(data.username, data.password, data.name, data.role, store)
    return _staff_to_response(user)


@router.get("/store-admin/staff", response_model=list[StaffResponse])
async def list_staff(
    store_id: str | None = Query(None),
    current_user: User = Depends(require_roles("store_admin")),
) -> list[StaffResponse]:
    store = _resolve_scope_store(current_user, store_id)
    users = await get_store_staff(store)
    return [_staff_to_response(user) for user in users]


@router.patch("/store-admin/staff/{user_id}", response_model=StaffResponse)
async def update_staff(
    user_id: str,
    data: StaffUpdate,
    current_user: User = Depends(require_roles("store_admin")),
) -> StaffResponse:
    target = await _get_scoped_staff(user_id, current_user)
    await set_user_active(target, data.is_active)
    return _staff_to_response(target)


@router.delete("/store-admin/staff/{user_id}")
async def delete_staff(
    user_id: str,
    current_user: User = Depends(require_roles("store_admin")),
) -> dict[str, str]:
    target = await _get_scoped_staff(user_id, current_user)
    await delete_user(target)
    return {"message": "Staff user deleted", "id": user_id}
