import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useShopData } from "@/components/shop/useShopData";
import { DefaultShopView } from "@/components/shop/DefaultShopView";
import { TheatreShopView } from "@/components/shop/TheatreShopView";
import { RestaurantShopView } from "@/components/shop/RestaurantShopView";
import { VoiceWidget } from "@/components/shop/VoiceWidget";
import { InvalidStore } from "@/components/shared/InvalidStore";
import { StoreUnavailable } from "@/components/shared/StoreUnavailable";
import type { ShopViewProps } from "@/types";

export default function ShopPage() {
  const { store_id } = useParams<{ store_id: string }>();
  const { store, loading, storeError, ...shop } = useShopData(store_id);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-heading" />
      </div>
    );
  }

  if (storeError || !store) return <InvalidStore />;
  if (!store.status) return <StoreUnavailable />;

  const viewProps: ShopViewProps = { ...shop, store };

  const view =
    store.type === "theatre" ? (
      <TheatreShopView {...viewProps} />
    ) : store.type === "restaurant" ? (
      <RestaurantShopView {...viewProps} />
    ) : (
      <DefaultShopView {...viewProps} />
    );

  return (
    <>
      {view}
      <VoiceWidget store={store} />
    </>
  );
}
