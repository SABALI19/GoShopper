import { create } from "zustand";
import type { ManagedStore } from "./api";

type SupermarketState = {
  stores: ManagedStore[];
  selectedStoreId: string | null;
  unreadOrderCount: number;
  setStores: (stores: ManagedStore[]) => void;
  selectStore: (storeId: string) => void;
  setUnreadOrderCount: (count: number) => void;
  clearStores: () => void;
};

export const useSupermarketStore = create<SupermarketState>((set) => ({
  stores: [],
  selectedStoreId: null,
  unreadOrderCount: 0,
  setStores: (stores) => set((state) => ({
    stores,
    selectedStoreId: stores.some((store) => store.id === state.selectedStoreId)
      ? state.selectedStoreId
      : stores[0]?.id ?? null,
  })),
  selectStore: (selectedStoreId) => set((state) => state.stores.some((store) => store.id === selectedStoreId)
    ? { selectedStoreId }
    : state),
  setUnreadOrderCount: (unreadOrderCount) => set({ unreadOrderCount: Math.max(0, Math.floor(unreadOrderCount)) }),
  clearStores: () => set({ stores: [], selectedStoreId: null, unreadOrderCount: 0 }),
}));
