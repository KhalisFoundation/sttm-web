// The year-end appeal: a box on the home page and a badge on the header's
// Donate button. Both stop showing by themselves after 31 December 2026.

export const DONATE_URL = 'https://dvn.org/onlinesangat';
export const NOTE_URL =
  'https://khalisfoundation.substack.com/p/i-need-your-help-with-khalis';

/** Midnight after 31 December 2026, in the reader's own time zone. */
const APPEAL_OVER = new Date(2027, 0, 1);

export const isDonationAppealOn = (now: number = Date.now()): boolean =>
  now < APPEAL_OVER.getTime();
