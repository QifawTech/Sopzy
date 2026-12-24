from datetime import datetime
from typing import ClassVar, Literal

from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, EmailStr, Field
from pymongo import ASCENDING, DESCENDING, IndexModel

UserRole = Literal["super_admin", "store_admin", "franchise_admin", "captain", "kot", "customer", "delivery_partner"]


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
    is_franchise_admin: bool = False
    role: UserRole | None = None
    store: PydanticObjectId | None = None
    franchise_id: PydanticObjectId | None = None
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


class FranchiseCommissionSlab(BaseModel):
    min_amount: float = Field(0.0, ge=0)
    max_amount: float | None = Field(None, ge=0)
    percent: float = Field(0.0, ge=0, le=100)


class Franchise(Document):
    name: str
    owner_name: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    logo: str | None = None
    status: bool = True
    admin_username: str
    admin_password: str
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "franchises"


class Store(Document):
    name: str
    store_id: str
    email: str | None = None
    address: str
    phone: str
    gstin: str | None = None
    fssai_number: str | None = None
    logo: str | None = None
    type: str
    admin_username: str
    admin_password: str
    status: bool = True
    pos_enabled: bool = True
    store_url: str | None = None
    qr_code: str | None = None
    delivery_fee_enabled: bool = False
    delivery_fee: float = 0.0
    lat: float | None = None
    lng: float | None = None
    gst_enabled: bool = False
    gst_percent: float = 0.0
    gst_inclusive: bool = False
    gst_exempt: bool = False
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
    # Pure veg badge on the app home card. Per-item is_veg stays independent.
    pure_veg: bool = False
    # Store sidebar module switches (super admin toggles).
    gst_reports_enabled: bool = True
    settlements_enabled: bool = True
    sopzy_orders_enabled: bool = True
    pages_enabled: bool = True
    # Franchise ownership (None = independent) and commission config.
    franchise_id: PydanticObjectId | None = None
    franchise_commission_type: str | None = None
    franchise_commission_percent: float = 0.0
    franchise_commission_slabs: list[FranchiseCommissionSlab] = Field(default_factory=list)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "stores"


class FranchiseCommission(Document):
    franchise_id: PydanticObjectId
    store_id: PydanticObjectId
    store_name: str
    month: str
    commission_type: str
    percent: float = 0.0
    slabs_snapshot: list[FranchiseCommissionSlab] = Field(default_factory=list)
    net_food_sales: float = 0.0
    pos_net_food_sales: float = 0.0
    sopzy_net_food_sales: float = 0.0
    order_count: int = 0
    pos_order_count: int = 0
    sopzy_order_count: int = 0
    commission_amount: float = 0.0
    computed_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "franchise_commissions"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel(
                [("store_id", ASCENDING), ("month", ASCENDING)],
                unique=True,
                name="franchise_store_month_unique",
            ),
        ]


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
    # Veg by default. Box-with-dot mark in apps.
    is_veg: bool = True
    variants: list[MenuItemVariant] = []
    add_ons: list[MenuItemAddOn] = []
    is_combo: bool = False
    combo_items: list[str] = Field(default_factory=list)
    free_delivery: bool = False
    discount_percent: float = 0.0
    offer_type: str = "none"  # none | percent | bogo
    bogo_buy_x: int = 0
    bogo_get_y: int = 0
    # Dish stars: sum + count, avg on read. Rated once per item per order.
    rating_total: float = 0.0
    rating_count: int = 0
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "menu_items"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("store", ASCENDING), ("status", ASCENDING)], name="store_status"),
            IndexModel([("store", ASCENDING), ("status", ASCENDING), ("is_combo", ASCENDING)], name="store_status_combo"),
            IndexModel(
                [("status", ASCENDING), ("created_at", DESCENDING), ("is_combo", ASCENDING)],
                name="status_created_combo",
            ),
        ]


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
    # so the customer sees the rejection. active | rejected.
    status: str = "active"
    # Food-court app orders: which counter owns this line.
    counter: PydanticObjectId | None = None
    counter_name: str | None = None
    # Counter state for a hall app order. pending | accepted | ready | rejected
    counter_status: str = "pending"
    # Prep time promised by the counter that owns this line.
    prep_minutes: int | None = None
    # Dish rated by this customer in this order. Once per line.
    rated: bool = False
    rating_stars: int | None = None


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
    # Set for combined customer-app orders placed against a food court.
    # store stays the hall so rider/tracking/payment use the normal flow.
    hall: PydanticObjectId | None = None
    items: list[OrderItem]
    subtotal: float | None = None
    delivery_fee: float = 0.0
    delivery_gst_percent: float = 0.0
    delivery_gst: float = 0.0
    gst_percent: float = 0.0
    gst_amount: float = 0.0
    gst_inclusive: bool = False
    gst_exempt: bool = False
    taxable_value: float | None = None
    cgst_amount: float | None = None
    sgst_amount: float | None = None
    exempt_amount: float | None = None
    discount_amount: float = 0.0
    free_delivery_by_store: bool = False
    wallet_amount: float = 0.0
    coupon_code: str | None = None
    coupon_amount: float = 0.0
    delivery_coupon_code: str | None = None
    delivery_coupon_amount: float = 0.0
    order_total: float
    # Customer-paid gateway fee on top of order_total. Grossed up so the
    # gateway settles order_total to Sopzy.
    pg_fee_percent: float = 0.0
    pg_fee_gst_percent: float = 0.0
    pg_fee: float = 0.0
    pg_fee_gst: float = 0.0
    payable_total: float | None = None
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
    # Multi-store order group. Single-store orders keep this None.
    group_id: str | None = None
    group_total: float | None = None
    pickup_ready_at: datetime | None = None
    delivery_partner_id: PydanticObjectId | None = None
    delivery_accepted: bool = False
    delivery_tried: list[PydanticObjectId] = []
    delivery_requested_at: datetime | None = None
    delivery_otp: str | None = None
    rider_lat: float | None = None
    rider_lng: float | None = None
    pickup_lat: float | None = None
    pickup_lng: float | None = None
    # Road legs snapshotted when the offer is sent: rider -> store -> drop.
    rider_to_store_km: float | None = None
    rider_to_store_min: float | None = None
    store_to_customer_km: float | None = None
    store_to_customer_min: float | None = None
    rider_route_provider: str | None = None
    rider_payout: float | None = None
    sopzy_commission: float | None = None
    printed_at: datetime | None = None
    refund_items: list[OrderRefundLine] = []
    refunded_amount: float = 0.0
    refund_reason: str | None = None
    refunded_by: PydanticObjectId | None = None
    refunded_at: datetime | None = None
    prep_minutes: int | None = None
    # Customer app stars. Food -> store, delivery -> rider. Once each.
    food_rating: int | None = None
    delivery_rating: int | None = None
    ready_by: datetime | None = None

    class Settings:
        name = "orders"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("store", ASCENDING), ("status", ASCENDING)], name="store_status"),
            IndexModel([("store", ASCENDING), ("payment_status", ASCENDING)], name="store_paystatus"),
            IndexModel([("store", ASCENDING), ("created_at", ASCENDING)], name="store_created"),
        ]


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


class Ad(Document):
    # Super-admin managed in-panel ads. Slots are fixed UI positions.
    slot: Literal["sidebar", "top", "stores", "customer_popup", "website_popup"] = "sidebar"
    media_type: Literal["image", "video"] = "image"
    media_url: str
    title: str = ""
    link_url: str | None = None
    active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "ads"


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
    referral_code: str | None = None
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


class RiderReferral(Document):
    """One rider invited another. Bonus unlocks after N deliveries."""

    referrer: PydanticObjectId
    referrer_user_id: str
    referrer_name: str
    referred: PydanticObjectId
    referred_user_id: str
    referred_name: str
    code: str
    amount: float = 0.0
    required_deliveries: int = 1
    completed_deliveries: int = 0
    status: str = "pending"  # pending | qualified | paid | cancelled
    transfer_ref: str | None = None
    notes: str | None = None
    qualified_at: datetime | None = None
    paid_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "rider_referrals"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("referred", ASCENDING)], unique=True, name="referred_unique"),
            IndexModel([("referrer", ASCENDING), ("created_at", ASCENDING)], name="referrer_created"),
            IndexModel([("status", ASCENDING)], name="referral_status"),
        ]


class CustomerAddress(Document):
    user_id: PydanticObjectId
    label: str = "home"
    receiver_name: str | None = None
    flat: str | None = None
    address: str
    landmark: str | None = None
    phone: str | None = None
    lat: float
    lng: float
    created_at: datetime | None = None

    class Settings:
        name = "customer_addresses"


class OrderGroup(Document):
    """One customer checkout across multiple nearby stores.

    Child Order docs keep each store's normal kitchen/POS flow. The group
    owns the single delivery fee, wallet use and one rider trip.
    """

    group_id: str
    customer: PydanticObjectId
    user_id: str
    orders: list[PydanticObjectId] = Field(default_factory=list)
    order_ids: list[str] = Field(default_factory=list)
    store_ids: list[PydanticObjectId] = Field(default_factory=list)
    store_names: list[str] = Field(default_factory=list)
    subtotal: float = 0.0
    delivery_fee: float = 0.0
    delivery_gst_percent: float = 0.0
    delivery_gst: float = 0.0
    gst_amount: float = 0.0
    discount_amount: float = 0.0
    wallet_amount: float = 0.0
    order_total: float = 0.0
    pg_fee_percent: float = 0.0
    pg_fee_gst_percent: float = 0.0
    pg_fee: float = 0.0
    pg_fee_gst: float = 0.0
    payable_total: float | None = None
    payment_method: str = "upi"
    payment_ref: str | None = None
    payment_status: str = "unpaid"
    upi_amount: float = 0.0
    refunded_amount: float = 0.0
    refund_reason: str | None = None
    status: str = "pending"
    drop_lat: float | None = None
    drop_lng: float | None = None
    drop_address: str | None = None
    customer_phone: str | None = None
    trip: PydanticObjectId | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "order_groups"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("group_id", ASCENDING)], unique=True, name="group_id_unique"),
            IndexModel([("customer", ASCENDING), ("created_at", ASCENDING)], name="group_customer_created"),
        ]


class DeliveryStop(BaseModel):
    store: PydanticObjectId
    store_name: str
    order_ids: list[str] = Field(default_factory=list)
    lat: float
    lng: float
    sequence: int = 0
    status: str = "pending"  # pending | ready | picked_up
    # Road leg from previous point (rider or prior store) to this store.
    leg_distance_km: float | None = None
    leg_duration_min: float | None = None
    pickup_ready_at: datetime | None = None
    picked_up_at: datetime | None = None


class DeliveryTrip(Document):
    """One rider, multiple store pickups, one customer drop."""

    trip_id: str
    group: PydanticObjectId | None = None
    group_id: str
    customer: PydanticObjectId
    user_id: str
    orders: list[PydanticObjectId] = Field(default_factory=list)
    order_ids: list[str] = Field(default_factory=list)
    stops: list[DeliveryStop] = Field(default_factory=list)
    drop_lat: float | None = None
    drop_lng: float | None = None
    drop_address: str | None = None
    customer_phone: str | None = None
    status: str = "pending"  # pending | requested | accepted | picked_up | delivered | cancelled
    delivery_partner_id: PydanticObjectId | None = None
    delivery_accepted: bool = False
    delivery_tried: list[PydanticObjectId] = Field(default_factory=list)
    delivery_requested_at: datetime | None = None
    delivery_otp: str | None = None
    rider_lat: float | None = None
    rider_lng: float | None = None
    delivery_fee: float = 0.0
    rider_payout: float | None = None
    sopzy_commission: float | None = None
    route_distance_km: float | None = None
    route_duration_min: float | None = None
    # Last leg: final store -> customer drop.
    drop_leg_distance_km: float | None = None
    drop_leg_duration_min: float | None = None
    route_provider: str = "haversine"
    route_optimize_by: str = "eta"
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "delivery_trips"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("trip_id", ASCENDING)], unique=True, name="trip_id_unique"),
            IndexModel([("delivery_partner_id", ASCENDING), ("status", ASCENDING)], name="trip_partner_status"),
            IndexModel([("group_id", ASCENDING)], name="trip_group"),
        ]


class Settlement(Document):
    """Money owed to one store or one rider for one order/group.

    Created when payment succeeds. Rates are snapshotted so later setting
    changes never rewrite history. Net is what actually gets transferred.
    """

    key: str
    kind: str  # store | rider
    order_id: str | None = None
    group_id: str | None = None
    trip_id: str | None = None
    store: PydanticObjectId | None = None
    store_name: str | None = None
    partner: PydanticObjectId | None = None
    partner_name: str | None = None
    customer: PydanticObjectId | None = None
    payment_method: str = "upi"
    payment_ref: str | None = None
    order_total: float = 0.0
    items_value: float = 0.0
    gst_amount: float = 0.0
    delivery_fee: float = 0.0
    gross: float = 0.0
    commission: float = 0.0
    commission_gst: float = 0.0
    pg_base: float = 0.0
    pg_rate: float = 0.0
    pg_fee: float = 0.0
    pg_gst: float = 0.0
    pg_source: str = "configured"  # configured | provider | none
    transfer_fee: float = 0.0
    transfer_gst: float = 0.0
    tds: float = 0.0
    refund_amount: float = 0.0
    net_amount: float = 0.0
    status: str = "pending"  # pending | paid | cancelled
    paid_at: datetime | None = None
    transfer_ref: str | None = None
    notes: str | None = None
    rates: dict[str, float] = Field(default_factory=dict)
    created_at: datetime | None = None
    updated_at: datetime | None = None

    class Settings:
        name = "settlements"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel([("key", ASCENDING)], unique=True, name="settlement_key_unique"),
            IndexModel([("store", ASCENDING), ("created_at", ASCENDING)], name="settlement_store_created"),
            IndexModel([("partner", ASCENDING), ("created_at", ASCENDING)], name="settlement_partner_created"),
            IndexModel([("kind", ASCENDING), ("status", ASCENDING), ("created_at", ASCENDING)], name="settlement_kind_status"),
        ]


class PlatformSettings(Document):
    key: Indexed(str, unique=True)  # type: ignore[valid-type]
    base_pay: float = 20.0
    per_km_rate: float = 8.0
    free_km: float = 2.0
    commission_percent: float = 10.0
    cust_base: float = 25.0
    cust_per_km: float = 7.0
    cust_free_km: float = 2.0
    delivery_gst_percent: float = 18.0
    multi_store_enabled: bool = True
    max_stores_per_order: int = 2
    multi_store_radius_km: float = 3.0
    multi_store_max_gap_km: float = 2.0
    route_optimize_by: str = "eta"
    store_commission_percent: float = 10.0
    commission_gst_percent: float = 18.0
    pg_fee_percent: float = 0.0
    gateway_gst_percent: float = 18.0
    transfer_fee: float = 0.0
    transfer_fee_gst_percent: float = 18.0
    rider_tds_percent: float = 0.0
    referral_bonus_amount: float = 100.0
    referral_required_deliveries: int = 1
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


class Wishlist(Document):
    # Customer app hearts. kind=item -> MenuItem id, kind=store -> Store id.
    customer: PydanticObjectId
    kind: str = "item"  # item | store
    ref_id: str
    created_at: datetime | None = None

    class Settings:
        name = "wishlists"
        indexes: ClassVar[list[IndexModel]] = [
            IndexModel(
                [("customer", ASCENDING), ("kind", ASCENDING), ("ref_id", ASCENDING)],
                unique=True,
                name="wishlist_customer_kind_ref",
            ),
        ]
