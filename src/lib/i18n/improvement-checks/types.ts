/** The words of the deeper checks (lib/opportunities/deep). */
export type StepCopy<Kind extends string> = {
  /** What is fixed, as a short name ("Clear titles in Google"): the admin list, the customer's page, the project's name. */
  kinds: Record<Kind, string>;
  /** The heading above the facts ("How Google shows these pages"). */
  titles: Record<Kind, string>;
  /** Beside a fact, by FactRow.note. {values} through format(); "one|many" through plural() on {count}. */
  notes: Record<string, string>;
  /**
   * The whole fact in one short line, for the email and the dashboard card,
   * where there is no room for the long note: by FactRow.note, with {text} and
   * the row's {values}. "<note>_on" is used when the rows are not all on one {page}.
   */
  brief?: Record<string, string>;
};

/** All steps in one language, as the screens and emails take it. */
export type ChecksCopy = { titles: Record<string, string>; notes: Record<string, string>; brief?: Record<string, string> };
