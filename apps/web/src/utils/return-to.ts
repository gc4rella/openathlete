export const RETURN_TO_PARAM = 'returnTo';

/**
 * Accepts only same-origin paths, so a crafted login link cannot send the
 * user to another site after they sign in.
 */
export function getSafeReturnTo(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (value.startsWith('/auth')) return null;
  return value;
}
