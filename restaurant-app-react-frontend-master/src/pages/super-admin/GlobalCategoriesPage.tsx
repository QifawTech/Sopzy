import { useEffect, useState } from "react";
import { Plus, Loader2, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { globalCategoryApi, type GlobalCategory } from "@/lib/api";
import { uploadImageFile } from "@/lib/upload";

export default function GlobalCategoriesPage() {
  const [cats, setCats] = useState<GlobalCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<GlobalCategory | null>(null);
  const [name, setName] = useState("");
  const [image, setImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = (): void => {
    setLoading(true);
    globalCategoryApi.adminList()
      .then(setCats)
      .catch(() => toast.error("Failed to load categories"))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const openAdd = (): void => {
    setEditing(null);
    setName("");
    setImage("");
    setShowAdd(true);
  };

  const openEdit = (c: GlobalCategory): void => {
    setEditing(c);
    setName(c.name);
    setImage(c.image ?? "");
    setShowAdd(true);
  };

  const onFile = async (f: File | undefined): Promise<void> => {
    if (!f) return;
    setUploading(true);
    try {
      setImage(await uploadImageFile(f));
    } catch {
      toast.error("Photo upload failed");
    } finally {
      setUploading(false);
    }
  };

  const onSave = async (): Promise<void> => {
    if (!name.trim()) {
      toast.error("Name required");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await globalCategoryApi.update(editing.id, { name: name.trim(), image: image || null });
        toast.success("Category updated");
      } else {
        await globalCategoryApi.create({ name: name.trim(), image: image || null });
        toast.success("Category created");
      }
      setShowAdd(false);
      load();
    } catch {
      toast.error("Save failed");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (id: string): Promise<void> => {
    if (!confirm("Delete this category?")) return;
    try {
      await globalCategoryApi.remove(id);
      toast.success("Category deleted");
      load();
    } catch {
      toast.error("Delete failed");
    }
  };

  const onToggle = async (c: GlobalCategory): Promise<void> => {
    try {
      await globalCategoryApi.update(c.id, { active: !c.active });
      load();
    } catch {
      toast.error("Update failed");
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Categories" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Global Categories</h1>
          <p className="text-sm text-subtle mt-1">Chips on customer home. Tap shows matching dishes.</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Add Category
        </button>
      </div>
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : cats.length === 0 ? (
        <p className="text-sm text-subtle text-center py-10">No categories yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cats.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-card-border overflow-hidden">
              {c.image && <img src={c.image} alt={c.name} className="w-full h-36 object-cover" />}
              <div className="p-4 flex items-center gap-2">
                <p className="text-sm font-semibold text-heading flex-1 truncate">{c.name}</p>
                {!c.active && <span className="text-xs text-subtle">Hidden</span>}
                <button onClick={() => onToggle(c)} className="text-xs px-2 py-1 rounded-lg border border-card-border text-subtle">
                  {c.active ? "Hide" : "Show"}
                </button>
                <button onClick={() => openEdit(c)} className="p-1.5 text-heading hover:bg-gray-100 rounded-lg">
                  <Pencil size={15} />
                </button>
                <button onClick={() => onDelete(c.id)} className="p-1.5 text-danger hover:bg-red-50 rounded-lg">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold text-heading">{editing ? "Edit Category" : "Add Category"}</h2>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name — Pizza, Biriyani..."
              className="w-full px-3 py-2.5 border border-card-border rounded-lg text-sm"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onFile(e.target.files?.[0])}
              className="w-full text-sm"
            />
            {uploading && <p className="text-xs text-subtle">Uploading...</p>}
            {image && <img src={image} alt="" className="w-full h-36 object-cover rounded-lg" />}
            <div className="flex gap-2">
              <button onClick={() => setShowAdd(false)} className="flex-1 px-4 py-2.5 border border-card-border rounded-lg text-sm">
                Cancel
              </button>
              <button
                onClick={onSave}
                disabled={saving || uploading}
                className="flex-1 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
