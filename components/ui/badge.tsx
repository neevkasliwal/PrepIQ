import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#FFDCAE] focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-[rgba(255,240,226,0.25)] bg-[rgba(255,240,226,0.17)] text-[#FFFAF5]",
        secondary:
          "border-[rgba(255,240,226,0.18)] bg-[rgba(255,240,226,0.10)] text-[#E0D3C8]",
        destructive:
          "border-[rgba(255,173,160,0.35)] bg-[rgba(255,173,160,0.16)] text-[#FFADA0]",
        outline:
          "border-[rgba(255,240,226,0.22)] bg-transparent text-[#E0D3C8]",
        success:
          "border-[rgba(200,232,158,0.35)] bg-[rgba(200,232,158,0.16)] text-[#C8E89E]",
        warning:
          "border-[rgba(255,212,124,0.35)] bg-[rgba(255,212,124,0.16)] text-[#FFD47C]",
        info:
          "border-[rgba(172,200,220,0.35)] bg-[rgba(172,200,220,0.16)] text-[#ACC8DC]",
        purple:
          "border-[rgba(255,240,226,0.22)] bg-[rgba(86,70,180,0.30)] text-[#FFFAF5]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
