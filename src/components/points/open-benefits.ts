import { BENEFITS_EVENT } from "@/lib/points/config";

/**
 * Opens "What Pro gives" from any button; false when the page has no popup
 * (pro-benefits.tsx cancels the event when it takes it, so two popups on one
 * page never both open). Browser code.
 */
export function openBenefits(): boolean {
  return !window.dispatchEvent(new Event(BENEFITS_EVENT, { cancelable: true }));
}
