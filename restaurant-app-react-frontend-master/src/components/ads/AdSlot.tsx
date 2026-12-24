import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { adApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Ad, AdPlacement } from "@/types";

interface AdSlotProps {
  slot: AdPlacement;
  variant: "sidebar" | "top";
  className?: string;
}

function AdMedia({ ad, className }: { ad: Ad; className?: string }) {
  const media = ad.media_type === "video" ? (
    <video
      key={ad._id}
      src={ad.media_url}
      autoPlay
      muted
      playsInline
      loop
      className="h-full w-full object-cover"
    />
  ) : (
    <img
      key={ad._id}
      src={ad.media_url}
      alt={ad.title || "Advertisement"}
      className="h-full w-full object-cover"
    />
  );

  return (
    <div
      className={cn("relative overflow-hidden rounded-lg bg-navy", className)}
      aria-label={ad.title || "Advertisement"}
    >
      {ad.link_url ? (
        <a
          href={ad.link_url}
          target="_blank"
          rel="noopener noreferrer"
          className="block h-full w-full"
          title={ad.title || undefined}
        >
          {media}
        </a>
      ) : (
        media
      )}
    </div>
  );
}

export function AdSlot({ slot, variant, className }: AdSlotProps) {
  const { data } = useQuery({
    queryKey: ["ads", "active"],
    queryFn: () => adApi.active(),
    staleTime: 0,
  });
  const ads = useMemo(
    () => (data ?? []).filter((ad) => ad.slot === slot),
    [data, slot],
  );

  if (ads.length === 0) return null;

  if (variant === "top") {
    return (
      <div className={cn("h-8 overflow-x-auto overflow-y-hidden", className)}>
        <div className="mx-auto flex w-max gap-2">
          {ads.map((ad) => (
            <AdMedia key={ad._id} ad={ad} className="h-8 w-56 shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2 overflow-y-auto", className)}>
      {ads.map((ad) => (
        <AdMedia key={ad._id} ad={ad} className="aspect-video w-full" />
      ))}
    </div>
  );
}
