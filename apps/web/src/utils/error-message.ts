import { isAxiosError } from 'axios';

/**
 * Turns an API error into text a user can act on.
 *
 * The API's own message is used only for 4xx responses, where NestJS
 * exceptions carry a sentence meant for the user (for example "Historical
 * import is not available for Polar"). Anything else, such as network
 * failures, 5xx responses or axios's own "Request failed with status code
 * 400", falls back to the translated message the caller provides.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;

  const status = error.response?.status;
  const message = (error.response?.data as { message?: unknown } | undefined)
    ?.message;

  if (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    typeof message === 'string' &&
    message.trim() !== ''
  ) {
    return message;
  }

  return fallback;
}
