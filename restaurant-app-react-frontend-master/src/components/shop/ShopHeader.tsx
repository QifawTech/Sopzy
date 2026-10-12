import { Link } from "react-router-dom";
import { Search, Sun, Moon, Receipt } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MenuCategory } from "@/types";

interface ShopHeaderProps {
  storeName: string;
  storeLogo?: string;
  categories: MenuCategory[];
  selectedCategory: string | null;
  onCategorySelect: (categoryId: string | null) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  lastRef?: string | null;
  minimal?: boolean;
}

export function ShopHeader({
  storeName,
  storeLogo,
  categories,
  selectedCategory,
  onCategorySelect,
  searchQuery,
  onSearchChange,
  isDark,
  onToggleTheme,
  lastRef,
  minimal,
}: ShopHeaderProps) {
  return (
    <div className="sticky top-0 z-40 bg-white dark:bg-gray-900 border-b border-card-border dark:border-gray-700 transition-colors">
      <div className="px-4 py-3 flex items-center gap-3">
        {storeLogo ? (
          <img src={storeLogo} alt={storeName} className="w-9 h-9 rounded-lg object-cover" />
        ) : null}
        <h1 className="text-lg font-bold text-heading dark:text-white flex-1">{storeName}</h1>
        {lastRef && (
          <Link
            to={`/tsp-return?ref=${encodeURIComponent(lastRef)}`}
            aria-label="View last payment"
            className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-subtle dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          >
            <Receipt size={18} />
          </Link>
        )}
        <button
          onClick={onToggleTheme}
          className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-subtle dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {!minimal && (
      <div className="px-4 pb-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle dark:text-gray-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search menu items..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white dark:border-gray-700 rounded-lg border-0"
          />
        </div>
      </div>
      )}

      {!minimal && (
      <div className="px-4 pb-3 flex gap-2 overflow-x-auto scrollbar-hide">
        <button
          onClick={() => onCategorySelect(null)}
          className={cn(
            "px-3 py-1.5 text-sm font-medium rounded-full whitespace-nowrap transition-colors",
            selectedCategory === null
              ? "bg-coral text-white"
              : "bg-gray-100 dark:bg-gray-800 text-subtle dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
          )}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat._id}
            onClick={() => onCategorySelect(cat._id)}
            className={cn(
              "px-3 py-1.5 text-sm font-medium rounded-full whitespace-nowrap transition-colors",
              selectedCategory === cat._id
                ? "bg-coral text-white"
                : "bg-gray-100 dark:bg-gray-800 text-subtle dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
            )}
          >
            {cat.category_name}
          </button>
        ))}
      </div>
      )}
    </div>
  );
}
