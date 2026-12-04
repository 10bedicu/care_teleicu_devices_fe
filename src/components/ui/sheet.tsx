/*
 * CareUI's sheet (care_fe src/components/ui/sheet.tsx), trimmed for the
 * plugin: the same classes and layout, without care_fe's overlay-compat
 * layer, and mounted in the plugin's portal so its styles apply. Open and
 * close slide with Base UI's starting/ending styles instead of
 * tw-animate-css, which the plugin doesn't ship.
 */
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import type * as React from "react";

import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";

import { portalContainer } from "@/components/portal";

const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;

const sheetSizeClasses = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
} as const;

function SheetContent({
  className,
  children,
  size = "sm",
  ...props
}: SheetPrimitive.Popup.Props & { size?: keyof typeof sheetSizeClasses }) {
  return (
    <SheetPrimitive.Portal container={portalContainer()}>
      <SheetPrimitive.Backdrop
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-black/10 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs"
      />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden border-l bg-background bg-clip-padding text-sm shadow-lg transition-[translate,opacity] duration-200 ease-in-out data-ending-style:translate-x-10 data-ending-style:opacity-0 data-starting-style:translate-x-10 data-starting-style:opacity-0",
          sheetSizeClasses[size],
          className,
        )}
        {...props}
      >
        {children}
      </SheetPrimitive.Popup>
    </SheetPrimitive.Portal>
  );
}

function SheetHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { t } = useTranslation();
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "relative flex shrink-0 justify-between gap-1.5 border-b bg-background p-4",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-col justify-center gap-0.5">
        {children}
      </div>
      <SheetClose
        render={
          <Button variant="ghost" size="icon">
            <XIcon />
            <span className="sr-only">{t("close")}</span>
          </Button>
        }
      />
    </div>
  );
}

function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-body"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4"
    >
      <div className={cn("px-4", className)} {...props} />
    </div>
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col-reverse gap-4 border-t bg-soft-background p-4 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("m-0 text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("m-0 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
