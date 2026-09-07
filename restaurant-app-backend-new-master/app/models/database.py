from datetime import datetime
from typing import ClassVar, Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, EmailStr, Field
from pymongo import ASCENDING, IndexModel

UserRole = Literal["super_admin", "store_admin", "captain", "kot", "customer", "delivery_partner"]


class User(Document):
    email: Indexed(EmailStr, unique=True)  # type: ignore[valid-type]
    username: Indexed(str, unique=True)  # type: ignore[valid-type]
    password_hash: str
    name: str | None = None
    is_active: bool = True
    is_verified: bool = False
    is_store_admin: bool = False
    is_super_admin: bool = False
    role: UserRole | None = None
    store: PydanticObjectId | None = None
    profile_image: str | None = None
    refresh_token_hash: str | None = None
    refresh_token_expires: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    last_login: datetime | None = None

    class Settings:
        name = "users"


def resolve_role(
    role: UserRole | None, is_super_admin: bool, is_store_admin: bool
) -> UserRole | None:
    if role:
        return role
    if is_super_admin:
        return "super_admin"
    if is_store_admin:
        return "store_admin"
    return None


class Store(Document):
    name: str
    store_id: str
    email: str
    address: str
    phone: str
    gstin: str
    fssai_number: str | None = None
    logo: str | None = None
    type: str
    admin_username: str
    admin_password: str
    status: bool = True
    store_url: str | None = None
    qr_code: str | None = None
    delivery_fee_enabled: bool = False
    delivery_fee: float = 0.0
    gst_enabled: bool = False
    gst_percent: float = 0.0
    gst_inclusive: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "stores"


class PaymentConfig(Document):
    store: PydanticObjectId
    payment_gateway: str = "phonepe"
    phonepe_client_id: str | None = None
    phonepe_client_secret: str | None = None
    phonepe_client_version: int | None = None
    phonepe_env: str | None = None
    phonepe_callback_username: str | None = None
    phonepe_callback_password: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "payment_configs"


class MenuCategory(Document):
    category_name: str
    status: bool = True
    store: PydanticObjectId
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "menu_categories"


class MenuItem(Document):
    name: str
    price: int
    category: PydanticObjectId | None = None
    description: str | None = None
    status: bool = True
    store: PydanticObjectId
    image: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "menu_items"


class QuoteItem(BaseModel):
    item_id: str
    item_name: str
    item_price: float
    quantity: int


class Quote(Document):
    quote_id: str | None = None
    store: PydanticObjectId
    items: list[QuoteItem]
    quote_total: float
    status: str = "pending"
    user_id: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "quotes"


class OrderItem(BaseModel):
    item_id: str
    item_name: str
    item_price: float
    quantity: int
    row_total: float


TheatreServiceType = Literal["self", "deliver"]


class TheatreService(BaseModel):
    service: TheatreServiceType
    screen: str | None = None
    seat_number: str | None = None


RestaurantMethod = Literal["dine_in", "takeaway", "delivery"]


class RestaurantLocation(BaseModel):
    lat: float
    lng: float
    address: str | None = None


class RestaurantService(BaseModel):
    method: RestaurantMethod
    table_number: str | None = None
    location: RestaurantLocation | None = None


OrderStatus = Literal[
    "pending",
    "confirmed",
    "preparing",
    "ready",
    "delivered",
    "cancelled",
    "rejected",
    "held",
]


class Order(Document):
    order_id: str | None = None
    quote_id: str | None = None
    store: PydanticObjectId
    items: list[OrderItem]
    subtotal: float | None = None
    delivery_fee: float = 0.0
    gst_percent: float = 0.0
    gst_amount: float = 0.0
    gst_inclusive: bool = False
    order_total: float
    payment_method: str
    status: str = "pending"
    order_type: str = "pos"
    user_id: str | None = None
    customer_phone: str | None = None
    theatre_service: TheatreService | None = None
    restaurant_service: RestaurantService | None = None
    created_at: datetime | None = None
    payment_status: str = "unpaid"
    transaction_id: str | None = None
    updated_at: datetime | None = None
    held_at: datetime | None = None
    held_by: PydanticObjectId | None = None
    dynamic_qr_string: str | None = None
    dynamic_qr_generated_at: datetime | None = None
    amount_collected: float | None = None
    balance_returned: float | None = None
    collected_at: datetime | None = None
    cash_amount: float | None = None
    upi_amount: float | None = None
    is_split_payment: bool = False
    collected_by: PydanticObjectId | None = None
    taken_by: PydanticObjectId | None = None

    class Settings:
        name = "orders"


class TheatreScreen(Document):
    store: PydanticObjectId
    name: str
    status: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "theatre_screens"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel(
                [("store", ASCENDING), ("name", ASCENDING)],
                unique=True,
                name="store_screen_name_unique",
            ),
        ]


class SubscriptionPlan(Document):
    name: str
    slug: Indexed(str, unique=True)  # type: ignore[valid-type]
    display_order: int = 0
    monthly_price: int = 0
    annual_price: int = 0
    description: str = ""
    is_custom_pricing: bool = False
    highlighted: bool = False
    cta_text: str = "Get Started"
    is_active: bool = True
    max_menu_items: int | None = None
    max_categories: int | None = None
    max_orders_per_month: int | None = None
    has_bulk_import: bool = False
    has_analytics: bool = False
    has_export_reports: bool = False
    has_priority_support: bool = False
    has_custom_branding: bool = False
    has_api_access: bool = False
    features_display: list[str] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "subscription_plans"


class StorePage(Document):
    store: PydanticObjectId
    title: str
    slug: str
    content: str
    status: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "store_pages"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel(
                [("store", ASCENDING), ("slug", ASCENDING)],
                unique=True,
                name="store_slug_unique",
            ),
        ]


class StoreSubscription(Document):
    store: PydanticObjectId
    plan: PydanticObjectId
    plan_slug: str
    billing_cycle: str = "monthly"
    status: str = "active"
    started_at: datetime | None = None
    expires_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "store_subscriptions"


class DeliveryPartner(Document):
    user_id: PydanticObjectId
    name: str
    email: EmailStr  # type: ignore[valid-type]
    phone: str
    profile_image: str | None = None
    vehicle_type: str | None = None  # "bike" or "scooty"
    vehicle_name: str | None = None  # e.g., "Honda Activa", "Royal Enfield"
    aadhar_number: str | None = None
    aadhar_image: str | None = None
    driving_license_number: str | None = None
    driving_license_image: str | None = None
    is_active: bool = False
    is_approved: bool = False
    approved_by: PydanticObjectId | None = None
    approved_at: datetime | None = None
    rejection_reason: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "delivery_partners"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("user_id", ASCENDING)], unique=True, name="user_id_unique"),
            IndexModel([("phone", ASCENDING)], name="phone_index"),
            IndexModel([("is_approved", ASCENDING)], name="approval_index"),
        ]
