import asyncio
import logging
from urllib.parse import unquote, urlsplit

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import get_settings
from app.models.database import (
    Ad,
    Banner,
    DeliveryPartner,
    Franchise,
    GlobalCategory,
    MenuItem,
    Store,
    User,
)

logger = logging.getLogger(__name__)

OWNED_MEDIA_PREFIXES = ("ads/", "menu/", "uploads/users/")


def _owned_media_key(url: str | None) -> str | None:
    if not url:
        return None
    parsed = urlsplit(url.strip())
    if parsed.scheme != "https" or parsed.query or parsed.fragment:
        return None
    settings = get_settings()
    expected_host = (
        f"{settings.menu_images_bucket}.s3.{settings.aws_region}.amazonaws.com"
    )
    if parsed.netloc.lower() != expected_host.lower():
        return None
    key = unquote(parsed.path.lstrip("/"))
    if not key or ".." in key.split("/"):
        return None
    if not key.startswith(OWNED_MEDIA_PREFIXES):
        return None
    return key


async def _is_referenced(url: str) -> bool:
    count_queries = (
        Store.find(Store.logo == url).count(),
        Franchise.find(Franchise.logo == url).count(),
        MenuItem.find(MenuItem.image == url).count(),
        Banner.find(Banner.image == url).count(),
        GlobalCategory.find(GlobalCategory.image == url).count(),
        Ad.find(Ad.media_url == url).count(),
        User.find(User.profile_image == url).count(),
        DeliveryPartner.find(DeliveryPartner.profile_image == url).count(),
        DeliveryPartner.find(DeliveryPartner.aadhar_image == url).count(),
        DeliveryPartner.find(DeliveryPartner.driving_license_image == url).count(),
    )
    for count in await asyncio.gather(*count_queries):
        if count:
            return True
    return False


def _delete_object(key: str) -> None:
    settings = get_settings()
    client = boto3.client(
        "s3",
        region_name=settings.aws_region,
        endpoint_url=f"https://s3.{settings.aws_region}.amazonaws.com",
        config=Config(s3={"addressing_style": "virtual"}),
    )
    client.delete_object(Bucket=settings.menu_images_bucket, Key=key)


async def cleanup_media_url(url: str | None) -> None:
    if not url:
        return
    normalized = url.strip()
    key = _owned_media_key(normalized)
    if key is None:
        return
    try:
        if await _is_referenced(normalized):
            return
        await asyncio.to_thread(_delete_object, key)
    except (BotoCoreError, ClientError) as exc:
        logger.warning("S3 media cleanup failed for key %s: %s", key, exc)
    except Exception:
        logger.warning("S3 media cleanup failed for key %s", key, exc_info=True)
