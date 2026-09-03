import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { DailyTrend } from "@/types";

interface DailyTrendChartProps {
  data: DailyTrend[];
}

export function DailyTrendChart({ data }: DailyTrendChartProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-card-border p-6">
        <h3 className="text-sm font-semibold text-heading mb-4">Daily Trend</h3>
        <p className="text-sm text-subtle">No data available</p>
      </div>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    label: new Date(d.date + "T00:00:00").toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
  }));

  return (
    <div className="bg-white rounded-xl border border-card-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-heading">Daily Trend</h3>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#f7851a]" />
            <span className="text-xs text-subtle">Sales</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#272a28] rounded" />
            <span className="text-xs text-subtle">Orders</span>
          </div>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
          <YAxis yAxisId="sales" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `₹${v}`} />
          <YAxis yAxisId="orders" orientation="right" allowDecimals={false} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.[0]) return null;
              const item = payload[0].payload as (typeof chartData)[number];
              return (
                <div className="bg-heading text-white px-3 py-2 rounded-lg text-xs shadow-lg space-y-0.5">
                  <p className="font-medium">{item.label}</p>
                  <p>{item.orders_count} orders</p>
                  <p>{formatCurrency(item.total_sales)}</p>
                </div>
              );
            }}
          />
          <Bar yAxisId="sales" dataKey="total_sales" fill="#f7851a" radius={[4, 4, 0, 0]} maxBarSize={48} />
          <Line yAxisId="orders" dataKey="orders_count" stroke="#272a28" strokeWidth={2} dot={{ r: 4, fill: "#272a28", strokeWidth: 0 }} activeDot={{ r: 5, fill: "#272a28", strokeWidth: 0 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
