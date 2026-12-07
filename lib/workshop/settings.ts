// Workshop settings live in the course's free-form `details` JSON (kind = "WORKSHOP").
// Kept free of prisma imports so client components can share it.

export const GST_RATE = 0.18;

export type WorkshopSettings = {
  /** Registration on/off switch. Closed = /enroll refuses new orders. */
  registrationOpen: boolean;
  /** Also accept general (not course-scoped) coupons. Off = only this workshop's own coupons. */
  acceptGeneralCoupons: boolean;
  /** Accept student/agent referral codes. */
  acceptReferralCodes: boolean;
  /** e.g. "Zoom" or "Google Meet"; shown on the page when set. */
  meetingPlatform: string | null;
  /** Price shown and charged, including GST (INR). */
  priceInclTax: number | null;
  landingPage: string | null;
};

const asRecord = (d: unknown): Record<string, unknown> =>
  d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};

export function isWorkshopDetails(details: unknown): boolean {
  return asRecord(details).kind === "WORKSHOP";
}

export function getWorkshopSettings(details: unknown): WorkshopSettings {
  const d = asRecord(details);
  return {
    registrationOpen: d.registrationOpen !== false,
    acceptGeneralCoupons: d.acceptGeneralCoupons === true,
    acceptReferralCodes: d.acceptReferralCodes === true,
    meetingPlatform: typeof d.meetingPlatform === "string" && d.meetingPlatform.trim() ? d.meetingPlatform.trim() : null,
    priceInclTax: typeof d.priceInclTax === "number" ? d.priceInclTax : null,
    landingPage: typeof d.landingPage === "string" ? d.landingPage : null,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Base price (before GST) that makes the checkout total equal `priceInclTax`.
 * The checkout adds round2(base * 18%) on top, so search the cent either side for an exact match.
 */
export function baseFromInclusive(priceInclTax: number): number {
  const guess = round2(priceInclTax / (1 + GST_RATE));
  for (const b of [guess, round2(guess - 0.01), round2(guess + 0.01)]) {
    if (round2(b + round2(b * GST_RATE)) === round2(priceInclTax)) return b;
  }
  return guess;
}
