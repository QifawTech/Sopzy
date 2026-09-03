import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE_OPTIONS = [10, 25, 50];

interface PaginationProps {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function Pagination({ page, total, pageSize, onPageChange, onPageSizeChange }: PaginationProps) {
  const totalPages = Math.ceil(total / pageSize);
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  if (total === 0) return null;

  return (
    <div className="flex items-center justify-between px-5 py-3 bg-gray-50 rounded-xl border border-card-border">
      <div className="flex items-center gap-2">
        <span className="text-sm text-subtle">Rows per page:</span>
        <select
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="text-sm border border-card-border rounded-md px-2 py-1 text-heading"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm text-subtle">
          Page {page} of {totalPages} ({total} total)
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={!hasPrev}
            className={cn(
              "flex items-center justify-center w-8 h-8 rounded-md border border-card-border transition-colors",
              hasPrev ? "text-heading hover:bg-muted-bg" : "text-gray-300 cursor-not-allowed"
            )}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => onPageChange(page + 1)}
            disabled={!hasNext}
            className={cn(
              "flex items-center justify-center w-8 h-8 rounded-md border border-card-border transition-colors",
              hasNext ? "text-heading hover:bg-muted-bg" : "text-gray-300 cursor-not-allowed"
            )}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
