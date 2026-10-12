import { DefaultShopView } from "@/components/shop/DefaultShopView";
import { RestaurantServiceDialog } from "@/components/shop/RestaurantServiceDialog";
import type { ShopViewProps } from "@/types";

// Restaurant stores reuse the standard menu/ordering flow, but first collect the
// fulfillment method (dine-in / takeaway / delivery) + table/mobile via a popup. The
// selection lives in useShopData (persisted to localStorage) so the cart reacts to it
// — a delivery choice adds the delivery fee — and it is attached to the order.
// Scanner QR (?scan=1) means dine-in: straight to the menu, table goes in the cart.
export function RestaurantShopView(props: ShopViewProps) {
  if (!props.restaurantService && !props.dineInScan) {
    return <RestaurantServiceDialog storeName={props.store.name} onSubmit={props.chooseRestaurantService} />;
  }

  return <DefaultShopView {...props} />;
}
