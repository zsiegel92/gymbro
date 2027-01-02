import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const chipVariants = cva(
  "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs leading-5 font-medium wrap-anywhere",
  {
    variants: {
      variant: {
        default: "border-border bg-muted text-foreground",
        planned:
          "border-dashed border-muted-foreground/60 bg-surface text-muted-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Chip({
  className,
  variant = "default",
  ...props
}: ComponentProps<"span"> & VariantProps<typeof chipVariants>) {
  return (
    <span
      data-slot="chip"
      className={cn(chipVariants({ variant, className }))}
      {...props}
    />
  );
}
