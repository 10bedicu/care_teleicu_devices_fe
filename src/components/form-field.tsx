import { type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

import { Label } from "@/components/ui/label";

/**
 * Label, control, hint and error, laid out like CARE's own `FormItem` so
 * the plugin's fields sit seamlessly in the device form.
 */
export function FormField({
  label,
  required,
  description,
  error,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  description?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (props: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [description && hintId, error && errorId].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={id} aria-required={required}>
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </Label>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {description && (
        <p id={hintId} className="m-0 text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p id={errorId} className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** A native select styled like CARE's inputs. Native, so no portal leaves
 *  the plugin's style scope and it works with every assistive tech. */
export const NATIVE_SELECT =
  "h-12 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base shadow-2xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:h-10 md:px-2.5 md:text-sm";
