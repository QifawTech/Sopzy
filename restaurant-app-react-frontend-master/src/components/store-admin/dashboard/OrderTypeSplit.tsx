import { useState, useCallback } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { OrderTypeSplit as OrderTypeSplitData } from "@/types";

interface OrderTypeSplitProps {
  data: OrderTypeSplitData[];
}

const COLORS = ["#f7851a", "#272a28", "#8b5cf6", "#10b981"];

const TYPE_LABELS: Record<string, string> = {
  online: "Online",
  admin: "In-store",
  customer: "Customer",
  pos: "POS",
  captain_pos: "Captain POS",
  dine_in: "Dine In",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

export function OrderTypeSplit({ data }: OrderTypeSplitProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const onMouseEnter = useCallback((_: unknown, index: number) => {
    setActiveIndex(index);
  }, []);

  const onMouseLeave = useCallback(() => {
    setActiveIndex(null);
  }, []);

  if (data.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-card-border p-6">
        <h3 className="text-sm font-semibold text-heading mb-4">Order Breakdown</h3>
        <p className="text-sm text-subtle">No data available</p>
      </div>
    );
  }

  const totalCount = data.reduce((sum, d) => sum + d.count, 0);
  const chartData = data.map((d) => ({
    name: TYPE_LABELS[d.order_type] || d.order_type,
    value: d.count,
    total: d.total,
  }));

  return (
    <div className="bg-white rounded-xl border border-card-border p-6">
      <h3 className="text-sm font-semibold text-heading mb-4">Order Breakdown</h3>
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative w-44 h-44 sm:w-52 sm:h-52 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={2}
                dataKey="value"
                strokeWidth={0}
                onMouseEnter={onMouseEnter}
                onMouseLeave={onMouseLeave}
              >
                {chartData.map((_, index) => (
                  <Cell
                    key={index}
                    fill={COLORS[index % COLORS.length]}
                    opacity={activeIndex !== null && activeIndex !== index ? 0.4 : 1}
                    style={{ transition: "opacity 0.2s", cursor: "pointer" }}
                  />
                ))}
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.[0]) return null;
                  const item = payload[0].payload as (typeof chartData)[number];
                  return (
                    <div className="bg-heading text-white px-3 py-2 rounded-lg text-xs shadow-lg">
                      <p className="font-medium">{item.name}</p>
                      <p>{item.value} orders · {formatCurrency(item.total)}</p>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-lg font-bold text-heading">{totalCount}</span>
          </div>
        </div>
        <div className="flex-1 min-w-[170px] space-y-3">
          {chartData.map((item, index) => (
            <div key={item.name} className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-heading">{item.name}</p>
                <p className="text-xs text-subtle">{item.value} orders · {formatCurrency(item.total)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
