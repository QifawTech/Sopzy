import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import * as XLSX from "xlsx";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

interface GstRow {
  invoice_number: string;
  invoice_date: string;
  customer_name: string;
  customer_gstin: string;
  order_type: string;
  invoice_value: number;
  taxable_value: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  exempt_amount: number;
  gst_inclusive: boolean;
  gst_exempt: boolean;
  payment_status: string;
}

interface GstStore {
  id: string;
  name: string;
  gstin: string;
  address: string;
  phone: string;
}

interface Gstr1Report {
  store: GstStore;
  period: { start_date: string; end_date: string };
  rows: GstRow[];
  totals: {
    invoices: number;
    invoice_value: number;
    taxable_value: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    exempt_amount: number;
  };
}

interface Gstr3bReport {
  store: GstStore;
  period: { start_date: string; end_date: string };
  summary: {
    invoices: number;
    invoice_value: number;
    taxable_value: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    exempt_amount: number;
    tax_payable: number;
  };
  rate_wise: {
    gst_rate: number;
    gst_exempt: boolean;
    invoices: number;
    invoice_value: number;
    taxable_value: number;
    cgst_amount: number;
    sgst_amount: number;
    exempt_amount: number;
  }[];
}

type Tab = "gstr1" | "gstr3b";

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthStart(): string {
  const now = new Date();
  return localDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

export default function GstReportsPage() {
  const store = useFranchiseStore();
  const [startDate, setStartDate] = useState(monthStart());
  const [endDate, setEndDate] = useState(localDate(new Date()));
  const [tab, setTab] = useState<Tab>("gstr1");
  const featureDisabled = store.gst_reports_enabled === false;
  const invalidRange = !!startDate && !!endDate && startDate > endDate;

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["franchise-admin", "gst", store._id, startDate, endDate],
    queryFn: async () => {
      const [one, three] = await Promise.all([
        franchiseAdminApi.getGstr1(store._id, startDate, endDate),
        franchiseAdminApi.getGstr3b(store._id, startDate, endDate),
      ]);
      return { gstr1: one as unknown as Gstr1Report, gstr3b: three as unknown as Gstr3bReport };
    },
    enabled: !featureDisabled && !!startDate && !!endDate && !invalidRange,
  });

  const gstr1 = data?.gstr1 ?? null;
  const gstr3b = data?.gstr3b ?? null;

  const exportReport = (): void => {
    const wb = XLSX.utils.book_new();
    const reportStore = gstr1?.store ?? gstr3b?.store;
    if (!reportStore) return;

    if (gstr1) {
      const rows = [
        ["GSTR-1", reportStore.name, `GSTIN: ${reportStore.gstin}`, `${startDate} to ${endDate}`],
        [],
        ["Invoice No", "Date", "Customer", "Type", "Taxable Value", "Rate %", "CGST", "SGST", "IGST", "Exempt", "Invoice Value", "GST Type"],
        ...gstr1.rows.map((r) => [
          r.invoice_number, r.invoice_date, r.customer_name, r.order_type,
          r.taxable_value, r.gst_rate, r.cgst_amount, r.sgst_amount,
          r.igst_amount, r.exempt_amount, r.invoice_value,
          r.gst_exempt ? "Exempt" : r.gst_inclusive ? "Inclusive" : "Exclusive",
        ]),
        [],
        ["TOTAL", "", "", "", gstr1.totals.taxable_value, "", gstr1.totals.cgst_amount, gstr1.totals.sgst_amount, gstr1.totals.igst_amount, gstr1.totals.exempt_amount, gstr1.totals.invoice_value],
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [{ wch: 18 }, { wch: 12 }, { wch: 18 }, { wch: 10 }, { wch: 14 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, sheet, "GSTR-1");
    }

    if (gstr3b) {
      const rows = [
        ["GSTR-3B", reportStore.name, `GSTIN: ${reportStore.gstin}`, `${startDate} to ${endDate}`],
        [],
        ["Metric", "Value"],
        ["Invoices", gstr3b.summary.invoices],
        ["Invoice Value", gstr3b.summary.invoice_value],
        ["Taxable Value", gstr3b.summary.taxable_value],
        ["CGST", gstr3b.summary.cgst_amount],
        ["SGST", gstr3b.summary.sgst_amount],
        ["IGST", gstr3b.summary.igst_amount],
        ["Exempt", gstr3b.summary.exempt_amount],
        ["Tax Payable", gstr3b.summary.tax_payable],
        [],
        ["Rate %", "Type", "Invoices", "Taxable Value", "CGST", "SGST", "Exempt", "Invoice Value"],
        ...gstr3b.rate_wise.map((r) => [
          r.gst_rate, r.gst_exempt ? "Exempt" : "Taxable", r.invoices,
          r.taxable_value, r.cgst_amount, r.sgst_amount, r.exempt_amount, r.invoice_value,
        ]),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [{ wch: 16 }, { wch: 14 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, sheet, "GSTR-3B");
    }

    XLSX.writeFile(wb, `gst-report_${startDate}_${endDate}.xlsx`);
  };

  if (featureDisabled) {
    return (
      <div className="rounded-xl border border-card-border bg-white p-8 text-center text-sm text-subtle">
        GST Reports is not enabled for this store.
      </div>
    );
  }

  const rows = tab === "gstr1" ? gstr1?.rows ?? [] : [];
  const reportStore = gstr1?.store ?? gstr3b?.store;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-heading">GST Reports</h1>
          <p className="text-sm text-subtle mt-1">GSTR-1 and GSTR-3B for POS and Sopzy orders.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-card-border text-heading" />
          <span className="text-subtle text-sm">to</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 text-sm rounded-lg border border-card-border text-heading" />
          <button onClick={() => refetch()} disabled={isFetching || invalidRange} className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover disabled:opacity-50">
            {isFetching && <Loader2 size={15} className="animate-spin" />}
            Load
          </button>
          <button onClick={exportReport} disabled={!gstr1 && !gstr3b} className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50">
            <Download size={15} />
            Export
          </button>
        </div>
      </div>

      {invalidRange && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Start date must be before or equal to end date.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load GST reports.")}
        </div>
      )}

      {reportStore && (
        <div className="bg-white rounded-xl border border-card-border px-5 py-4 text-sm">
          <p className="font-semibold text-heading">{reportStore.name}</p>
          <p className="text-subtle">GSTIN: {reportStore.gstin || "-"}</p>
          <p className="text-subtle">{reportStore.address}</p>
        </div>
      )}

      <div className="flex gap-2">
        <button onClick={() => setTab("gstr1")} className={`px-4 py-2 text-sm font-medium rounded-lg border ${tab === "gstr1" ? "bg-coral text-white border-coral" : "bg-white text-heading border-card-border"}`}>
          GSTR-1
        </button>
        <button onClick={() => setTab("gstr3b")} className={`px-4 py-2 text-sm font-medium rounded-lg border ${tab === "gstr3b" ? "bg-coral text-white border-coral" : "bg-white text-heading border-card-border"}`}>
          GSTR-3B
        </button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16 text-subtle">
          <Loader2 size={22} className="animate-spin" />
        </div>
      )}

      {!isLoading && tab === "gstr1" && gstr1 && (
        <div className="bg-white rounded-xl border border-card-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted-bg text-subtle">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Invoice</th>
                  <th className="text-left px-4 py-3 font-medium">Date</th>
                  <th className="text-left px-4 py-3 font-medium">Customer</th>
                  <th className="text-right px-4 py-3 font-medium">Taxable</th>
                  <th className="text-right px-4 py-3 font-medium">Rate</th>
                  <th className="text-right px-4 py-3 font-medium">CGST</th>
                  <th className="text-right px-4 py-3 font-medium">SGST</th>
                  <th className="text-right px-4 py-3 font-medium">Exempt</th>
                  <th className="text-right px-4 py-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.invoice_number} className="border-t border-card-border">
                    <td className="px-4 py-3 text-heading">{r.invoice_number}</td>
                    <td className="px-4 py-3 text-subtle">{r.invoice_date}</td>
                    <td className="px-4 py-3 text-subtle">{r.customer_name}</td>
                    <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.taxable_value)}</td>
                    <td className="px-4 py-3 text-right text-subtle">{r.gst_exempt ? "Exempt" : `${r.gst_rate}%`}</td>
                    <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.cgst_amount)}</td>
                    <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.sgst_amount)}</td>
                    <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.exempt_amount)}</td>
                    <td className="px-4 py-3 text-right font-medium text-heading">{formatCurrency(r.invoice_value)}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-subtle">No invoices in this period.</td>
                  </tr>
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot className="bg-muted-bg font-semibold text-heading">
                  <tr>
                    <td className="px-4 py-3" colSpan={3}>Total ({gstr1.totals.invoices} invoices)</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(gstr1.totals.taxable_value)}</td>
                    <td />
                    <td className="px-4 py-3 text-right">{formatCurrency(gstr1.totals.cgst_amount)}</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(gstr1.totals.sgst_amount)}</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(gstr1.totals.exempt_amount)}</td>
                    <td className="px-4 py-3 text-right">{formatCurrency(gstr1.totals.invoice_value)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {!isLoading && tab === "gstr3b" && gstr3b && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-card-border p-5">
              <p className="text-sm text-subtle">Taxable Value</p>
              <p className="text-xl font-bold text-heading mt-1">{formatCurrency(gstr3b.summary.taxable_value)}</p>
            </div>
            <div className="bg-white rounded-xl border border-card-border p-5">
              <p className="text-sm text-subtle">CGST Payable</p>
              <p className="text-xl font-bold text-heading mt-1">{formatCurrency(gstr3b.summary.cgst_amount)}</p>
            </div>
            <div className="bg-white rounded-xl border border-card-border p-5">
              <p className="text-sm text-subtle">SGST Payable</p>
              <p className="text-xl font-bold text-heading mt-1">{formatCurrency(gstr3b.summary.sgst_amount)}</p>
            </div>
            <div className="bg-white rounded-xl border border-card-border p-5">
              <p className="text-sm text-subtle">Exempt Supplies</p>
              <p className="text-xl font-bold text-heading mt-1">{formatCurrency(gstr3b.summary.exempt_amount)}</p>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <p className="text-sm font-semibold text-heading">Rate-wise summary</p>
              <p className="text-xs text-subtle mt-1">{gstr3b.summary.invoices} invoices · Total tax payable {formatCurrency(gstr3b.summary.tax_payable)}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted-bg text-subtle">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Rate</th>
                    <th className="text-left px-4 py-3 font-medium">Type</th>
                    <th className="text-right px-4 py-3 font-medium">Invoices</th>
                    <th className="text-right px-4 py-3 font-medium">Taxable</th>
                    <th className="text-right px-4 py-3 font-medium">CGST</th>
                    <th className="text-right px-4 py-3 font-medium">SGST</th>
                    <th className="text-right px-4 py-3 font-medium">Exempt</th>
                    <th className="text-right px-4 py-3 font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {gstr3b.rate_wise.map((r) => (
                    <tr key={`${r.gst_rate}-${r.gst_exempt}`} className="border-t border-card-border">
                      <td className="px-4 py-3 text-heading">{r.gst_exempt ? "Exempt" : `${r.gst_rate}%`}</td>
                      <td className="px-4 py-3 text-subtle">{r.gst_exempt ? "Exempt" : "Taxable"}</td>
                      <td className="px-4 py-3 text-right text-subtle">{r.invoices}</td>
                      <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.taxable_value)}</td>
                      <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.cgst_amount)}</td>
                      <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.sgst_amount)}</td>
                      <td className="px-4 py-3 text-right text-heading">{formatCurrency(r.exempt_amount)}</td>
                      <td className="px-4 py-3 text-right font-medium text-heading">{formatCurrency(r.invoice_value)}</td>
                    </tr>
                  ))}
                  {gstr3b.rate_wise.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-subtle">No invoices in this period.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
