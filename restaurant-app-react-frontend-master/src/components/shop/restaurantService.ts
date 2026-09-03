import type { RestaurantSelection } from "@/types";

const storageKey = (storeId: string): string => `restaurant_service_${storeId}`;

export function getRestaurantService(storeId: string): RestaurantSelection | null {
  const saved = localStorage.getItem(storageKey(storeId));
  return saved ? (JSON.parse(saved) as RestaurantSelection) : null;
}

export function setRestaurantService(storeId: string, value: RestaurantSelection): void {
  localStorage.setItem(storageKey(storeId), JSON.stringify(value));
}
