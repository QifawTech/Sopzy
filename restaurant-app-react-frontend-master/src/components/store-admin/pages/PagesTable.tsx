import { useState } from "react";
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { storePageApi } from "@/lib/api";
import type { StorePage } from "@/types";

interface PagesTableProps {
  pages: StorePage[];
  onRefresh: () => void;
}

export function PagesTable({ pages, onRefresh }: PagesTableProps) {
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState<StorePage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  const toggleStatus = async (page: StorePage): Promise<void> => {
    setTogglingIds((prev) => new Set(prev).add(page._id));
    try {
      await storePageApi.update(page._id, { status: !page.status });
      toast.success(`${page.title} ${page.status ? "unpublished" : "published"}`);
      onRefresh();
    } catch {
      toast.error("Failed to update status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(page._id);
        return next;
      });
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await storePageApi.delete(deleteTarget._id);
      toast.success(`${deleteTarget.title} deleted`);
      setDeleteTarget(null);
      onRefresh();
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to delete page";
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Title</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Slug</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pages.map((page) => (
              <tr key={page._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{page.title}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">/{page.slug}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleStatus(page)}
                      disabled={togglingIds.has(page._id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                        page.status ? "bg-green-500" : "bg-gray-300"
                      }`}
                      aria-label={`${page.status ? "Unpublish" : "Publish"} ${page.title}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${
                          page.status ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                    <span className={`text-xs font-medium ${page.status ? "text-green-700" : "text-red-700"}`}>
                      {page.status ? "Published" : "Draft"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {/* {page.status && storeName && (
                      <a
                        href={`/shop/${storeName}/page/${page.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                        title="View public page"
                      >
                        <ExternalLink size={16} />
                      </a>
                    )} */}
                    <button
                      onClick={() => navigate(`/store-admin/pages/${page._id}/edit`, { state: { page } })}
                      className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                      title="Edit"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(page)}
                      className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {pages.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-subtle text-sm">
                  No pages yet. Create your first page to display in your shop footer.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => !isDeleting && setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-heading">Delete Page</h3>
            <p className="mt-2 text-sm text-subtle">
              Are you sure you want to delete{" "}
              <span className="font-medium text-heading">{deleteTarget.title}</span>? This action cannot be undone.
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
