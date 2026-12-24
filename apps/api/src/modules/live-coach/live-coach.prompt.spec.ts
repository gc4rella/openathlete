import {
  LIVE_COACH_TRIGGER,
  liveCoachSnapshotDtoSchema,
} from '@openathlete/shared';

import {
  buildLiveCoachMessages,
  formatDuration,
  formatPace,
  sanitizeCue,
} from './live-coach.prompt';

const snapshot = (overrides: Record<string, unknown> = {}) =>
  liveCoachSnapshotDtoSchema.parse({
    trigger: LIVE_COACH_TRIGGER.PERIODIC,
    elapsedSec: 1265,
    distanceM: 4210,
    heartRate: { current: 162.4, average: 151, zone: 4 },
    pace: { current: 285, average: 300 },
    ...overrides,
  });

describe('formatting', () => {
  it('formats pace as min:ss per km', () => {
    expect(formatPace(285)).toBe('4:45 /km');
    expect(formatPace(null)).toBe('n/a');
    expect(formatPace(0)).toBe('n/a');
  });

  it('formats durations with hours only when needed', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

describe('buildLiveCoachMessages', () => {
  it('puts the live numbers in the user message', () => {
    const [system, user] = buildLiveCoachMessages(snapshot());

    expect(system.role).toBe('system');
    expect(system.content).toContain('"en"');
    expect(user.content).toContain('Elapsed: 21:05, distance: 4.21 km');
    expect(user.content).toContain('162 bpm now, 151 bpm average, zone 4');
    expect(user.content).toContain('4:45 /km now, 5:00 /km average');
  });

  it('converts a pace target from m/s and lists the planned step', () => {
    const [, user] = buildLiveCoachMessages(
      snapshot({
        trigger: LIVE_COACH_TRIGGER.STEP_END,
        plannedStep: {
          name: '1 km rep',
          targetType: 'PACE',
          targetMin: 1000 / 250, // 4:10 /km
          targetMax: 1000 / 240, // 4:00 /km
          remainingSec: 90,
        },
      }),
    );

    expect(user.content).toContain(
      'Planned step: 1 km rep, pace between 4:00 /km and 4:10 /km, 1:30 left',
    );
  });

  it('adds session notes, sorted zones and cues already given', () => {
    const [, user] = buildLiveCoachMessages(
      snapshot({ recentCues: ['Heart rate above zone 3'], language: 'fr' }),
      {
        sessionTitle: 'Tempo 3x10 min',
        sessionNotes: 'Stay relaxed on the climbs',
        heartRateZones: [
          { index: 1, name: 'Endurance', min: 131, max: 150 },
          { index: 0, name: 'Recovery', min: 100, max: 130 },
        ],
      },
    );

    expect(user.content).toContain('Planned session: Tempo 3x10 min');
    expect(user.content).toContain('Session notes: Stay relaxed on the climbs');
    expect(user.content).toContain(
      'Heart rate zones (bpm): Z1 Recovery 100-130; Z2 Endurance 131-150',
    );
    expect(user.content).toContain('Already said: Heart rate above zone 3');
  });

  it('never includes identity fields', () => {
    const [, user] = buildLiveCoachMessages(snapshot());

    expect(user.content).not.toMatch(/email|athleteId|userId/i);
  });
});

describe('sanitizeCue', () => {
  it('returns null for SKIP or empty answers', () => {
    expect(sanitizeCue('SKIP')).toBeNull();
    expect(sanitizeCue('  skip.  ')).toBeNull();
    expect(sanitizeCue('')).toBeNull();
    expect(sanitizeCue(null)).toBeNull();
  });

  it('keeps only the first sentence and strips markdown and quotes', () => {
    expect(
      sanitizeCue('"**Ease off** a little, you are 10 s fast. Then hold it."'),
    ).toBe('Ease off a little, you are 10 s fast.');
  });

  it('caps very long answers', () => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const cue = sanitizeCue(long)!;

    expect(cue.split(' ')).toHaveLength(25);
    expect(cue.endsWith('.')).toBe(true);
  });
});
