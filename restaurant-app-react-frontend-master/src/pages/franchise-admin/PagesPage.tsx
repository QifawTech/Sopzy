import { useState } from "react";
import { Eye, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { StorePage } from "@/types";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

export default function PagesPage() {
  const store = useFranchiseStore();
  const [preview, setPreview] = useState<StorePage | null>(null);
  const featureDisabled = store.pages_enabled === false;

  const { data, isLoading, error } = useQuery({
    queryKey: ["franchise-admin", "pages", store._id],
    queryFn: () => franchiseAdminApi.getPages(store._id),
    enabled: !featureDisabled,
  });

  if (featureDisabled) {
    return (
      <div className="rounded-xl border border-card-border bg-white p-8 text-center text-sm text-subtle">
        Pages is not enabled for this store.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  const pages = data ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-heading">Pages</h1>
        <p className="text-sm text-subtle mt-1">Custom pages shown in {store.name}'s shop footer.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load pages.")}
        </div>
      )}

      <div className="bg-white rounded-xl border border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Title</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Slug</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Updated</th>
                <th className="text-right text-xs font-medium text-subtle px-5 py-3">View</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((page) => (
                <tr key={page._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                  <td className="px-5 py-3.5 text-sm font-medium text-heading">{page.title}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">/{page.slug}</td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${page.status ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                      {page.status ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-subtle whitespace-nowrap">
                    {page.updated_at ? formatDate(page.updated_at) : "-"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => setPreview(page)}
                      className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex"
                      title="Preview page"
                    >
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {pages.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-subtle text-sm">No pages found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreview(null)}>
          <div className="w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-xl bg-white border border-card-border" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-card-border flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-heading">{preview.title}</h3>
                <p className="text-xs text-subtle mt-0.5">/{preview.slug} · {preview.status ? "Published" : "Draft"}</p>
              </div>
              <button onClick={() => setPreview(null)} className="text-sm text-subtle hover:text-heading">Close</button>
            </div>
            <div className="px-5 py-4 text-sm text-heading whitespace-pre-wrap leading-relaxed">
              {preview.content || "No content."}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
