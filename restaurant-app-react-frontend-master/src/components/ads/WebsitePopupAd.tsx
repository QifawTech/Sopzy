import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { adApi } from "@/lib/api";
import type { Ad } from "@/types";

function seenKey(adId: string): string {
  return `sopzy_website_popup_seen_${adId}`;
}

export function WebsitePopupAd() {
  const [shownAdId, setShownAdId] = useState<string | null>(null);
  const [dismissedAdId, setDismissedAdId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["ads", "website-popup"],
    queryFn: adApi.websitePopup,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const ad: Ad | null = data?.[0] ?? null;
  const alreadySeen = ad ? sessionStorage.getItem(seenKey(ad._id)) === "1" : true;
  const visibleAd =
    ad && dismissedAdId !== ad._id && (!alreadySeen || shownAdId === ad._id) ? ad : null;

  useEffect(() => {
    if (!visibleAd) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        sessionStorage.setItem(seenKey(visibleAd._id), "1");
        setDismissedAdId(visibleAd._id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visibleAd]);

  if (!visibleAd) return null;

  const dismiss = (): void => {
    sessionStorage.setItem(seenKey(visibleAd._id), "1");
    setDismissedAdId(visibleAd._id);
  };

  const markShown = (): void => {
    if (shownAdId === visibleAd._id) return;
    sessionStorage.setItem(seenKey(visibleAd._id), "1");
    setShownAdId(visibleAd._id);
  };

  const media = visibleAd.media_type === "video" ? (
    <video
      src={visibleAd.media_url}
      autoPlay
      muted
      loop
      playsInline
      controls={!visibleAd.link_url}
      onLoadedData={markShown}
      className="max-h-[75vh] w-full bg-black object-contain"
    />
  ) : (
    <img
      src={visibleAd.media_url}
      alt={visibleAd.title || "Advertisement"}
      onLoad={markShown}
      className="max-h-[75vh] w-full bg-black object-contain"
    />
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={visibleAd.title || "Advertisement"}
      onClick={dismiss}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={dismiss}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
          aria-label="Close popup ad"
        >
          <X size={18} />
        </button>
        {visibleAd.link_url ? (
          <a
            href={visibleAd.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className="block bg-black"
            title={visibleAd.title || "Open offer"}
            onClick={dismiss}
          >
            {media}
          </a>
        ) : (
          media
        )}
        {visibleAd.title && (
          <div className="px-5 py-3 text-center">
            <p className="text-sm font-semibold text-heading">{visibleAd.title}</p>
          </div>
        )}
      </div>
    </div>
  );
}
