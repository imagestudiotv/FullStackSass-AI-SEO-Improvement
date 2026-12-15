import type { DeepNotes, DeepRule, Judge } from "../evidence";

/** The rules of step 1: facts in, a finding or null out. No network, no database. */
export const STEP1_RULES: readonly DeepRule[] = [];

/** Whether enough was read to say a kind's problem is GONE (the monthly re-check). Without an entry: three pages read. */
export const STEP1_JUDGE: Judge = {};

/** What the AI step must know about a kind: how to check its rows by meaning, and what to write. */
export const STEP1_NOTES: DeepNotes = {};
