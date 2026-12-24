import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.dependencies import get_current_active_user, require_roles
from app.core.config import get_settings
from app.models.database import Ad, User
from app.models.schemas import AdCreate, AdResponse, AdUpdate, AdUploadRequest
from app.services.ad_service import (
    create_ad,
    delete_ad,
    list_active_ads,
    list_admin_ads,
    patch_ad,
    public_customer_popup_ads,
    public_website_popup_ads,
)

router = APIRouter()

ALLOWED_AD_EXTENSIONS = {"jpg", "jpeg", "png", "webp", "mp4", "webm", "mov", "m4v"}
MAX_AD_UPLOAD_BYTES = 15 * 1024 * 1024


def _s3_client():
    settings = get_settings()
    return boto3.client(
        "s3",
        region_name=settings.aws_region,
        endpoint_url=f"https://s3.{settings.aws_region}.amazonaws.com",
        config=Config(s3={"addressing_style": "virtual"}),
    )


def _to_ad(ad: Ad) -> AdResponse:
    return AdResponse(
        id=str(ad.id),
        slot=ad.slot,
        media_type=ad.media_type,
        media_url=ad.media_url,
        title=ad.title,
        link_url=ad.link_url,
        active=ad.active,
        created_at=ad.created_at,
        updated_at=ad.updated_at,
    )


@router.post("/ads/upload-url")
async def presign_ad_upload(
    data: AdUploadRequest,
    _: User = Depends(require_roles("super_admin")),
) -> dict:
    """Direct-to-S3 upload for admin-panel image/video ads."""
    settings = get_settings()
    ext = (data.filename.rsplit(".", 1)[-1] if "." in data.filename else "").lower()
    is_media = data.content_type.startswith(("image/", "video/"))
    if ext not in ALLOWED_AD_EXTENSIONS or not is_media:
        raise HTTPException(status_code=400, detail="Only images or MP4/WebM/MOV videos")
    key = f"ads/{uuid.uuid4().hex}.{ext}"
    try:
        client = _s3_client()
        upload_url = client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": settings.menu_images_bucket,
                "Key": key,
                "ContentType": data.content_type,
            },
            ExpiresIn=600,
        )
    except (BotoCoreError, ClientError) as exc:
        raise HTTPException(status_code=502, detail="Upload service unavailable") from exc
    public_url = f"https://{settings.menu_images_bucket}.s3.{settings.aws_region}.amazonaws.com/{key}"
    return {
        "upload_url": upload_url,
        "public_url": public_url,
        "key": key,
        "max_bytes": MAX_AD_UPLOAD_BYTES,
    }


@router.post("/ads")
async def create_ad_endpoint(
    data: AdCreate,
    _: User = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    ad = await create_ad(data)
    return {"id": str(ad.id), "message": "Ad created successfully"}


@router.get("/ads/admin", response_model=list[AdResponse])
async def list_admin_ads_endpoint(
    _: User = Depends(require_roles("super_admin")),
) -> list[AdResponse]:
    return [_to_ad(ad) for ad in await list_admin_ads()]


@router.get("/ads/customer-popup", response_model=list[AdResponse])
async def list_customer_popup_ads() -> list[AdResponse]:
    return [_to_ad(ad) for ad in await public_customer_popup_ads()]


@router.get("/ads/website-popup", response_model=list[AdResponse])
async def list_website_popup_ads() -> list[AdResponse]:
    return [_to_ad(ad) for ad in await public_website_popup_ads()]


@router.get("/ads/active", response_model=list[AdResponse])
async def list_visible_ads(
    slot: str | None = Query(None, pattern=r"^(sidebar|top|stores|customer_popup|website_popup)$"),
    _: User = Depends(get_current_active_user),
) -> list[AdResponse]:
    return [_to_ad(ad) for ad in await list_active_ads(slot)]


@router.patch("/ads/{ad_id}")
async def patch_ad_endpoint(
    ad_id: str,
    updates: AdUpdate,
    _: User = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    ad = await patch_ad(ad_id, updates)
    return {"message": "Ad updated successfully", "ad_id": str(ad.id)}


@router.delete("/ads/{ad_id}")
async def delete_ad_endpoint(
    ad_id: str,
    _: User = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    await delete_ad(ad_id)
    return {"message": "Ad deleted successfully", "ad_id": ad_id}
