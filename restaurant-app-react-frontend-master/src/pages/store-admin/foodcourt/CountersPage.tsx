import { useEffect, useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtCounter } from "@/lib/api";
import { handleImageUpload } from "@/lib/upload";

export default function CountersPage() {
  const hallId = localStorage.getItem("store_id") || "";
  const hallName = localStorage.getItem("store_name") || "Food Court";
  const [counters, setCounters] = useState<FoodCourtCounter[]>([]);
  const [requests, setRequests] = useState<FoodCourtCounter[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", admin_username: "", admin_password: "", revenue_percent: 10 });
  const [logo, setLogo] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [percents, setPercents] = useState<Record<string, number>>({});

  const load = (): void => {
    setLoading(true);
    Promise.all([foodcourtApi.counters(hallId), foodcourtApi.requests(hallId)])
      .then(([c, r]) => {
        setCounters(c.filter((x) => x.approval === "active"));
        setRequests(r);
        const p: Record<string, number> = {};
        r.forEach((x) => { p[x.id] = 10; });
        setPercents(p);
      })
      .catch(() => toast.error("Failed to load counters"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [hallId]);

  const create = async (): Promise<void> => {
    if (!form.name.trim() || !form.admin_username.trim() || !form.admin_password) {
      toast.error("Name, username, password required");
      return;
    }
    setSaving(true);
    try {
      await foodcourtApi.createCounter(hallId, { ...form, logo: logo || undefined });
      toast.success("Counter created");
      setShowAdd(false);
      setForm({ name: "", email: "", phone: "", admin_username: "", admin_password: "", revenue_percent: 10 });
      setLogo("");
      load();
    } catch {
      toast.error("Create failed");
    } finally {
      setSaving(false);
    }
  };

  const onLogo = async (f: File | undefined): Promise<void> => {
    if (!f) return;
    setUploading(true);
    try {
      const url = await handleImageUpload(f, () => {});
      if (url) setLogo(url);
    } catch {
      toast.error("Logo upload failed");
    } finally {
      setUploading(false);
    }
  };

  const approve = async (id: string): Promise<void> => {
    try {
      await foodcourtApi.approve(hallId, id, percents[id] ?? 10);
      toast.success("Counter approved");
      load();
    } catch {
      toast.error("Approve failed");
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: hallName }, { label: "Counters" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Counters ({counters.length})</h1>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg">
          <Plus size={16} /> Add Counter
        </button>
      </div>
      {requests.length > 0 && (
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-xl space-y-2">
          <p className="text-sm font-bold text-heading">Join requests ({requests.length}) — set % and approve</p>
          {requests.map((r) => (
            <div key={r.id} className="flex items-center gap-2">
              <p className="text-sm text-heading flex-1">{r.name}</p>
              <input
                type="number" min={0} max={100}
                value={percents[r.id] ?? 10}
                onChange={(e) => setPercents((p) => ({ ...p, [r.id]: Number(e.target.value) }))}
                className="w-20 px-2 py-1.5 text-sm border border-card-border rounded-lg"
              />
              <span className="text-xs text-subtle">%</span>
              <button onClick={() => approve(r.id)} className="px-3 py-1.5 text-xs font-bold rounded-lg bg-green-600 text-white">Approve</button>
            </div>
          ))}
        </div>
      )}
      {counters.length === 0 && requests.length === 0 && <p className="text-sm text-subtle text-center py-10">No counters yet.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {counters.map((c) => (
          <div key={c.id} className="p-4 bg-white rounded-xl border border-card-border flex items-center gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-heading">{c.name}</p>
              <p className="text-xs text-subtle">Hall cut {c.revenue_percent}%</p>
            </div>
          </div>
        ))}
      </div>
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-3">
            <h2 className="text-lg font-semibold text-heading">Add Counter (% now)</h2>
            <div className="flex items-center gap-3">
              {logo ? (
                <img src={logo} alt="" className="w-14 h-14 rounded-xl object-cover border border-card-border" />
              ) : (
                <label className="w-14 h-14 rounded-xl border-2 border-dashed border-card-border flex items-center justify-center cursor-pointer text-xs text-subtle">
                  {uploading ? "..." : "Logo"}
                  <input type="file" accept="image/*" onChange={(e) => onLogo(e.target.files?.[0])} className="hidden" />
                </label>
              )}
              <p className="text-xs text-subtle flex-1">Counter logo shows in app + bills.</p>
            </div>
            {(["name", "email", "phone", "admin_username", "admin_password"] as const).map((f) => (
              <input
                key={f}
                type={f === "admin_password" ? "password" : "text"}
                value={form[f]}
                onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                placeholder={f.replace("_", " ")}
                className="w-full px-3 py-2.5 border border-card-border rounded-lg text-sm"
              />
            ))}
            <div className="flex items-center gap-2">
              <label className="text-sm text-heading flex-1">Hall %</label>
              <input type="number" min={0} max={100} value={form.revenue_percent} onChange={(e) => setForm({ ...form, revenue_percent: Number(e.target.value) })} className="w-24 px-3 py-2.5 border border-card-border rounded-lg text-sm" />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowAdd(false)} className="flex-1 px-4 py-2.5 border border-card-border rounded-lg text-sm">Cancel</button>
              <button onClick={create} disabled={saving} className="flex-1 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg disabled:opacity-50">
                {saving ? "Saving..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
