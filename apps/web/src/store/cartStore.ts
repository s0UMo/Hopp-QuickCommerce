"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  MAX_QTY_PER_SKU,
  type AddressLabel,
  type ProductItem,
  type WarehouseInfo,
} from "@hopp/shared";

export interface CartEntry {
  product: ProductItem;
  quantity: number;
}

export interface SelectedLocation {
  id?: string;
  label: AddressLabel;
  formatted_address: string;
  landmark?: string;
  lat: number;
  lng: number;
  warehouse?: WarehouseInfo;
  etaMinutes?: number;
  hasSelectedLocation?: boolean;
}

interface CartState {
  items: CartEntry[];
  location: SelectedLocation;
  savedAddresses: SelectedLocation[];
  addItem: (product: ProductItem) => void;
  decrementItem: (productId: string) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  setLocation: (location: SelectedLocation) => void;
  addSavedAddress: (address: SelectedLocation) => void;
  updateSavedAddress: (id: string, address: SelectedLocation) => void;
  setSavedAddresses: (addresses: SelectedLocation[]) => void;
  removeSavedAddress: (id: string) => void;
}

const DEFAULT_LOCATION: SelectedLocation = {
  label: "Home",
  formatted_address: "",
  lat: 12.9784,
  lng: 77.6408,
  etaMinutes: 10,
  hasSelectedLocation: false,
};

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      location: DEFAULT_LOCATION,
      savedAddresses: [],
      addItem: (product) =>
        set((state) => {
          const existing = state.items.find(
            (i) => i.product.id === product.id
          );
          const maxAllowed = Math.min(product.stock_qty, MAX_QTY_PER_SKU);
          if (existing) {
            const nextQty = Math.min(maxAllowed, existing.quantity + 1);
            return {
              items: state.items.map((i) =>
                i.product.id === product.id ? { ...i, quantity: nextQty } : i
              ),
            };
          }
          if (maxAllowed <= 0) return state;
          return {
            items: [...state.items, { product, quantity: 1 }],
          };
        }),
      decrementItem: (productId) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              i.product.id === productId
                ? { ...i, quantity: i.quantity - 1 }
                : i
            )
            .filter((i) => i.quantity > 0),
        })),
      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.product.id !== productId),
        })),
      clearCart: () => set({ items: [] }),
      setLocation: (location) =>
        set({ location: { ...location, hasSelectedLocation: true } }),
      addSavedAddress: (address) =>
        set((state) => {
          const id = address.id ?? `addr-${Date.now()}`;
          const entry = { ...address, id };
          const filtered = state.savedAddresses.filter(
            (a) =>
              a.id !== id &&
              a.formatted_address.toLowerCase() !==
                address.formatted_address.toLowerCase()
          );
          return {
            location: entry,
            savedAddresses: [entry, ...filtered],
          };
        }),
      updateSavedAddress: (id, address) =>
        set((state) => {
          const entry = { ...address, id };
          return {
            savedAddresses: state.savedAddresses.map((a) =>
              a.id === id ? entry : a
            ),
            location: state.location.id === id ? entry : state.location,
          };
        }),
      setSavedAddresses: (addresses) =>
        set((state) => ({
          savedAddresses:
            addresses.length > 0 ? addresses : state.savedAddresses,
        })),
      removeSavedAddress: (id) =>
        set((state) => {
          const remaining = state.savedAddresses.filter((a) => a.id !== id);
          const nextLocation =
            state.location.id === id
              ? (remaining[0] ?? DEFAULT_LOCATION)
              : state.location;
          return {
            savedAddresses: remaining.length > 0 ? remaining : [DEFAULT_LOCATION],
            location: nextLocation,
          };
        }),
    }),
    {
      name: "hopp-cart-storage",
    }
  )
);
