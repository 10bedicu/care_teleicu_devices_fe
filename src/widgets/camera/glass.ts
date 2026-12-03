/**
 * Shared looks for everything floating over the video: dark translucent
 * "glass" that stays legible on any picture, in both the chips (status,
 * labels) and the controls.
 */
export const GLASS =
  "border border-white/15 bg-neutral-950/55 text-white shadow-sm backdrop-blur-md";

export const CHIP = `${GLASS} inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap`;

export const ICON_BUTTON =
  "inline-flex shrink-0 items-center justify-center rounded-full text-white transition-colors outline-none hover:bg-white/15 focus-visible:bg-white/15 focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:pointer-events-none disabled:opacity-40";

export const MENU_POPUP = `${GLASS} min-w-60 rounded-xl bg-neutral-900/95 p-1.5 shadow-xl outline-none origin-(--transform-origin) transition-[transform,opacity] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0`;

export const MENU_ITEM =
  "flex min-h-10 w-full cursor-default items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium text-neutral-100 outline-none select-none data-[highlighted]:bg-white/10 data-[disabled]:opacity-40";
