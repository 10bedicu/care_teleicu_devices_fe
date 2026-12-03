import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * A card on CARE's device page, styled like the page's own cards
 * (care_fe DeviceShow: `cardClassName`, `CardHeader p-4 pb-3`, …).
 */
export function DeviceCard({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "min-w-0 rounded-[10px] border-neutral-200 bg-white text-neutral-950 shadow-xs",
        className,
      )}
    >
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0 space-y-1">
          <CardTitle>
            <h2 className="m-0 text-lg leading-6 font-semibold">{title}</h2>
          </CardTitle>
          {description && (
            <CardDescription className="text-sm text-neutral-600">
              {description}
            </CardDescription>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </CardHeader>
      <CardContent className="p-4 pt-0">{children}</CardContent>
    </Card>
  );
}
