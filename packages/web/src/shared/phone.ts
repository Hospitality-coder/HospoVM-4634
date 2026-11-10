/** Loose AU-friendly phone check: digits with optional +, spaces, dashes, brackets. */
export const PHONE_RE = /^\+?[0-9 ()-]{8,20}$/;
export const tidyPhone = (p: string) => p.trim().replace(/\s+/g, " ");
export const isValidPhone = (p: string) => PHONE_RE.test(tidyPhone(p)) && tidyPhone(p).replace(/\D/g, "").length >= 8;
/** For tel: links. */
export const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;
