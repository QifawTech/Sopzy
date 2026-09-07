import { useState, useEffect, useCallback } from "react";
import { Download } from "lucide-react";
import * as XLSX from "xlsx";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { DateFilter } from "@/components/store-admin/dashboard/DateFilter";
import { StatsCards } from "@/components/store-admin/dashboard/StatsCards";
import { TopSellingItems } from "@/components/store-admin/dashboard/TopSellingItems";
import { OrderTypeSplit } from "@/components/store-admin/dashboard/OrderTypeSplit";
import { PaymentMethodSplit } from "@/components/store-admin/dashboard/PaymentMethodSplit";
import { CashUpiSummaryCards } from "@/components/store-admin/dashboard/CashUpiSummaryCards";
import { DailyTrendChart } from "@/components/store-admin/dashboard/DailyTrendChart";
import { HourlyChart } from "@/components/store-admin/dashboard/HourlyChart";
import { dashboardApi } from "@/lib/api";
import type { DashboardAnalytics } from "@/types";

function formatHour(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const todayStr = formatLocalDate(new Date());
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchAnalytics = useCallback(async (start: string, end: string): Promise<void> => {
    if (!storeId || !start || !end) return;
    setIsLoading(true);
    try {
      const data = await dashboardApi.getAnalytics(storeId, start, end);
      setAnalytics(data);
    } catch {
      setAnalytics(null);
    } finally {
      setIsLoading(false);
    }
  }, [storeId]);

  useEffect(() => {
    fetchAnalytics(startDate, endDate);
  }, [startDate, endDate, fetchAnalytics]);

  const handleRangeChange = (start: string, end: string): void => {
    setStartDate(start);
    setEndDate(end);
  };

  const isMultiDay = startDate !== endDate;

  const handleExport = (): void => {
    if (!analytics) return;
    const storeName = localStorage.getItem("store_name") || "Store";
    const wb = XLSX.utils.book_new();

    const summaryData = [
      ["Sales Report"],
      [`Store: ${storeName}`],
      [`Period: ${startDate} to ${endDate}`],
      [],
      ["Metric", "Value"],
      ["Total Orders", analytics.summary.orders_count],
      ["Total Sales", analytics.summary.total_sales],
      ["Average Order Value", analytics.summary.average_order_value],
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    summarySheet["!cols"] = [{ wch: 30 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

    if (analytics.top_selling_items.length > 0) {
      const topItemsData = [
        ["Item Name", "Quantity Sold", "Total Sales"],
        ...analytics.top_selling_items.map((item) => [item.item_name, item.quantity_sold, item.revenue]),
      ];
      const topItemsSheet = XLSX.utils.aoa_to_sheet(topItemsData);
      topItemsSheet["!cols"] = [{ wch: 30 }, { wch: 15 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, topItemsSheet, "Top Selling Items");
    }

    if (analytics.order_type_split.length > 0) {
      const orderTypeData = [
        ["Order Type", "Orders Count", "Total Sales"],
        ...analytics.order_type_split.map((item) => [item.order_type, item.count, item.total]),
      ];
      const orderTypeSheet = XLSX.utils.aoa_to_sheet(orderTypeData);
      orderTypeSheet["!cols"] = [{ wch: 15 }, { wch: 15 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, orderTypeSheet, "Order Breakdown");
    }

    if (analytics.payment_method_split.length > 0) {
      const paymentData = [
        ["Payment Method", "Orders Count", "Total Sales"],
        ...analytics.payment_method_split.map((item) => [item.payment_method, item.count, item.total]),
      ];
      const paymentSheet = XLSX.utils.aoa_to_sheet(paymentData);
      paymentSheet["!cols"] = [{ wch: 18 }, { wch: 15 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, paymentSheet, "Payment Breakdown");
    }

    if (analytics.daily_trend.length > 1) {
      const dailyData = [
        ["Date", "Orders Count", "Total Sales"],
        ...analytics.daily_trend.map((day) => [day.date, day.orders_count, day.total_sales]),
      ];
      const dailySheet = XLSX.utils.aoa_to_sheet(dailyData);
      dailySheet["!cols"] = [{ wch: 15 }, { wch: 12 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, dailySheet, "Daily Trend");
    }

    if (analytics.hourly_distribution.length > 0) {
      const hourlyData = [
        ["Hour", "Orders Count", "Total Sales"],
        ...analytics.hourly_distribution.map((h) => [formatHour(h.hour), h.orders_count, h.total_sales]),
      ];
      const hourlySheet = XLSX.utils.aoa_to_sheet(hourlyData);
      hourlySheet["!cols"] = [{ wch: 10 }, { wch: 15 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, hourlySheet, "Hourly Distribution");
    }

    XLSX.writeFile(wb, `${storeName}-sales-report_${startDate}_${endDate}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Dashboard" }]} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-heading">Dashboard</h1>
        <div className="flex items-center gap-2">
          <DateFilter onRangeChange={handleRangeChange} />
          <button
            onClick={handleExport}
            disabled={!analytics}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50 transition-colors"
          >
            <Download size={15} />
            Export
          </button>
        </div>
      </div>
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
