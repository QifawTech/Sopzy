import { useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { useCreateStorePage, useUpdateStorePage } from "@/lib/queries";
import type { StorePage } from "@/types";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

interface EditorFormProps {
  existing: StorePage | null;
}

function EditorForm({ existing }: EditorFormProps) {
  const navigate = useNavigate();
  const storeId = localStorage.getItem("store_id") || "";
  const createMutation = useCreateStorePage();
  const updateMutation = useUpdateStorePage();

  const [title, setTitle] = useState(existing?.title ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [slugDirty, setSlugDirty] = useState(!!existing);
  const [content, setContent] = useState(existing?.content ?? "");
  const [status, setStatus] = useState(existing?.status ?? true);

  const computedSlug = useMemo(() => (slugDirty ? slug : slugify(title)), [slug, slugDirty, title]);

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const finalSlug = computedSlug.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle) {
      toast.error("Title is required");
      return;
    }
    if (!finalSlug || !SLUG_PATTERN.test(finalSlug)) {
      toast.error("Slug must be lowercase letters, numbers, and hyphens only");
      return;
    }
    if (!trimmedContent) {
      toast.error("Content is required");
      return;
    }

    try {
      if (existing) {
        await updateMutation.mutateAsync({
          pageId: existing._id,
          data: { title: trimmedTitle, slug: finalSlug, content, status },
        });
        toast.success("Page updated");
      } else {
        await createMutation.mutateAsync({
          storeId,
          data: { title: trimmedTitle, slug: finalSlug, content, status },
        });
        toast.success("Page created");
      }
      navigate("/store-admin/pages");
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to save page";
      toast.error(message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-card-border p-6 space-y-5">
      <div>
        <label className="block text-sm font-medium text-heading mb-1.5">Title *</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. About Us"
          className="w-full px-3 py-2.5 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-heading mb-1.5">Slug *</label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-subtle">/page/</span>
          <input
            type="text"
            value={computedSlug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugDirty(true);
            }}
            placeholder="about-us"
            className="flex-1 px-3 py-2.5 text-sm font-mono"
          />
        </div>
        <p className="text-xs text-subtle mt-1.5">
          Lowercase letters, numbers, and hyphens only. Auto-generated from title.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-heading mb-1.5">Content *</label>
        <RichTextEditor
          value={content}
          onChange={setContent}
          placeholder="Start writing your page content..."
        />
      </div>

      <div className="flex items-center justify-between border-t border-card-border pt-4">
        <label className="flex items-center gap-3 cursor-pointer">
          <button
            type="button"
            onClick={() => setStatus((s) => !s)}
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 ${
              status ? "bg-green-500" : "bg-gray-300"
            }`}
            aria-label={status ? "Unpublish" : "Publish"}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${
                status ? "translate-x-4.5" : "translate-x-0.5"
              }`}
            />
          </button>
          <span className="text-sm text-heading font-medium">
            {status ? "Published" : "Draft"}
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/store-admin/pages")}
            disabled={isSubmitting}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
          >
            {isSubmitting && <Loader2 size={14} className="animate-spin" />}
            {existing ? "Save Changes" : "Create Page"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function PageEditorPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const isEdit = !!id;
  const stateExisting = (location.state as { page?: StorePage } | null)?.page ?? null;

  if (isEdit && !stateExisting) {
    return <Navigate to="/store-admin/pages" replace />;
  }

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb
        items={[
          { label: localStorage.getItem("store_name") || "Store" },
          { label: "Pages", path: "/store-admin/pages" },
          { label: isEdit ? "Edit Page" : "New Page" },
        ]}
      />
      <h1 className="text-2xl font-semibold text-heading">
        {isEdit ? "Edit Page" : "New Page"}
      </h1>

      <EditorForm key={stateExisting?._id ?? "new"} existing={stateExisting} />
    </div>
  );
}
