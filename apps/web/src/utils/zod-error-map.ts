import { m } from '@/paraglide/messages';
import { z } from 'zod';

/**
 * Translates the validation messages users actually see in forms. Schemas
 * that set their own message keep it; anything else falls back to zod's
 * default English text.
 */
const errorMap: z.ZodErrorMap = (issue, ctx) => {
  if (issue.message) return { message: issue.message };

  switch (issue.code) {
    case z.ZodIssueCode.invalid_type:
      if (issue.received === 'undefined' || issue.received === 'null') {
        return { message: m.required() };
      }
      break;
    case z.ZodIssueCode.invalid_string:
      if (issue.validation === 'email') {
        return { message: m.invalid_email() };
      }
      break;
    case z.ZodIssueCode.too_small:
      if (issue.type === 'string') {
        return {
          message:
            issue.minimum === 1
              ? m.required()
              : m.field_too_short({ min: String(issue.minimum) }),
        };
      }
      break;
  }

  return { message: ctx.defaultError };
};

export function initZodErrorMap() {
  z.setErrorMap(errorMap);
}
