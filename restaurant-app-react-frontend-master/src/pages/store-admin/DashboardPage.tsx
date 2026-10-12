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
import { dashboardApi, walletApi } from "@/lib/api";
import { isFoodStore } from "@/lib/storeType";
import { Navigate } from "react-router-dom";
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
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && parsed.type === "food_court") {
      return <Navigate to="/store-admin/hall" replace />;
    }
  } catch {
    // fall through to normal dashboard
  }
  const storeId = localStorage.getItem("store_id") || "";
  const todayStr = formatLocalDate(new Date());
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quota, setQuota] = useState<{ month_delivery_issued: number; month_delivery_quota: number; month_meal_issued: number; month_meal_quota: number; meal_value_burn: number } | null>(null);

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

  useEffect(() => {
    if (!storeId) return;
    walletApi.couponSummary(storeId).then(setQuota).catch(() => setQuota(null));
  }, [storeId]);

  const handleRangeChange = (start: string, end: string): void => {
    setStartDate(start);
    setEndDate(end);
  };

  const isMultiDay = startDate !== endDate;

  const handleExport = async (): Promise<void> => {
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

    try {
      const { orderApi } = await import("@/lib/api");
      const orders = await orderApi.getByDateRange(storeId, startDate, endDate);
      const currentUserId = localStorage.getItem("user_id");
      const toRow = (o: (typeof orders)[number]): (string | number)[] => {
        const dt = o.created_at ? new Date(o.created_at) : null;
        const items = o.items
          .map((i) => `${i.item_name} x${i.quantity}`)
          .join(", ");
        const type = o.restaurant_service?.method
          ? o.restaurant_service.method === "dine_in"
            ? "Dine-in"
            : o.restaurant_service.method === "takeaway"
              ? "Takeaway"
              : "Delivery"
          : o.order_type;
        return [
          o.order_id || o._id,
          dt ? dt.toLocaleDateString("en-IN") : "",
          dt ? dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "",
          type,
          items,
          o.order_total,
          o.payment_method || "",
          o.status,
          !o.taken_by || o.taken_by === currentUserId ? "Admin" : o.taken_by_name || "Staff",
        ];
      };
      const cols = [{ wch: 22 }, { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 50 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 14 }];
      const posOrders = orders.filter((o) => o.order_type !== "app");
      const appOrders = orders.filter((o) => o.order_type === "app");
      if (posOrders.length > 0) {
        const sheet = XLSX.utils.aoa_to_sheet([
          ["Order ID", "Date", "Time", "Type", "Items", "Total", "Payment", "Status", "Taken By"],
          ...posOrders.map(toRow),
        ]);
        sheet["!cols"] = cols;
        XLSX.utils.book_append_sheet(wb, sheet, "POS Orders");
      }
      if (appOrders.length > 0) {
        const sheet = XLSX.utils.aoa_to_sheet([
          ["Order ID", "Date", "Time", "Type", "Items", "Total", "Payment", "Status", "Taken By"],
          ...appOrders.map(toRow),
        ]);
        sheet["!cols"] = cols;
        XLSX.utils.book_append_sheet(wb, sheet, "Sopzy Orders");
      }
    } catch {
      // Orders sheets are bonus. Totals above still save.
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
      {isFoodStore() && quota && (
        <div className="bg-white rounded-xl border border-card-border p-5">
          <p className="text-sm font-semibold text-heading">Coupon quota this month</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm mt-3">
            <div><p className="text-subtle">Free delivery</p><p className="font-semibold text-heading">{quota.month_delivery_issued}/{quota.month_delivery_quota}</p></div>
            <div><p className="text-subtle">Meal tokens</p><p className="font-semibold text-heading">{quota.month_meal_issued}/{quota.month_meal_quota}</p></div>
            <div><p className="text-subtle">Meal value burn</p><p className="font-semibold text-heading">Rs. {quota.meal_value_burn}</p></div>
          </div>
        </div>
      )}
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
