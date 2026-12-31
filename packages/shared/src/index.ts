import { z } from "zod";

export const USER_ROLES = ["customer", "warehouse", "delivery", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const UserRoleSchema = z.enum(USER_ROLES);

export const ORDER_STATUSES = [
  "placed",
  "packing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const OrderStatusSchema = z.enum(ORDER_STATUSES);

export const PAYMENT_STATUSES = ["pending", "paid", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PaymentStatusSchema = z.enum(PAYMENT_STATUSES);

export const ADDRESS_LABELS = ["Home", "Work", "Other"] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];
export const AddressLabelSchema = z.enum(ADDRESS_LABELS);

export const PRODUCT_CATEGORIES = [
  "Fruits & Veggies",
  "Dairy & Bakery",
  "Snacks & Munchies",
  "Cold Drinks",
  "Instant Food",
  "Personal Care",
  "Electronics & Appliances",
  "Home & Lifestyle",
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const NormalizedProductSchema = z.object({
  sku: z.string().min(1),
  title: z.string().min(1),
  brand: z.string().min(1),
  category: z.string().min(1),
  description: z.string().default(""),
  unit: z.string().min(1),
  price_inr: z.number().nonnegative(),
  mrp_inr: z.number().nonnegative(),
  stock_qty: z.number().int().nonnegative(),
  image_urls: z.array(z.string().url()).default([]),
  source_platform: z.string().default("seed"),
  metadata: z.record(z.unknown()).default({}),
});
export type NormalizedProduct = z.infer<typeof NormalizedProductSchema>;

export const AddressInputSchema = z.object({
  label: AddressLabelSchema,
  formatted_address: z.string().min(5),
  landmark: z.string().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  is_default: z.boolean().default(false),
});
export type AddressInput = z.infer<typeof AddressInputSchema>;

export const MAX_QTY_PER_SKU = 5;

export const CartItemInputSchema = z.object({
  product_id: z.string().uuid(),
  quantity: z
    .number()
    .int()
    .positive()
    .max(MAX_QTY_PER_SKU, `Maximum ${MAX_QTY_PER_SKU} units allowed per product`),
});
export type CartItemInput = z.infer<typeof CartItemInputSchema>;

export const CreateOrderInputSchema = z.object({
  warehouse_id: z.string().uuid(),
  address_id: z.string().uuid().optional(),
  address_snapshot: AddressInputSchema,
  items: z.array(CartItemInputSchema).min(1),
  use_wallet: z.boolean().optional(),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

export const ReviewInputSchema = z.object({
  product_id: z.string().uuid(),
  order_id: z.string().uuid().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});
export type ReviewInput = z.infer<typeof ReviewInputSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .max(20)
    .default([]),
  warehouseId: z.string().uuid().optional(),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export interface WarehouseInfo {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  is_active: boolean;
}

export interface ProductItem {
  id: string;
  warehouse_id: string;
  sku: string;
  title: string;
  brand: string;
  category: string;
  description: string;
  unit: string;
  price_inr: number;
  mrp_inr: number;
  stock_qty: number;
  image_urls: string[];
  source_platform: string;
  metadata: Record<string, unknown>;
  is_active: boolean;
  avg_rating?: number;
  review_count?: number;
}

export interface ProductReview {
  id: string;
  product_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name?: string | null;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateDeliveryMinutes(distanceKm: number): number {
  return Math.max(8, Math.min(45, Math.round(6 + distanceKm * 3.5)));
}

export function sortInStockFirst<T extends { stock_qty: number }>(items: T[]): T[] {
  const inStock: T[] = [];
  const outOfStock: T[] = [];
  for (const item of items) {
    if (item.stock_qty > 0) {
      inStock.push(item);
    } else {
      outOfStock.push(item);
    }
  }
  return [...inStock, ...outOfStock];
}

