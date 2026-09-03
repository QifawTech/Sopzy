import type { TheatreService } from "@/types";

const storageKey = (storeId: string): string => `theatre_service_${storeId}`;

export function getTheatreService(storeId: string): TheatreService | null {
  const saved = localStorage.getItem(storageKey(storeId));
  return saved ? (JSON.parse(saved) as TheatreService) : null;
}

export function setTheatreService(storeId: string, value: TheatreService): void {
  localStorage.setItem(storageKey(storeId), JSON.stringify(value));
}
