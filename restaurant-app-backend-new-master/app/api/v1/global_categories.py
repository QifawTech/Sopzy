from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.dependencies import require_roles
from app.models.database import GlobalCategory, User
from app.services.media_service import cleanup_media_url

router = APIRouter()


class GlobalCategoryCreate(BaseModel):
    name: str
    image: str | None = None


class GlobalCategoryUpdate(BaseModel):
    name: str | None = None
    image: str | None = None
    active: bool | None = None


def _to_dict(c: GlobalCategory) -> dict:
    return {
        "id": str(c.id),
        "name": c.name,
        "image": c.image,
        "active": c.active,
    }


@router.post("/global-categories")
async def create_global_category(
    data: GlobalCategoryCreate,
    current_user: User = Depends(require_roles("super_admin")),
) -> dict:
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Name required")
    existing = await GlobalCategory.find_one(
        {"name": {"$regex": f"^{name}$", "$options": "i"}}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Category exists")
    now = datetime.utcnow()
    cat = GlobalCategory(name=name, image=data.image, created_at=now, updated_at=now)
    await cat.insert()
    return {"id": str(cat.id), "message": "Category created"}


@router.get("/global-categories/admin")
async def list_global_categories_admin(
    current_user: User = Depends(require_roles("super_admin")),
) -> list[dict]:
    cats = await GlobalCategory.find_all().sort("name").to_list()
    return [_to_dict(c) for c in cats]


@router.patch("/global-categories/{cat_id}")
async def patch_global_category(
    cat_id: str,
    data: GlobalCategoryUpdate,
    current_user: User = Depends(require_roles("super_admin")),
) -> dict:
    cat = await GlobalCategory.get(cat_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="Not found")
    old_image = cat.image
    if data.name is not None and data.name.strip():
        cat.name = data.name.strip()
    if data.image is not None:
        cat.image = data.image
    if data.active is not None:
        cat.active = data.active
    cat.updated_at = datetime.utcnow()
    await cat.save()
    if old_image != cat.image:
        await cleanup_media_url(old_image)
    return {"message": "Category updated"}


@router.delete("/global-categories/{cat_id}")
async def delete_global_category(
    cat_id: str,
    current_user: User = Depends(require_roles("super_admin")),
) -> dict:
    cat = await GlobalCategory.get(cat_id)
    if cat is None:
        raise HTTPException(status_code=404, detail="Not found")
    image = cat.image
    await cat.delete()
    await cleanup_media_url(image)
    return {"message": "Category deleted"}


@router.get("/global-categories/public")
async def list_global_categories_public() -> list[dict]:
    cats = (
        await GlobalCategory.find(GlobalCategory.active == True)  # noqa: E712
        .sort("name")
        .to_list()
    )
    return [_to_dict(c) for c in cats]
