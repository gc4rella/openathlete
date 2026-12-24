import { z } from 'zod';

/** Applies to new passwords only; existing passwords can still log in. */
export const PASSWORD_MIN_LENGTH = 8;

export const createAccountDtoSchema = z.object({
  email: z.string().email(),
  password: z.string().min(PASSWORD_MIN_LENGTH),
  firstName: z.string(),
  lastName: z.string(),
  invitationToken: z.string().optional(),
  coachInvitationToken: z.string().optional(),
});

export type CreateAccountDto = z.infer<typeof createAccountDtoSchema>;
