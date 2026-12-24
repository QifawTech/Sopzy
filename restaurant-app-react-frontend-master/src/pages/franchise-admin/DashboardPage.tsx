import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { DateFilter } from "@/components/store-admin/dashboard/DateFilter";
import { StatsCards } from "@/components/store-admin/dashboard/StatsCards";
import { TopSellingItems } from "@/components/store-admin/dashboard/TopSellingItems";
import { OrderTypeSplit } from "@/components/store-admin/dashboard/OrderTypeSplit";
import { PaymentMethodSplit } from "@/components/store-admin/dashboard/PaymentMethodSplit";
import { CashUpiSummaryCards } from "@/components/store-admin/dashboard/CashUpiSummaryCards";
import { DailyTrendChart } from "@/components/store-admin/dashboard/DailyTrendChart";
import { HourlyChart } from "@/components/store-admin/dashboard/HourlyChart";
import { franchiseAdminApi } from "@/lib/api";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const store = useFranchiseStore();
  const today = formatLocalDate(new Date());
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["franchise-admin", "dashboard", store._id, startDate, endDate],
    queryFn: () => franchiseAdminApi.getDashboard(store._id, startDate, endDate),
    enabled: !!startDate && !!endDate && startDate <= endDate,
  });

  const analytics = data?.analytics ?? null;
  const isMultiDay = startDate !== endDate;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Dashboard</h1>
          <p className="text-sm text-subtle mt-1">Sales overview for {store.name}.</p>
        </div>
        <div className="flex items-center gap-2">
          {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
          <DateFilter
            onRangeChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load dashboard.")}
        </div>
      )}

      <StatsCards summary={analytics?.summary ?? null} isLoading={isLoading} />

      {analytics && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <TopSellingItems items={analytics.top_selling_items} />
            <OrderTypeSplit data={analytics.order_type_split} />
            <PaymentMethodSplit data={analytics.payment_method_split} />
          </div>
          {analytics.cash_upi_split && (
            <CashUpiSummaryCards
              cashTotal={analytics.cash_upi_split.cash_total}
              upiTotal={analytics.cash_upi_split.upi_total}
            />
          )}
          {isMultiDay && analytics.daily_trend.length > 1 && (
            <DailyTrendChart data={analytics.daily_trend} />
          )}
          <HourlyChart data={analytics.hourly_distribution} />
        </>
      )}
    </div>
  );
}
