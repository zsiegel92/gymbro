import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";

export function EditDisclosure({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={className}>
      <summary
        className={cn(
          buttonVariants({ variant: "outline", size: "touch" }),
          "w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden",
        )}
      >
        <Pencil aria-hidden="true" /> {label}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
