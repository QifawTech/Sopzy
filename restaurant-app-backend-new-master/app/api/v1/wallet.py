from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies import get_current_super_admin, require_roles
from app.models.database import ScratchCard, Store, User, WalletTxn
from app.services import coupon_service
from app.services.wallet_service import (
    scratch_card,
    wallet_balance,
    wallet_stats,
)

router = APIRouter()


@router.get("/customer/wallet")
async def my_wallet(
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    balance = await wallet_balance(current_user)
    return {"balance": balance}


@router.get("/customer/wallet/txns")
async def my_wallet_txns(
    current_user: User = Depends(require_roles("customer")),
) -> list[dict]:
    assert current_user.id is not None
    txns = (
        await WalletTxn.find(WalletTxn.customer == current_user.id)
        .sort("-created_at")
        .limit(50)
        .to_list()
    )
    return [
        {
            "id": str(t.id),
            "kind": t.kind,
            "amount": t.amount,
            "order_id": t.order_id,
            "expires_at": t.expires_at.isoformat() if t.expires_at else None,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in txns
    ]


@router.get("/customer/scratch-cards")
async def my_scratch_cards(
    current_user: User = Depends(require_roles("customer")),
) -> list[dict]:
    assert current_user.id is not None
    cards = (
        await ScratchCard.find(ScratchCard.customer == current_user.id)
        .sort("-created_at")
        .limit(20)
        .to_list()
    )
    return [
        {
            "id": str(c.id),
            "order_id": c.order_id,
            "amount": c.amount if c.status == "scratched" else None,
            "status": c.status,
            "expires_at": c.expires_at.isoformat() if c.expires_at else None,
        }
        for c in cards
    ]


@router.post("/customer/scratch-cards/{card_id}/scratch")
async def scratch_my_card(
    card_id: str,
    current_user: User = Depends(require_roles("customer")),
) -> dict:
    result = await scratch_card(card_id, current_user)
    if result.get("reward") != "coins":
        return result
    return {
        "reward": "coins",
        "amount": result.get("amount"),
        "balance": result.get("balance"),
        "expires_at": result.get("expires_at"),
    }


@router.get("/admin/wallet-stats")
async def admin_wallet_stats(
    _current_user: User = Depends(get_current_super_admin),
) -> dict:
    stats = await wallet_stats()
    stats["coupons"] = await coupon_service.month_coupon_stats()
    return stats


@router.get("/customer/coupons")
async def my_coupons(
    current_user: User = Depends(require_roles("customer")),
) -> list[dict]:
    coupons = await coupon_service.my_coupons(current_user)
    return [await coupon_service.coupon_public_dict(c) for c in coupons]


@router.post("/pos/coupons/validate")
async def validate_pos_coupon(
    data: dict,
    current_user: User = Depends(require_roles("store_admin", "captain")),
) -> dict:
    """POS code check. Returns kind/value/winner name for staff ID check."""
    from beanie import PydanticObjectId

    from app.models.database import Store

    code = str(data.get("code") or "")
    if current_user.store is None:
        raise HTTPException(status_code=403, detail="No store assigned")
    store = await Store.find_one(Store.id == current_user.store)
    if store is None:
        raise HTTPException(status_code=404, detail="Store not found")
    coupon = await coupon_service.validate_coupon(code, store.id)  # type: ignore[arg-type]
    return {
        "code": coupon.code,
        "kind": coupon.kind,
        "value": coupon.value,
        "customer_name": coupon.customer_name,
        "expires_at": coupon.expires_at.isoformat() if coupon.expires_at else None,
    }


@router.get("/store/{store_id}/coupon-summary")
async def store_coupon_summary(
    store_id: str,
    current_user: User = Depends(require_roles("store_admin", "super_admin")),
) -> dict:
    from beanie import PydanticObjectId

    from app.models.database import Store

    try:
        store = await Store.find_one(Store.id == PydanticObjectId(store_id))
    except Exception:
        store = None
    if store is None:
        raise HTTPException(status_code=404, detail="Store not found")
    if not current_user.is_super_admin and current_user.store != store.id:
        raise HTTPException(status_code=403, detail="Not authorized for this store")
    return await coupon_service.store_coupon_summary(store.id)  # type: ignore[arg-type]
