from fastapi import HTTPException

# Base64 photos no longer live in Mongo. S3 URLs only.
# This backstop rejects inline data URLs over ~700KB.
MAX_INLINE_IMAGE_CHARS = 700_000


def reject_inline_image(value: str | None, field: str = "image") -> None:
    if value and value.startswith("data:") and len(value) > MAX_INLINE_IMAGE_CHARS:
        raise HTTPException(
            status_code=400,
            detail=f"{field} too large. Upload photos via S3 instead.",
        )
