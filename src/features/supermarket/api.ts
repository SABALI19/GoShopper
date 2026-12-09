import { apiRequest, apiUploadImage } from "../api/client";

export type ManagedStore = {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  hasManagedLogo?: boolean;
  hasManagedBanner?: boolean;
  isOpen: boolean;
  isSuspended: boolean;
  isApproved: boolean;
  openHours?: string;
  description?: string;
  address?: { line1?: string; city?: string; state?: string; country?: string };
};

export type ManagedProduct = {
  id: string;
  productKey: string;
  name: string;
  description?: string;
  category: string;
  imageUrl?: string;
  priceKobo: number;
  stockQuantity: number;
  unitType: "unit" | "weight";
  unitLabel: string;
  barcode?: string;
  isAvailable: boolean;
  updatedAt?: string;
};

export type DashboardSummary = {
  totalOrders: number;
  newOrdersCount: number;
  activeNotificationsCount: number;
  unreadNotificationsCount: number;
  awaitingFulfilmentOrders: number;
  preparingOrders: number;
  readyForDispatchOrders: number;
  dispatchedOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  unableToFulfilOrders: number;
  customerActionRequiredOrders: number;
};

export type StoreNotification = {
  id: string;
  storeId: string;
  subOrderNumber: string;
  type: "new_paid_order";
  createdAt: string;
  isRead: boolean;
};

export type StoreRecentOrder = {
  id: string;
  subOrderNumber: string;
  parentOrderNumber: string;
  storeId: string;
  storeName: string;
  itemCount: number;
  merchandiseSubtotalKobo: number;
  totalKobo: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
};

export type OwnerDashboardProduct = {
  productKey: string;
  name: string;
  stockQuantity: number;
  priceKobo: number;
};

export type OwnerDashboardOrderAttention = {
  reference: string;
  parentOrderNumber?: string;
  totalKobo?: number;
  status?: string;
  deliveryStatus?: string;
  reason?: string;
  createdAt?: string;
};

export type OwnerDashboardRecentOrder = {
  reference: string;
  subOrderNumber: string;
  parentOrderNumber: string;
  customerFirstName: string;
  itemQuantity: number;
  amountKobo: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
};

export type OwnerDashboardStore = {
  store: ManagedStore & { approvalStatus?: string };
  summary: {
    salesTodayKobo: number;
    salesThisWeekKobo: number;
    newOrdersCount: number;
    activeNotificationsCount: number;
    ordersToday: number;
    stageCounts: {
      awaitingAcceptance: number;
      toPack: number;
      readyForPickup: number;
      dispatched: number;
      completed: number;
      cancelled: number;
    };
    listedProductCount: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  lowStockProducts: OwnerDashboardProduct[];
  attention: {
    paidAwaitingAcceptance: OwnerDashboardOrderAttention[];
    readyForDispatchWithoutRider: OwnerDashboardOrderAttention[];
    pickupIssues: OwnerDashboardOrderAttention[];
    outOfStockProducts: OwnerDashboardProduct[];
  };
  recentOrders: OwnerDashboardRecentOrder[];
};

export type StoreOrderItem = {
  productId: string;
  productName: string;
  unitPriceKobo: number;
  quantity: number;
  lineTotalKobo: number;
  fulfilmentStatus?: "pending" | "preparing" | "unavailable" | "fulfilled";
  refundAmountKobo?: number;
  refundStatus?: "not_applicable" | "pending";
  unavailableReason?: string;
  unavailableAt?: string | null;
  auditEvents?: { type: string; reason?: string; at?: string }[];
};

export type StoreOrder = {
  id: string;
  subOrderNumber: string;
  parentOrderNumber: string;
  storeId: string;
  storeName: string;
  items: StoreOrderItem[];
  merchandiseSubtotalKobo: number;
  commissionBasisPoints?: number;
  commissionAmountKobo?: number;
  netMerchandiseKobo?: number;
  storeShareKobo?: number;
  commissionFinalizedAt?: string | null;
  deliveryFeeKobo: number;
  serviceFeeKobo: number;
  totalKobo: number;
  remainingMerchandiseKobo?: number;
  status: string;
  paymentStatus: string;
  parentStatus?: string;
  delivery?: { fullName: string; address: string; phone: string };
  createdAt: string;
  updatedAt: string;
  parentCreatedAt?: string;
  parentUpdatedAt?: string;
  deliveryProgress?: { id: string; status: string; assigned: boolean; rider?: { firstName: string; lastName: string; phone: string } | null; assignedAt?: string | null; arrivedAt?: string | null; pickedUpAt?: string | null; dispatchedAt?: string | null; deliveredAt?: string | null; failedAt?: string | null; failureReason?: string; history?: { actorRole?: string; actorName?: string; action: string; fromStatus: string; toStatus: string; reason?: string; createdAt: string; location?: { type: "Point"; coordinates: number[] } }[] } | null;
  cancellation?: { reason?: string; cancelledAt?: string | null; cancelledBy?: string | null };
  customerAction?: { reason?: string; affectedStoreName?: string; amountKobo?: number; requestedAt?: string | null; decision?: string | null; decidedAt?: string | null };
};

export async function fetchManagedStores(token: string) {
  const response = await apiRequest<{ stores: ManagedStore[] }>("/api/stores/mine", { token });
  return response.stores;
}

export async function fetchDashboardSummary(token: string, storeId: string) {
  return apiRequest<{ store: ManagedStore; summary: DashboardSummary; recentOrders: StoreRecentOrder[] }>(
    `/api/stores/${encodeURIComponent(storeId)}/dashboard/summary`, { token },
  );
}

export async function fetchOwnerDashboardSummary(token: string) {
  return apiRequest<{ stores: OwnerDashboardStore[] }>("/api/stores/mine/dashboard/summary", { token });
}

export async function fetchStoreNotifications(token: string) {
  return apiRequest<{ notifications: StoreNotification[] }>("/api/stores/mine/notifications", { token });
}

export async function markStoreNotificationsViewed(token: string, orderReferences: string[]) {
  return apiRequest<{ updatedCount: number; activeNotificationsCount: number }>(
    "/api/stores/mine/notifications/viewed", { token, method: "POST", body: { orderReferences } },
  );
}

export async function dismissStoreNotification(token: string, notificationId: string) {
  return apiRequest<{ dismissed: boolean; activeNotificationsCount: number }>(
    `/api/stores/mine/notifications/${encodeURIComponent(notificationId)}`, { token, method: "DELETE" },
  );
}

export async function fetchStoreOrders(token: string, storeId: string, page: number, limit: number, status?: string) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit), ...(status && status !== "all" ? { status } : {}) });
  return apiRequest<{ orders: StoreOrder[]; page: number; limit: number; total: number }>(
    `/api/stores/${encodeURIComponent(storeId)}/orders?${query.toString()}`, { token },
  );
}

export async function fetchStoreOrder(token: string, storeId: string, orderId: string) {
  const response = await apiRequest<{ order: StoreOrder }>(
    `/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}`, { token },
  );
  return response.order;
}

export async function updateStoreOrderStatus(token: string, storeId: string, orderId: string, status: string, reason?: string) {
  return apiRequest<{
    order: Omit<StoreOrder, "paymentStatus" | "delivery" | "parentStatus">;
    delivery?: StoreOrder["delivery"];
    deliveryProgress?: StoreOrder["deliveryProgress"];
    parentStatus?: string;
    paymentStatus?: string;
    pickupCode?: string;
    pickupCodeExpiresAt?: string;
  }>(
    `/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/fulfillment`,
    { token, method: "PATCH", body: { status, ...(reason ? { reason } : {}) } },
  );
}

export async function fetchManagedStore(token: string, storeId: string) {
  const result = await apiRequest<{ store: ManagedStore & { description?: string; address?: ManagedStore["address"] } }>(`/api/stores/mine/${encodeURIComponent(storeId)}`, { token });
  return result.store;
}

export async function updateManagedStore(token: string, storeId: string, data: Partial<Pick<ManagedStore, "name" | "category" | "tagline" | "description" | "openHours" | "isOpen">> & { address?: ManagedStore["address"] }) {
  return apiRequest<{ store: ManagedStore }>(`/api/stores/${encodeURIComponent(storeId)}`, { token, method: "PATCH", body: data });
}

export async function uploadStoreLogo(token: string, storeId: string, uri: string) {
  return apiUploadImage<{ store: ManagedStore }>(`/api/stores/mine/${encodeURIComponent(storeId)}/logo`, token, uri);
}

export async function removeStoreLogo(token: string, storeId: string) {
  return apiRequest<{ store: ManagedStore }>(`/api/stores/mine/${encodeURIComponent(storeId)}/logo`, { token, method: "DELETE" });
}

export async function uploadStoreBanner(token: string, storeId: string, uri: string) {
  return apiUploadImage<{ store: ManagedStore }>(`/api/stores/mine/${encodeURIComponent(storeId)}/banner`, token, uri);
}

export async function removeStoreBanner(token: string, storeId: string) {
  return apiRequest<{ store: ManagedStore }>(`/api/stores/mine/${encodeURIComponent(storeId)}/banner`, { token, method: "DELETE" });
}

export async function fetchProducts(token: string, storeId: string, params: { page?: number; limit?: number; q?: string; category?: string; availability?: string; lowStock?: boolean } = {}) {
  const query = new URLSearchParams({ page: String(params.page ?? 1), limit: String(params.limit ?? 20), ...(params.q ? { q: params.q } : {}), ...(params.category ? { category: params.category } : {}), ...(params.availability && params.availability !== "all" ? { availability: params.availability } : {}), ...(params.lowStock ? { lowStock: "true" } : {}) });
  return apiRequest<{ products: ManagedProduct[]; categories: string[]; lowStockCount: number; page: number; limit: number; total: number }>(`/api/stores/mine/${encodeURIComponent(storeId)}/products?${query}`, { token });
}

export async function createProduct(token: string, storeId: string, data: Omit<ManagedProduct, "id" | "productKey" | "imageUrl" | "updatedAt">) {
  return apiRequest<{ product: ManagedProduct }>(`/api/stores/${encodeURIComponent(storeId)}/products`, { token, method: "POST", body: data });
}

export async function updateProduct(token: string, storeId: string, productId: string, data: Partial<ManagedProduct>) {
  return apiRequest<{ product: ManagedProduct }>(`/api/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}`, { token, method: "PATCH", body: data });
}

export async function uploadProductImage(token: string, storeId: string, productId: string, uri: string) {
  return apiUploadImage<{ product: ManagedProduct }>(`/api/stores/mine/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}/image`, token, uri);
}

export async function removeProductImage(token: string, storeId: string, productId: string) {
  return apiRequest<{ product: ManagedProduct }>(`/api/stores/mine/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}/image`, { token, method: "DELETE" });
}

export async function regenerateStorePickupCode(token: string, storeId: string, orderId: string) {
  return apiRequest<{ pickupCode: string; expiresAt: string; pickupStatus: string; deliveryProgress: StoreOrder["deliveryProgress"] }>(`/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/pickup-code`, { token, method: "POST", body: {} });
}

export async function reportStorePickupIssue(token: string, storeId: string, orderId: string, reason: string) {
  return apiRequest<{ issueRecorded: boolean; auditRecorded: boolean; notificationQueued: boolean; deliveryProgress: StoreOrder["deliveryProgress"] }>(`/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/pickup-issue`, { token, method: "POST", body: { reason } });
}

export async function reportStoreItemUnavailable(token: string, storeId: string, orderId: string, productId: string, reason: string) {
  return apiRequest<{ item: { subOrderNumber: string; productId: string; refundAmountKobo: number; refundStatus: "pending"; remainingMerchandiseKobo: number } }>(
    `/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(productId)}/unavailable`,
    { token, method: "POST", body: { reason } },
  );
}

export async function reportStoreCannotFulfil(token: string, storeId: string, orderId: string, reason: string) {
  return apiRequest<{ action: { subOrderNumber: string; parentOrderNumber: string; customerAction: StoreOrder["customerAction"] } }>(
    `/api/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/unable-to-fulfil`,
    { token, method: "POST", body: { reason } },
  );
}

export function apiMessage(error: unknown) {
  if (error && typeof error === "object" && "status" in error) {
    const status = typeof error.status === "number" ? error.status : 0;
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (status === 401 || code === "SESSION_EXPIRED") return "Your session expired. Sign in again to continue.";
    if (status === 403 || status === 404) {
      if (code === "WRONG_ROLE") return "Sign in with your supermarket account to continue.";
      if (code === "APPROVAL_REQUIRED") return "Your supermarket account is awaiting admin approval. Store tools will unlock after approval.";
      if (code === "ACCOUNT_SUSPENDED") return "This supermarket account is suspended. Contact Go-Shopper support.";
      if (code === "STORE_NOT_FOUND") return "This store could not be found.";
      if (code === "NOT_STORE_OWNER") return "This store belongs to another account.";
      if (code === "STORE_SUSPENDED") return "This store is suspended. Contact Go-Shopper support.";
      if (code === "STORE_NOT_APPROVED") return "This store needs approval before it can be managed.";
      const message = "message" in error && typeof error.message === "string" && error.message ? error.message : "The request could not be completed.";
      return `${message}\nError code: ${code || "UNKNOWN"} · HTTP ${status}`;
    }
  }
  return error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : "We couldn't reach the Go-Shopper service. Check your connection and retry.";
}
