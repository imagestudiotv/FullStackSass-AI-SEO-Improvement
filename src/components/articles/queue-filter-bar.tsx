import { cn } from "@/lib/utils";

/**
 * The status filter chips of Planned Articles (client design, 2026-12-04,
 * repget-publishing-experience-v2.html: .filterbar / filters()). "Ready to
 * publish 3": the word, then how many it would show. The calendar and the
 * Articles tab each own their list of chips.
 */
export function QueueFilterBar<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string; count: number }[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for a screen reader: "Filter by article status". */
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            data-filter={option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              active
                ? "border-orange-300 bg-orange-50 font-semibold text-primary dark:border-primary/40 dark:bg-primary/10"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {option.label}
            <span className="font-semibold tabular-nums">{option.count}</span>
          </button>
        );
      })}
    </div>
  );
}
