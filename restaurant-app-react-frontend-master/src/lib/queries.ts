import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { storeApi, menuApi, orderApi, authApi, planApi, storePageApi, theatreScreenApi, staffApi, deliveryPartnerApi } from "@/lib/api";
import type {
  CreateStorePayload,
  CreateMenuItemPayload,
  UpdateMenuItemPayload,
  CreateOrderPayload,
  CreateSubscriptionPlanPayload,
  UpdateSubscriptionPlanPayload,
  MenuCategory,
  Store,
  CreateStorePagePayload,
  UpdateStorePagePayload,
  CreateTheatreScreenPayload,
  UpdateTheatreScreenPayload,
  CreateStaffPayload,
  UpdateStaffPayload,
  OrderStatus,
  PaymentStatus,
  DeliveryPartner,
  UpdateDeliveryPartnerPayload,
} from "@/types";

export const DEFAULT_PAGE_SIZE = 10;

export const queryKeys = {
  stores: (page?: number, limit?: number, search?: string) => ["stores", { page, limit, search }] as const,
  store: (id: string) => ["stores", id] as const,
  storeByName: (name: string) => ["stores", "name", name] as const,
  adminMenu: (storeId: string, page?: number, limit?: number) => ["menu", "admin", storeId, { page, limit }] as const,
  customerMenu: (storeId: string) => ["menu", "customer", storeId] as const,
  categories: (storeId: string, page?: number, limit?: number) => ["categories", storeId, { page, limit }] as const,
  adminOrders: (storeId: string, page?: number, limit?: number, orderType?: "pos" | "app") => ["orders", "admin", storeId, { page, limit, orderType }] as const,
  todayOrders: (storeId: string) => ["orders", "today", storeId] as const,
  ordersByDateRange: (storeId: string, start: string, end: string) =>
    ["orders", "dateRange", storeId, start, end] as const,
  orderDetail: (storeId: string, orderId: string) => ["orders", "detail", storeId, orderId] as const,
  customerOrders: (storeName: string) => ["orders", "customer", storeName] as const,
  userProfile: ["user", "profile"] as const,
  publicPlans: ["plans", "public"] as const,
  plans: (page?: number, limit?: number) => ["plans", "admin", { page, limit }] as const,
  plan: (id: string) => ["plans", id] as const,
  storePagesAdmin: (storeId: string, page?: number, limit?: number) =>
    ["storePages", "admin", storeId, { page, limit }] as const,
  storePagesPublic: (storeName: string) => ["storePages", "public", storeName] as const,
  storePageBySlug: (storeName: string, slug: string) =>
    ["storePages", "slug", storeName, slug] as const,
  theatreScreensAdmin: (storeId: string, page?: number, limit?: number) =>
    ["theatreScreens", "admin", storeId, { page, limit }] as const,
  theatreScreensPublic: (storeId: string) => ["theatreScreens", "public", storeId] as const,
  deliveryPartners: (page?: number, limit?: number) => ["delivery-partners", { page, limit }] as const,
  staff: ["staff"] as const,
};

// Auth
export function useUserProfile() {
  return useQuery({
    queryKey: queryKeys.userProfile,
    queryFn: authApi.getProfile,
    enabled: !!localStorage.getItem("access_token"),
  });
}

// Stores
export function useStores(page: number = 1, limit: number = DEFAULT_PAGE_SIZE, search: string = "") {
  return useQuery({
    queryKey: queryKeys.stores(page, limit, search),
    queryFn: () => storeApi.getAll(page, limit, search || undefined),
    placeholderData: keepPreviousData,
  });
}

export function useStore(id: string) {
  return useQuery({
    queryKey: queryKeys.store(id),
    queryFn: () => storeApi.getById(id),
    enabled: !!id,
  });
}

export function useStoreByName(name: string) {
  return useQuery({
    queryKey: queryKeys.storeByName(name),
    queryFn: () => storeApi.getByName(name),
    enabled: !!name,
  });
}

export function useCreateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateStorePayload) => storeApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
    },
  });
}

export function useUpdateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: Partial<Store> }) =>
      storeApi.update(storeId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
    },
  });
}

// Menu
export function useAdminMenu(storeId: string, page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.adminMenu(storeId, page, limit),
    queryFn: () => menuApi.getAdminMenu(storeId, page, limit),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
  });
}

export function useCustomerMenu(storeId: string) {
  return useQuery({
    queryKey: queryKeys.customerMenu(storeId),
    queryFn: () => menuApi.getCustomerMenu(storeId),
    enabled: !!storeId,
  });
}

export function useCreateMenuItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: CreateMenuItemPayload }) =>
      menuApi.createItem(storeId, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["menu", "admin", variables.storeId] });
    },
  });
}

export function useUpdateMenuItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: UpdateMenuItemPayload }) =>
      menuApi.updateItem(itemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu"] });
    },
  });
}

// Categories
export function useCategories(storeId: string, page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.categories(storeId, page, limit),
    queryFn: () => menuApi.getCategories(storeId, page, limit),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: { category_name: string } }) =>
      menuApi.createCategory(storeId, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["categories", variables.storeId] });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, data }: { categoryId: string; data: Partial<MenuCategory> }) =>
      menuApi.updateCategory(categoryId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (categoryId: string) => menuApi.deleteCategory(categoryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

// Orders
export function useAdminOrders(storeId: string, page: number = 1, limit: number = DEFAULT_PAGE_SIZE, orderType?: "pos" | "app") {
  return useQuery({
    queryKey: queryKeys.adminOrders(storeId, page, limit, orderType),
    queryFn: () => orderApi.getAdminOrders(storeId, page, limit, orderType),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
    staleTime: 0,
    // Live ops list: silent 5s pulse so new orders and status flips
    // appear without refresh (same rhythm as KOT + POS boards).
    refetchInterval: 5000,
  });
}

export function useTodayOrders(storeId: string) {
  return useQuery({
    queryKey: queryKeys.todayOrders(storeId),
    queryFn: () => orderApi.getToday(storeId),
    enabled: !!storeId,
  });
}

export function useOrdersByDateRange(storeId: string, startDate: string, endDate: string) {
  return useQuery({
    queryKey: queryKeys.ordersByDateRange(storeId, startDate, endDate),
    queryFn: () => orderApi.getByDateRange(storeId, startDate, endDate),
    enabled: !!storeId && !!startDate && !!endDate,
  });
}

export function useOrderDetail(storeId: string, orderId: string) {
  return useQuery({
    queryKey: queryKeys.orderDetail(storeId, orderId),
    queryFn: () => orderApi.getAdminOrderDetail(storeId, orderId),
    enabled: !!storeId && !!orderId,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateOrderPayload) => orderApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      storeId,
      orderId,
      data,
    }: {
      storeId: string;
      orderId: string;
      data: { status?: string; payment_status?: string };
    }) => orderApi.updateOrder(storeId, orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      data,
    }: {
      orderId: string;
      data: { status?: OrderStatus; payment_status?: PaymentStatus; prep_minutes?: number };
    }) => orderApi.updateStatus(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useCustomerOrders(storeName: string) {
  return useQuery({
    queryKey: queryKeys.customerOrders(storeName),
    queryFn: () => orderApi.getCustomerOrders(storeName),
    enabled: !!storeName,
  });
}

// Plans
export function usePublicPlans() {
  return useQuery({
    queryKey: queryKeys.publicPlans,
    queryFn: () => planApi.getPublic(),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePlans(page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.plans(page, limit),
    queryFn: () => planApi.getAll(page, limit),
    placeholderData: keepPreviousData,
  });
}

export function usePlan(id: string) {
  return useQuery({
    queryKey: queryKeys.plan(id),
    queryFn: () => planApi.getById(id),
    enabled: !!id,
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSubscriptionPlanPayload) => planApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

export function useUpdatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, data }: { planId: string; data: UpdateSubscriptionPlanPayload }) =>
      planApi.update(planId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

export function useDeletePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (planId: string) => planApi.delete(planId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

export function useSeedPlans() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => planApi.seed(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });
}

// Store Pages
export function useStorePagesAdmin(storeId: string, page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.storePagesAdmin(storeId, page, limit),
    queryFn: () => storePageApi.getAdminList(storeId, page, limit),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
  });
}

export function useStorePagesPublic(storeName: string) {
  return useQuery({
    queryKey: queryKeys.storePagesPublic(storeName),
    queryFn: () => storePageApi.getPublicList(storeName),
    enabled: !!storeName,
    staleTime: 5 * 60 * 1000,
  });
}

export function useStorePageBySlug(storeName: string, slug: string) {
  return useQuery({
    queryKey: queryKeys.storePageBySlug(storeName, slug),
    queryFn: () => storePageApi.getPublicBySlug(storeName, slug),
    enabled: !!storeName && !!slug,
  });
}

export function useCreateStorePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: CreateStorePagePayload }) =>
      storePageApi.create(storeId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["storePages"] });
    },
  });
}

export function useUpdateStorePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pageId, data }: { pageId: string; data: UpdateStorePagePayload }) =>
      storePageApi.update(pageId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["storePages"] });
    },
  });
}

export function useDeleteStorePage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pageId: string) => storePageApi.delete(pageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["storePages"] });
    },
  });
}

// Theatre Screens
export function useTheatreScreensAdmin(storeId: string, page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.theatreScreensAdmin(storeId, page, limit),
    queryFn: () => theatreScreenApi.getAdminList(storeId, page, limit),
    enabled: !!storeId,
    placeholderData: keepPreviousData,
  });
}

export function useTheatreScreensPublic(storeId: string) {
  return useQuery({
    queryKey: queryKeys.theatreScreensPublic(storeId),
    queryFn: () => theatreScreenApi.getPublicList(storeId),
    enabled: !!storeId,
  });
}

export function useCreateTheatreScreen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: CreateTheatreScreenPayload }) =>
      theatreScreenApi.create(storeId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["theatreScreens"] });
    },
  });
}

export function useUpdateTheatreScreen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ screenId, data }: { screenId: string; data: UpdateTheatreScreenPayload }) =>
      theatreScreenApi.update(screenId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["theatreScreens"] });
    },
  });
}

export function useDeleteTheatreScreen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (screenId: string) => theatreScreenApi.delete(screenId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["theatreScreens"] });
    },
  });
}

// Staff (captain / KOT users)
export function useStoreStaff() {
  return useQuery({
    queryKey: queryKeys.staff,
    queryFn: () => staffApi.getList(),
  });
}

export function useCreateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateStaffPayload) => staffApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });
}

export function useUpdateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ staffId, data }: { staffId: string; data: UpdateStaffPayload }) =>
      staffApi.update(staffId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });
}

export function useDeleteStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (staffId: string) => staffApi.delete(staffId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });
}

// Delivery Partners
export function useDeliveryPartners(page: number = 1, limit: number = DEFAULT_PAGE_SIZE) {
  return useQuery({
    queryKey: queryKeys.deliveryPartners(page, limit),
    queryFn: () => deliveryPartnerApi.getAll(page, limit),
    placeholderData: keepPreviousData,
  });
}

export function useDeliveryPartner(id: string) {
  return useQuery({
    queryKey: ["delivery-partners", id],
    queryFn: () => deliveryPartnerApi.getById(id),
    enabled: !!id,
  });
}
