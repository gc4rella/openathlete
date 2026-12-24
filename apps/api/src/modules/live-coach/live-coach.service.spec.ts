import { ForbiddenException } from '@nestjs/common';

import {
  LIVE_COACH_TRIGGER,
  liveCoachSnapshotDtoSchema,
} from '@openathlete/shared';

import { LiveCoachService } from './live-coach.service';

const athleteUser = {
  userId: 1,
  email: 'athlete@example.com',
  athlete: { athleteId: 7 },
};

const snapshot = liveCoachSnapshotDtoSchema.parse({
  trigger: LIVE_COACH_TRIGGER.PERIODIC,
  elapsedSec: 600,
  distanceM: 2000,
});

function prismaMock(consentAt: Date | null) {
  return {
    athleteSettings: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          consentAt === undefined ? null : { liveCoachingConsentAt: consentAt },
        ),
    },
    event: { findFirst: jest.fn().mockResolvedValue(null) },
    trainingZone: { findMany: jest.fn().mockResolvedValue([]) },
  };
}

function configMock(values: Record<string, string | undefined>) {
  return { get: (key: string) => values[key] };
}

function service(
  consentAt: Date | null,
  config: Record<string, string | undefined> = {},
) {
  const prisma = prismaMock(consentAt);
  return {
    prisma,
    service: new LiveCoachService(prisma as never, configMock(config) as never),
  };
}

describe('LiveCoachService', () => {
  it('refuses when the athlete has not consented', async () => {
    const { service: s } = service(null, { LIVE_COACH_MODEL: 'test-model' });

    await expect(s.getCue(athleteUser, snapshot)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refuses users without an athlete profile', async () => {
    const { service: s } = service(new Date(), { LIVE_COACH_MODEL: 'm' });

    await expect(
      s.getCue({ ...athleteUser, athlete: null }, snapshot),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('is off when no model is configured', async () => {
    const { service: s } = service(new Date());

    expect(s.isAvailable()).toBe(false);
    await expect(s.getCue(athleteUser, snapshot)).resolves.toEqual({
      message: null,
      skipped: 'NO_PROVIDER',
    });
  });

  it('returns the cleaned model answer and scopes the event to the athlete', async () => {
    const { service: s, prisma } = service(new Date(), {
      LIVE_COACH_MODEL: 'test-model',
    });
    (s as unknown as { complete: unknown }).complete = jest
      .fn()
      .mockResolvedValue('**Nice rhythm**, hold this pace. Keep going.');

    const result = await s.getCue(athleteUser, { ...snapshot, eventId: 42 });

    expect(result).toEqual({ message: 'Nice rhythm, hold this pace.' });
    expect(prisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { eventId: 42, athleteId: 7 } }),
    );
  });

  it('stays quiet when the model fails', async () => {
    const { service: s } = service(new Date(), { LIVE_COACH_MODEL: 'm' });
    (s as unknown as { complete: unknown }).complete = jest
      .fn()
      .mockRejectedValue(new Error('boom'));

    await expect(s.getCue(athleteUser, snapshot)).resolves.toEqual({
      message: null,
      skipped: 'ERROR',
    });
  });
});
