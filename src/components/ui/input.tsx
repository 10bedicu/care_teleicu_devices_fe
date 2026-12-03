/**
 * @name input
 * @description A text input component for forms and user data entry with built-in styling and accessibility features.
 * @dependencies none
 * @registryDependencies use-auto-space
 * @type registry:ui
 */
import * as React from "react";

import { cn } from "@/lib/utils";

import { useAutoSpace } from "@/hooks/use-auto-space";

/** Input types where auto-spacing must never run. */
const SKIP_TYPES = new Set([
  "email",
  "number",
  "url",
  "password",
  "search",
  "tel",
]);

function Input({
  className,
  type,
  inputMode,
  onBeforeInput,
  onClick,
  onWheel,
  autoSpace = false,
  ...props
}: React.ComponentProps<"input"> & {
  /**
   * When `true`, automatically inserts a space after punctuation (. , ! ? ; :)
   * when the user types the next word without one.
   * Automatically disabled for email, number, url, password, search, and tel inputs.
   */
  autoSpace?: boolean;
}) {
  const handleBeforeInput = useAutoSpace(
    autoSpace && !SKIP_TYPES.has(type ?? ""),
  );

  return (
    <input
      type={type}
      autoComplete="off"
      data-slot="input"
      className={cn(
        // Responsive defaults stay overridable by callers such as icon inputs.
        "h-[var(--input-height)] w-full min-w-0 rounded-md border border-input bg-transparent px-[var(--input-padding-x)] py-1 text-[length:var(--input-font-size)] shadow-2xs transition-[color,box-shadow] outline-none [--input-font-size:var(--text-base)] [--input-height:--spacing(12)] [--input-padding-x:--spacing(3)] file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-placeholder-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:[--input-font-size:var(--text-sm)] md:[--input-height:--spacing(10)] md:[--input-padding-x:--spacing(2.5)] dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      inputMode={inputMode}
      onBeforeInput={(event) => {
        onBeforeInput?.(event);
        if (event.defaultPrevented) return;
        if (
          type === "number" &&
          inputMode === "numeric" &&
          (event.nativeEvent as InputEvent).data === "."
        ) {
          event.preventDefault();
          return;
        }
        handleBeforeInput(event);
      }}
      onClick={(event) => {
        onClick?.(event);
        if (type === "date" && !event.defaultPrevented)
          event.currentTarget.showPicker?.();
      }}
      onWheel={(event) => {
        if (type === "number") event.currentTarget.blur();
        onWheel?.(event);
      }}
      {...props}
    />
  );
}

export { Input };
