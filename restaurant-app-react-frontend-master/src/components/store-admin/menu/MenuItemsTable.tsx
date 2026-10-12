import { useState } from "react";
import { Pencil, Trash2, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import { menuApi } from "@/lib/api";
import type { MenuItem, MenuCategory } from "@/types";

interface MenuItemsTableProps {
  items: MenuItem[];
  categories: MenuCategory[];
  onEdit: (item: MenuItem) => void;
  onRefresh: () => void;
  bulkMode: boolean;
  onBulkModeChange: (on: boolean) => void;
}

// Owner call: Free Delivery column hidden for now. Flip true to show again.
const SHOW_FREE_DELIVERY = false;

// Per-dish online offers. Free delivery + discount % save straight to the
// dish. App shows strikeout price + FREE tag. POS ignores these.
// One switch look everywhere in this table: status, free, offers.
const switchTrack = (on: boolean): string =>
  `relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${on ? "bg-green-500" : "bg-gray-300"}`;
const switchKnob = (on: boolean): string =>
  `pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out ${on ? "translate-x-4.5" : "translate-x-0.5"}`;

function FreeCell({ item, busy, setBusy, onRefresh }: { item: MenuItem; busy: boolean; setBusy: (on: boolean) => void; onRefresh: () => void }) {
  const saveFree = async (next: boolean): Promise<void> => {
    setBusy(true);
    try {
      await menuApi.updateItem(item._id, { free_delivery: next });
      toast.success(`${item.name} free delivery ${next ? "on" : "off"}`);
      onRefresh();
    } catch {
      toast.error("Failed to save free delivery");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!item.free_delivery}
      aria-label={`Free delivery ${item.name}`}
      disabled={busy}
      onClick={() => saveFree(!item.free_delivery)}
      className={switchTrack(!!item.free_delivery)}
    >
      <span className={switchKnob(!!item.free_delivery)} />
    </button>
  );
}

function DiscountCell({ item, busy, setBusy, onRefresh }: { item: MenuItem; busy: boolean; setBusy: (on: boolean) => void; onRefresh: () => void }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasDiscount = (item.discount_percent ?? 0) > 0;

  const turnOff = async (): Promise<void> => {
    setBusy(true);
    try {
      await menuApi.updateItem(item._id, { discount_percent: 0 });
      toast.success(`${item.name} discount off`);
      onRefresh();
    } catch {
      toast.error("Failed to save discount");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={hasDiscount}
        aria-label={`Discount ${item.name}`}
        disabled={busy}
        onClick={() => { if (hasDiscount) turnOff(); else setDialogOpen(true); }}
        className={switchTrack(hasDiscount)}
      >
        <span className={switchKnob(hasDiscount)} />
      </button>
      {hasDiscount && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          disabled={busy}
          className="text-xs font-semibold text-heading hover:text-coral disabled:opacity-50"
        >
          {item.discount_percent}%
        </button>
      )}
      {dialogOpen && (
        <DiscountDialog
          item={item}
          busy={busy}
          setBusy={setBusy}
          onClose={() => setDialogOpen(false)}
          onSaved={() => { setDialogOpen(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

function BogoCell({ item, busy, setBusy, onRefresh }: { item: MenuItem; busy: boolean; setBusy: (on: boolean) => void; onRefresh: () => void }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const hasBogo = item.offer_type === "bogo";

  const turnOff = async (): Promise<void> => {
    setBusy(true);
    try {
      await menuApi.updateItem(item._id, { offer_type: "none" });
      toast.success(`${item.name} buy-get off`);
      onRefresh();
    } catch {
      toast.error("Failed to save offer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={hasBogo}
        aria-label={`Buy get ${item.name}`}
        disabled={busy}
        onClick={() => { if (hasBogo) turnOff(); else setDialogOpen(true); }}
        className={switchTrack(hasBogo)}
      >
        <span className={switchKnob(hasBogo)} />
      </button>
      {hasBogo && (
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          disabled={busy}
          className="text-xs font-semibold text-heading hover:text-coral disabled:opacity-50"
        >
          {`B${item.bogo_buy_x || 0}G${item.bogo_get_y || 0}`}
        </button>
      )}
      {dialogOpen && (
        <BogoDialog
          item={item}
          busy={busy}
          setBusy={setBusy}
          onClose={() => setDialogOpen(false)}
          onSaved={() => { setDialogOpen(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

function BogoDialog({ item, busy, setBusy, onClose, onSaved }: { item: MenuItem; busy: boolean; setBusy: (on: boolean) => void; onClose: () => void; onSaved: () => void }) {
  const [buyX, setBuyX] = useState<string>(item.bogo_buy_x ? String(item.bogo_buy_x) : "2");
  const [getY, setGetY] = useState<string>(item.bogo_get_y ? String(item.bogo_get_y) : "1");
  const xNum = Math.min(10, Math.max(1, parseInt(buyX) || 0));
  const yNum = Math.min(10, Math.max(1, parseInt(getY) || 0));

  const handleSave = async (): Promise<void> => {
    if (xNum < 1 || yNum < 1) {
      toast.error("Enter buy X and get Y");
      return;
    }
    setBusy(true);
    try {
      await menuApi.updateItem(item._id, { offer_type: "bogo", bogo_buy_x: xNum, bogo_get_y: yNum });
      toast.success(`${item.name} buy ${xNum} get ${yNum}`);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to save offer";
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-card-border">
          <div>
            <h3 className="text-sm font-semibold text-heading">Buy Get Free</h3>
            <p className="text-xs text-subtle mt-0.5">{item.name} · {formatCurrency(item.price)}</p>
          </div>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading text-xl leading-none">×</button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <label className="block text-xs text-subtle mb-1">Buy</label>
              <input
                autoFocus
                type="number"
                value={buyX}
                onChange={(e) => setBuyX(e.target.value)}
                min="1"
                max="10"
                className="w-full px-3 py-2 text-sm border border-card-border rounded-lg text-right"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs text-subtle mb-1">Get free</label>
              <input
                type="number"
                value={getY}
                onChange={(e) => setGetY(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleSave(); }}
                min="1"
                max="10"
                className="w-full px-3 py-2 text-sm border border-card-border rounded-lg text-right"
              />
            </div>
          </div>
          <div className="text-sm bg-muted-bg rounded-lg px-3 py-2.5">
            <span className="text-subtle">Pay {xNum}, get {yNum} free · same size · max 5 free</span>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-card-border flex gap-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={busy}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function DiscountDialog({ item, busy, setBusy, onClose, onSaved }: { item: MenuItem; busy: boolean; setBusy: (on: boolean) => void; onClose: () => void; onSaved: () => void }) {
  const [pct, setPct] = useState<string>(item.discount_percent ? String(item.discount_percent) : "");
  const pctNum = Math.min(90, Math.max(0, parseFloat(pct) || 0));
  const liveRs = (item.price * pctNum) / 100;
  const finalRs = item.price - liveRs;

  const handleSave = async (): Promise<void> => {
    if (pct.trim() === "" || pctNum <= 0) {
      toast.error("Enter discount % above 0");
      return;
    }
    setBusy(true);
    try {
      await menuApi.updateItem(item._id, { discount_percent: pctNum });
      toast.success(`${item.name} ${pctNum}% off`);
      onSaved();
    } catch (err) {
      const message = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to save discount";
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-card-border">
          <div>
            <h3 className="text-sm font-semibold text-heading">Discount</h3>
            <p className="text-xs text-subtle mt-0.5">{item.name} · {formatCurrency(item.price)}</p>
          </div>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading text-xl leading-none">×</button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm text-heading">Discount %</label>
            <input
              autoFocus
              type="number"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleSave(); }}
              placeholder="0"
              min="0"
              max="90"
              className="w-24 px-3 py-2 text-sm border border-card-border rounded-lg text-right"
            />
          </div>
          <div className="flex items-center justify-between text-sm bg-muted-bg rounded-lg px-3 py-2.5">
            <span className="text-subtle">Customer pays</span>
            <span className="font-semibold text-heading">
              {pctNum > 0 ? <><span className="line-through font-normal text-subtle mr-2">{formatCurrency(item.price)}</span>{formatCurrency(finalRs)} <span className="text-coral">(-{formatCurrency(liveRs)})</span></> : formatCurrency(item.price)}
            </span>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-card-border flex gap-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={busy}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

export function MenuItemsTable({ items, categories, onEdit, onRefresh, bulkMode, onBulkModeChange }: MenuItemsTableProps) {
  const categoryMap = new Map(categories.map((c) => [c._id, c.category_name]));
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkPct, setBulkPct] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);

  const allSelected = items.length > 0 && items.every((i) => selectedIds.has(i._id));

  const toggleSelect = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (): void => {
    setSelectedIds((prev) => {
      const all = items.length > 0 && items.every((i) => prev.has(i._id));
      return all ? new Set<string>() : new Set(items.map((i) => i._id));
    });
  };

  const exitBulkMode = (): void => {
    setSelectedIds(new Set());
    setBulkPct("");
    onBulkModeChange(false);
  };

  const bulkPctNum = Math.min(90, Math.max(0, parseFloat(bulkPct) || 0));
  const canApply = selectedIds.size > 0 && bulkPct.trim() !== "" && !bulkSaving;

  const applyBulkDiscount = async (pct: number): Promise<void> => {
    if (selectedIds.size === 0) {
      toast.error("Select dishes first");
      return;
    }
    setBulkSaving(true);
    try {
      const ids = [...selectedIds];
      for (const id of ids) {
        await menuApi.updateItem(id, { discount_percent: pct });
      }
      toast.success(pct > 0 ? `${pct}% off on ${ids.length} dishes` : `Discount off on ${ids.length} dishes`);
      exitBulkMode();
      onRefresh();
    } catch {
      toast.error("Bulk update failed midway");
      onRefresh();
    } finally {
      setBulkSaving(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await menuApi.deleteItem(deleteTarget._id);
      toast.success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      onRefresh();
    } catch {
      toast.error("Failed to delete item");
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleStatus = async (item: MenuItem): Promise<void> => {
    setTogglingIds((prev) => new Set(prev).add(item._id));
    try {
      await menuApi.updateItem(item._id, { status: !item.status });
      toast.success(`${item.name} ${item.status ? "disabled" : "enabled"}`);
      onRefresh();
    } catch {
      toast.error("Failed to update status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item._id);
        return next;
      });
    }
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
              <tr className="border-b border-card-border">
                {bulkMode && (
                  <th className="px-5 py-3">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      aria-label="Select all dishes"
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${allSelected ? "bg-heading border-heading text-white" : "border-card-border text-transparent hover:border-heading"}`}
                    >
                      <Check size={13} />
                    </button>
                  </th>
                )}
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Item Name</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Category</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Price</th>
                {SHOW_FREE_DELIVERY && (
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Free Delivery</th>
                )}
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Discount</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Buy Get</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
              </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item._id} className={`border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors ${selectedIds.has(item._id) ? "bg-coral/5" : ""}`}>
                {bulkMode && (
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSelect(item._id)}
                      aria-label={`Select ${item.name}`}
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${selectedIds.has(item._id) ? "bg-heading border-heading text-white" : "border-card-border text-transparent hover:border-heading"}`}
                    >
                      <Check size={13} />
                    </button>
                  </td>
                )}
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="w-10 h-10 rounded-lg object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-muted-bg" />
                    )}
                    <span className="text-sm font-medium text-heading">{item.name}</span>
                    {item.is_combo && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-coral/10 text-coral shrink-0">Combo</span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-3.5 text-sm text-subtle">{categoryMap.get(item.category) || "-"}</td>
                <td className="px-5 py-3.5 text-sm font-medium text-heading">
                  <div>{formatCurrency(item.price)}</div>
                  {(item.discount_percent ?? 0) > 0 && (
                    <div className="text-xs font-semibold text-green-700">
                      Pays {formatCurrency(item.price * (1 - Math.min(90, item.discount_percent ?? 0) / 100))}
                    </div>
                  )}
                </td>
                {SHOW_FREE_DELIVERY && (
                  <td className="px-5 py-3.5">
                    <FreeCell item={item} busy={togglingIds.has(item._id)} setBusy={(on) => setTogglingIds((prev) => {
                      const next = new Set(prev);
                      if (on) next.add(item._id); else next.delete(item._id);
                      return next;
                    })} onRefresh={onRefresh} />
                  </td>
                )}
                <td className="px-5 py-3.5">
                  <DiscountCell item={item} busy={togglingIds.has(item._id)} setBusy={(on) => setTogglingIds((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(item._id); else next.delete(item._id);
                    return next;
                  })} onRefresh={onRefresh} />
                </td>
                <td className="px-5 py-3.5">
                  <BogoCell item={item} busy={togglingIds.has(item._id)} setBusy={(on) => setTogglingIds((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(item._id); else next.delete(item._id);
                    return next;
                  })} onRefresh={onRefresh} />
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleStatus(item)}
                      disabled={togglingIds.has(item._id)}
                      className={switchTrack(item.status)}
                      aria-label={`${item.status ? "Disable" : "Enable"} ${item.name}`}
                    >
                      <span
                        className={switchKnob(item.status)}
                      />                    </button>
                    <span className={`text-xs font-medium ${item.status ? "text-green-700" : "text-red-700"}`}>
                      {item.status ? "Active" : "Inactive"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => onEdit(item)} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors">
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => setDeleteTarget(item)} className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={bulkMode ? 7 : 6} className="px-5 py-8 text-center text-subtle text-sm">No items found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {bulkMode && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 border-t border-card-border bg-muted-bg/50">
          <span className="text-sm font-medium text-heading">{selectedIds.size} selected</span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={bulkPct}
              onChange={(e) => setBulkPct(e.target.value)}
              placeholder="%"
              min="0"
              max="90"
              className="w-20 px-2 py-1.5 text-sm border border-card-border rounded-lg text-right"
            />
            <span className="text-xs text-subtle">% off selected</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => applyBulkDiscount(0)}
              disabled={bulkSaving || selectedIds.size === 0}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
            >
              Remove Discount
            </button>
            <button
              onClick={() => { setSelectedIds(new Set()); setBulkPct(""); }}
              disabled={bulkSaving}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
            >
              Clear
            </button>
            <button
              onClick={() => {
                if (bulkPct.trim() === "") {
                  toast.error("Enter % first");
                  return;
                }
                applyBulkDiscount(bulkPctNum);
              }}
              disabled={!canApply}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover disabled:opacity-50"
            >
              {bulkSaving ? "Applying..." : "Apply Discount"}
            </button>
            <button
              onClick={exitBulkMode}
              disabled={bulkSaving}
              className="px-4 py-2 text-sm font-medium rounded-lg text-subtle hover:text-heading disabled:opacity-50"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => !isDeleting && setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-heading">Delete Item</h3>
            <p className="mt-2 text-sm text-subtle">
              Are you sure you want to delete <span className="font-medium text-heading">{deleteTarget.name}</span>? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
              >
                Back
              </button>
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {isDeleting && <Loader2 size={14} className="animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
