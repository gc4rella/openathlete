import { z } from 'zod';

/**
 * Live coaching on Apple Watch.
 *
 * The watch sends a small snapshot of the current workout every few minutes
 * (or when a planned step ends) and gets back one short sentence to speak.
 * Instant cues such as "heart rate above zone" are computed on the watch and
 * never wait for this endpoint.
 */

export const LIVE_COACH_TRIGGER = {
  /** Regular check-in, every few minutes. */
  PERIODIC: 'PERIODIC',
  /** A planned step (interval, recovery...) just finished. */
  STEP_END: 'STEP_END',
  /** The athlete asked for feedback from the watch. */
  ASKED: 'ASKED',
} as const;

export type LiveCoachTrigger =
  (typeof LIVE_COACH_TRIGGER)[keyof typeof LIVE_COACH_TRIGGER];

const nonNegative = z.number().finite().nonnegative();

export const liveCoachPlannedStepSchema = z.object({
  name: z.string().max(80).nullable().optional(),
  stepType: z.string().max(32).nullable().optional(),
  targetType: z.string().max(32).nullable().optional(),
  targetMin: z.number().finite().nullable().optional(),
  targetMax: z.number().finite().nullable().optional(),
  remainingSec: nonNegative.nullable().optional(),
  remainingM: nonNegative.nullable().optional(),
});

export type LiveCoachPlannedStep = z.infer<typeof liveCoachPlannedStepSchema>;

export const liveCoachSnapshotDtoSchema = z.object({
  trigger: z.nativeEnum(LIVE_COACH_TRIGGER),
  sport: z.string().max(32).default('RUNNING'),
  /** Planned session being executed, used to add its title and notes. */
  eventId: z.number().int().positive().nullable().optional(),
  elapsedSec: nonNegative,
  distanceM: nonNegative,
  heartRate: z
    .object({
      current: nonNegative.nullable().optional(),
      average: nonNegative.nullable().optional(),
      zone: z.number().int().min(1).max(10).nullable().optional(),
    })
    .optional(),
  /** Seconds per kilometre. */
  pace: z
    .object({
      current: nonNegative.nullable().optional(),
      average: nonNegative.nullable().optional(),
    })
    .optional(),
  cadence: nonNegative.nullable().optional(),
  powerW: nonNegative.nullable().optional(),
  elevationGainM: nonNegative.nullable().optional(),
  plannedStep: liveCoachPlannedStepSchema.nullable().optional(),
  /** Cues the watch already gave, so the model does not repeat them. */
  recentCues: z.array(z.string().max(160)).max(5).default([]),
  /** BCP 47 language for the reply, e.g. "en" or "fr". */
  language: z.string().max(10).default('en'),
});

export type LiveCoachSnapshotDto = z.infer<typeof liveCoachSnapshotDtoSchema>;

export type LiveCoachSkipReason = 'NO_PROVIDER' | 'TIMEOUT' | 'ERROR';

export interface LiveCoachCueResponseDto {
  /** One short sentence to speak, or null when the watch should stay quiet. */
  message: string | null;
  skipped?: LiveCoachSkipReason;
}

export const watchPairDtoSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Pairing code must be 6 digits'),
});

export type WatchPairDto = z.infer<typeof watchPairDtoSchema>;

export interface WatchPairingCodeResponseDto {
  code: string;
  expiresAt: string;
}
