from datetime import datetime
from typing import Generic, Literal, TypeVar

from beanie import PydanticObjectId
from pydantic import BaseModel, EmailStr, Field

from app.models.database import OrderStatus, RestaurantService, TheatreService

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
    is_active: bool
    is_verified: bool
    is_store_admin: bool
    is_super_admin: bool
    role: str | None = None
    store: str | None = None
    profile_image: str | None = None
    created_at: datetime | None = None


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
    rejection_reason: str | None = None
    created_at: datetime | None = None


class DeliveryPartnerUpdate(BaseModel):
    is_active: bool
    is_approved: bool
    rejection_reason: str | None = None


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
    email: str
    address: str
    phone: str
    gstin: str
    fssai_number: str
    logo: str | None = None
    type: str
    admin_username: str
    admin_password: str
    status: bool = True
    subscription: StoreSubscriptionCreate = Field(
        default_factory=StoreSubscriptionCreate
    )


class StoreUpdate(BaseModel):
    name: str | None = None
    email: str | None = None
    address: str | None = None
    phone: str | None = None
    gstin: str | None = None
    fssai_number: str | None = None
    logo: str | None = None
    type: str | None = None
    admin_password: str | None = None
    status: bool | None = None
    store_url: str | None = None
    qr_code: str | None = None
    delivery_fee_enabled: bool | None = None
    delivery_fee: float | None = Field(None, ge=0)
    gst_enabled: bool | None = None
    gst_percent: float | None = Field(None, ge=0, le=100)
    gst_inclusive: bool | None = None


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


class MenuItemUpdate(BaseModel):
    name: str | None = None
    price: int | None = None
    category: PydanticObjectId | None = None
    description: str | None = None
    available: bool | None = None
    status: bool | None = None
    image: str | None = None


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


class OrderPayload(BaseModel):
    id: str = Field(alias="_id", serialization_alias="_id")
    order_id: str | None = None
    quote_id: str | None = None
    store: str
    items: list[OrderItemPayload]
    subtotal: float | None = None
    delivery_fee: float = 0.0
    gst_percent: float = 0.0
    gst_amount: float = 0.0
    gst_inclusive: bool = False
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
    dynamic_qr_string: str | None = None
    dynamic_qr_generated_at: datetime | None = None
    amount_collected: float | None = None
    balance_returned: float | None = None
    collected_at: datetime | None = None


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
