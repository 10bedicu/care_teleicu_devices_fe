import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { type ReactNode, useId } from "react";

import { useTranslation } from "@/lib/i18n";
import { usePersistentState } from "@/lib/storage";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";

interface WidgetPanelProps {
  title: string;
  children: ReactNode;
  /** Header controls, placed before the collapse button. */
  actions?: ReactNode;
  /** Short status shown beside the actions when the panel is wide enough. */
  summary?: ReactNode;
  /** Remembers collapsed/expanded in this browser under this key. */
  storageKey?: string;
  className?: string;
  bodyClassName?: string;
}

/**
 * The card every workspace widget sits in. CARE draws no frame around
 * plugin widgets, so this reproduces core's clinical panel
 * (`EncounterAccordionLayout presentation="panel"`) class for class.
 */
export function WidgetPanel({
  title,
  children,
  actions,
  summary,
  storageKey,
  className,
  bodyClassName,
}: WidgetPanelProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const bodyId = useId();
  const [expanded, setExpanded] = usePersistentState(
    storageKey && `panel:${storageKey}`,
    true,
  );

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container/clinical-panel min-w-0 rounded-xl border border-gray-200 bg-white text-sm text-card-foreground",
        className,
      )}
    >
      <div
        className={cn(
          "flex w-full items-center gap-2 px-3 py-1",
          expanded && "border-b border-gray-200",
        )}
      >
        <div className="flex w-full min-w-0 flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <h2
            id={titleId}
            className="m-0 min-w-0 flex-[1_1_10rem] text-sm leading-normal font-bold tracking-wide [overflow-wrap:break-word] text-gray-600 uppercase"
          >
            {title}
          </h2>
          <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1">
            {summary && (
              <p className="mr-1 hidden text-xs whitespace-nowrap text-soft-foreground tabular-nums @sm/clinical-panel:block">
                {summary}
              </p>
            )}
            {actions}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-gray-500 hover:bg-transparent hover:text-gray-500"
              aria-expanded={expanded}
              aria-controls={bodyId}
              aria-label={expanded ? t("collapse") : t("expand")}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? (
                <ChevronsDownUp className="size-4" />
              ) : (
                <ChevronsUpDown className="size-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
      <div id={bodyId} hidden={!expanded} className={cn("p-2", bodyClassName)}>
        {expanded && children}
      </div>
    </section>
  );
}
