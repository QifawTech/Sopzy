import { Banknote, Smartphone } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface CashUpiSummaryCardsProps {
  cashTotal: number;
  upiTotal: number;
}

export function CashUpiSummaryCards({ cashTotal, upiTotal }: CashUpiSummaryCardsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-white rounded-xl border border-card-border p-5">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center">
            <Banknote size={18} className="text-green-700" />
          </div>
          <p className="text-sm font-medium text-subtle">Total Cash Received</p>
        </div>
        <p className="text-2xl font-bold text-heading">{formatCurrency(cashTotal || 0)}</p>
        <p className="text-xs text-subtle mt-1">Includes split cash portions</p>
      </div>
      <div className="bg-white rounded-xl border border-card-border p-5">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-lg bg-purple-50 flex items-center justify-center">
            <Smartphone size={18} className="text-purple-700" />
          </div>
          <p className="text-sm font-medium text-subtle">Total UPI Received</p>
        </div>
        <p className="text-2xl font-bold text-heading">{formatCurrency(upiTotal || 0)}</p>
        <p className="text-xs text-subtle mt-1">Includes split UPI portions</p>
      </div>
    </div>
  );
}
