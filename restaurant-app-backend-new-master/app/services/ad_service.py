from datetime import UTC, datetime

from beanie import PydanticObjectId
from fastapi import HTTPException

from app.models.database import Ad
from app.models.schemas import AdCreate, AdUpdate


def _clean_media_url(url: str) -> str:
    value = url.strip()
    if not value.startswith(("https://", "http://")):
        raise HTTPException(status_code=400, detail="Media must be an uploaded URL")
    return value


async def create_ad(data: AdCreate) -> Ad:
    now = datetime.now(UTC)
    ad = Ad(
        slot=data.slot,  # type: ignore[arg-type]
        media_type=data.media_type,  # type: ignore[arg-type]
        media_url=_clean_media_url(data.media_url),
        title=data.title.strip(),
        active=data.active,
        created_at=now,
        updated_at=now,
    )
    await ad.insert()
    return ad


async def list_admin_ads() -> list[Ad]:
    return await Ad.find().sort("-updated_at").to_list()


async def list_active_ads(slot: str | None = None) -> list[Ad]:
    filters: dict[str, object] = {"active": True}
    if slot in ("sidebar", "top", "stores", "customer_popup"):
        filters["slot"] = slot
    return await Ad.find(filters).sort("-updated_at").to_list()


async def public_customer_popup_ads() -> list[Ad]:
    return (
        await Ad.find(Ad.slot == "customer_popup", Ad.active == True)  # noqa: E712
        .sort("+created_at")
        .to_list()
    )


async def patch_ad(ad_id: str, updates: AdUpdate) -> Ad:
    try:
        ad = await Ad.get(PydanticObjectId(ad_id))
    except Exception:
        ad = None
    if ad is None:
        raise HTTPException(status_code=404, detail="Ad not found")

    update_data = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="No valid fields to update")
    if "media_url" in update_data:
        update_data["media_url"] = _clean_media_url(update_data["media_url"])
    if "title" in update_data:
        update_data["title"] = update_data["title"].strip()
    for key, value in update_data.items():
        setattr(ad, key, value)
    ad.updated_at = datetime.now(UTC)
    await ad.save()
    return ad


async def delete_ad(ad_id: str) -> None:
    try:
        ad = await Ad.get(PydanticObjectId(ad_id))
    except Exception:
        ad = None
    if ad is None:
        raise HTTPException(status_code=404, detail="Ad not found")
    await ad.delete()
