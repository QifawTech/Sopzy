import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { HourlyDistribution } from "@/types";

interface HourlyChartProps {
  data: HourlyDistribution[];
}

function formatHour(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

export function HourlyChart({ data }: HourlyChartProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-card-border p-6">
        <h3 className="text-sm font-semibold text-heading mb-4">Orders by Hour</h3>
        <p className="text-sm text-subtle">No data available</p>
      </div>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    label: formatHour(d.hour),
  }));

  return (
    <div className="bg-white rounded-xl border border-card-border p-6">
      <h3 className="text-sm font-semibold text-heading mb-4">Orders by Hour</h3>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.[0]) return null;
              const item = payload[0].payload as (typeof chartData)[number];
              return (
                <div className="bg-heading text-white px-3 py-2 rounded-lg text-xs shadow-lg">
                  <p className="font-medium">{item.label}</p>
                  <p>{item.orders_count} orders</p>
                </div>
              );
            }}
          />
          <Bar dataKey="orders_count" fill="#f7851a" radius={[4, 4, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
