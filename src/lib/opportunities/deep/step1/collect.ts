import type { CollectInput } from "../load";

/** What step 1 needs beyond the pages themselves. */
export type Step1Data = object;

/** Read once per scan, only when one of the step's kinds is wanted. It never throws: what cannot be read is left out, and its rules stay quiet. */
export async function collectStep1(input: CollectInput): Promise<Step1Data> {
  void input;
  return {};
}
