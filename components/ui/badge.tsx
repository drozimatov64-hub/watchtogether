import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", {
  variants: {
    variant: {
      default: "bg-white/10 text-muted border border-white/15 backdrop-blur",
      accent: "bg-accent-soft text-[#D2CAFF] border border-accent/30",
      success: "bg-success/10 text-success border border-success/25",
      warn: "bg-warn/10 text-warn border border-warn/25",
      danger: "bg-danger/10 text-danger border border-danger/25",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
