import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
  {
    variants: {
      variant: {
        success: "border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D]",
        warning: "border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]",
        error: "border-[#FECACA] bg-[#FEE2E2] text-[#DC2626]",
        info: "border-[#BFDBFE] bg-[#DBEAFE] text-[#2563EB]",
        neutral: "border-[#E5E7EB] bg-[#F5F8F6] text-[#1F2937]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
