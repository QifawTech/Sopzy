import { createContext, useContext } from "react";
import type { FranchiseStore } from "@/types";

export const FranchiseStoreContext = createContext<FranchiseStore | null>(null);

export function useFranchiseStore(): FranchiseStore {
  const store = useContext(FranchiseStoreContext);
  if (!store) throw new Error("Franchise store context is missing");
  return store;
}
