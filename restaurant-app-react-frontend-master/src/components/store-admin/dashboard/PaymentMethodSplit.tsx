import { useState, useCallback } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { PaymentMethodSplit as PaymentMethodSplitData } from "@/types";

interface PaymentMethodSplitProps {
  data: PaymentMethodSplitData[];
}

const COLORS: Record<string, string> = {
  cash: "#16a34a",
  upi: "#7c3aed",
  split: "#f7851a",
};

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  split: "Cash + UPI",
};

export function PaymentMethodSplit({ data }: PaymentMethodSplitProps) {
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
        <h3 className="text-sm font-semibold text-heading mb-4">Payment Breakdown</h3>
        <p className="text-sm text-subtle">No data available</p>
      </div>
    );
  }

  const totalCount = data.reduce((sum, d) => sum + d.count, 0);
  const chartData = data.map((d) => ({
    name: METHOD_LABELS[d.payment_method] || d.payment_method,
    value: d.count,
    total: d.total,
    colorKey: d.payment_method,
  }));

  return (
    <div className="bg-white rounded-xl border border-card-border p-6">
      <h3 className="text-sm font-semibold text-heading mb-4">Payment Breakdown</h3>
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
                {chartData.map((item, index) => (
                  <Cell
                    key={index}
                    fill={COLORS[item.colorKey] || "#6b7280"}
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
          {chartData.map((item) => (
            <div key={item.colorKey} className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[item.colorKey] || "#6b7280" }} />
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
