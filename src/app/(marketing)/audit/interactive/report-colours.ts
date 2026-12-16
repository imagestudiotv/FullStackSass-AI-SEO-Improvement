import type { Band } from "@/lib/audit/interactive/plan";
import type { Severity } from "@/lib/audit/rules";

/** The report's colours by score band and by severity. Each is always shown beside its word, never alone. */

export const BAND_TEXT: Record<Band, string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  fair: "text-amber-700 dark:text-amber-400",
  poor: "text-red-600 dark:text-red-400",
};

export const BAND_STROKE: Record<Band, string> = {
  good: "stroke-emerald-500",
  fair: "stroke-amber-500",
  poor: "stroke-red-500",
};

export const BAND_BAR: Record<Band, string> = {
  good: "bg-emerald-500",
  fair: "bg-amber-500",
  poor: "bg-red-500",
};

export const SEVERITY_CHIP: Record<Severity, string> = {
  critical: "bg-destructive/10 text-destructive",
  warning: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
};

export const SEVERITY_DOT: Record<Severity, string> = {
  critical: "bg-destructive",
  warning: "bg-amber-500",
  info: "bg-blue-500",
};
