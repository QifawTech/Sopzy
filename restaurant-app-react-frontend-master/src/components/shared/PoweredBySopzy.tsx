import { cn } from "@/lib/utils";

interface PoweredBySopzyProps {
  className?: string;
}

export function PoweredBySopzy({ className }: PoweredBySopzyProps) {
  return (
    <a
      href="https://sopzy.in"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 text-[11px] text-subtle dark:text-gray-500 hover:text-heading dark:hover:text-gray-300 transition-colors",
        className
      )}
    >
      Powered by <strong className="text-coral font-semibold">Sopzy</strong>
    </a>
  );
}
