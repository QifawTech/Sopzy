import axios, { type InternalAxiosRequestConfig } from "axios";
import { appUrl } from "@/lib/domain";
import type {
  Store,
  CreateStorePayload,
  CreateStoreResponse,
  MenuImportResult,
  PaginatedResponse,
  MenuItem,
  CreateMenuItemPayload,
  UpdateMenuItemPayload,
  MenuCategory,
  Order,
  OrderStatus,
  PaymentStatus,
  CreateOrderPayload,
  LoginCredentials,
  LoginResponse,
  UserProfile,
  AdminCustomer,
  AdminCustomerDetail,
  Quote,
  PaymentConfigUpdate,
  PaymentConfigResponse,
  StoreSubscriptionResponse,
  PaymentInitiateResponse,
  PaymentStatusResponse,
  QRInitiateResponse,
  DashboardStats,
  DashboardAnalytics,
  SubscriptionPlan,
  CreateSubscriptionPlanPayload,
  UpdateSubscriptionPlanPayload,
  StorePage,
  StorePageSummary,
  CreateStorePagePayload,
  UpdateStorePagePayload,
  TheatreScreen,
  TheatreScreenSummary,
  CreateTheatreScreenPayload,
  UpdateTheatreScreenPayload,
  DeliveryPartner,
  UpdateDeliveryPartnerPayload,
  StaffUser,
  CreateStaffPayload,
  UpdateStaffPayload,
  Banner,
  CreateBannerPayload,
  Ad,
  CreateAdPayload,
  Franchise,
  FranchiseDetail,
  FranchiseCreatePayload,
  FranchiseUpdatePayload,
  FranchiseStore,
  FranchiseOrderSummary,
  FranchiseCommissionReport,
} from "@/types";

declare module "axios" {
  interface InternalAxiosRequestConfig {
    _retry?: boolean;
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}> = [];

const processQueue = (error: Error | null, token: string | null = null): void => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

const isAuthEndpoint = (url?: string): boolean => {
  if (!url) return false;
  return url.includes("/auth/login") || url.includes("/auth/refresh");
};

const clearAuthAndRedirect = (): void => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("is_store_admin");
  localStorage.removeItem("is_super_admin");
  localStorage.removeItem("is_franchise_admin");
  localStorage.removeItem("franchise_id");
  localStorage.removeItem("franchise_name");
  localStorage.removeItem("store");
  localStorage.removeItem("store_id");
  localStorage.removeItem("store_name");
  localStorage.removeItem("user_id");
  localStorage.removeItem("user_role");
  window.location.href = appUrl("/login");
};

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (isAuthEndpoint(config.url)) {
    return config;
  }

  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as InternalAxiosRequestConfig | undefined;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    if (error.response?.status !== 401 || isAuthEndpoint(originalRequest.url)) {
      return Promise.reject(error);
    }

    if (!localStorage.getItem("access_token")) {
      return Promise.reject(error);
    }

    if (originalRequest._retry) {
      clearAuthAndRedirect();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return api(originalRequest);
      });
    }

    isRefreshing = true;

    try {
      const refreshToken = localStorage.getItem("refresh_token");
      if (!refreshToken) {
        throw new Error("No refresh token");
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) throw new Error("Refresh failed");

      const data: { access_token: string; refresh_token: string } = await response.json();
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);

      processQueue(null, data.access_token);
      originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError as Error, null);
      clearAuthAndRedirect();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export const authApi = {
  login: (credentials: LoginCredentials): Promise<LoginResponse> =>
    api
      .post<LoginResponse>("/auth/login", credentials)
      .then((r) => r.data),
  logout: (): Promise<void> => api.post("/auth/logout").then(() => undefined),
  getProfile: (): Promise<UserProfile> => api.get<UserProfile>("/auth/me").then((r) => r.data),
};

export const storeApi = {
  getAll: (page?: number, limit?: number, search?: string): Promise<PaginatedResponse<Store>> =>
    api.get<PaginatedResponse<Store>>("/stores", { params: { page, limit, search } }).then((r) => r.data),
  getByName: (storeName: string): Promise<Store> =>
    api.get<Store>(`/store/${storeName}`).then((r) => r.data),
  getById: (storeId: string): Promise<Store> =>
    api.get<Store>(`/store/${storeId}`).then((r) => r.data),
  getByIdAdmin: (storeId: string): Promise<Store> =>
    api.get<Store>(`/admin/store/${storeId}`).then((r) => r.data),
  getByIdSuperAdmin: (storeId: string): Promise<Store> =>
    api.get<Store>(`/super-admin/store/${storeId}`).then((r) => r.data),
  getCredentials: (storeId: string): Promise<{ admin_username: string; admin_password: string }> =>
    api.get(`/super-admin/store/${storeId}/credentials`).then((r) => r.data),
  resetAdminPassword: (storeId: string, newPassword: string): Promise<{ message: string }> =>
    api.post(`/super-admin/store/${storeId}/reset-admin-password`, { new_password: newPassword }).then((r) => r.data),
  delete: (storeId: string): Promise<{ message: string }> =>
    api.delete(`/super-admin/store/${storeId}`).then((r) => r.data),
  create: (data: CreateStorePayload): Promise<CreateStoreResponse> =>
    api.post<CreateStoreResponse>("/store", data).then((r) => r.data),
  register: (data: CreateStorePayload): Promise<CreateStoreResponse> =>
    api.post<CreateStoreResponse>("/store/register", data).then((r) => r.data),
  importMenuFile: (storeId: string, file: File): Promise<MenuImportResult> => {
    const fd = new FormData();
    fd.append("file", file);
    return api
      .post<MenuImportResult>(`/store/${storeId}/import-menu-file`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
  update: (storeId: string, data: Partial<Store>): Promise<Store> =>
    api.patch<Store>(`/store/${storeId}`, data).then((r) => r.data),
  updateSuperAdmin: (storeId: string, data: Partial<Store>): Promise<Store> =>
    api.patch<Store>(`/super-admin/store/${storeId}`, data).then((r) => r.data),
  getPaymentConfig: (storeId: string): Promise<PaymentConfigResponse> =>
    api.get<PaymentConfigResponse>(`/store/${storeId}/payment-config`).then((r) => r.data),
  updatePaymentConfig: (storeId: string, data: PaymentConfigUpdate): Promise<{ message: string }> =>
    api.patch<{ message: string }>(`/store/${storeId}/payment-config`, data).then((r) => r.data),
  getSubscription: (storeId: string): Promise<StoreSubscriptionResponse> =>
    api.get<StoreSubscriptionResponse>(`/store/${storeId}/subscription`).then((r) => r.data),
};

export const franchiseApi = {
  list: (params?: { limit?: number; skip?: number; search?: string }): Promise<PaginatedResponse<Franchise>> =>
    api.get<PaginatedResponse<Franchise>>("/franchises", { params }).then((r) => r.data),
  create: (data: FranchiseCreatePayload): Promise<Franchise> =>
    api.post<Franchise>("/franchises", data).then((r) => r.data),
  get: (franchiseId: string): Promise<FranchiseDetail> =>
    api.get<FranchiseDetail>(`/franchises/${franchiseId}`).then((r) => r.data),
  update: (franchiseId: string, data: FranchiseUpdatePayload): Promise<Franchise> =>
    api.patch<Franchise>(`/franchises/${franchiseId}`, data).then((r) => r.data),
  delete: (franchiseId: string): Promise<{ message: string; id: string }> =>
    api.delete(`/franchises/${franchiseId}`).then((r) => r.data),
  getCredentials: (franchiseId: string): Promise<{ admin_username: string; admin_password: string }> =>
    api.get(`/franchises/${franchiseId}/credentials`).then((r) => r.data),
  resetAdminPassword: (franchiseId: string, newPassword: string): Promise<{ message: string }> =>
    api.post(`/franchises/${franchiseId}/reset-admin-password`, { new_password: newPassword }).then((r) => r.data),
  commissions: (params?: { month?: string; franchise_id?: string; store_id?: string }): Promise<FranchiseCommissionReport> =>
    api.get<FranchiseCommissionReport>("/admin/franchise-commissions", { params }).then((r) => r.data),
};

export interface FranchiseDashboardResponse {
  stats: DashboardStats;
  analytics: DashboardAnalytics;
  start_date: string;
  end_date: string;
}

export const franchiseAdminApi = {
  getProfile: (): Promise<Franchise> =>
    api.get<Franchise>("/franchise-admin/profile").then((r) => r.data),
  getStores: (): Promise<FranchiseStore[]> =>
    api.get<FranchiseStore[]>("/franchise-admin/stores").then((r) => r.data),
  getStore: (storeId: string): Promise<FranchiseStore> =>
    api.get<FranchiseStore>(`/franchise-admin/stores/${storeId}`).then((r) => r.data),
  getDashboard: (storeId: string, startDate?: string, endDate?: string): Promise<FranchiseDashboardResponse> =>
    api
      .get<FranchiseDashboardResponse>(`/franchise-admin/stores/${storeId}/dashboard`, {
        params: { start_date: startDate, end_date: endDate },
      })
      .then((r) => r.data),
  getCatalog: (storeId: string, params?: { page?: number; limit?: number; status?: boolean }): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
    total: number;
    page: number;
    limit: number;
  }> =>
    api.get(`/franchise-admin/stores/${storeId}/catalog`, { params }).then((r) => r.data),
  getOrders: (
    storeId: string,
    params?: { page?: number; limit?: number; order_type?: "pos" | "app" },
  ): Promise<PaginatedResponse<FranchiseOrderSummary>> =>
    api.get<PaginatedResponse<FranchiseOrderSummary>>(`/franchise-admin/stores/${storeId}/orders`, { params }).then((r) => r.data),
  getOrder: (storeId: string, orderId: string): Promise<Order> =>
    api.get<Order>(`/franchise-admin/stores/${storeId}/orders/${orderId}`).then((r) => r.data),
  getGstr1: (storeId: string, startDate: string, endDate: string): Promise<Record<string, unknown>> =>
    api
      .get(`/franchise-admin/stores/${storeId}/gst/gstr1`, {
        params: { start_date: startDate, end_date: endDate },
      })
      .then((r) => r.data),
  getGstr3b: (storeId: string, startDate: string, endDate: string): Promise<Record<string, unknown>> =>
    api
      .get(`/franchise-admin/stores/${storeId}/gst/gstr3b`, {
        params: { start_date: startDate, end_date: endDate },
      })
      .then((r) => r.data),
  getSettlements: (
    storeId: string,
    params?: { status?: "pending" | "paid" | "cancelled"; from_date?: string; to_date?: string; limit?: number; skip?: number },
  ): Promise<SettlementsResponse> =>
    api.get<SettlementsResponse>(`/franchise-admin/stores/${storeId}/settlements`, { params }).then((r) => r.data),
  getPages: (storeId: string): Promise<StorePage[]> =>
    api
      .get<(Omit<StorePage, "_id"> & { _id?: string; id?: string })[]>(`/franchise-admin/stores/${storeId}/pages`)
      .then((r) => r.data.map((page) => ({ ...page, _id: page._id ?? page.id ?? "" }))),
  getStaff: (storeId: string): Promise<StaffUser[]> =>
    api.get<StaffUser[]>(`/franchise-admin/stores/${storeId}/staff`).then((r) => r.data),
  getCommissions: (params?: { month?: string; store_id?: string }): Promise<FranchiseCommissionReport> =>
    api.get<FranchiseCommissionReport>("/franchise-admin/commissions", { params }).then((r) => r.data),
};

export const menuApi = {
  getCustomerMenu: (storeId: string): Promise<MenuItem[]> =>
    api.get<MenuItem[]>(`/menu/store/${storeId}`).then((r) => r.data),
  getPublicCategories: (storeId: string): Promise<MenuCategory[]> =>
    api.get<MenuCategory[]>(`/menu/store/${storeId}/categories/public`).then((r) => r.data),
  getAdminMenu: (storeId: string, page?: number, limit?: number, status?: boolean): Promise<PaginatedResponse<MenuItem>> =>
    api.get<PaginatedResponse<MenuItem>>(`/menu/store/${storeId}/admin`, { params: { page, limit, status } }).then((r) => r.data),
  updateItem: (itemId: string, data: UpdateMenuItemPayload): Promise<MenuItem> =>
    api.patch<MenuItem>(`/menu/${itemId}`, data).then((r) => r.data),
  getCategories: (storeId: string, page?: number, limit?: number, status?: boolean): Promise<PaginatedResponse<MenuCategory>> =>
    api.get<PaginatedResponse<MenuCategory>>(`/menu/store/${storeId}/categories`, { params: { page, limit, status } }).then((r) => r.data),
  getCategoriesByName: (storeName: string): Promise<MenuCategory[]> =>
    api.get<MenuCategory[]>(`/menu/category/${storeName}`).then((r) => r.data),
  createCategory: (storeId: string, data: { category_name: string }): Promise<MenuCategory> =>
    api.post<MenuCategory>(`/menu/store/${storeId}/categories`, data).then((r) => r.data),
  updateCategory: (categoryId: string, data: Partial<MenuCategory>): Promise<MenuCategory> =>
    api.patch<MenuCategory>(`/menu/category/${categoryId}`, data).then((r) => r.data),
  deleteCategory: (categoryId: string): Promise<void> =>
    api.delete(`/menu/category/${categoryId}`).then(() => undefined),
  createItem: (storeId: string, data: CreateMenuItemPayload): Promise<MenuItem> =>
    api.post<MenuItem>(`/menu/store/${storeId}`, data).then((r) => r.data),
  deleteItem: (itemId: string): Promise<void> =>
    api.delete(`/menu/${itemId}`).then(() => undefined),
};

export const quoteApi = {
  createOrUpdate: (data: Quote): Promise<{ quote_id: string; user_id: string }> =>
    api.post<{ quote_id: string; user_id: string }>("/quotes", data).then((r) => r.data),
  clear: (quoteId: string): Promise<void> =>
    api.delete("/quotes/clear", { data: { quote_id: quoteId } }).then(() => undefined),
  removeItem: (quoteId: string, itemId: string): Promise<void> =>
    api
      .delete("/quotes/remove-item", { data: { quote_id: quoteId, item_id: itemId } })
      .then(() => undefined),
};

export const orderApi = {
  create: (data: CreateOrderPayload): Promise<{ order_id: string }> =>
    api.post<{ order_id: string }>("/orders/create", data).then((r) => r.data),
  getCustomerOrders: (storeName: string): Promise<Order[]> =>
    api.get<Order[]>(`/orders/${storeName}`).then((r) => r.data),
  getCustomerOrderDetail: (storeName: string, orderId: string): Promise<Order> =>
    api.get<Order>(`/orders/${storeName}/${orderId}`).then((r) => r.data),
  getAdminOrders: (storeId: string, page?: number, limit?: number, orderType?: "pos" | "app"): Promise<PaginatedResponse<Order>> =>
    api.get<PaginatedResponse<Order>>(`/orders/store/${storeId}`, { params: { page, limit, ...(orderType ? { order_type: orderType } : {}) } }).then((r) => r.data),
  getAdminOrderDetail: (storeId: string, orderId: string): Promise<Order> =>
    api.get<Order>(`/orders/store/${storeId}/${orderId}`).then((r) => r.data),
  getToday: (storeId: string): Promise<Order[]> =>
    api.get<Order[]>(`/orders/store/${storeId}/today`).then((r) => r.data),
  getByDate: (storeId: string, date: string): Promise<Order[]> =>
    api.get<Order[]>(`/orders/store/${storeId}/date/${date}`).then((r) => r.data),
  getByDateRange: (storeId: string, startDate: string, endDate: string): Promise<Order[]> =>
    api.get<Order[]>(`/orders/store/${storeId}/date-range/${startDate}/${endDate}`).then((r) => r.data),
  updateOrder: (storeId: string, orderId: string, data: { status?: string; payment_status?: string }): Promise<Order> =>
    api.patch<Order>(`/orders/store/${storeId}/${orderId}`, data).then((r) => r.data),
  updateStatus: (orderId: string, data: { status?: OrderStatus; payment_status?: PaymentStatus; prep_minutes?: number }): Promise<Order> =>
    api.patch<Order>(`/orders/${orderId}/status`, data).then((r) => r.data),
  markPrinted: (orderId: string): Promise<{ message: string; order_id: string }> =>
    api.patch<{ message: string; order_id: string }>(`/orders/${orderId}/printed`, {}).then((r) => r.data),
  addItems: (orderId: string, items: OrderItem[]): Promise<{ order_id: string; added_batch: number; order_total: number; status: string }> =>
    api.post(`/orders/${orderId}/add-items`, { items }).then((r) => r.data),
  removeBatch: (orderId: string, batch: number): Promise<{ order_id: string; order_total: number; status: string }> =>
    api.delete(`/orders/${orderId}/batch/${batch}`).then((r) => r.data),
  collectPayment: (orderId: string, data: { amount_collected: number; cash_amount?: number; upi_amount?: number; is_split_payment?: boolean; payment_method?: string; discount_amount?: number; free_delivery_by_store?: boolean; coupon_code?: string; delivery_coupon_code?: string }): Promise<{ order_id: string; order_total: number; amount_collected: number; balance_returned: number; payment_status: string; cash_amount?: number | null; upi_amount?: number | null; is_split_payment: boolean }> =>
    api.post(`/orders/${orderId}/collect-payment`, data).then((r) => r.data),
  assignDelivery: (orderId: string, partnerId: string): Promise<Order> =>
    api.patch<Order>(`/orders/${orderId}/assign`, { partner_id: partnerId }).then((r) => r.data),
  handoverDelivery: (orderId: string): Promise<{ order_id: string; otp: string; status: string }> =>
    api.post(`/orders/${orderId}/handover`).then((r) => r.data),
  refundOrder: (orderId: string, data: { lines: { item_id: string; variant?: string | null; quantity: number }[]; reason: string }): Promise<Order> =>
    api.post<Order>(`/orders/${orderId}/refund`, data).then((r) => r.data),
  rejectOrder: (orderId: string): Promise<Order> =>
    api.post<Order>(`/orders/${orderId}/reject`).then((r) => r.data),
  validateCoupon: (code: string): Promise<{ code: string; kind: string; value: number; customer_name?: string | null; expires_at?: string | null }> =>
    api.post(`/pos/coupons/validate`, { code }).then((r) => r.data),
  remove: (orderId: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/orders/${orderId}`).then((r) => r.data),
};

export const deliveryApi = {
  partners: (): Promise<{ id: string; name: string; phone: string; vehicle?: string | null; is_available: boolean }[]> =>
    api.get(`/delivery/partners`).then((r) => r.data),
};

export const dashboardApi = {
  getToday: (storeId: string): Promise<DashboardStats> =>
    api.get<DashboardStats>(`/dashboard/store/${storeId}/today`).then((r) => r.data),
  getByDate: (storeId: string, date: string): Promise<DashboardStats> =>
    api.get<DashboardStats>(`/dashboard/store/${storeId}/date/${date}`).then((r) => r.data),
  getByDateRange: (storeId: string, startDate: string, endDate: string): Promise<DashboardStats> =>
    api.get<DashboardStats>(`/dashboard/store/${storeId}/date-range/${startDate}/${endDate}`).then((r) => r.data),
  getAnalytics: (storeId: string, startDate: string, endDate: string): Promise<DashboardAnalytics> =>
    api.get<DashboardAnalytics>(`/dashboard/store/${storeId}/analytics`, { params: { start_date: startDate, end_date: endDate } }).then((r) => r.data),
  getGstr1: (storeId: string, startDate: string, endDate: string) =>
    api.get(`/dashboard/store/${storeId}/gst/gstr1`, { params: { start_date: startDate, end_date: endDate } }).then((r) => r.data),
  getGstr3b: (storeId: string, startDate: string, endDate: string) =>
    api.get(`/dashboard/store/${storeId}/gst/gstr3b`, { params: { start_date: startDate, end_date: endDate } }).then((r) => r.data),
  getSuperAdminOverview: (): Promise<{
    orders_count: number;
    total_sales: number;
    total_stores: number;
    active_stores: number;
    total_customers: number;
    total_delivery_partners: number;
  }> =>
    api.get("/dashboard/super-admin/overview").then((r) => r.data),
};

export const planApi = {
  getPublic: (): Promise<SubscriptionPlan[]> =>
    api.get<SubscriptionPlan[]>("/plans").then((r) => r.data),
  getAll: (page?: number, limit?: number): Promise<PaginatedResponse<SubscriptionPlan>> =>
    api
      .get<PaginatedResponse<SubscriptionPlan>>("/admin/plans", { params: { page, limit } })
      .then((r) => r.data),
  getById: (planId: string): Promise<SubscriptionPlan> =>
    api.get<SubscriptionPlan>(`/admin/plans/${planId}`).then((r) => r.data),
  create: (data: CreateSubscriptionPlanPayload): Promise<{ id: string; message: string }> =>
    api.post<{ id: string; message: string }>("/admin/plans", data).then((r) => r.data),
  update: (
    planId: string,
    data: UpdateSubscriptionPlanPayload,
  ): Promise<{ message: string }> =>
    api.patch<{ message: string }>(`/admin/plans/${planId}`, data).then((r) => r.data),
  delete: (planId: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/admin/plans/${planId}`).then((r) => r.data),
  seed: (): Promise<{ message: string; count: number }> =>
    api.post<{ message: string; count: number }>("/admin/plans/seed").then((r) => r.data),
};

export const storePageApi = {
  getAdminList: (storeId: string, page?: number, limit?: number): Promise<PaginatedResponse<StorePage>> =>
    api
      .get<PaginatedResponse<StorePage>>(`/store-pages/store/${storeId}/admin`, { params: { page, limit } })
      .then((r) => r.data),
  getPublicList: (storeName: string): Promise<StorePageSummary[]> =>
    api.get<StorePageSummary[]>(`/store-pages/store/${storeName}/public`).then((r) => r.data),
  getPublicBySlug: (storeName: string, slug: string): Promise<StorePage> =>
    api.get<StorePage>(`/store-pages/store/${storeName}/page/${slug}`).then((r) => r.data),
  create: (storeId: string, data: CreateStorePagePayload): Promise<StorePage> =>
    api.post<StorePage>(`/store-pages/store/${storeId}`, data).then((r) => r.data),
  update: (pageId: string, data: UpdateStorePagePayload): Promise<StorePage> =>
    api.patch<StorePage>(`/store-pages/${pageId}`, data).then((r) => r.data),
  delete: (pageId: string): Promise<void> =>
    api.delete(`/store-pages/${pageId}`).then(() => undefined),
};

export const theatreScreenApi = {
  getAdminList: (storeId: string, page?: number, limit?: number): Promise<PaginatedResponse<TheatreScreen>> =>
    api
      .get<PaginatedResponse<TheatreScreen>>(`/theatre-screens/store/${storeId}/admin`, { params: { page, limit } })
      .then((r) => r.data),
  getPublicList: (storeId: string): Promise<TheatreScreenSummary[]> =>
    api.get<TheatreScreenSummary[]>(`/theatre-screens/store/${storeId}/public`).then((r) => r.data),
  create: (storeId: string, data: CreateTheatreScreenPayload): Promise<TheatreScreen> =>
    api.post<TheatreScreen>(`/theatre-screens/store/${storeId}`, data).then((r) => r.data),
  update: (screenId: string, data: UpdateTheatreScreenPayload): Promise<TheatreScreen> =>
    api.patch<TheatreScreen>(`/theatre-screens/${screenId}`, data).then((r) => r.data),
  delete: (screenId: string): Promise<void> =>
    api.delete(`/theatre-screens/${screenId}`).then(() => undefined),
};

export const staffApi = {
  getList: (): Promise<StaffUser[]> =>
    api.get<StaffUser[]>("/store-admin/staff").then((r) => r.data),
  create: (data: CreateStaffPayload): Promise<StaffUser> =>
    api.post<StaffUser>("/store-admin/staff", data).then((r) => r.data),
  update: (staffId: string, data: UpdateStaffPayload): Promise<StaffUser> =>
    api.patch<StaffUser>(`/store-admin/staff/${staffId}`, data).then((r) => r.data),
  delete: (staffId: string): Promise<void> =>
    api.delete(`/store-admin/staff/${staffId}`).then(() => undefined),
};

export const bannerApi = {
  adminList: (params?: { scope?: string; store_id?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Banner>> =>
    api.get<PaginatedResponse<Banner>>("/banners/admin", { params }).then((r) => r.data),
  create: (data: CreateBannerPayload): Promise<{ id: string; message: string }> =>
    api.post<{ id: string; message: string }>("/banners", data).then((r) => r.data),
  update: (bannerId: string, data: Partial<CreateBannerPayload> & { active?: boolean }): Promise<{ message: string }> =>
    api.patch<{ message: string }>(`/banners/${bannerId}`, data).then((r) => r.data),
  remove: (bannerId: string): Promise<void> =>
    api.delete(`/banners/${bannerId}`).then(() => undefined),
};

export const adApi = {
  adminList: (): Promise<Ad[]> =>
    api.get<Ad[]>("/ads/admin").then((r) => r.data),
  active: (slot?: string): Promise<Ad[]> =>
    api.get<Ad[]>("/ads/active", { params: slot ? { slot } : undefined }).then((r) => r.data),
  websitePopup: (): Promise<Ad[]> =>
    api.get<Ad[]>("/ads/website-popup").then((r) => r.data),
  create: (data: CreateAdPayload): Promise<{ id: string; message: string }> =>
    api.post<{ id: string; message: string }>("/ads", data).then((r) => r.data),
  update: (adId: string, data: Partial<CreateAdPayload> & { active?: boolean }): Promise<{ message: string }> =>
    api.patch<{ message: string }>(`/ads/${adId}`, data).then((r) => r.data),
  remove: (adId: string): Promise<void> =>
    api.delete(`/ads/${adId}`).then(() => undefined),
  uploadUrl: (filename: string, contentType: string): Promise<{ upload_url: string; public_url: string; key: string; max_bytes: number }> =>
    api.post("/ads/upload-url", { filename, content_type: contentType }).then((r) => r.data),
};
export interface GlobalCategory {
  id: string;
  name: string;
  image: string | null;
  active: boolean;
}
export const foodcourtApi = {
  lookupCode: (code: string): Promise<{ id: string; name: string }> =>
    api.get<{ id: string; name: string }>(`/food-courts/code/${code}`).then((r) => r.data),
  counters: (hallId: string): Promise<FoodCourtCounter[]> =>
    api.get<FoodCourtCounter[]>(`/food-courts/${hallId}/counters`).then((r) => r.data),
  requests: (hallId: string): Promise<FoodCourtCounter[]> =>
    api.get<FoodCourtCounter[]>(`/food-courts/${hallId}/requests`).then((r) => r.data),
  createCounter: (hallId: string, data: { name: string; email: string; phone: string; admin_username: string; admin_password: string; revenue_percent: number; logo?: string }): Promise<{ id: string; message: string }> =>
    api.post(`/food-courts/${hallId}/counters`, data).then((r) => r.data),
  approve: (hallId: string, storeId: string, revenuePercent: number): Promise<{ message: string }> =>
    api.post(`/food-courts/${hallId}/approve/${storeId}`, { revenue_percent: revenuePercent }).then((r) => r.data),
  createBill: (hallId: string, data: { lines: FoodCourtBillLine[]; payment_method: string; cash_amount?: number; upi_amount?: number }): Promise<{ token: string; total: number; id: string }> =>
    api.post(`/food-courts/${hallId}/bills`, data).then((r) => r.data),
  todayBills: (hallId: string): Promise<FoodCourtBill[]> =>
    api.get<FoodCourtBill[]>(`/food-courts/${hallId}/bills/today`).then((r) => r.data),
  markPaid: (billId: string): Promise<{ message: string }> =>
    api.post(`/food-courts/bills/${billId}/mark-paid`, {}).then((r) => r.data),
  getBill: (billId: string): Promise<FoodCourtBill & { hall_name?: string }> =>
    api.get(`/food-courts/bills/${billId}`).then((r) => r.data),
  inbox: (): Promise<FoodCourtBill[]> =>
    api.get<FoodCourtBill[]>(`/food-courts/counter/inbox`).then((r) => r.data),
  publicHalls: (): Promise<{ id: string; name: string; counters: { id: string; name: string; logo: string | null }[] }[]> =>
    api.get(`/food-courts/public`).then((r) => r.data),
  guestBill: (hallId: string, data: { lines: FoodCourtBillLine[]; payment_method: string }): Promise<{ token: string; total: number; id: string; redirect_url?: string; ref?: string }> =>
    api.post(`/food-courts/${hallId}/guest-bills`, data).then((r) => r.data),
  guestCheckout: (hallId: string, data: { lines: FoodCourtBillLine[]; payment_method: string; cart_key?: string }): Promise<{ redirect_url: string; ref: string }> =>
    api.post(`/food-courts/${hallId}/guest-checkout`, data).then((r) => r.data),
  collect: (billId: string): Promise<{ message: string }> =>
    api.post(`/food-courts/bills/${billId}/collect`, {}).then((r) => r.data),
  payouts: (hallId: string, days?: number): Promise<FoodCourtPayouts> =>
    api.get<FoodCourtPayouts>(`/food-courts/${hallId}/payouts`, { params: { days: days ?? 7 } }).then((r) => r.data),
  myCourt: (): Promise<{ hall: FoodCourtCounter | null; approval: string; revenue_percent: number }> =>
    api.get(`/food-courts/mine`).then((r) => r.data),
  counterAppOrders: (): Promise<FoodCourtAppOrder[]> =>
    api.get<FoodCourtAppOrder[]>(`/food-courts/counter/app-orders`).then((r) => r.data),
  counterAppOrderAccept: (orderId: string, minutes: number): Promise<{ message: string }> =>
    api.post(`/food-courts/counter/app-orders/${encodeURIComponent(orderId)}/accept`, { minutes }).then((r) => r.data),
  counterAppOrderReject: (orderId: string): Promise<{ message: string; full_refund: boolean }> =>
    api.post(`/food-courts/counter/app-orders/${encodeURIComponent(orderId)}/reject`, {}).then((r) => r.data),
  counterAppOrderReady: (orderId: string): Promise<{ message: string }> =>
    api.post(`/food-courts/counter/app-orders/${encodeURIComponent(orderId)}/ready`, {}).then((r) => r.data),
  hallAppOrders: (hallId: string): Promise<FoodCourtAppOrder[]> =>
    api.get<FoodCourtAppOrder[]>(`/food-courts/${hallId}/app-orders`).then((r) => r.data),
};

export interface ShopGuestItem {
  item_id: string;
  quantity: number;
  variant?: string | null;
  addons?: string[];
}

export interface ShopTableOrder {
  order_id: string;
  total: number;
  status: string;
  prep_minutes?: number | null;
  items: { item_name: string; quantity: number; row_total: number; status?: string; batch?: number; variant?: string | null; addons?: { name: string }[] }[];
}

// Public scanner ordering. No login. Cafe = pay first (UPI only).
// Restaurant dine-in = running table tab, pay at end.
export const shopGuestApi = {
  guestCheckout: (storeId: string, data: { items?: ShopGuestItem[]; order_ids?: string[]; table_number?: string; customer_phone?: string; cart_key?: string }): Promise<{ redirect_url: string; ref: string }> =>
    api.post(`/shops/${storeId}/guest-checkout`, data).then((r) => r.data),
  tableAdd: (storeId: string, data: { table_number: string; items: ShopGuestItem[]; customer_phone?: string }): Promise<{ order_id: string; order_total: number }> =>
    api.post(`/shops/${storeId}/table-add`, data).then((r) => r.data),
  tableOpen: (storeId: string, table: string): Promise<{ orders: ShopTableOrder[]; total: number }> =>
    api.get(`/shops/${storeId}/table-open`, { params: { table } }).then((r) => r.data),
  tableClose: (storeId: string, data: { table_number: string; method: string }): Promise<{ orders: string[]; total: number; message: string }> =>
    api.post(`/shops/${storeId}/table-close`, data).then((r) => r.data),
  guestOrder: (ref: string): Promise<{ order_id?: string; order_ids?: string[]; total: number; store: string }> =>
    api.get(`/tsp/guest-order/${encodeURIComponent(ref)}`).then((r) => r.data),
};
export interface FoodCourtCounter {
  id: string;
  name: string;
  store_id: string;
  logo: string | null;
  type: string;
  revenue_percent: number;
  approval: string;
}
export interface FoodCourtBillLine {
  store: string;
  store_name: string;
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
  serve_mode: string;
  collected: boolean;
}
export interface FoodCourtBill {
  id: string;
  token: string;
  total: number;
  payment_method: string;
  cash_amount?: number | null;
  upi_amount?: number | null;
  payment_status?: string;
  source?: string;
  created_at: string | null;
  done: boolean;
  lines: FoodCourtBillLine[];
  split: { store: string; store_name: string; subtotal: number; percent: number; hall_cut: number; counter_gets: number }[];
}
export interface FoodCourtAppOrderItem {
  item_id: string;
  item_name: string;
  item_price: number;
  quantity: number;
  row_total: number;
  variant?: string | null;
  addons?: { name: string; price: number }[];
  status: string;
  counter?: string | null;
  counter_name?: string | null;
  counter_status?: "pending" | "accepted" | "ready" | "rejected";
  prep_minutes?: number | null;
}
export interface FoodCourtAppOrder {
  id: string;
  order_id: string;
  status: string;
  payment_status: string;
  delivery_status?: string;
  delivery_accepted?: boolean;
  delivery_partner_id?: string | null;
  created_at: string | null;
  customer_phone?: string | null;
  address?: string | null;
  my_total?: number;
  order_total: number;
  delivery_fee?: number;
  prep_minutes?: number | null;
  accepted?: boolean;
  ready?: boolean;
  all_accepted?: boolean;
  all_ready?: boolean;
  counters?: { id: string | null; name: string; total: number; accepted?: boolean; ready: boolean }[];
  items: FoodCourtAppOrderItem[];
}
export interface FoodCourtPayouts {
  bills: number;
  app_orders?: number;
  total: number;
  hall_cut: number;
  counters_pay: number;
  rows: { store: string; store_name: string; store_logo?: string | null; subtotal: number; percent: number; hall_cut: number; counter_gets: number }[];
}
export const globalCategoryApi = {
  adminList: (): Promise<GlobalCategory[]> =>
    api.get<GlobalCategory[]>("/global-categories/admin").then((r) => r.data),
  create: (data: { name: string; image?: string | null }): Promise<{ id: string; message: string }> =>
    api.post<{ id: string; message: string }>("/global-categories", data).then((r) => r.data),
  update: (id: string, data: { name?: string; image?: string | null; active?: boolean }): Promise<{ message: string }> =>
    api.patch<{ message: string }>(`/global-categories/${id}`, data).then((r) => r.data),
  remove: (id: string): Promise<void> =>
    api.delete(`/global-categories/${id}`).then(() => undefined),
};
export const tspApi = {
  pay: (data: { kind: string; ref_id: string; store_id: string }): Promise<{ redirect_url: string; ref: string }> =>
    api.post(`/tsp/pay`, data).then((r) => r.data),
  status: (ref: string): Promise<{ ref: string; state: string }> =>
    api.get(`/tsp/status/${encodeURIComponent(ref)}`).then((r) => r.data),
  config: (storeId: string): Promise<{ auto_qr: boolean; mid_set: boolean }> =>
    api.get(`/tsp/config/${storeId}`).then((r) => r.data),
};
export const walletApi = {
  stats: (): Promise<{ issued: number; scratched: number; redeemed: number; expired: number; coupons?: { issued: number; meal_issued: number; delivery_issued: number; used: number } }> =>
    api.get("/admin/wallet-stats").then((r) => r.data),
  couponSummary: (storeId: string): Promise<{ month_delivery_issued: number; month_delivery_quota: number; month_meal_issued: number; month_meal_quota: number; meal_value_burn: number }> =>
    api.get(`/store/${storeId}/coupon-summary`).then((r) => r.data),
};

export const uploadApi = {
  presign: (filename: string, contentType: string): Promise<{ upload_url: string; public_url: string; key: string; max_bytes: number }> =>
    api.post("/uploads/presign", { filename, content_type: contentType }).then((r) => r.data),
  presignPublic: (filename: string, contentType: string): Promise<{ upload_url: string; public_url: string; key: string; max_bytes: number }> =>
    api.post("/uploads/presign-public", { filename, content_type: contentType }).then((r) => r.data),
};

export const paymentApi = {
  initiate: (orderId: string): Promise<PaymentInitiateResponse> =>
    api.post<PaymentInitiateResponse>("/payments/initiate", { order_id: orderId }).then((r) => r.data),
  qrInitiate: (orderId: string): Promise<QRInitiateResponse> =>
    api.post<QRInitiateResponse>("/payments/qr-initiate", { order_id: orderId }).then((r) => r.data),
  getStatus: (orderId: string): Promise<PaymentStatusResponse> =>
    api.get<PaymentStatusResponse>(`/payments/status/${orderId}`).then((r) => r.data),
};

export const deliveryPartnerApi = {
  getAll: (page: number = 1, limit: number = 10): Promise<PaginatedResponse<DeliveryPartner>> =>
    api.get<PaginatedResponse<DeliveryPartner>>("/admin/delivery-partners", { params: { page, limit } }).then((r) => r.data),
  getById: (partnerId: string): Promise<DeliveryPartner> =>
    api.get<DeliveryPartner>(`/admin/delivery-partners/${partnerId}`).then((r) => r.data),
  getOrders: (partnerId: string): Promise<Order[]> =>
    api.get<Order[]>(`/admin/delivery-partners/${partnerId}/orders`).then((r) => r.data),
  update: (partnerId: string, data: UpdateDeliveryPartnerPayload): Promise<DeliveryPartner> =>
    api.patch<DeliveryPartner>(`/admin/delivery-partners/${partnerId}`, data).then((r) => r.data),
};

export const adminCustomerApi = {
  getAll: (page: number = 1, limit: number = 10, q?: string): Promise<PaginatedResponse<AdminCustomer>> =>
    api.get<PaginatedResponse<AdminCustomer>>("/admin/customers", { params: { page, limit, q } }).then((r) => r.data),
  getById: (customerId: string): Promise<AdminCustomerDetail> =>
    api.get<AdminCustomerDetail>(`/admin/customers/${customerId}`).then((r) => r.data),
};

export interface AdminOrderGroupStop {
  store: string;
  store_name: string;
  order_ids: string[];
  sequence: number;
  status: string;
}

export interface AdminOrderGroup {
  group: {
    group_id: string;
    store_names: string[];
    status: string;
    payment_status: string;
    order_total: number;
    subtotal: number;
    delivery_fee: number;
    wallet_amount: number;
    refunded_amount?: number;
    refund_reason?: string | null;
    created_at?: string | null;
  };
  orders: Order[];
  trip: {
    trip_id: string;
    status: string;
    stops: AdminOrderGroupStop[];
    route_distance_km?: number | null;
    route_duration_min?: number | null;
    route_provider?: string;
    rider_payout?: number | null;
    sopzy_commission?: number | null;
    rider?: { name: string; phone: string } | null;
  } | null;
}

export const adminOrderApi = {
  getById: (orderId: string): Promise<Order> =>
    api.get<Order>(`/admin/orders/${orderId}`).then((r) => r.data),
  getGroup: (groupId: string): Promise<AdminOrderGroup> =>
    api.get<AdminOrderGroup>(`/admin/order-groups/${groupId}`).then((r) => r.data),
};

export interface DeliveryPaySettings {
  base_pay: number;
  per_km_rate: number;
  free_km: number;
  commission_percent: number;
  cust_base: number;
  cust_per_km: number;
  cust_free_km: number;
  delivery_gst_percent: number;
  multi_store_enabled: boolean;
  max_stores_per_order: number;
  multi_store_radius_km: number;
  multi_store_max_gap_km: number;
  route_optimize_by: "eta" | "distance";
  store_commission_percent: number;
  commission_gst_percent: number;
  pg_fee_percent: number;
  gateway_gst_percent: number;
  transfer_fee: number;
  transfer_fee_gst_percent: number;
  rider_tds_percent: number;
}

export const deliveryPayApi = {
  get: (): Promise<DeliveryPaySettings> =>
    api.get<DeliveryPaySettings>("/admin/settings/delivery-pay").then((r) => r.data),
  update: (data: DeliveryPaySettings): Promise<DeliveryPaySettings> =>
    api.patch<DeliveryPaySettings>("/admin/settings/delivery-pay", data).then((r) => r.data),
};

export interface ReferralSettings {
  bonus_amount: number;
  required_deliveries: number;
}

export interface ReferralRecord {
  id: string;
  referrer_name: string;
  referrer_user_id: string;
  referred_name: string;
  referred_user_id: string;
  code: string;
  amount: number;
  required_deliveries: number;
  completed_deliveries: number;
  status: "pending" | "qualified" | "paid" | "cancelled";
  transfer_ref: string | null;
  notes: string | null;
  created_at: string | null;
  qualified_at: string | null;
  paid_at: string | null;
}

export interface ReferralsResponse {
  settings: ReferralSettings;
  summary: {
    invited: number;
    qualified: number;
    paid_count: number;
    pending_amount: number;
    paid_amount: number;
  };
  items: ReferralRecord[];
}

export const referralsApi = {
  get: (): Promise<ReferralsResponse> =>
    api.get<ReferralsResponse>("/admin/referrals").then((r) => r.data),
  saveSettings: (data: ReferralSettings): Promise<ReferralSettings> =>
    api.patch<ReferralSettings>("/admin/referrals/settings", data).then((r) => r.data),
  markPaid: (
    id: string,
    data: { transfer_ref?: string; notes?: string },
  ): Promise<ReferralRecord> =>
    api.patch<ReferralRecord>(`/admin/referrals/${id}/paid`, data).then((r) => r.data),
};

export interface SettlementRecord {
  id: string;
  key: string;
  kind: "store" | "rider";
  order_id: string | null;
  group_id: string | null;
  trip_id: string | null;
  store: string | null;
  store_name: string | null;
  partner: string | null;
  partner_name: string | null;
  customer: string | null;
  payment_method: string;
  payment_ref: string | null;
  order_total: number;
  items_value: number;
  gst_amount: number;
  delivery_fee: number;
  gross: number;
  commission: number;
  commission_gst: number;
  pg_base: number;
  pg_rate: number;
  pg_fee: number;
  pg_gst: number;
  pg_source: "configured" | "provider" | "none";
  transfer_fee: number;
  transfer_gst: number;
  tds: number;
  refund_amount: number;
  net_amount: number;
  status: "pending" | "paid" | "cancelled";
  paid_at: string | null;
  transfer_ref: string | null;
  notes: string | null;
  rates: Record<string, number>;
  created_at: string | null;
  updated_at: string | null;
}

export interface SettlementSummary {
  records: number;
  store_payable: number;
  rider_payable: number;
  sopzy_commission: number;
  transfer_fees: number;
  tds: number;
  pending: number;
  paid: number;
}

export interface SettlementsResponse {
  items: SettlementRecord[];
  summary: SettlementSummary;
}

export interface SettlementFilters {
  kind?: "store" | "rider";
  status?: "pending" | "paid" | "cancelled";
  from_date?: string;
  to_date?: string;
  limit?: number;
  skip?: number;
}

export const settlementsApi = {
  admin: (params: SettlementFilters = {}): Promise<SettlementsResponse> =>
    api.get<SettlementsResponse>("/admin/settlements", { params }).then((r) => r.data),
  store: (params: SettlementFilters = {}): Promise<SettlementsResponse> =>
    api.get<SettlementsResponse>("/store/settlements", { params }).then((r) => r.data),
  markPaid: (id: string, data: { transfer_ref?: string; notes?: string }): Promise<SettlementRecord> =>
    api.patch<SettlementRecord>(`/admin/settlements/${id}/paid`, data).then((r) => r.data),
};

export interface CafeOrderItem {
  order_id: string;
  store: string;
  order_total: number;
  status: string;
  payment_status: string;
  order_type: string;
  taken_by: string | null;
  taken_by_name: string | null;
  items_count: number;
  created_at: string | null;
  held_at: string | null;
  amount_collected: number | null;
  balance_returned: number | null;
  collected_at: string | null;
  cash_amount: number | null;
  upi_amount: number | null;
  is_split_payment: boolean;
  payment_method?: string | null;
  customer_phone?: string | null;
}

export interface CafeBillResponse {
  order_id: string;
  order_total: number;
  amount_collected: number | null;
  balance_returned: number | null;
  payment_status: string;
  status: string;
}

export interface CafeUpiQrResponse {
  order_id: string;
  order_total: number;
  qr_string: string;
  transaction_id: string;
  expires_in: number;
  amount: number;
}

export interface CafeCollectResponse {
  order_id: string;
  order_total: number;
  amount_collected: number;
  balance_returned: number;
  payment_status: string;
  collected_at: string;
  cash_amount: number | null;
  upi_amount: number | null;
  is_split_payment: boolean;
}

export const cafeApi = {
  listOrders: (): Promise<CafeOrderItem[]> =>
    api.get<CafeOrderItem[]>("/cafe/orders").then((r) => r.data),
  addItems: (orderId: string, items: { item_id: string; item_name: string; item_price: number; quantity: number; row_total: number }[]): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/add-items`, { items }).then((r) => r.data),
  updateHeldOrder: (orderId: string, items: { item_id: string; item_name: string; item_price: number; quantity: number; row_total: number }[], customerPhone?: string, paymentMethod?: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/update-items`, { items, customer_phone: customerPhone, payment_method: paymentMethod }).then((r) => r.data),
  getBill: (orderId: string): Promise<CafeBillResponse> =>
    api.get<CafeBillResponse>(`/cafe/orders/${orderId}/bill`).then((r) => r.data),
  getBillUpiQr: (orderId: string): Promise<CafeUpiQrResponse> =>
    api.post<CafeUpiQrResponse>(`/cafe/orders/${orderId}/get-bill`, { payment_method: "upi_qr" }).then((r) => r.data),
  collectPayment: (orderId: string, amountCollected: number, options?: { cash_amount?: number; upi_amount?: number; is_split_payment?: boolean; discount_amount?: number; free_delivery_by_store?: boolean; coupon_code?: string; delivery_coupon_code?: string }): Promise<CafeCollectResponse> =>
    api.post<CafeCollectResponse>(`/cafe/orders/${orderId}/collect-payment`, {
      amount_collected: amountCollected,
      cash_amount: options?.cash_amount,
      upi_amount: options?.upi_amount,
      is_split_payment: options?.is_split_payment ?? false,
      discount_amount: options?.discount_amount ?? 0,
      free_delivery_by_store: options?.free_delivery_by_store ?? false,
      coupon_code: options?.coupon_code,
      delivery_coupon_code: options?.delivery_coupon_code,
    }).then((r) => r.data),
  hold: (orderId: string, paymentMethod?: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/hold`, paymentMethod ? { payment_method: paymentMethod } : {}).then((r) => r.data),
  resume: (orderId: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/resume`).then((r) => r.data),
  cancel: (orderId: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/cancel`).then((r) => r.data),
};
