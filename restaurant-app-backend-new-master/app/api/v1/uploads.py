import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.dependencies import require_roles
from app.core.config import get_settings
from app.models.database import User

router = APIRouter()

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


class PresignRequest(BaseModel):
    filename: str
    content_type: str


def _s3_client():
    # Explicit regional endpoint. Default global host breaks signatures.
    settings = get_settings()
    return boto3.client(
        "s3",
        region_name=settings.aws_region,
        endpoint_url=f"https://s3.{settings.aws_region}.amazonaws.com",
        config=Config(s3={"addressing_style": "virtual"}),
    )


@router.post("/uploads/presign-public")
async def presign_public_upload(data: PresignRequest) -> dict:
    """Signup logo only. No login yet. Small temp photo, 5-min link."""
    ext = (data.filename.rsplit(".", 1)[-1] if "." in data.filename else "").lower()
    if ext not in ALLOWED_EXTENSIONS or not data.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only JPG, PNG or WebP images")
    key = f"menu/temp/{uuid.uuid4().hex}.{ext}"
    try:
        client = _s3_client()
        upload_url = client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": get_settings().menu_images_bucket,
                "Key": key,
                "ContentType": data.content_type,
            },
            ExpiresIn=300,
        )
    except (BotoCoreError, ClientError) as exc:
        raise HTTPException(status_code=502, detail="Upload service unavailable") from exc
    settings = get_settings()
    public_url = f"https://{settings.menu_images_bucket}.s3.{settings.aws_region}.amazonaws.com/{key}"
    return {"upload_url": upload_url, "public_url": public_url, "key": key, "max_bytes": 2 * 1024 * 1024}


@router.post("/uploads/presign")
async def presign_upload(
    data: PresignRequest,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict:
    """Direct-to-S3 photo upload. Dish photos stop living as base64 in Mongo."""
    settings = get_settings()
    ext = (data.filename.rsplit(".", 1)[-1] if "." in data.filename else "").lower()
    if ext not in ALLOWED_EXTENSIONS or not data.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only JPG, PNG or WebP images")
    store_part = str(current_user.store) if current_user.store else "common"
    key = f"menu/{store_part}/{uuid.uuid4().hex}.{ext}"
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
    return {"upload_url": upload_url, "public_url": public_url, "key": key, "max_bytes": MAX_UPLOAD_BYTES}
