import { useState, useRef, useEffect } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { format, subDays, startOfWeek, startOfMonth } from "date-fns";
import { Calendar, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import "react-day-picker/style.css";

export type DatePreset = "today" | "yesterday" | "week" | "month" | "7days" | "14days" | "30days" | "custom";

interface PresetDef {
  value: DatePreset;
  label: string;
  getRange: () => { from: Date; to: Date };
}

const today = (): Date => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const presets: PresetDef[] = [
  { value: "today", label: "Today", getRange: () => ({ from: today(), to: today() }) },
  { value: "yesterday", label: "Yesterday", getRange: () => { const d = subDays(today(), 1); return { from: d, to: d }; } },
  { value: "week", label: "Week to date", getRange: () => ({ from: startOfWeek(today(), { weekStartsOn: 1 }), to: today() }) },
  { value: "month", label: "Month to date", getRange: () => ({ from: startOfMonth(today()), to: today() }) },
  { value: "7days", label: "Last 7 days", getRange: () => ({ from: subDays(today(), 6), to: today() }) },
  { value: "14days", label: "Last 14 days", getRange: () => ({ from: subDays(today(), 13), to: today() }) },
  { value: "30days", label: "Last 30 days", getRange: () => ({ from: subDays(today(), 29), to: today() }) },
];

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

interface DateFilterProps {
  onRangeChange: (start: string, end: string) => void;
}

export function DateFilter({ onRangeChange }: DateFilterProps) {
  const [open, setOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<DatePreset>("today");
  const [range, setRange] = useState<DateRange>({ from: today(), to: today() });
  const [calendarMonth, setCalendarMonth] = useState<Date>(today());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const applyRange = (from: Date, to: Date, preset: DatePreset): void => {
    setRange({ from, to });
    setActivePreset(preset);
    setCalendarMonth(from);
    onRangeChange(formatLocalDate(from), formatLocalDate(to));
  };

  const handlePresetClick = (preset: PresetDef): void => {
    const { from, to } = preset.getRange();
    applyRange(from, to, preset.value);
  };

  const handleDayPickerSelect = (selected: DateRange | undefined): void => {
    if (!selected?.from) return;
    const from = selected.from;
    const to = selected.to || selected.from;
    setRange({ from, to });
    setActivePreset("custom");
    if (selected.to) {
      onRangeChange(formatLocalDate(from), formatLocalDate(to));
      setOpen(false);
    }
  };

  const displayLabel = activePreset === "custom"
    ? range.from && range.to
      ? `${format(range.from, "MMM d")} – ${format(range.to, "MMM d, yyyy")}`
      : "Custom range"
    : presets.find((p) => p.value === activePreset)?.label ?? "Today";

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border transition-colors",
          open ? "border-heading text-heading bg-white" : "border-card-border text-heading hover:bg-muted-bg"
        )}
      >
        <Calendar size={15} className="text-subtle" />
        {displayLabel}
        <ChevronDown size={14} className={cn("text-subtle transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 bg-white rounded-xl border border-card-border shadow-xl z-50 flex">
          <div className="w-44 border-r border-card-border py-2">
            {presets.map((p) => (
              <button
                key={p.value}
                onClick={() => handlePresetClick(p)}
                className={cn(
                  "w-full flex items-center justify-between px-4 py-2 text-sm transition-colors",
                  activePreset === p.value
                    ? "text-heading font-medium bg-muted-bg"
                    : "text-subtle hover:text-heading hover:bg-muted-bg"
                )}
              >
                {p.label}
                {activePreset === p.value && <Check size={14} className="text-heading" />}
              </button>
            ))}
          </div>
          <div className="p-3 rdp-custom">
            <DayPicker
              mode="range"
              selected={range}
              onSelect={handleDayPickerSelect}
              numberOfMonths={2}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              disabled={{ after: today() }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
