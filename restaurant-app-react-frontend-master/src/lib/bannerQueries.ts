import { useQuery } from "@tanstack/react-query";
import { bannerApi } from "@/lib/api";

export function useBanners(params?: { scope?: string; store_id?: string }) {
  return useQuery({
    queryKey: ["banners", params],
    queryFn: () => bannerApi.adminList({ ...params, limit: 100 }),
    enabled: !!localStorage.getItem("access_token"),
  });
}
