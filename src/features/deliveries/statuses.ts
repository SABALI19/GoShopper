export const DELIVERY_STATUSES = [
  "awaiting_assignment",
  "assigned",
  "accepted",
  "arrived_at_pickup",
  "picked_up",
  "in_transit",
  "delivered",
  "failed",
  "cancelled",
] as const;

export const SUB_ORDER_STATUSES = [
  "pending_payment",
  "pending_fulfilment",
  "accepted",
  "preparing",
  "ready_for_dispatch",
  "dispatched",
  "delivered",
  "unable_to_fulfil",
  "customer_action_required",
  "cancelled",
] as const;

export const FAILURE_REASON_CODES = [
  "customer_unreachable",
  "wrong_address",
  "customer_refused",
  "rider_issue",
  "vehicle_problem",
  "accident",
  "store_issue",
  "order_not_ready",
  "wrong_items",
  "other",
] as const;

export const FAILURE_REASON_CATEGORY_BY_CODE = {
  customer_unreachable: "customer",
  wrong_address: "customer",
  customer_refused: "customer",
  rider_issue: "rider",
  vehicle_problem: "rider",
  accident: "rider",
  store_issue: "store",
  order_not_ready: "store",
  wrong_items: "store",
  other: "unclassified",
} as const;
