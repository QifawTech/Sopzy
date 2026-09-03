import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "default" | "light";
  height?: number;
  className?: string;
  onClick?: () => void;
}

export function BrandLogo({
  height = 40,
  className,
  onClick,
}: BrandLogoProps) {
  return (
    <img
      src="/logo/logo.png"
      alt="Sopzy"
      onClick={onClick}
      style={{ height }}
      className={cn(
        "w-auto select-none",
        onClick && "cursor-pointer",
        className,
      )}
    />
  );
}
