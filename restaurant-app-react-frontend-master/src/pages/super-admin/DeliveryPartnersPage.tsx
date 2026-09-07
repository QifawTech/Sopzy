import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Eye, User } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { DeliveryPartnersTable } from "@/components/super-admin/delivery-partners/DeliveryPartnersTable";
import { Pagination } from "@/components/shared/Pagination";
import { useDeliveryPartners, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import type { DeliveryPartner } from "@/types";

export default function DeliveryPartnersPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, isLoading } = useDeliveryPartners(page, pageSize);

  const partners = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleView = (partner: DeliveryPartner) => {
    navigate(`/admin/delivery-partners/${partner.id}`);
  };

  if (isLoading && partners.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Delivery Partners" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Delivery Partners</h1>
          <p className="text-sm text-subtle mt-1">
            {total} total {total === 1 ? "partner" : "partners"} registered
          </p>
        </div>
      </div>
      <DeliveryPartnersTable partners={partners} onView={handleView} />
      <Pagination
        page={page}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
