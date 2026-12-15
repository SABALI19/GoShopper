import { apiRequest, type ApiError } from "../api/client";

export type CheckoutItemInput = {
  storeId: string;
  productId: string;
  quantity: number;
};

export type CheckoutQuoteItem = {
  productId: string;
  productName: string;
  unitPriceKobo: number;
  quantity: number;
  lineTotalKobo: number;
};

export type CheckoutQuoteStore = {
  storeId: string;
  storeName: string;
  items: CheckoutQuoteItem[];
  merchandiseSubtotalKobo: number;
};

export type CheckoutQuote = {
  quoteToken: string;
  stores: CheckoutQuoteStore[];
  multiStoreMinimumKobo: number;
  merchandiseSubtotalKobo: number;
  storeCount: number;
  isMultiStore: boolean;
  isEligible: boolean;
  amountRemainingKobo: number;
  deliveryFeeKobo: number;
  serviceFeeKobo: number;
  totalKobo: number;
  eligible: boolean;
};

export async function fetchMultiStoreCheckoutConfig() {
  return apiRequest<{ multiStoreCheckoutMinimumKobo: number }>("/api/config/checkout");
}

export type OrderItem = CheckoutQuoteItem & {
  fulfilmentStatus?: "pending" | "preparing" | "unavailable" | "fulfilled";
  refundAmountKobo?: number;
  refundStatus?: "not_applicable" | "pending";
  unavailableReason?: string;
  unavailableAt?: string | null;
  auditEvents?: { type: string; reason?: string; at?: string }[];
};

export type SubOrder = {
  id: string;
  subOrderNumber: string;
  parentOrderNumber: string;
  storeId: string;
  storeName: string;
  storeLogoUrl?: string;
  storeCoverImageUrl?: string;
  items: OrderItem[];
  merchandiseSubtotalKobo: number;
  deliveryFeeKobo: number;
  serviceFeeKobo: number;
  totalKobo: number;
  status: string;
  remainingMerchandiseKobo?: number;
  customerAction?: CustomerAction;
  cancellation?: { reason?: string; cancelledAt?: string | null; cancelledBy?: string | null };
  createdAt: string;
  updatedAt: string;
  delivery?: CustomerDelivery | null;
};

export type CustomerDelivery = {
  id: string; status: string; storeName: string; assignedAt?: string | null; acceptedAt?: string | null;
  arrivedAt?: string | null; pickedUpAt?: string | null; dispatchedAt?: string | null;
  deliveredAt?: string | null; failedAt?: string | null; failureReason?: string;
  orderingForSomeoneElse?: boolean; orderedByName?: string; destinationLocation?: { type: "Point"; coordinates: [number, number] } | null;
  rider?: { firstName: string; lastName: string; phone: string } | null;
  history?: { action: string; fromStatus: string; toStatus: string; reason?: string; createdAt: string }[];
};

export type CustomerAction = {
  reason: string;
  affectedSubOrderId?: string;
  affectedStoreId?: string;
  affectedStoreName?: string;
  amountKobo: number;
  requestedAt?: string | null;
  decision?: "pending" | "proceed_remaining" | "cancel_remaining" | null;
  decidedAt?: string | null;
};

export type RefundObligation = {
  key: string;
  kind: "item_unavailable" | "store_cancelled" | "parent_cancelled";
  subOrderId: string;
  storeId: string;
  storeName: string;
  productKey?: string;
  productName?: string;
  amountKobo: number;
  status: "pending";
  reason: string;
  createdAt: string;
};

export type CustomerOrder = {
  id: string;
  orderNumber: string;
  delivery?: { fullName: string; address: string; phone: string; location?: { type: "Point"; coordinates: [number, number] } };
  orderingForSomeoneElse?: boolean;
  merchandiseSubtotalKobo: number;
  deliveryFeeKobo: number;
  serviceFeeKobo: number;
  totalKobo: number;
  multiStoreCheckoutMinimumKobo?: number;
  paymentStatus?: "pending" | "paid" | "failed" | "refunded" | "needs_review";
  reservationStatus?: "held" | "released" | "consumed";
  reservationExpiresAt?: string | null;
  status: string;
  cancellationReason?: string;
  customerAction?: CustomerAction;
  customerActionHistory?: CustomerAction[];
  refundObligations?: RefundObligation[];
  subOrders: SubOrder[];
  createdAt: string;
  updatedAt: string;
};

export type CustomerPaymentStatus = {
  orderReference: string;
  orderStatus: string;
  paymentStatus: "pending" | "paid" | "failed" | "refunded" | "needs_review";
  reservationStatus: string;
  reservationExpiresAt: string;
  payment: { reference: string; status: "initializing" | "initialized" | "failed" | "abandoned" | "expired" | "succeeded" | "needs_refund"; simulated: boolean } | null;
};

export async function initializeCustomerPayment(token: string, orderReference: string) {
  return apiRequest<{ authorizationUrl: string; reference: string }>(`/api/orders/${encodeURIComponent(orderReference)}/payments/initialize`, { token, method: "POST", body: {} });
}

export async function fetchCustomerPaymentStatus(token: string, orderReference: string) {
  return apiRequest<CustomerPaymentStatus>(`/api/orders/${encodeURIComponent(orderReference)}/payment-status`, { token });
}

export type OrderRequest = {
  items: CheckoutItemInput[];
  quoteToken: string;
  delivery: { fullName: string; address: string; phone: string; location?: { type: "Point"; coordinates: [number, number] } };
  orderingForSomeoneElse?: boolean;
};

export type OrderListPage = {
  orders: CustomerOrder[];
  page: number;
  limit: number;
  total: number;
};

export async function requestCheckoutQuote(token: string, items: CheckoutItemInput[], context?: { delivery: OrderRequest["delivery"]; orderingForSomeoneElse: boolean }) {
  const response = await apiRequest<{ quote: CheckoutQuote }>("/api/checkout/quote", {
    token,
    method: "POST",
    body: { items, ...(context || {}) },
  });
  return response.quote;
}

export async function createCustomerOrder(token: string, request: OrderRequest, idempotencyKey: string) {
  return apiRequest<{ order: CustomerOrder; reused: boolean }>("/api/orders", {
    token,
    method: "POST",
    body: request,
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export async function fetchCustomerOrders(token: string, page = 1, limit = 20) {
  return apiRequest<OrderListPage>(`/api/orders?page=${page}&limit=${limit}`, { token });
}

export async function fetchCustomerOrder(token: string, orderId: string) {
  const response = await apiRequest<{ order: CustomerOrder }>(`/api/orders/${encodeURIComponent(orderId)}`, { token });
  return response.order;
}

export async function issueCustomerDeliveryCode(token: string, orderId: string, deliveryId: string) {
  return apiRequest<{ code: string; expiresAt: string }>(`/api/orders/${encodeURIComponent(orderId)}/deliveries/${encodeURIComponent(deliveryId)}/code`, { token, method: "POST", body: {} });
}

export async function createCustomerTrackingLink(token: string, orderId: string, deliveryId: string) {
  return apiRequest<{ url: string }>(`/api/orders/${encodeURIComponent(orderId)}/deliveries/${encodeURIComponent(deliveryId)}/tracking-link`, { token, method: "POST", body: {} });
}

export async function revokeCustomerTrackingLink(token: string, orderId: string, deliveryId: string) {
  return apiRequest<{ revoked: boolean }>(`/api/orders/${encodeURIComponent(orderId)}/deliveries/${encodeURIComponent(deliveryId)}/tracking-link`, { token, method: "DELETE", body: {} });
}

export type DeliveryTracking = {
  available: boolean; reason?: string; position?: { latitude: number; longitude: number; heading?: number };
  routePolyline?: string; etaSeconds?: number; approximate?: boolean; status?: string; freshnessTimestamp?: string;
};

export async function fetchCustomerDeliveryTracking(token: string, orderId: string, deliveryId: string) {
  return (await apiRequest<{ tracking: DeliveryTracking }>(`/api/tracking/orders/${encodeURIComponent(orderId)}/deliveries/${encodeURIComponent(deliveryId)}`, { token })).tracking;
}

export async function fetchPublicDeliveryTracking(token: string) {
  return (await apiRequest<{ tracking: DeliveryTracking }>("/api/tracking/share", { method: "POST", body: { token } })).tracking;
}

export async function cancelCustomerOrder(token: string, orderId: string) {
  const response = await apiRequest<{ order: CustomerOrder }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    token,
    method: "POST",
    body: {},
  });
  return response.order;
}

export async function fetchCustomerActionRequest(token: string, orderId: string) {
  const response = await apiRequest<{ action: {
    orderNumber: string;
    status: string;
    paymentStatus: string;
    decision: "pending";
    reason: string;
    affectedSubOrderNumber: string;
    affectedStoreId: string;
    affectedStoreName: string;
    amountKobo: number;
    createdAt: string;
  } }>(`/api/orders/${encodeURIComponent(orderId)}/customer-action`, { token });
  return response.action;
}

export async function submitCustomerActionDecision(token: string, orderId: string, decision: "proceed_remaining" | "cancel_remaining") {
  const response = await apiRequest<{ order: CustomerOrder }>(`/api/orders/${encodeURIComponent(orderId)}/customer-action/decision`, {
    token,
    method: "POST",
    body: { decision },
  });
  return response.order;
}

export function getOrderErrorMessage(error: unknown) {
  const apiError = error && typeof error === "object" ? error as ApiError : null;
  if (apiError?.status === 401 || apiError?.status === 403) return "Your session could not be verified. Sign in again, then retry.";
  if (apiError?.code === "ORDER_CREATE_FAILED") return "We could not place your order. Please try again.";
  if (apiError?.code === "PAYMENT_REQUEST_FAILED") return "We could not complete this payment request. Please try again.";
  if (apiError?.code === "PRICE_CHANGED") return "Some prices changed. The updated quote is shown below. Review it and tap Place Order again to confirm.";
  if (apiError?.code === "QUOTE_EXPIRED") return "Your quote expired. Review the latest prices and try again.";
  if (apiError?.code === "MAX_QUANTITY_PER_LINE_EXCEEDED" || apiError?.code === "MAX_ORDER_TOTAL_EXCEEDED") return typeof apiError.message === "string" ? apiError.message : "This order is above the checkout limit.";
  if (["MULTI_STORE_MINIMUM_NOT_MET", "STOCK_CHANGED", "CART_VALIDATION_FAILED", "STORE_UNAVAILABLE"].includes(apiError?.code || "")) {
    return typeof apiError?.message === "string" ? apiError.message : "Review your cart and try again.";
  }
  const knownPaymentCodes = new Set([
    "PAYMENTS_NOT_CONFIGURED", "PAYMENTS_DISABLED", "ORDER_EXPIRED", "ORDER_NOT_PAYABLE",
    "PAYMENT_NEEDS_REFUND", "PAYMENT_INITIALIZATION_IN_PROGRESS", "PAYMENT_INITIALIZATION_FAILED",
    "PAYMENT_INITIALIZATION_UNCERTAIN", "ORDER_ALREADY_PAID", "CUSTOMER_EMAIL_REQUIRED",
  ]);
  if (apiError?.code && knownPaymentCodes.has(apiError.code) && typeof apiError.message === "string") return apiError.message;
  if (apiError?.status && apiError.status >= 500) return "We could not complete your request. Please try again.";
  return "We couldn't reach the Go-Shopper service. Check your connection and try again.";
}

export function getFreshQuoteFromError(error: unknown): CheckoutQuote | null {
  if (!error || typeof error !== "object" || !("payload" in error)) return null;
  const quote = (error.payload as { quote?: CheckoutQuote } | undefined)?.quote;
  return quote && typeof quote.quoteToken === "string" ? quote : null;
}

export function getCheckoutIssues(error: unknown) {
  if (!error || typeof error !== "object" || !("payload" in error)) return [] as { storeId?: string; productId?: string; message: string }[];
  const payload = error.payload as { issues?: unknown } | undefined;
  if (!Array.isArray(payload?.issues)) return [];
  return payload.issues.flatMap((issue) => {
    if (!issue || typeof issue !== "object") return [];
    const value = issue as { storeId?: unknown; productId?: unknown; code?: unknown };
    const messages: Record<string, string> = {
      STORE_NOT_FOUND: "This supermarket could not be found.",
      STORE_UNAVAILABLE: "This supermarket is currently unavailable for checkout.",
      PRODUCT_NOT_IN_STORE: "This product is not available in the selected supermarket.",
      PRODUCT_UNAVAILABLE: "This product is currently unavailable.",
      INSUFFICIENT_STOCK: "There is not enough stock to fulfill the requested quantity.",
    };
    if (typeof value.code !== "string" || !messages[value.code]) return [];
    return [{
      ...(typeof value.storeId === "string" ? { storeId: value.storeId } : {}),
      ...(typeof value.productId === "string" ? { productId: value.productId } : {}),
      message: messages[value.code],
    }];
  });
}
