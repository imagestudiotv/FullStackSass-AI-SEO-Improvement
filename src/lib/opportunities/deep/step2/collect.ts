import type { CollectInput } from "../load";

/** What step 2 needs beyond the pages themselves. */
export type Step2Data = object;

/** Read once per scan, only when one of the step's kinds is wanted. It never throws: what cannot be read is left out, and its rules stay quiet. */
export async function collectStep2(input: CollectInput): Promise<Step2Data> {
  void input;
  return {};
}
