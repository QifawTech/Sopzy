// Dashboard
export interface DashboardStats {
  orders_count: number;
  total_sales: number;
}

export interface DashboardSummary {
  orders_count: number;
  total_sales: number;
  average_order_value: number;
}

export interface DailyTrend {
  date: string;
  orders_count: number;
  total_sales: number;
}

export interface HourlyDistribution {
  hour: number;
  orders_count: number;
  total_sales: number;
}

export interface TopSellingItem {
  item_name: string;
  quantity_sold: number;
  revenue: number;
}

export interface OrderTypeSplit {
  order_type: string;
  count: number;
  total: number;
}

export interface PaymentMethodSplit {
  payment_method: string;
  count: number;
  total: number;
}

export interface DashboardAnalytics {
  summary: DashboardSummary;
  daily_trend: DailyTrend[];
  hourly_distribution: HourlyDistribution[];
  top_selling_items: TopSellingItem[];
  order_type_split: OrderTypeSplit[];
  payment_method_split: PaymentMethodSplit[];
  cash_upi_split?: {
    cash_total: number;
    upi_total: number;
  };
}

// Pagination
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// Franchise / commission types
export type FranchiseCommissionType = "fixed" | "slab";

export interface FranchiseCommissionSlab {
  min_amount: number;
  max_amount: number | null;
  percent: number;
}

export interface Franchise {
  id: string;
  name: string;
  owner_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo?: string | null;
  status: boolean;
  admin_username: string;
  store_count?: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface FranchiseStore {
  id: string;
  _id: string;
  name: string;
  store_id: string;
  logo?: string | null;
  type: StoreType;
  email?: string | null;
  phone?: string | null;
  address: string;
  status: boolean;
  gstin?: string | null;
  fssai_number?: string | null;
  pos_enabled?: boolean;
  gst_reports_enabled?: boolean;
  settlements_enabled?: boolean;
  sopzy_orders_enabled?: boolean;
  pages_enabled?: boolean;
  franchise_id?: string | null;
  franchise_name?: string | null;
  franchise_commission_type?: FranchiseCommissionType | null;
  franchise_commission_percent?: number;
  franchise_commission_slabs?: FranchiseCommissionSlab[];
  created_at?: string | null;
}

export interface FranchiseDetail extends Franchise {
  stores: FranchiseStore[];
}

export interface FranchiseCommissionRecord {
  id: string;
  franchise_id: string;
  store_id: string;
  store_name: string;
  store_logo?: string | null;
  month: string;
  commission_type: FranchiseCommissionType;
  percent: number;
  slabs_snapshot: FranchiseCommissionSlab[];
  net_food_sales: number;
  pos_net_food_sales: number;
  sopzy_net_food_sales: number;
  order_count: number;
  pos_order_count: number;
  sopzy_order_count: number;
  commission_amount: number;
  computed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface FranchiseCommissionSummary {
  month: string;
  stores_count: number;
  net_food_sales: number;
  pos_net_food_sales: number;
  sopzy_net_food_sales: number;
  order_count: number;
  commission_amount: number;
}

export interface FranchiseCommissionReport {
  items: FranchiseCommissionRecord[];
  summary: FranchiseCommissionSummary;
}

export interface FranchiseCreatePayload {
  name: string;
  owner_name?: string;
  phone?: string;
  email?: string;
  address?: string;
  logo?: string | null;
  status?: boolean;
  admin_username: string;
  admin_password: string;
}

export interface FranchiseUpdatePayload {
  name?: string;
  owner_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  logo?: string | null;
  status?: boolean;
}

export interface FranchiseOrderSummary {
  _id: string;
  order_id?: string | null;
  store: string;
  user_id?: string | null;
  customer_phone?: string | null;
  items: { item_id: string; item_name: string; item_price: number; quantity: number; row_total: number }[];
  subtotal?: number | null;
  delivery_fee?: number;
  gst_percent?: number;
  gst_amount?: number;
  gst_inclusive?: boolean;
  gst_exempt?: boolean;
  discount_amount?: number;
  coupon_code?: string | null;
  coupon_amount?: number;
  refunded_amount?: number;
  order_total: number;
  payment_method?: string;
  status: string;
  order_type: string;
  payment_status: string;
  created_at?: string | null;
  taken_by_name?: string | null;
  is_split_payment?: boolean;
  cash_amount?: number | null;
  upi_amount?: number | null;
}

// Store types
export type StoreType = "tea_shop" | "restaurant" | "cafe" | "theatre" | "food_court";

export interface Store {
  _id: string;
  id?: string;
  name: string;
  type: StoreType;
  email?: string;
  phone: string;
  gstin?: string;
  fssai_number?: string;
  logo: string;
  address: string;
  status: boolean;
  pos_enabled?: boolean;
  admin_username: string;
  store_url?: string;
  store_id?: string;
  qr_code?: string;
  delivery_fee_enabled?: boolean;
  delivery_fee?: number;
  lat?: number | null;
  lng?: number | null;
  gst_enabled?: boolean;
  gst_percent?: number;
  gst_inclusive?: boolean;
  gst_exempt?: boolean;
  allow_captain_print?: boolean;
  ask_before_print?: boolean;
  allow_order_delete?: boolean;
  phonepe_mid?: string | null;
  auto_qr?: boolean;
  show_in_app?: boolean | null;
  pure_veg?: boolean;
  gst_reports_enabled?: boolean;
  settlements_enabled?: boolean;
  sopzy_orders_enabled?: boolean;
  pages_enabled?: boolean;
  court_code?: string | null;
  food_court_id?: string | null;
  revenue_percent?: number;
  approval?: string;
  franchise_id?: string | null;
  franchise_name?: string | null;
  franchise_commission_type?: FranchiseCommissionType | null;
  franchise_commission_percent?: number;
  franchise_commission_slabs?: FranchiseCommissionSlab[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateStorePayload {
  name: string;
  email?: string;
  phone: string;
  gstin?: string;
  fssai_number?: string;
  logo?: string;
  address: string;
  admin_username: string;
  admin_password: string;
  pos_enabled?: boolean;
  type?: StoreType;
  court_code?: string | null;
  revenue_percent?: number | null;
  approval?: string | null;
  lat?: number | null;
  lng?: number | null;
  franchise_id?: string | null;
  franchise_commission_type?: FranchiseCommissionType | null;
  franchise_commission_percent?: number | null;
  franchise_commission_slabs?: FranchiseCommissionSlab[];
  subscription?: {
    plan_slug: string;
    billing_cycle: string;
  };
}

export interface CreateStoreResponse {
  id: string;
  message: string;
}

export interface MenuImportResult {
  message: string;
  store_id: string;
  results: {
    categories_imported: number;
    items_imported: number;
    errors: string[];
  };
}

// Menu types
export interface MenuItemVariant {
  name: string;
  price: number;
}

export interface MenuItemAddOn {
  name: string;
  price: number;
}

export interface MenuItem {
  _id: string;
  id?: string;
  name: string;
  price: number;
  category: string;
  categoryName?: string;
  description?: string;
  image: string;
  status: boolean;
  store: string;
  is_veg?: boolean;
  variants?: MenuItemVariant[];
  add_ons?: MenuItemAddOn[];
  is_combo?: boolean;
  combo_items?: string[];
  free_delivery?: boolean;
  discount_percent?: number;
  offer_type?: "none" | "percent" | "bogo";
  bogo_buy_x?: number;
  bogo_get_y?: number;
}

export interface MenuCategory {
  _id: string;
  id?: string;
  category_name: string;
  store: string;
  status: boolean;
}

export interface CreateMenuItemPayload {
  name: string;
  price: number;
  category: string;
  description?: string;
  image?: string;
  status: boolean;
  store: string;
  variants?: MenuItemVariant[];
  add_ons?: MenuItemAddOn[];
  is_combo?: boolean;
  combo_items?: string[];
  free_delivery?: boolean;
  discount_percent?: number;
  offer_type?: "none" | "percent" | "bogo";
  bogo_buy_x?: number;
  bogo_get_y?: number;
  is_veg?: boolean;
}

export interface UpdateMenuItemPayload {
  name?: string;
  price?: number;
  category?: string;
  description?: string;
  image?: string;
  status?: boolean;
  variants?: MenuItemVariant[];
  add_ons?: MenuItemAddOn[];
  is_combo?: boolean;
  combo_items?: string[];
  free_delivery?: boolean;
  discount_percent?: number;
  offer_type?: "none" | "percent" | "bogo";
  bogo_buy_x?: number;
  bogo_get_y?: number;
  is_veg?: boolean;
}

// Order types
export type OrderStatus = "pending" | "confirmed" | "preparing" | "ready" | "delivered" | "cancelled" | "rejected";
export type PaymentStatus = "unpaid" | "paid" | "refunded";
export type OrderType = "pos" | "website";
export type PaymentMethod = "cash" | "upi";

// Restaurant fulfillment (dine-in captain POS / customer takeaway / delivery)
export type RestaurantMethod = "dine_in" | "takeaway" | "delivery";

export interface RestaurantLocation {
  lat: number;
  lng: number;
  address?: string;
}

export interface RestaurantService {
  method: RestaurantMethod;
  table_number?: string;            // required for dine_in
  location?: RestaurantLocation;    // delivery only (Phase 4)
}

// Customer-selected restaurant fulfillment (shop pre-order dialog). Mirrors the
// theatre selection: persisted to localStorage and attached to the order. The phone
// rides on the order's top-level customer_phone; the method/table become
// restaurant_service.
export interface RestaurantSelection {
  method: RestaurantMethod;
  table_number?: string;            // dine-in
  customer_phone?: string;          // mandatory for takeaway/delivery
  location?: RestaurantLocation;    // mandatory for delivery (pinned on map)
}

export interface OrderItem {
  item_id: string;
  item_name: string;
  item_price: number;
  quantity: number;
  row_total: number;
  category?: string;
  variant?: string;
  addons?: MenuItemAddOn[];
  added_batch?: number;
  status?: string;
  counter?: string | null;
  counter_name?: string | null;
  counter_status?: "pending" | "ready";
}

export interface Order {
  _id: string;
  order_id: string;
  store: string;
  hall?: string | null;
  user_id: string;
  taken_by?: string;
  taken_by_name?: string;
  is_split_payment?: boolean;
  cash_amount?: number | null;
  upi_amount?: number | null;
  amount_collected?: number | null;
  balance_returned?: number | null;
  items: OrderItem[];
  refund_items?: OrderRefundLine[];
  refunded_amount?: number;
  refund_reason?: string | null;
  refunded_at?: string | null;
  subtotal?: number;
  delivery_fee?: number;
  gst_percent?: number;
  gst_amount?: number;
  gst_inclusive?: boolean;
  gst_exempt?: boolean;
  taxable_value?: number;
  cgst_amount?: number;
  sgst_amount?: number;
  exempt_amount?: number;
  discount_amount?: number;
  free_delivery_by_store?: boolean;
  wallet_amount?: number;
  coupon_code?: string | null;
  coupon_amount?: number;
  order_total: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method?: PaymentMethod;
  order_type: OrderType;
  order_date?: string;
  created_at: string;
  updated_at?: string;
  printed_at?: string | null;
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  transaction_id?: string;
  theatre_service?: TheatreService;
  restaurant_service?: RestaurantService;
  delivery_partner_id?: string;
  delivery_accepted?: boolean;
  prep_minutes?: number | null;
  ready_by?: string | null;
  rider_lat?: number | null;
  rider_lng?: number | null;
  rider_payout?: number | null;
  sopzy_commission?: number | null;
  group_id?: string | null;
  group_total?: number | null;
  pickup_ready_at?: string | null;
}

export interface CreateOrderPayload {
  quote_id?: string;
  user_id?: string;
  store: string;
  items: OrderItem[];
  order_total: number;
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  payment_method: PaymentMethod;
  order_type: OrderType;
  status: OrderStatus;
  payment_status: PaymentStatus;
  transaction_id?: string;
  theatre_service?: TheatreService;
  restaurant_service?: RestaurantService;
}

export interface OrderRefundLine {
  item_id: string;
  item_name: string;
  variant?: string | null;
  quantity: number;
  amount: number;
}

export interface RefundLinePayload {
  item_id: string;
  variant?: string | null;
  quantity: number;
}

export interface RefundOrderPayload {
  lines: RefundLinePayload[];
  reason: string;
}

export type BannerScope = "global" | "store";

export interface Banner {
  _id: string;
  scope: BannerScope;
  store?: string | null;
  title: string;
  subtitle?: string | null;
  image?: string | null;
  menu_item?: string | null;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BannerPublic {
  _id: string;
  scope: BannerScope;
  title: string;
  subtitle?: string | null;
  image?: string | null;
  store?: string | null;
  store_name?: string | null;
  store_logo?: string | null;
  menu_item?: string | null;
}

export interface CreateBannerPayload {
  scope: BannerScope;
  store?: string;
  title: string;
  subtitle?: string;
  image?: string;
  menu_item?: string;
  active?: boolean;
}

export type AdPlacement = "sidebar" | "top" | "stores" | "customer_popup" | "website_popup";
export type AdMediaType = "image" | "video";

export interface Ad {
  _id: string;
  slot: AdPlacement;
  media_type: AdMediaType;
  media_url: string;
  title: string;
  link_url?: string | null;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateAdPayload {
  slot: AdPlacement;
  media_type: AdMediaType;
  media_url: string;
  title?: string;
  link_url?: string | null;
  active?: boolean;
}

// Theatre service details collected before ordering
export type TheatreServiceType = "self" | "deliver";

export interface TheatreService {
  service: TheatreServiceType;
  screen?: string;
  seat_number?: string;
}

// Cart types
export interface CartItem {
  item_id: string;
  item_name: string;
  item_price: number;
  quantity: number;
  row_total?: number;
  category?: string;
  image?: string;
  cart_key?: string;
  variant?: string;
  addons?: MenuItemAddOn[];
}

export interface Quote {
  quote_id: string | null;
  store: string;
  user_id: string;
  items: CartItem[];
  quote_total: number;
}

// Cart charge breakdown (subtotal + optional GST + optional theatre delivery fee).
// gstInclusive: when true, GST is already baked into the item prices — gstAmount is
// the tax portion split out for display and does NOT add to the total.
export interface CartCharges {
  subtotal: number;
  gstEnabled: boolean;
  gstInclusive: boolean;
  gstExempt: boolean;
  gstPercent: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  deliveryFee: number;
  total: number;
}

// Shop (customer-facing) types
export interface OrderSuccess {
  orderId: string;
  orderTotal: number;
  transactionId?: string;
  theatreService?: TheatreService;
  restaurantSelection?: RestaurantSelection;
  charges?: CartCharges;
}

// Dine-in running tab (restaurant scanner). Tab lives on server per table,
// cart + last ref live in localStorage, so refresh / closed browser loses nothing.
export interface DineInTabOrder {
  order_id: string;
  total: number;
  status: string;
  prep_minutes?: number | null;
  items: { item_name: string; quantity: number; row_total: number; status?: string; batch?: number; variant?: string | null; addons?: { name: string }[] }[];
}

export interface DineInTab {
  tableNumber: string;
  orders: DineInTabOrder[];
  total: number;
  loading: boolean;
  tracking: boolean;
  setTracking: (value: boolean) => void;
  refresh: (silent?: boolean) => Promise<void>;
  addCurrentCart: () => Promise<void>;
  payNow: () => Promise<void>;
  payCounter: () => Promise<void>;
}

// Shared props passed from ShopPage (logic) to per-store-type view components
export interface ShopViewProps {
  store: Store;
  storeIdentifier: string;
  categories: MenuCategory[];
  filteredItems: MenuItem[];
  selectedCategory: string | null;
  setSelectedCategory: (categoryId: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  cartTotal: number;
  cartCount: number;
  charges: CartCharges;
  theatreService: TheatreService | null;
  chooseTheatreService: (value: TheatreService) => void;
  restaurantService: RestaurantSelection | null;
  chooseRestaurantService: (value: RestaurantSelection) => void;
  getItemQuantity: (itemId: string) => number;
  addToCart: (item: MenuItem) => void;
  addCustomizedToCart: (item: MenuItem, variantName: string | undefined, variantPrice: number | undefined, addons: MenuItemAddOn[], quantity: number) => void;
  removeFromCart: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  handlePlaceOrder: () => void;
  isOrdering: boolean;
  dineInTab: DineInTab | null;
  dineInScan: boolean;
  lastRef: string | null;
  orderSuccess: OrderSuccess | null;
  setOrderSuccess: (value: OrderSuccess | null) => void;
  isDark: boolean;
  toggleTheme: () => void;
}

// Payment config types
export interface PaymentConfigResponse {
  configured: boolean;
  payment_gateway?: string;
  phonepe_client_id?: string;
  phonepe_client_secret?: string;
  phonepe_client_version?: number;
  phonepe_env?: string;
  phonepe_callback_username?: string;
  phonepe_callback_password?: string;
}

export interface PaymentConfigUpdate {
  payment_gateway: string;
  phonepe_client_id: string;
  phonepe_client_secret: string;
  phonepe_client_version: number;
  phonepe_env: string;
  phonepe_callback_username: string;
  phonepe_callback_password: string;
}

// Payment types
export interface PaymentInitiateResponse {
  checkout_url: string;
  merchant_order_id: string;
}

export interface PaymentStatusResponse {
  order_id: string;
  payment_status: string;
  transaction_id: string | null;
  state: string | null;
}

export interface QRInitiateResponse {
  qr_string: string;
  transaction_id: string;
  expires_in: number;
  amount: number;
}

// Subscription Plan types
export interface SubscriptionPlan {
  _id: string;
  name: string;
  slug: string;
  display_order: number;
  monthly_price: number;
  annual_price: number;
  description: string;
  is_custom_pricing: boolean;
  highlighted: boolean;
  cta_text: string;
  is_active: boolean;
  max_menu_items: number | null;
  max_categories: number | null;
  max_orders_per_month: number | null;
  has_bulk_import: boolean;
  has_analytics: boolean;
  has_export_reports: boolean;
  has_priority_support: boolean;
  has_custom_branding: boolean;
  has_api_access: boolean;
  features_display: string[];
  created_at?: string;
  updated_at?: string;
}

export interface CreateSubscriptionPlanPayload {
  name: string;
  slug: string;
  display_order?: number;
  monthly_price?: number;
  annual_price?: number;
  description?: string;
  is_custom_pricing?: boolean;
  highlighted?: boolean;
  cta_text?: string;
  is_active?: boolean;
  max_menu_items?: number | null;
  max_categories?: number | null;
  max_orders_per_month?: number | null;
  has_bulk_import?: boolean;
  has_analytics?: boolean;
  has_export_reports?: boolean;
  has_priority_support?: boolean;
  has_custom_branding?: boolean;
  has_api_access?: boolean;
  features_display?: string[];
}

export type UpdateSubscriptionPlanPayload = Partial<CreateSubscriptionPlanPayload>;

// Store Subscription types
export interface StoreSubscriptionResponse {
  store_id: string;
  subscribed: boolean;
  _id?: string;
  plan?: string;
  plan_slug?: string;
  billing_cycle?: string;
  status?: string;
  started_at?: string;
  expires_at?: string;
}

// Store Page (CMS) types
export interface StorePage {
  _id: string;
  store: string;
  title: string;
  slug: string;
  content: string;
  status: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateStorePagePayload {
  title: string;
  slug: string;
  content: string;
  status?: boolean;
}

export type UpdateStorePagePayload = Partial<CreateStorePagePayload>;

export interface StorePageSummary {
  _id: string;
  title: string;
  slug: string;
}

// Theatre screen (admin-configured delivery destinations) types
export interface TheatreScreen {
  _id: string;
  store: string;
  name: string;
  status: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateTheatreScreenPayload {
  name: string;
  status?: boolean;
}

export type UpdateTheatreScreenPayload = Partial<CreateTheatreScreenPayload>;

export interface TheatreScreenSummary {
  _id: string;
  name: string;
}

// Auth types
export interface LoginCredentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
}

// Roles — backend returns an explicit `role`; legacy admins derive from the booleans.
// No `customer` role: customers never authenticate.
export type UserRole = "super_admin" | "store_admin" | "franchise_admin" | "captain" | "kot";
export type StaffRole = "captain" | "kot";

export interface UserProfile {
  id?: string;
  _id: string;
  email: string;
  username?: string;
  name?: string | null;
  role?: UserRole;
  is_store_admin: boolean;
  is_super_admin: boolean;
  is_franchise_admin?: boolean;
  franchise_id?: string | null;
  store?: string | Store;
}

// Super-admin customer management (app customers)
export interface AdminCustomer {
  id: string;
  email: string;
  username: string;
  name?: string | null;
  phone?: string | null;
  profile_image?: string | null;
  created_at?: string | null;
}

export interface AdminCustomerAddress {
  id: string;
  label: string;
  address: string;
  phone?: string | null;
  lat: number;
  lng: number;
}

export interface AdminCustomerDetail {
  profile: AdminCustomer;
  addresses: AdminCustomerAddress[];
  orders: Order[];
  wallet_balance: number;
}

// Staff management (store admin creates captain/KOT users for its own store)
export interface StaffUser {
  id: string;
  username: string;
  name?: string;
  role: StaffRole;
  is_active: boolean;
  store?: string;
  created_at?: string;
}

export interface CreateStaffPayload {
  username: string;
  password: string;
  name: string;
  role: StaffRole;
  store_id?: string;
}

export interface UpdateStaffPayload {
  is_active: boolean;
}

// Delivery Partner
export interface DeliveryPartner {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  profile_image: string | null;
  vehicle_type: string | null;
  vehicle_name: string | null;
  aadhar_number: string | null;
  aadhar_image: string | null;
  driving_license_number: string | null;
  driving_license_image: string | null;
  is_active: boolean;
  is_approved: boolean;
  rejection_reason: string | null;
  created_at: string | null;
}

export interface UpdateDeliveryPartnerPayload {
  is_active: boolean;
  is_approved: boolean;
  rejection_reason?: string | null;
}
