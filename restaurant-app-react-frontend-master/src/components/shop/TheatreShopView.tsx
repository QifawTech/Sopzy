import { DefaultShopView } from "@/components/shop/DefaultShopView";
import { TheatreServiceDialog } from "@/components/shop/TheatreServiceDialog";
import type { ShopViewProps } from "@/types";

// Theatre stores reuse the standard menu/ordering flow, but first collect the
// service type (self pickup / deliver to seat) via a popup. The selection lives in
// useShopData (persisted to localStorage) so the cart can react to it — a
// deliver-to-seat choice adds the delivery fee — and it is attached to the order.
export function TheatreShopView(props: ShopViewProps) {
  if (!props.theatreService) {
    return <TheatreServiceDialog storeId={props.store._id} storeName={props.store.name} onSubmit={props.chooseTheatreService} />;
  }

  return <DefaultShopView {...props} />;
}
