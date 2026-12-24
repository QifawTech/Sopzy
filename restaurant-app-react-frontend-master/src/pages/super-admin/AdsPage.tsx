import { useState } from "react";
import { ExternalLink, Film, Image as ImageIcon, Loader2, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { AdDialog } from "@/components/ads/AdDialog";
import { adApi } from "@/lib/api";
import type { Ad, AdPlacement } from "@/types";

const slotLabels: Record<AdPlacement, string> = {
  sidebar: "Sidebar",
  top: "Top bar",
  stores: "Stores page",
  customer_popup: "Customer app popup",
  website_popup: "Website home popup",
};

export default function AdsPage() {
  const [showAdd, setShowAdd] = useState(false);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["ads", "admin"],
    queryFn: adApi.adminList,
  });

  const refresh = (): void => {
    queryClient.invalidateQueries({ queryKey: ["ads"] });
  };

  const toggleActive = async (ad: Ad): Promise<void> => {
    try {
      await adApi.update(ad._id, { active: !ad.active });
      toast.success(ad.active ? "Ad paused" : "Ad activated");
      refresh();
    } catch {
      toast.error("Failed to update ad");
    }
  };

  const handleDelete = async (ad: Ad): Promise<void> => {
    if (!confirm("Delete this ad?")) return;
    try {
      await adApi.remove(ad._id);
      toast.success("Ad deleted");
      refresh();
    } catch {
      toast.error("Failed to delete ad");
    }
  };

  const ads = data ?? [];

  if (isLoading && ads.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Ads" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Ads</h1>
          <p className="text-sm text-subtle mt-1">
            Image and video ads shown inside the admin panel, customer app or website home popup.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
        >
          <Plus size={16} /> Add Ad
        </button>
      </div>
      {ads.length === 0 ? (
        <p className="text-sm text-subtle text-center py-10">No ads yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ads.map((ad) => (
            <div key={ad._id} className="bg-white rounded-xl border border-card-border overflow-hidden">
              {ad.media_type === "video" ? (
                <video
                  src={ad.media_url}
                  controls
                  muted
                  playsInline
                  className="w-full h-36 object-cover bg-black"
                />
              ) : (
                <img src={ad.media_url} alt={ad.title || "Ad"} className="w-full h-36 object-cover" />
              )}
              <div className="p-4">
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-heading truncate">
                      {ad.title || "Untitled ad"}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-subtle">
                      {ad.media_type === "video" ? <Film size={12} /> : <ImageIcon size={12} />}
                      <span>{ad.media_type}</span>
                      <span>·</span>
                      <span>{slotLabels[ad.slot]}</span>
                    </div>
                    {ad.link_url && (
                      <a
                        href={ad.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-coral hover:underline"
                      >
                        <ExternalLink size={12} className="shrink-0" />
                        <span className="truncate">{ad.link_url}</span>
                      </a>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      ad.active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {ad.active ? "Active" : "Paused"}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-end gap-1">
                  <button
                    onClick={() => toggleActive(ad)}
                    className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                    title={ad.active ? "Pause ad" : "Activate ad"}
                  >
                    {ad.active ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <button
                    onClick={() => handleDelete(ad)}
                    className="p-1.5 text-danger hover:bg-red-50 rounded-md transition-colors"
                    title="Delete ad"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <AdDialog isOpen={showAdd} onClose={() => setShowAdd(false)} onSuccess={refresh} />
    </div>
  );
}
