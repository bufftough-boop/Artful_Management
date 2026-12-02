export const AUTHORIZED_EMAILS = [
  'bufftough@gmail.com',
  'prateekkaushik.2009@gmail.com',
  'neha.sayana@gmail.com',
  '3dquil@gmail.com',
] as const;

export type AuthorizedEmail = (typeof AUTHORIZED_EMAILS)[number];

/**
 * Checks whether the given email address is in the authorized partner whitelist.
 * Normalizes email by trimming whitespace and converting to lowercase.
 */
export function isAuthorizedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return AUTHORIZED_EMAILS.some((authorized) => authorized.toLowerCase() === normalized);
}
