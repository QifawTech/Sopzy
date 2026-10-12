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
    phone: str | None = None
    is_active: bool = True
    is_verified: bool = False
    is_store_admin: bool = False
    is_super_admin: bool = False
    role: UserRole | None = None
    store: PydanticObjectId | None = None
    profile_image: str | None = None
    fcm_tokens: list[str] = Field(default_factory=list)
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
    lat: float | None = None
    lng: float | None = None
    gst_enabled: bool = False
    gst_percent: float = 0.0
    gst_inclusive: bool = False
    allow_captain_print: bool = False
    ask_before_print: bool = False
    allow_order_delete: bool = False
    # Food court: hall holds invite code. Counters link via food_court_id
    # with an agreed revenue_percent. Pending counters stay frozen.
    court_code: str | None = None
    food_court_id: PydanticObjectId | None = None
    revenue_percent: float = 0.0
    approval: str = "active"
    # TSP PhonePe pipe. auto_qr OFF = today's manual flow.
    phonepe_mid: str | None = None
    auto_qr: bool = False
    # Customer app listing. None = old rule (restaurant/cafe visible).
    # True/False = owner or super admin choice. Counters never list as places.
    show_in_app: bool | None = None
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


class MenuItemVariant(BaseModel):
    """Optional portion/size option for a restaurant menu item (owner-defined)."""

    name: str
    price: int


class MenuItemAddOn(BaseModel):
    """Optional extra for a restaurant menu item (owner-defined)."""

    name: str
    price: int


class MenuItem(Document):
    name: str
    price: int
    category: PydanticObjectId | None = None
    description: str | None = None
    status: bool = True
    store: PydanticObjectId
    image: str | None = None
    variants: list[MenuItemVariant] = []
    add_ons: list[MenuItemAddOn] = []
    is_combo: bool = False
    combo_items: list[str] = Field(default_factory=list)
    free_delivery: bool = False
    discount_percent: float = 0.0
    offer_type: str = "none"  # none | percent | bogo
    bogo_buy_x: int = 0
    bogo_get_y: int = 0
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
    variant: str | None = None
    addons: list[MenuItemAddOn] = []
    added_batch: int = 1
    # KOT batch reject keeps the line visible (Rs. 0) instead of deleting it,
    # so the customer sees what was rejected. active | rejected.
    status: str = "active"


class OrderRefundLine(BaseModel):
    """One returned dish: key matches OrderItem item_id + variant."""

    item_id: str
    item_name: str
    variant: str | None = None
    quantity: int
    amount: float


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
    "handed_over",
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
    discount_amount: float = 0.0
    free_delivery_by_store: bool = False
    wallet_amount: float = 0.0
    coupon_code: str | None = None
    coupon_amount: float = 0.0
    delivery_coupon_code: str | None = None
    delivery_coupon_amount: float = 0.0
    order_total: float
    payment_method: str
    status: str = "pending"
    # LIFO stack of statuses before each KOT batch append. Reject-batch pops
    # one, so served orders go back to served instead of bouncing to pending.
    status_stack: list[str] = Field(default_factory=list)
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
    taken_by_name: str | None = None
    delivery_partner_id: PydanticObjectId | None = None
    delivery_accepted: bool = False
    delivery_tried: list[PydanticObjectId] = []
    delivery_requested_at: datetime | None = None
    delivery_otp: str | None = None
    rider_lat: float | None = None
    rider_lng: float | None = None
    pickup_lat: float | None = None
    pickup_lng: float | None = None
    rider_payout: float | None = None
    sopzy_commission: float | None = None
    printed_at: datetime | None = None
    refund_items: list[OrderRefundLine] = []
    refunded_amount: float = 0.0
    refund_reason: str | None = None
    refunded_by: PydanticObjectId | None = None
    refunded_at: datetime | None = None
    prep_minutes: int | None = None
    ready_by: datetime | None = None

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


class TspPayment(Document):
    # Second gateway pipe. ref = order number or bill token.
    ref: str = ""
    kind: str = "pos"
    store: PydanticObjectId | None = None
    amount: float = 0
    mid: str = ""
    state: str = "PENDING"
    redirect_url: str = ""
    pg_order_id: str = ""
    payload: dict = Field(default_factory=dict)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "tsp_payments"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("ref", ASCENDING)], unique=True, name="ref_unique"),
        ]


class HallBillLine(BaseModel):
    store: PydanticObjectId
    store_name: str = ""
    item_id: str = ""
    item_name: str = ""
    price: float = 0
    quantity: int = 1
    serve_mode: str = "dine_in"
    collected: bool = False


class HallBill(Document):
    # One token for the whole hall bill. Split frozen at billing time.
    hall: PydanticObjectId
    token: str = ""
    lines: list[HallBillLine] = Field(default_factory=list)
    total: float = 0
    payment_method: str = "cash"
    cash_amount: float | None = None
    upi_amount: float | None = None
    payment_status: str = "paid"
    source: str = "pos"
    billed_by: PydanticObjectId | None = None
    created_at: datetime | None = None

    class Settings:
        name = "hall_bills"


class GlobalCategory(Document):
    # Super-admin food categories (Pizza, Biriyani...). App chips read these.
    name: Indexed(str, unique=True)  # type: ignore[valid-type]
    image: str | None = None
    active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "global_categories"


class Banner(Document):
    # scope global = home carousel for all users. scope store = carousel
    # inside that restaurant page.
    scope: Literal["global", "store", "gallery"] = "store"
    store: PydanticObjectId | None = None
    title: str = ""
    subtitle: str | None = None
    image: str | None = None
    menu_item: PydanticObjectId | None = None
    active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "banners"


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
    is_available: bool = False
    last_lat: float | None = None
    last_lng: float | None = None
    last_seen: datetime | None = None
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


class CustomerAddress(Document):
    user_id: PydanticObjectId
    label: str = "home"  # home | work | other
    flat: str | None = None
    address: str
    landmark: str | None = None
    phone: str | None = None
    lat: float
    lng: float
    created_at: datetime | None = None

    class Settings:
        name = "customer_addresses"


class PlatformSettings(Document):
    key: Indexed(str, unique=True)  # type: ignore[valid-type]
    base_pay: float = 20.0
    per_km_rate: float = 8.0
    free_km: float = 2.0
    commission_percent: float = 10.0
    cust_base: float = 25.0
    cust_per_km: float = 7.0
    cust_free_km: float = 2.0
    updated_at: datetime | None = None

    class Settings:
        name = "platform_settings"


class ScratchCard(Document):
    # One per paid order. Weighted 1-10. Scratch within 7 days, else dead.
    order: PydanticObjectId
    order_id: str = ""
    customer: PydanticObjectId
    amount: float = 0.0
    status: str = "locked"  # locked | scratched | expired
    reward_kind: str = "coins"  # coins | meal | delivery
    coupon_code: str | None = None
    expires_at: datetime | None = None
    scratched_at: datetime | None = None
    created_at: datetime | None = None

    class Settings:
        name = "scratch_cards"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("order", ASCENDING)], unique=True, name="order_unique"),
            IndexModel([("customer", ASCENDING)], name="customer_index"),
        ]


class WalletTxn(Document):
    # Credit lots carry expires_at + remaining for 30-day FIFO expiry.
    # One Sopzy wallet per customer across all stores.
    customer: PydanticObjectId
    kind: str = "credit"  # credit | debit | expire | refund_in
    amount: float = 0.0
    remaining: float = 0.0
    order: PydanticObjectId | None = None
    order_id: str | None = None
    expires_at: datetime | None = None
    created_at: datetime | None = None

    class Settings:
        name = "wallet_txns"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("customer", ASCENDING)], name="wallet_customer_index"),
        ]


class Coupon(Document):
    # Store-funded. Monthly quota per store: 5 delivery + 1 meal (Rs 200).
    # Locked to issuing store. Single use. Won via scratch, used in app
    # checkout or typed/scanned in POS dine-in.
    code: Indexed(str, unique=True)  # type: ignore[valid-type]
    kind: str = "meal"  # meal | delivery
    value: float = 200.0
    store: PydanticObjectId
    customer: PydanticObjectId
    customer_name: str | None = None
    status: str = "unused"  # unused | used | expired
    order: PydanticObjectId | None = None
    order_id: str | None = None
    expires_at: datetime | None = None
    used_at: datetime | None = None
    created_at: datetime | None = None

    class Settings:
        name = "coupons"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("store", ASCENDING)], name="coupon_store_index"),
            IndexModel([("customer", ASCENDING)], name="coupon_customer_index"),
        ]
