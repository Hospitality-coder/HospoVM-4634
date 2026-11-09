/** Shared between API and web: staff sign in with their full legal name. */

/** Placeholder email domain for staff who don't have (or need) an email address. */
export const INTERNAL_EMAIL_DOMAIN = "staff.otg.internal";

/** Trim, collapse inner whitespace and lowercase — the stored login key. */
export function normalizeLoginName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Tidy a name for display (keeps the admin's capitalisation). */
export function tidyName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** Letters (any language), spaces, hyphens, apostrophes and full stops. */
export function isValidLoginName(name: string): boolean {
  return /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u.test(name) && name.length >= 3 && name.length <= 80;
}

export function isInternalEmail(email: string | null | undefined): boolean {
  return !email || email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
}

/** Real email or null (hides the internal placeholder). */
export function publicEmail(email: string | null | undefined): string | null {
  return isInternalEmail(email) ? null : (email as string);
}
