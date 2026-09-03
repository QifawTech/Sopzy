from fastapi import APIRouter

from app.models.database import Quote
from app.models.schemas import QuoteClearRequest, QuoteItemRemoveRequest
from app.services.quote_service import (
    clear_quote,
    create_or_update_quote,
    remove_item_from_quote,
)

router = APIRouter()


@router.post("/quotes")
async def create_quote(data: Quote) -> dict[str, str]:
    quote = await create_or_update_quote(data)
    existing_check = quote.quote_id or ""
    return {
        "message": "Quote created successfully",
        "quote_id": existing_check,
    }


@router.delete("/quotes/clear")
async def clear_quote_endpoint(
    data: QuoteClearRequest,
) -> dict[str, str]:
    await clear_quote(data.quote_id)
    return {"message": "Quote cleared successfully"}


@router.delete("/quotes/remove-item")
async def remove_item_endpoint(
    data: QuoteItemRemoveRequest,
) -> dict[str, str]:
    await remove_item_from_quote(data.quote_id, data.item_id)
    return {"message": "Item removed from quote, total updated"}
