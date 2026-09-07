import axios, { type InternalAxiosRequestConfig } from "axios";
import { appUrl } from "@/lib/domain";
import type {
  Store,
  CreateStorePayload,
  CreateStoreResponse,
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
  getAll: (page?: number, limit?: number): Promise<PaginatedResponse<Store>> =>
    api.get<PaginatedResponse<Store>>("/stores", { params: { page, limit } }).then((r) => r.data),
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
  delete: (storeId: string): Promise<{ message: string }> =>
    api.delete(`/super-admin/store/${storeId}`).then((r) => r.data),
  create: (data: CreateStorePayload): Promise<CreateStoreResponse> =>
    api.post<CreateStoreResponse>("/store", data).then((r) => r.data),
  register: (data: CreateStorePayload): Promise<CreateStoreResponse> =>
    api.post<CreateStoreResponse>("/store/register", data).then((r) => r.data),
  importMenuFile: (storeId: string, file: File): Promise<void> => {
    const fd = new FormData();
    fd.append("file", file);
    return api
      .post(`/store/${storeId}/import-menu-file`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then(() => undefined);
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
  getAdminOrders: (storeId: string, page?: number, limit?: number): Promise<PaginatedResponse<Order>> =>
    api.get<PaginatedResponse<Order>>(`/orders/store/${storeId}`, { params: { page, limit } }).then((r) => r.data),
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
  updateStatus: (orderId: string, data: { status?: OrderStatus; payment_status?: PaymentStatus }): Promise<Order> =>
    api.patch<Order>(`/orders/${orderId}/status`, data).then((r) => r.data),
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
  update: (partnerId: string, data: UpdateDeliveryPartnerPayload): Promise<DeliveryPartner> =>
    api.patch<DeliveryPartner>(`/admin/delivery-partners/${partnerId}`, data).then((r) => r.data),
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
  collectPayment: (orderId: string, amountCollected: number, options?: { cash_amount?: number; upi_amount?: number; is_split_payment?: boolean }): Promise<CafeCollectResponse> =>
    api.post<CafeCollectResponse>(`/cafe/orders/${orderId}/collect-payment`, {
      amount_collected: amountCollected,
      cash_amount: options?.cash_amount,
      upi_amount: options?.upi_amount,
      is_split_payment: options?.is_split_payment ?? false,
    }).then((r) => r.data),
  hold: (orderId: string, paymentMethod?: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/hold`, paymentMethod ? { payment_method: paymentMethod } : {}).then((r) => r.data),
  resume: (orderId: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/resume`).then((r) => r.data),
  cancel: (orderId: string): Promise<Order> =>
    api.post<Order>(`/cafe/orders/${orderId}/cancel`).then((r) => r.data),
};
