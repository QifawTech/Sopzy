import { useEffect, useState } from "react";

export interface HallCartLine {
  store: string;
  storeName: string;
  itemId: string;
  itemName: string;
  price: number;
  qty: number;
  serveMode: "dine_in" | "takeaway";
}

const KEY = "hall_bill_cart";

// One bill cart shared by desk + counter pages. Survives navigation.
export function useHallCart(hallId: string): {
  cart: HallCartLine[];
  setCart: React.Dispatch<React.SetStateAction<HallCartLine[]>>;
  clear: () => void;
} {
  const [cart, setCart] = useState<HallCartLine[]>(() => {
    try {
      const raw = localStorage.getItem(`${KEY}_${hallId}`);
      return raw ? (JSON.parse(raw) as HallCartLine[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${KEY}_${hallId}`, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, hallId]);

  return { cart, setCart, clear: () => setCart([]) };
}
