import { z } from 'zod';

import { PASSWORD_MIN_LENGTH } from './create-account.dto';

export const passwordResetRequestSchema = z.object({
  email: z.string().email(),
});

export type PasswordResetRequestDto = z.infer<
  typeof passwordResetRequestSchema
>;

export const passwordResetSchema = z.object({
  token: z.string(),
  password: z.string().min(PASSWORD_MIN_LENGTH),
});

export type PasswordResetDto = z.infer<typeof passwordResetSchema>;
