// STUB - replaced at integration (the profile stream owns src/lib/club/feedback.ts; contract in net-gap-contract.md).
import "server-only";

/**
 * Profile feedback entries for a profile (design rpBadges "Trusted Feedback":
 * "Receive 3 profile feedback entries"). The growth stream reads it for the
 * achievement; the real implementation comes with the profile feedback tables.
 */
export async function countFeedbackGiven(profileId: string): Promise<number> {
  void profileId;
  return 0;
}
