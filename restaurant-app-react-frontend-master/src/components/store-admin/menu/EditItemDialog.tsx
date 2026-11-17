import { useState, useEffect } from "react";
import { X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { menuApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { MenuItem, MenuCategory } from "@/types";
import { VariantAddOnEditor, toVariants, toAddOns, toRows } from "./VariantAddOnEditor";

interface EditItemDialogProps {
  isOpen: boolean;
  item: MenuItem | null;
  onClose: () => void;
  categories: MenuCategory[];
  onSuccess: () => void;
  isRestaurant?: boolean;
}

export function EditItemDialog({ isOpen, item, onClose, categories, onSuccess, isRestaurant }: EditItemDialogProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState(true);
  const [isVeg, setIsVeg] = useState(true);
  const [imageUrl, setImageUrl] = useState("");
  const [variants, setVariants] = useState<{ name: string; price: string }[]>([]);
  const [addOns, setAddOns] = useState<{ name: string; price: string }[]>([]);
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [offerOn, setOfferOn] = useState(false);
  const [discountPct, setDiscountPct] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (item) {
      setName(item.name);
      setPrice(String(item.price));
      setCategory(item.category);
      setDescription(item.description || "");
      setStatus(item.status);
      setIsVeg(item.is_veg ?? true);
      setImageUrl(item.image || "");
      setVariants(toRows(item.variants));
      setAddOns(toRows(item.add_ons));
      setFreeDelivery(!!item.free_delivery);
      setOfferOn((item.discount_percent ?? 0) > 0);
      setDiscountPct(item.discount_percent ? String(item.discount_percent) : "");
    }
  }, [item]);

  if (!isOpen || !item) return null;

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) setImageUrl(url);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim() || !price || !category) {
      toast.error("Please fill all required fields");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.updateItem(item._id, {
        name: name.trim(),
        price: Number(price),
        category,
        description: description.trim() || undefined,
        status,
        image: imageUrl || undefined,
        is_veg: isVeg,
        ...(isRestaurant ? { variants: toVariants(variants), add_ons: toAddOns(addOns) } : {}),
        free_delivery: freeDelivery,
        offer_type: offerOn ? "percent" : "none",
        discount_percent: offerOn ? Math.min(90, Math.max(0, parseFloat(discountPct) || 0)) : 0,
      });
      toast.success("Item updated successfully");
      onSuccess();
      onClose();
    } catch {
      toast.error("Failed to update item");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Edit Menu Item</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Category *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.category_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Price *</label>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} min="0" step="0.01" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" rows={2} className="w-full px-3 py-2.5 text-sm" />
          </div>
          {item.is_combo && (
            <p className="text-xs text-subtle bg-coral/5 border border-coral/20 rounded-lg px-3 py-2">
              Combo of {(item.combo_items ?? []).length} items. Contents are fixed at creation.
            </p>
          )}
          {isRestaurant && (
            <VariantAddOnEditor variants={variants} addOns={addOns} onVariantsChange={setVariants} onAddOnsChange={setAddOns} />
          )}
          <div className="flex items-center gap-2">
            <input type="checkbox" id="edit-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="edit-status" className="text-sm text-heading">Active</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="edit-veg" checked={isVeg} onChange={(e) => setIsVeg(e.target.checked)} className="w-4 h-4 accent-green-600" />
            <label htmlFor="edit-veg" className="text-sm text-heading">Veg (off = non-veg)</label>
          </div>
          <div className="border border-card-border rounded-lg p-3 space-y-3">
            <p className="text-sm font-medium text-heading">Online offers <span className="text-xs font-normal text-subtle">(app only, POS ignores)</span></p>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-sm text-heading">Free delivery</span>
              <button
                type="button"
                role="switch"
                aria-checked={freeDelivery}
                onClick={() => setFreeDelivery((v) => !v)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${freeDelivery ? "bg-green-500" : "bg-gray-300"}`}
              >
                <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${freeDelivery ? "translate-x-4.5" : "translate-x-0.5"}`} />
              </button>
            </label>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="edit-discount" className="text-sm text-heading">Discount</label>
              <button
                type="button"
                role="switch"
                aria-checked={offerOn}
                onClick={() => setOfferOn((v) => !v)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${offerOn ? "bg-green-500" : "bg-gray-300"}`}
              >
                <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${offerOn ? "translate-x-4.5" : "translate-x-0.5"}`} />
              </button>
            </div>
            {offerOn && (
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="edit-discount" className="text-sm text-subtle">Discount %</label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-subtle">
                    {(parseFloat(price) || 0) > 0 && (parseFloat(discountPct) || 0) > 0
                      ? `-${formatCurrency(((parseFloat(price) || 0) * Math.min(90, Math.max(0, parseFloat(discountPct) || 0))) / 100)}`
                      : ""}
                  </span>
                  <input
                    id="edit-discount"
                    type="number"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    placeholder="0"
                    min="0"
                    max="90"
                    className="w-20 px-2 py-1.5 text-sm border border-card-border rounded-lg text-right"
                  />
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Image</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">{uploading ? "Uploading..." : "Change image"}</span>
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            {imageUrl && <img src={imageUrl} alt="Preview" className="mt-2 w-16 h-16 rounded-lg object-cover" />}
          </div>
          <button type="submit" disabled={isLoading || uploading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
