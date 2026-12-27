import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#FFDCAE] focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#FFFAF5] text-[#251913] hover:bg-[#FFF0E2] border border-[#FFFAF5] shadow-sm",
        destructive:
          "bg-[rgba(168,54,70,0.20)] text-[#FFADA0] border border-[rgba(255,173,160,0.45)] hover:bg-[rgba(168,54,70,0.34)]",
        outline:
          "bg-[rgba(255,240,226,0.08)] text-[#FFFAF5] border border-[rgba(255,240,226,0.28)] hover:bg-[rgba(255,240,226,0.17)]",
        secondary:
          "bg-[rgba(255,240,226,0.14)] text-[#FFFAF5] border border-[rgba(255,240,226,0.22)] hover:bg-[rgba(255,240,226,0.24)]",
        ghost:
          "bg-transparent text-[#E0D3C8] hover:bg-[rgba(255,240,226,0.12)] hover:text-[#FFFAF5]",
        link:
          "border-none bg-transparent text-[#E0D3C8] hover:text-[#FFFAF5] underline underline-offset-4",
        cbtSuccess:
          "bg-[rgba(200,232,158,0.22)] text-[#C8E89E] border border-[rgba(200,232,158,0.45)] hover:bg-[rgba(200,232,158,0.32)] font-semibold",
        cbtWarning:
          "bg-[rgba(255,212,124,0.22)] text-[#FFD47C] border border-[rgba(255,212,124,0.45)] hover:bg-[rgba(255,212,124,0.32)] font-semibold",
        cbtPurple:
          "bg-[rgba(86,70,180,0.35)] text-[#FFFAF5] border border-[rgba(255,240,226,0.25)] hover:bg-[rgba(86,70,180,0.50)] font-semibold",
      },
      size: {
        default: "min-h-[38px] px-4 py-2 text-[13px]",
        sm: "min-h-[34px] px-3.5 py-1.5 text-xs",
        lg: "min-h-[42px] px-5 py-2.5 text-sm",
        icon: "h-10 w-10 p-0 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
