import { useState } from "react";
import { Film, Image as ImageIcon, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { adApi } from "@/lib/api";
import { uploadAdMedia } from "@/lib/adUpload";
import type { AdMediaType, AdPlacement } from "@/types";

interface AdDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const SLOTS: { value: AdPlacement; label: string }[] = [
  { value: "sidebar", label: "Sidebar" },
  { value: "top", label: "Top bar" },
  { value: "customer_popup", label: "Customer app popup" },
  { value: "website_popup", label: "Website home popup" },
];

export function AdDialog({ isOpen, onClose, onSuccess }: AdDialogProps) {
  const [title, setTitle] = useState("");
  const [slot, setSlot] = useState<AdPlacement>("sidebar");
  const [linkUrl, setLinkUrl] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaType, setMediaType] = useState<AdMediaType>("image");
  const [uploading, setUploading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const uploaded = await uploadAdMedia(file, setUploading);
    if (uploaded) {
      setMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
    }
    event.target.value = "";
  };

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!mediaUrl) {
      toast.error("Upload an image or video first");
      return;
    }
    const trimmedLink = linkUrl.trim();
    if (trimmedLink && !/^https?:\/\//i.test(trimmedLink)) {
      toast.error("Link must start with http:// or https://");
      return;
    }
    setIsLoading(true);
    try {
      await adApi.create({
        slot,
        media_type: mediaType,
        media_url: mediaUrl,
        title: title.trim() || undefined,
        link_url: trimmedLink || undefined,
        active: true,
      });
      toast.success("Ad added");
      onSuccess();
      onClose();
      setTitle("");
      setLinkUrl("");
      setMediaUrl("");
      setMediaType("image");
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to add ad";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Add Ad</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading" type="button">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Placement *</label>
            <select
              value={slot}
              onChange={(event) => setSlot(event.target.value as AdPlacement)}
              className="w-full px-3 py-2.5 text-sm"
            >
              {SLOTS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Ad name</label>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Summer offer"
              className="w-full px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Link URL (optional)</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              placeholder="https://example.com/offer"
              className="w-full px-3 py-2.5 text-sm"
            />
            <p className="text-xs text-subtle mt-1.5">Opens in a new tab when someone clicks the ad.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Image or video *</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">
                {uploading ? "Uploading..." : mediaUrl ? "Change media" : "Upload image or video"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,video/x-m4v"
                onChange={handleFile}
                className="hidden"
              />
            </label>
            <p className="text-xs text-subtle mt-1.5">Max 15MB. Videos play muted and loop.</p>
            {mediaUrl && mediaType === "image" && (
              <img src={mediaUrl} alt="Preview" className="mt-2 w-full h-32 rounded-lg object-cover" />
            )}
            {mediaUrl && mediaType === "video" && (
              <video src={mediaUrl} controls className="mt-2 w-full h-32 rounded-lg object-cover bg-black" />
            )}
            {mediaUrl && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-subtle">
                {mediaType === "video" ? <Film size={13} /> : <ImageIcon size={13} />}
                <span>{mediaType === "video" ? "Video selected" : "Image selected"}</span>
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={isLoading || uploading || !mediaUrl}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Adding..." : "Add Ad"}
          </button>
        </form>
      </div>
    </div>
  );
}
