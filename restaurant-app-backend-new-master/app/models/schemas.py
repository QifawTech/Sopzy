from datetime import datetime
from typing import Generic, Literal, TypeVar

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.models.database import (
    FranchiseCommissionSlab,
    MenuItemAddOn,
    MenuItemVariant,
    OrderStatus,
    RestaurantService,
    TheatreService,
)

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    limit: int


# --- Auth Schemas ---


class UserCreate(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: str
    email: str
    username: str
    name: str | None = None
    phone: str | None = None
    is_active: bool
    is_verified: bool
    is_store_admin: bool
    is_super_admin: bool
    is_franchise_admin: bool = False
    role: str | None = None
    store: str | None = None
    franchise_id: str | None = None
    profile_image: str | None = None
    created_at: datetime | None = None


class CustomerProfileUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=100)
    phone: str | None = Field(None, min_length=10, max_length=15)
    profile_image: str | None = None


class CustomerAddressCreate(BaseModel):
    label: str = Field("home", min_length=1, max_length=30)
    receiver_name: str | None = Field(None, max_length=100)
    flat: str | None = Field(None, max_length=100)
    address: str = Field(..., min_length=5, max_length=300)
    landmark: str | None = Field(None, max_length=100)
    phone: str | None = Field(None, min_length=10, max_length=15)
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)


class CustomerAddressResponse(BaseModel):
    id: str
    label: str
    receiver_name: str | None = None
    flat: str | None = None
    address: str
    landmark: str | None = None
    phone: str | None = None
    lat: float
    lng: float


class StaffCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=8, max_length=128)
    name: str = Field(..., min_length=2, max_length=100)
    role: Literal["captain", "kot"]
    store_id: str | None = None


class StaffResponse(BaseModel):
    id: str
    username: str
    name: str | None = None
    role: str | None = None
    is_active: bool
    store: str | None = None
    created_at: datetime | None = None


class StaffUpdate(BaseModel):
    is_active: bool


class CustomerRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=15)
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=128)
    profile_image: str | None = None


class DeliveryPartnerRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=15)
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=128)
    profile_image: str | None = None
    vehicle_type: Literal["bike", "scooty"] | None = None
    vehicle_name: str | None = Field(None, max_length=100)
    aadhar_number: str | None = None
    aadhar_image: str | None = None
    driving_license_number: str | None = None
    driving_license_image: str | None = None
    referral_code: str | None = Field(None, max_length=20)


class DeliveryPartnerResponse(BaseModel):
    id: str
    user_id: str
    name: str
    email: str
    phone: str
    profile_image: str | None = None
    vehicle_type: str | None = None
    vehicle_name: str | None = None
    aadhar_number: str | None = None
    aadhar_image: str | None = None
    driving_license_number: str | None = None
    driving_license_image: str | None = None
    is_active: bool
    is_approved: bool
    is_available: bool = False
    last_seen: datetime | None = None
    rejection_reason: str | None = None
    created_at: datetime | None = None


class DeliveryPartnerUpdate(BaseModel):
    is_active: bool
    is_approved: bool
    rejection_reason: str | None = None


class DeliveryPartnerSelfUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=100)
    phone: str | None = Field(None, min_length=10, max_length=15)
    vehicle_type: Literal["bike", "scooty"] | None = None
    vehicle_name: str | None = Field(None, max_length=100)
    profile_image: str | None = None


class DeliveryPaySettings(BaseModel):
    base_pay: float = Field(20.0, ge=0, le=1000)
    per_km_rate: float = Field(8.0, ge=0, le=500)
    free_km: float = Field(2.0, ge=0, le=50)
    commission_percent: float = Field(10.0, ge=0, le=90)
    cust_base: float = Field(25.0, ge=0, le=1000)
    cust_per_km: float = Field(7.0, ge=0, le=500)
    cust_free_km: float = Field(2.0, ge=0, le=50)
    delivery_gst_percent: float = Field(18.0, ge=0, le=50)
    multi_store_enabled: bool = True
    max_stores_per_order: int = Field(2, ge=1, le=5)
    multi_store_radius_km: float = Field(3.0, ge=0.5, le=20)
    multi_store_max_gap_km: float = Field(2.0, ge=0.5, le=20)
    route_optimize_by: Literal["eta", "distance"] = "eta"
    store_commission_percent: float = Field(10.0, ge=0, le=90)
    commission_gst_percent: float = Field(18.0, ge=0, le=50)
    pg_fee_percent: float = Field(0.0, ge=0, le=10)
    gateway_gst_percent: float = Field(18.0, ge=0, le=50)
    transfer_fee: float = Field(0.0, ge=0, le=1000)
    transfer_fee_gst_percent: float = Field(18.0, ge=0, le=50)
    rider_tds_percent: float = Field(0.0, ge=0, le=30)


class SettlementPaidIn(BaseModel):
    transfer_ref: str | None = Field(None, max_length=120)
    notes: str | None = Field(None, max_length=500)


class ReferralSettingsIn(BaseModel):
    bonus_amount: float = Field(100.0, ge=0, le=100000)
    required_deliveries: int = Field(1, ge=1, le=1000)


class MultiStoreLineIn(BaseModel):
    store_id: str
    items: list[dict] = Field(default_factory=list)


class MultiStoreQuoteIn(BaseModel):
    store_ids: list[str] = Field(default_factory=list)
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    address: str | None = None
    optimize_by: Literal["eta", "distance"] | None = None


class MultiStoreCheckoutIn(BaseModel):
    stores: list[MultiStoreLineIn] = Field(default_factory=list)
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)
    address: str | None = None
    phone: str = Field(..., min_length=10, max_length=15)
    wallet_amount: float = Field(0.0, ge=0)
    coupon_code: str | None = None
    delivery_coupon_code: str | None = None
    optimize_by: Literal["eta", "distance"] | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class TokenWithUser(TokenResponse):
    user: UserResponse


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class RefreshTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


# --- Store Schemas ---


class StoreSubscriptionCreate(BaseModel):
    plan_slug: str = Field("basic", min_length=1, max_length=50)
    billing_cycle: str = Field("monthly", pattern=r"^(monthly|annually)$")


class StoreCreate(BaseModel):
    name: str
    email: str | None = Field("", max_length=254)
    address: str
    phone: str
    gstin: str | None = Field("", max_length=15)
    fssai_number: str | None = Field("", max_length=14)
    logo: str | None = None
    type: str
    admin_username: str
    admin_password: str = Field(..., min_length=8, max_length=128)
    status: bool = True
    pos_enabled: bool = True
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    subscription: StoreSubscriptionCreate = Field(
        default_factory=StoreSubscriptionCreate
    )
    court_code: str | None = None
    franchise_id: str | None = None
    franchise_commission_type: Literal["fixed", "slab"] | None = None
    franchise_commission_percent: float | None = Field(None, ge=0, le=100)
    franchise_commission_slabs: list[FranchiseCommissionSlab] = Field(default_factory=list)


class StoreUpdate(BaseModel):
    name: str | None = None
    email: str | None = None
    address: str | None = None
    phone: str | None = None
    gstin: str | None = Field(None, max_length=15)
    fssai_number: str | None = Field(None, max_length=14)
    logo: str | None = None
    type: str | None = None
    admin_password: str | None = Field(None, min_length=8, max_length=128)
    status: bool | None = None
    pos_enabled: bool | None = None
    store_url: str | None = None
    qr_code: str | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    delivery_fee_enabled: bool | None = None
    delivery_fee: float | None = Field(None, ge=0)
    gst_enabled: bool | None = None
    gst_percent: float | None = Field(None, ge=0, le=100)
    gst_inclusive: bool | None = None
    gst_exempt: bool | None = None
    allow_captain_print: bool | None = None
    ask_before_print: bool | None = None
    allow_order_delete: bool | None = None
    revenue_percent: float | None = None
    approval: str | None = None
    phonepe_mid: str | None = None
    auto_qr: bool | None = None
    show_in_app: bool | None = None
    pure_veg: bool | None = None
    gst_reports_enabled: bool | None = None
    settlements_enabled: bool | None = None
    sopzy_orders_enabled: bool | None = None
    pages_enabled: bool | None = None
    franchise_id: str | None = None
    franchise_commission_type: Literal["fixed", "slab"] | None = None
    franchise_commission_percent: float | None = Field(None, ge=0, le=100)
    franchise_commission_slabs: list[FranchiseCommissionSlab] | None = None


class FranchiseCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    owner_name: str | None = Field(None, max_length=150)
    phone: str | None = Field(None, max_length=20)
    email: str | None = Field(None, max_length=254)
    address: str | None = Field(None, max_length=500)
    logo: str | None = None
    status: bool = True
    admin_username: str = Field(..., min_length=3, max_length=50)
    admin_password: str = Field(..., min_length=8, max_length=128)


class FranchiseUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=150)
    owner_name: str | None = Field(None, max_length=150)
    phone: str | None = Field(None, max_length=20)
    email: str | None = Field(None, max_length=254)
    address: str | None = Field(None, max_length=500)
    logo: str | None = None
    status: bool | None = None


class CommissionSlabIn(BaseModel):
    min_amount: float = Field(0.0, ge=0)
    max_amount: float | None = Field(None, ge=0)
    percent: float = Field(0.0, ge=0, le=100)


class AdminPasswordReset(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=128)


class LocalFileImport(BaseModel):
    file_path: str


# --- Menu Schemas ---


class MenuItemCreate(BaseModel):
    name: str
    price: int
    category: PydanticObjectId | None = None
    description: str | None = None
    status: bool = True
    image: str | None = None
    is_veg: bool = True
    variants: list[MenuItemVariant] = []
    add_ons: list[MenuItemAddOn] = []
    is_combo: bool = False
    combo_items: list[str] = Field(default_factory=list)
    free_delivery: bool = False
    discount_percent: float = Field(0.0, ge=0, le=90)
    offer_type: str = Field("none", pattern=r"^(none|percent|bogo)$")
    bogo_buy_x: int = Field(0, ge=0, le=10)
    bogo_get_y: int = Field(0, ge=0, le=10)


class MenuItemUpdate(BaseModel):
    name: str | None = None
    price: int | None = None
    category: PydanticObjectId | None = None
    description: str | None = None
    available: bool | None = None
    status: bool | None = None
    image: str | None = None
    is_veg: bool | None = None
    variants: list[MenuItemVariant] | None = None
    add_ons: list[MenuItemAddOn] | None = None
    is_combo: bool | None = None
    combo_items: list[str] | None = None
    free_delivery: bool | None = None
    discount_percent: float | None = Field(None, ge=0, le=90)
    offer_type: str | None = Field(None, pattern=r"^(none|percent|bogo)$")
    bogo_buy_x: int | None = Field(None, ge=0, le=10)
    bogo_get_y: int | None = Field(None, ge=0, le=10)


class MenuCategoryCreate(BaseModel):
    category_name: str
    status: bool = True


class MenuCategoryUpdate(BaseModel):
    category_name: str | None = None
    status: bool | None = None


# --- Quote Schemas ---


class QuoteCreateRequest(BaseModel):
    quote_id: str | None = None
    store: str
    items: list[dict[str, str | float | int]]
    quote_total: float
    status: str = "pending"
    user_id: str | None = None


class QuoteClearRequest(BaseModel):
    quote_id: str


class QuoteItemRemoveRequest(BaseModel):
    quote_id: str
    item_id: str


# --- Dashboard Schemas ---


class DashboardStats(BaseModel):
    orders_count: int
    total_sales: float


class DailyTrend(BaseModel):
    date: str
    orders_count: int
    total_sales: float


class HourlyDistribution(BaseModel):
    hour: int
    orders_count: int
    total_sales: float


class TopSellingItem(BaseModel):
    item_name: str
    quantity_sold: int
    revenue: float


class OrderTypeSplit(BaseModel):
    order_type: str
    count: int
    total: float


class PaymentMethodSplit(BaseModel):
    payment_method: str
    count: int
    total: float


class DashboardSummary(BaseModel):
    orders_count: int
    total_sales: float
    average_order_value: float


class DashboardAnalytics(BaseModel):
    summary: DashboardSummary
    daily_trend: list[DailyTrend]
    hourly_distribution: list[HourlyDistribution]
    top_selling_items: list[TopSellingItem]
    order_type_split: list[OrderTypeSplit]
    payment_method_split: list[PaymentMethodSplit]
    cash_upi_split: dict = {}


# --- Order Schemas ---


class OrderCreateRequest(BaseModel):
    order_id: str | None = None
    quote_id: str | None = None
    store: str
    items: list[dict[str, str | float | int]]
    order_total: float
    payment_method: str
    status: str = "pending"
    order_type: str = "pos"
    user_id: str | None = None
    customer_phone: str | None = None
    theatre_service: TheatreService | None = None
    restaurant_service: RestaurantService | None = None
    payment_status: str = "unpaid"
    transaction_id: str | None = None


class OrderStatusUpdate(BaseModel):
    status: OrderStatus | None = None
    payment_status: str | None = None
    transaction_id: str | None = None
    prep_minutes: int | None = Field(None, ge=5, le=90)


# --- Cafe / Captain Schemas ---


class CafeOrderBillResponse(BaseModel):
    order_id: str
    order_total: float
    amount_collected: float | None = None
    balance_returned: float | None = None
    payment_status: str
    status: str


class CafeCollectPaymentRequest(BaseModel):
    amount_collected: float
    cash_amount: float | None = None
    upi_amount: float | None = None
    is_split_payment: bool = False
    discount_amount: float = 0.0
    free_delivery_by_store: bool = False
    coupon_code: str | None = None
    delivery_coupon_code: str | None = None


class CafeCollectPaymentResponse(BaseModel):
    order_id: str
    order_total: float
    amount_collected: float
    balance_returned: float
    payment_status: str
    collected_at: datetime
    cash_amount: float | None = None
    upi_amount: float | None = None
    is_split_payment: bool = False


class CafeGetBillRequest(BaseModel):
    payment_method: Literal["cash", "upi_qr"]


class CafeGetBillCashResponse(BaseModel):
    order_id: str
    order_total: float
    amount_collected: float
    balance_returned: float
    payment_status: str
    collected_at: datetime


class CafeGetBillUpiQrResponse(BaseModel):
    order_id: str
    order_total: float
    qr_string: str
    transaction_id: str
    expires_in: int
    amount: int


class CafeAddItemsRequest(BaseModel):
    items: list[dict[str, str | float | int]]


class CafeUpdateOrderRequest(BaseModel):
    items: list[dict[str, str | float | int]]
    customer_phone: str | None = None
    payment_method: str | None = None


class CafeHoldRequest(BaseModel):
    payment_method: str | None = None


class CafeOrderListItem(BaseModel):
    order_id: str
    store: str
    order_total: float
    status: str
    payment_status: str
    order_type: str
    taken_by: str | None = None
    taken_by_name: str | None = None
    items_count: int
    created_at: datetime | None = None
    held_at: datetime | None = None
    dynamic_qr_string: str | None = None
    amount_collected: float | None = None
    balance_returned: float | None = None
    collected_at: datetime | None = None
    cash_amount: float | None = None
    upi_amount: float | None = None
    is_split_payment: bool = False
    payment_method: str | None = None
    customer_phone: str | None = None


# --- Payment Config Schemas ---


class PaymentConfigCreate(BaseModel):
    payment_gateway: str = "phonepe"
    phonepe_client_id: str
    phonepe_client_secret: str
    phonepe_client_version: int = 1
    phonepe_env: str = "SANDBOX"
    phonepe_callback_username: str
    phonepe_callback_password: str


class PaymentConfigUpdate(BaseModel):
    payment_gateway: str | None = None
    phonepe_client_id: str | None = None
    phonepe_client_secret: str | None = None
    phonepe_client_version: int | None = None
    phonepe_env: str | None = None
    phonepe_callback_username: str | None = None
    phonepe_callback_password: str | None = None


# --- Payment Schemas ---


class PaymentInitiateRequest(BaseModel):
    order_id: str


class PaymentInitiateResponse(BaseModel):
    checkout_url: str
    merchant_order_id: str


class PaymentStatusResponse(BaseModel):
    order_id: str
    payment_status: str
    transaction_id: str | None = None
    state: str | None = None


class QRInitiateRequest(BaseModel):
    order_id: str


class QRInitiateResponse(BaseModel):
    qr_string: str
    transaction_id: str
    expires_in: int
    amount: int


# --- WebSocket Event Schemas ---


class OrderItemPayload(BaseModel):
    item_id: str
    item_name: str
    item_price: float
    quantity: int
    row_total: float
    variant: str | None = None
    addons: list[MenuItemAddOn] = []
    added_batch: int = 1


class RestaurantAddItemsRequest(BaseModel):
    items: list[OrderItemPayload]


class RefundLineRequest(BaseModel):
    item_id: str
    variant: str | None = None
    quantity: int = Field(..., ge=1)


class OrderRefundRequest(BaseModel):
    lines: list[RefundLineRequest] = Field(..., min_length=1)
    reason: str = Field(..., min_length=3, max_length=200)


class OrderRefundLinePayload(BaseModel):
    item_id: str
    item_name: str
    variant: str | None = None
    quantity: int
    amount: float


class RestaurantCollectPaymentRequest(BaseModel):
    amount_collected: float
    cash_amount: float | None = None
    upi_amount: float | None = None
    is_split_payment: bool = False
    payment_method: Literal["cash", "upi"] = "cash"
    discount_amount: float = 0.0
    free_delivery_by_store: bool = False
    coupon_code: str | None = None
    delivery_coupon_code: str | None = None


# --- App delivery flow (customer app + delivery app, pilot) ---


class AssignDeliveryRequest(BaseModel):
    partner_id: str


class HandoverResponse(BaseModel):
    order_id: str
    otp: str
    status: str


class CompleteDeliveryRequest(BaseModel):
    otp: str


class PartnerLocationUpdate(BaseModel):
    lat: float
    lng: float
    is_available: bool | None = None


class OrderPayload(BaseModel):
    id: str = Field(alias="_id", serialization_alias="_id")
    order_id: str | None = None
    quote_id: str | None = None
    store: str
    items: list[OrderItemPayload]
    subtotal: float | None = None
    delivery_fee: float = 0.0
    delivery_gst_percent: float = 0.0
    delivery_gst: float = 0.0
    gst_percent: float = 0.0
    gst_amount: float = 0.0
    gst_inclusive: bool = False
    gst_exempt: bool = False
    taxable_value: float = 0.0
    cgst_amount: float = 0.0
    sgst_amount: float = 0.0
    exempt_amount: float = 0.0
    discount_amount: float = 0.0
    free_delivery_by_store: bool = False
    wallet_amount: float = 0.0
    coupon_code: str | None = None
    coupon_amount: float = 0.0
    delivery_coupon_code: str | None = None
    delivery_coupon_amount: float = 0.0
    order_total: float
    payment_method: str
    status: str
    order_type: str
    user_id: str | None = None
    taken_by: str | None = None
    taken_by_name: str | None = None
    customer_phone: str | None = None
    theatre_service: TheatreService | None = None
    restaurant_service: RestaurantService | None = None
    payment_status: str
    transaction_id: str | None = None
    created_at: datetime | None = None
    held_at: datetime | None = None
    printed_at: datetime | None = None
    rider_lat: float | None = None
    rider_lng: float | None = None
    rider_payout: float | None = None
    sopzy_commission: float | None = None
    prep_minutes: int | None = None
    ready_by: datetime | None = None
    delivery_accepted: bool = False
    dynamic_qr_string: str | None = None
    dynamic_qr_generated_at: datetime | None = None
    amount_collected: float | None = None
    balance_returned: float | None = None
    collected_at: datetime | None = None
    refund_items: list[OrderRefundLinePayload] = []
    refunded_amount: float = 0.0
    refund_reason: str | None = None


class WebSocketEvent(BaseModel):
    event: str
    data: OrderPayload


# --- Subscription Plan Schemas ---


class SubscriptionPlanCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    slug: str = Field(..., min_length=1, max_length=50, pattern=r"^[a-z0-9-]+$")
    display_order: int = Field(0, ge=0)
    monthly_price: int = Field(0, ge=0)
    annual_price: int = Field(0, ge=0)
    description: str = ""
    is_custom_pricing: bool = False
    highlighted: bool = False
    cta_text: str = "Get Started"
    is_active: bool = True
    max_menu_items: int | None = Field(None, ge=1)
    max_categories: int | None = Field(None, ge=1)
    max_orders_per_month: int | None = Field(None, ge=1)
    has_bulk_import: bool = False
    has_analytics: bool = False
    has_export_reports: bool = False
    has_priority_support: bool = False
    has_custom_branding: bool = False
    has_api_access: bool = False
    features_display: list[str] = []


class SubscriptionPlanUpdate(BaseModel):
    name: str | None = None
    slug: str | None = Field(None, min_length=1, max_length=50, pattern=r"^[a-z0-9-]+$")
    display_order: int | None = Field(None, ge=0)
    monthly_price: int | None = Field(None, ge=0)
    annual_price: int | None = Field(None, ge=0)
    description: str | None = None
    is_custom_pricing: bool | None = None
    highlighted: bool | None = None
    cta_text: str | None = None
    is_active: bool | None = None
    max_menu_items: int | None = None
    max_categories: int | None = None
    max_orders_per_month: int | None = None
    has_bulk_import: bool | None = None
    has_analytics: bool | None = None
    has_export_reports: bool | None = None
    has_priority_support: bool | None = None
    has_custom_branding: bool | None = None
    has_api_access: bool | None = None
    features_display: list[str] | None = None


# --- Store Subscription Schemas ---


class StoreSubscriptionResponse(BaseModel):
    id: str
    store: str
    plan: str
    plan_slug: str
    billing_cycle: str
    status: str
    started_at: datetime | None = None
    expires_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


# --- Store Page Schemas ---

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


class StorePageCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    slug: str | None = Field(None, min_length=1, max_length=120, pattern=SLUG_PATTERN)
    content: str = Field(..., min_length=1)
    status: bool = True


class StorePageUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=120)
    slug: str | None = Field(None, min_length=1, max_length=120, pattern=SLUG_PATTERN)
    content: str | None = Field(None, min_length=1)
    status: bool | None = None


class StorePageAdminResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    store: str
    title: str
    slug: str
    content: str
    status: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"populate_by_name": True}


class StorePagePublicResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    title: str
    slug: str
    content: str
    updated_at: datetime | None = None

    model_config = {"populate_by_name": True}


# --- Banner Schemas ---


class BannerCreate(BaseModel):
    scope: str = Field("store", pattern=r"^(global|store)$")
    store: str | None = None
    title: str = Field(..., min_length=1, max_length=120)
    subtitle: str | None = Field(None, max_length=200)
    image: str | None = None
    menu_item: str | None = None
    active: bool = True


class BannerUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=120)
    subtitle: str | None = Field(None, max_length=200)
    image: str | None = None
    menu_item: str | None = None
    active: bool | None = None


class BannerAdminResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    scope: str
    store: str | None = None
    title: str
    subtitle: str | None = None
    image: str | None = None
    menu_item: str | None = None
    active: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"populate_by_name": True}


class BannerPublicResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    scope: str
    title: str
    subtitle: str | None = None
    image: str | None = None
    store: str | None = None
    store_name: str | None = None
    store_logo: str | None = None
    menu_item: str | None = None

    model_config = {"populate_by_name": True}


# --- Ad Schemas ---


class AdCreate(BaseModel):
    slot: str = Field("sidebar", pattern=r"^(sidebar|top|stores|customer_popup|website_popup)$")
    media_type: str = Field("image", pattern=r"^(image|video)$")
    media_url: str = Field(..., min_length=1, max_length=1000)
    title: str = Field("", max_length=120)
    link_url: str | None = Field(None, max_length=1000)
    active: bool = True


class AdUpdate(BaseModel):
    slot: str | None = Field(None, pattern=r"^(sidebar|top|stores|customer_popup|website_popup)$")
    media_type: str | None = Field(None, pattern=r"^(image|video)$")
    media_url: str | None = Field(None, min_length=1, max_length=1000)
    title: str | None = Field(None, max_length=120)
    link_url: str | None = Field(None, max_length=1000)
    active: bool | None = None


class AdResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    slot: str
    media_type: str
    media_url: str
    title: str
    link_url: str | None = None
    active: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"populate_by_name": True}


class AdUploadRequest(BaseModel):
    filename: str
    content_type: str


# --- Theatre Screen Schemas ---


class TheatreScreenCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    status: bool = True


class TheatreScreenUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=60)
    status: bool | None = None


class TheatreScreenAdminResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    store: str
    name: str
    status: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = {"populate_by_name": True}


class TheatreScreenPublicResponse(BaseModel):
    id: str = Field(..., alias="_id", serialization_alias="_id")
    name: str

    model_config = {"populate_by_name": True}
