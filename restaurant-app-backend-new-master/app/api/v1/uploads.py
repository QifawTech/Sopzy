import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel

from app.api.dependencies import require_roles
from app.core.config import get_settings
from app.models.database import User

router = APIRouter()

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
UPLOAD_DIR = "uploads/users"


class PresignRequest(BaseModel):
    filename: str
    content_type: str


def _s3_client():
    settings = get_settings()
    return boto3.client(
        "s3",
        region_name=settings.aws_region,
        endpoint_url=f"https://s3.{settings.aws_region}.amazonaws.com",
        config=Config(s3={"addressing_style": "virtual"}),
    )


def _get_extension(filename: str) -> str:
    if "." not in filename:
        return "jpg"
    ext = filename.rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        ext = "jpg"
    return ext


@router.post("/uploads/presign-public")
async def presign_public_upload(data: PresignRequest) -> dict:
    """Signup logo only. No login yet. Small temp photo, 5-min link."""
    ext = _get_extension(data.filename)
    if not data.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files allowed")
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
    ext = _get_extension(data.filename)
    if not data.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files allowed")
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


@router.post("/uploads/image")
async def upload_image(file: UploadFile = File(...)) -> dict:
    """Server-side image upload to S3. Returns public URL. No presigned URL needed."""
    settings = get_settings()
    ext = _get_extension(file.filename or "image.jpg")
    key = f"{UPLOAD_DIR}/{uuid.uuid4().hex}.{ext}"
    try:
        content = await file.read()
        if len(content) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=400, detail=f"Image too large. Max {MAX_UPLOAD_BYTES // 1024 // 1024}MB")
        client = _s3_client()
        client.put_object(
            Bucket=settings.menu_images_bucket,
            Key=key,
            Body=content,
            ContentType=file.content_type or "image/jpeg",
        )
    except HTTPException:
        raise
    except (BotoCoreError, ClientError) as exc:
        raise HTTPException(status_code=502, detail="Upload service unavailable") from exc
    public_url = f"https://{settings.menu_images_bucket}.s3.{settings.aws_region}.amazonaws.com/{key}"
    return {"public_url": public_url}
