import { Home, User, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type PersonType = "Homeowner" | "Resident" | "Guest" | null | undefined;

const STYLES: Record<"Homeowner" | "Resident" | "Guest", string> = {
  Homeowner: "border-[#15803D] bg-[#15803D] text-white",
  Resident: "border-[#BFDBFE] bg-[#DBEAFE] text-[#1E40AF]",
  Guest: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
};

export function PersonTypeBadge({
  type,
  className,
}: {
  type: PersonType;
  className?: string;
}) {
  if (!type) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6B7280]",
          className,
        )}
      >
        Unknown
      </span>
    );
  }
  const Icon = type === "Homeowner" ? Home : type === "Guest" ? UserCheck : User;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
        STYLES[type],
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {type}
    </span>
  );
}
