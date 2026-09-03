import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { Pagination } from "@/components/shared/Pagination";
import { ScreensTable } from "@/components/store-admin/screens/ScreensTable";
import { ScreenFormDialog } from "@/components/store-admin/screens/ScreenFormDialog";
import { useTheatreScreensAdmin, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import type { TheatreScreen } from "@/types";

export default function ScreensPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [dialogState, setDialogState] = useState<{ open: boolean; screen: TheatreScreen | null }>({
    open: false,
    screen: null,
  });
  const { data, isLoading } = useTheatreScreensAdmin(storeId, page, pageSize);

  const screens = data?.items ?? [];
  const total = data?.total ?? 0;

  if (isLoading && screens.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Screens" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Screens</h1>
          <p className="text-sm text-subtle mt-1">
            Configure the screens customers can choose when ordering for seat delivery.
          </p>
        </div>
        <button
          onClick={() => setDialogState({ open: true, screen: null })}
          className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
        >
          <Plus size={16} /> New Screen
        </button>
      </div>
      <ScreensTable screens={screens} onEdit={(screen) => setDialogState({ open: true, screen })} />
      <Pagination
        page={page}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />

      {dialogState.open && (
        <ScreenFormDialog
          storeId={storeId}
          screen={dialogState.screen}
          onClose={() => setDialogState({ open: false, screen: null })}
        />
      )}
    </div>
  );
}
