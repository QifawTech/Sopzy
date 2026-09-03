from datetime import datetime

from fastapi import HTTPException

from app.core.config import now_ist
from app.models.database import Quote, Store


async def create_or_update_quote(data: Quote) -> Quote:
    if not data.items:
        raise HTTPException(status_code=400, detail="No items in the quote")

    if not data.store:
        raise HTTPException(status_code=400, detail="Store is required")

    if not data.quote_id:
        store = await Store.find_one(Store.id == data.store)
        if not store:
            raise HTTPException(status_code=404, detail="Store not found")

        quote_count = await Quote.find(Quote.store == data.store).count()
        store_name = store.name.replace(" ", "-").upper()
        data.quote_id = f"{store_name}-Q-{quote_count + 1:04d}"

    data.created_at = now_ist()

    existing = await Quote.find_one(Quote.quote_id == data.quote_id)
    if existing:
        existing.items = data.items
        existing.quote_total = sum(
            item.item_price * item.quantity for item in data.items
        )
        existing.status = data.status
        existing.created_at = now_ist()
        await existing.save()
        return existing

    data.quote_total = sum(item.item_price * item.quantity for item in data.items)
    await data.insert()
    return data


async def clear_quote(quote_id: str) -> None:
    quote = await Quote.find_one(Quote.quote_id == quote_id)
    if not quote:
        raise HTTPException(status_code=404, detail="Quote not found")
    await quote.delete()


async def remove_item_from_quote(quote_id: str, item_id: str) -> Quote:
    quote = await Quote.find_one(Quote.quote_id == quote_id)
    if not quote:
        raise HTTPException(status_code=404, detail="Quote not found")

    updated_items = [item for item in quote.items if item.item_id != item_id]
    quote.items = updated_items
    quote.quote_total = sum(item.item_price * item.quantity for item in updated_items)
    await quote.save()

    return quote
