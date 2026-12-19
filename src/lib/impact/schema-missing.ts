/** True for "relation / column does not exist": the code is live before migration 0130 is. Impact then has no projects, and nothing else breaks. */
export function isMissingImpactSchema(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === "42P01" || code === "42703";
}
