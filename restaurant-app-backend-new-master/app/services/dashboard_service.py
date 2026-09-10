from datetime import date, datetime
from typing import Any

from beanie import PydanticObjectId

from app.models.database import Order
from app.models.schemas import (
    DailyTrend,
    DashboardAnalytics,
    DashboardStats,
    DashboardSummary,
    HourlyDistribution,
    OrderTypeSplit,
    PaymentMethodSplit,
    TopSellingItem,
)


def _date_match_filter(
    store_oid: PydanticObjectId, start_dt: datetime, end_dt: datetime
) -> dict[str, Any]:
    return {
        "store": store_oid,
        "created_at": {"$gte": start_dt, "$lte": end_dt},
    }


async def get_dashboard_stats(
    store_id: str,
    start_date: date,
    end_date: date,
) -> DashboardStats:
    store_oid = PydanticObjectId(store_id)
    start_dt = datetime.combine(start_date, datetime.min.time())
    end_dt = datetime.combine(end_date, datetime.max.time())

    pipeline: list[dict[str, Any]] = [
        {"$match": _date_match_filter(store_oid, start_dt, end_dt)},
        {
            "$group": {
                "_id": None,
                "orders_count": {"$sum": 1},
                "total_sales": {"$sum": "$order_total"},
            }
        },
    ]
    collection: Any = Order.get_motor_collection()
    result = await collection.aggregate(pipeline).to_list(length=1)
    if result:
        return DashboardStats(
            orders_count=result[0]["orders_count"],
            total_sales=result[0]["total_sales"],
        )
    return DashboardStats(orders_count=0, total_sales=0)


async def get_dashboard_analytics(
    store_id: str,
    start_date: date,
    end_date: date,
) -> DashboardAnalytics:
    store_oid = PydanticObjectId(store_id)
    start_dt = datetime.combine(start_date, datetime.min.time())
    end_dt = datetime.combine(end_date, datetime.max.time())
    match_filter = _date_match_filter(store_oid, start_dt, end_dt)
    collection: Any = Order.get_motor_collection()

    # All order types that exist in the system
    all_order_types = ["pos", "dine_in", "takeaway", "delivery"]

    summary_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": None,
                "orders_count": {"$sum": 1},
                "total_sales": {"$sum": "$order_total"},
            }
        },
    ]

    daily_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}},
                "orders_count": {"$sum": 1},
                "total_sales": {"$sum": "$order_total"},
            }
        },
        {"$sort": {"_id": 1}},
    ]

    hourly_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": {"$hour": "$created_at"},
                "orders_count": {"$sum": 1},
                "total_sales": {"$sum": "$order_total"},
            }
        },
        {"$sort": {"_id": 1}},
    ]

    top_items_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {"$unwind": "$items"},
        {
            "$group": {
                "_id": "$items.item_name",
                "quantity_sold": {"$sum": "$items.quantity"},
                "revenue": {"$sum": "$items.row_total"},
            }
        },
        {"$sort": {"quantity_sold": -1}},
        {"$limit": 5},
    ]

    order_type_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": "$order_type",
                "count": {"$sum": 1},
                "total": {"$sum": "$order_total"},
            }
        },
        {"$sort": {"count": -1}},
    ]

    payment_method_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": {"$cond": ["$is_split_payment", "split", "$payment_method"]},
                "count": {"$sum": 1},
                "total": {"$sum": "$order_total"},
            }
        },
        {"$sort": {"count": -1}},
    ]

    cash_pipeline: list[dict[str, Any]] = [
        {"$match": match_filter},
        {
            "$group": {
                "_id": None,
                # Cash leg counts NET sales, not tendered cash: pure-cash orders
                # store amount_collected (includes change) in cash_amount,
                # so use order_total for them; split orders use cash_amount.
                "cash_total": {
                    "$sum": {
                        "$cond": [
                            "$is_split_payment",
                            {"$ifNull": ["$cash_amount", 0]},
                            {
                                "$cond": [
                                    {"$eq": ["$payment_method", "cash"]},
                                    {"$ifNull": ["$order_total", 0]},
                                    0,
                                ]
                            },
                        ]
                    }
                },
                "upi_total": {
                    "$sum": {
                        "$cond": [
                            {"$or": [{"$eq": ["$payment_method", "upi"]}, "$is_split_payment"]},
                            {"$ifNull": ["$upi_amount", 0]},
                            0
                        ]
                    }
                },
            }
        },
    ]
    summary_result = await collection.aggregate(summary_pipeline).to_list(length=1)
    daily_result = await collection.aggregate(daily_pipeline).to_list(length=None)
    hourly_result = await collection.aggregate(hourly_pipeline).to_list(length=None)
    top_items_result = await collection.aggregate(top_items_pipeline).to_list(length=5)
    order_type_result = await collection.aggregate(order_type_pipeline).to_list(length=None)
    payment_method_result = await collection.aggregate(payment_method_pipeline).to_list(length=None)
    cash_upi_result = await collection.aggregate(cash_pipeline).to_list(length=1)

    if summary_result:
        orders_count = summary_result[0]["orders_count"]
        total_sales = summary_result[0]["total_sales"]
        avg_value = total_sales / orders_count if orders_count > 0 else 0.0
    else:
        orders_count = 0
        total_sales = 0.0
        avg_value = 0.0

    return DashboardAnalytics(
        summary=DashboardSummary(
            orders_count=orders_count,
            total_sales=total_sales,
            average_order_value=round(avg_value, 2),
        ),
        daily_trend=[
            DailyTrend(
                date=row["_id"],
                orders_count=row["orders_count"],
                total_sales=row["total_sales"],
            )
            for row in daily_result
        ],
        hourly_distribution=[
            HourlyDistribution(
                hour=row["_id"],
                orders_count=row["orders_count"],
                total_sales=row["total_sales"],
            )
            for row in hourly_result
        ],
        top_selling_items=[
            TopSellingItem(
                item_name=row["_id"],
                quantity_sold=row["quantity_sold"],
                revenue=row["revenue"],
            )
            for row in top_items_result
        ],
        order_type_split=[
            OrderTypeSplit(
                order_type=row["_id"],
                count=row["count"],
                total=row["total"],
            )
            for row in order_type_result
        ],
        payment_method_split=[
            PaymentMethodSplit(
                payment_method=row["_id"],
                count=row["count"],
                total=row["total"],
            )
            for row in payment_method_result
        ],
        cash_upi_split={
            "cash_total": cash_upi_result[0]["cash_total"] if cash_upi_result else 0,
            "upi_total": cash_upi_result[0]["upi_total"] if cash_upi_result else 0,
        },
    )
