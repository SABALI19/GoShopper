import { apiRequest } from "../api/client";

export type RiderDelivery = {
  id: string; parentOrderNumber: string; subOrderNumber: string; storeId: string; storeName: string;
  orderingForSomeoneElse?: boolean; orderedByName?: string;
  status: string; assignedAt?: string | null; acceptedAt?: string | null; arrivedAt?: string | null; pickupConfirmed?: boolean;
  pickedUpAt?: string | null; dispatchedAt?: string | null; deliveredAt?: string | null;
  failedAt?: string | null; failureReason?: string; failureReasonCode?: string; failureCategory?: string; failureNote?: string; attentionNeeded?: boolean; attentionReason?: string; deliveryNotes?: string; riderNetKobo?: number;
  destination?: { fullName: string; address: string; phone: string };
  history?: { actorRole?: string; actorName?: string; action: string; fromStatus: string; toStatus: string; reason?: string; createdAt: string; location?: { type: "Point"; coordinates: number[] } }[];
};
export type RiderProfile = { firstName: string; lastName: string; phone: string; vehicleType: string; approvalStatus: string; isOnline: boolean; isSuspended: boolean };
export type RiderOffer = { id: string; deliveryId: string; parentOrderNumber: string; subOrderNumber: string; storeName: string; pickupArea: string; distanceMeters: number; expiresAt: string; riderNetKobo?: number };
export async function fetchRiderProfile(token: string) { return apiRequest<{ profile: RiderProfile; activeDelivery: Pick<RiderDelivery, "id" | "parentOrderNumber" | "subOrderNumber" | "storeName" | "status"> | null; summary: { activeCount: number; completedCount: number; assignedCount: number } }>("/api/rider/profile", { token }); }
export async function setRiderAvailability(token: string, isOnline: boolean, position?: { latitude: number; longitude: number; positionTimestamp: number; heading?: number }) { return apiRequest<{ profile: RiderProfile }>("/api/rider/availability", { token, method: "PATCH", body: { isOnline, ...(isOnline && position ? position : {}) } }); }
export async function fetchRiderTrackingSettings(token: string) { return apiRequest<{ trackingUpdateIntervalSeconds: number; trackingUpdateDistanceMeters: number; riderLocationStalenessSeconds: number }>("/api/rider/tracking-settings", { token }); }
export async function fetchRiderDeliveries(token: string) { return apiRequest<{ deliveries: RiderDelivery[]; page: number; limit: number; total: number }>("/api/rider/deliveries?limit=100", { token }); }
export async function fetchRiderOffers(token: string) { return apiRequest<{ offers: RiderOffer[] }>("/api/rider/offers", { token }); }
export async function respondToRiderOffer(token: string, offerId: string, action: "accept" | "decline") { return apiRequest<{ delivery?: RiderDelivery; offer?: { id: string; status: string } }>(`/api/rider/offers/${encodeURIComponent(offerId)}/${action}`, { token, method: "POST", body: {} }); }
export async function updateRiderLocation(token: string, latitude: number, longitude: number, positionTimestamp: number, heading?: number) { return apiRequest<{ updatedAt: string }>("/api/rider/location", { token, method: "POST", body: { latitude, longitude, positionTimestamp, ...(heading !== undefined ? { heading } : {}) } }); }
export async function registerRiderPushToken(token: string, deviceId: string, expoPushToken: string, platform: "ios" | "android") { return apiRequest<{ registered: boolean }>("/api/rider/push-token", { token, method: "POST", body: { deviceId, expoPushToken, platform } }); }
export async function removeRiderPushToken(token: string, deviceId: string) { return apiRequest<{ removed: boolean }>(`/api/rider/push-token/${encodeURIComponent(deviceId)}`, { token, method: "DELETE" }); }
export async function fetchRiderDelivery(token: string, id: string) { return (await apiRequest<{ delivery: RiderDelivery }>(`/api/rider/deliveries/${encodeURIComponent(id)}`, { token })).delivery; }
export async function riderDeliveryAction(token: string, id: string, action: "accept" | "arrive" | "in-transit" | "complete" | "fail" | "decline", body: Record<string, string> = {}) { return apiRequest<{ delivery: RiderDelivery }>(`/api/rider/deliveries/${encodeURIComponent(id)}/${action}`, { token, method: "POST", body }); }
export async function confirmRiderPickup(token: string, id: string, code: string) { return apiRequest<{ delivery: RiderDelivery; message: string }>(`/api/rider/deliveries/${encodeURIComponent(id)}/pickup-confirm`, { token, method: "POST", body: { code } }); }
export function riderErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    const messages: Record<string, string> = {
      PICKUP_CODE_INVALID: "That QR or six-digit code does not match this delivery. Check with the store and try again.",
      PICKUP_CODE_EXPIRED: "This pickup code has expired. Ask the store to regenerate it.",
      PICKUP_CODE_USED: "This pickup code was already used. Refresh the delivery status.",
      NOT_ASSIGNED_RIDER: "This delivery is assigned to another rider.",
      RIDER_NOT_ARRIVED: "Mark your arrival at the store before confirming pickup.",
      ORDER_NOT_READY: "The store order is not ready for collection yet.",
      PICKUP_LOCKED: "Pickup verification is locked after too many attempts. Ask the store to regenerate the code.",
      RIDER_ACCOUNT_SUSPENDED: "Your rider account is suspended. Contact Go-Shopper support.",
      RIDER_PROFILE_NOT_APPROVED: "Your rider profile is not approved for delivery actions.",
      RIDER_NOT_ONLINE: "Go online to receive delivery offers.",
      OFFER_EXPIRED: "This delivery offer expired before you responded.",
      OFFER_NO_LONGER_AVAILABLE: "This offer is no longer available. Refresh to see current deliveries.",
      RIDER_NOT_ELIGIBLE: "You are not eligible to accept this offer right now.",
      AUTO_DISPATCH_DISABLED: "Automatic offers are paused. Refresh for deliveries assigned by the admin team.",
      RIDER_LOCATION_TOO_OLD: "Refresh your location and try going online again.",
      LOCATION_UPDATE_RATE_LIMITED: "Location was just updated. Wait 10 seconds and try again.",
    };
    if (messages[error.code]) return messages[error.code];
  }
  return error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : "Could not reach Go-Shopper. Check your connection and retry.";
}
