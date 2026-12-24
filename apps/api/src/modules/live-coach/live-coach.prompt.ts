import type { LiveCoachSnapshotDto } from '@openathlete/shared';

/**
 * Pure helpers that turn a live workout snapshot into a short chat prompt and
 * clean up the model's answer. Kept free of Nest and Prisma so they are easy
 * to test.
 *
 * Privacy: the prompt carries workout numbers, the planned session and the
 * athlete's heart rate zones only. No name, email or account id is sent.
 */

export interface LiveCoachZone {
  index: number;
  name: string;
  min: number;
  max: number;
}

export interface LiveCoachContext {
  sessionTitle?: string | null;
  sessionNotes?: string | null;
  heartRateZones?: LiveCoachZone[];
}

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

/** The model answers this when it has nothing useful to say. */
export const SKIP_TOKEN = 'SKIP';

const MAX_CUE_WORDS = 25;
const MAX_NOTES_CHARS = 400;

export function formatPace(secondsPerKm: number | null | undefined): string {
  if (!secondsPerKm || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) {
    return 'n/a';
  }
  const rounded = Math.round(secondsPerKm);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')} /km`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = m.toString().padStart(2, '0');
  const ss = sec.toString().padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

function formatTarget(
  targetType: string | null | undefined,
  min: number | null | undefined,
  max: number | null | undefined,
): string | null {
  if (!targetType || (min == null && max == null)) return null;
  if (targetType === 'PACE') {
    // Targets are stored as speed in m/s; convert to pace for the model.
    const toPace = (v: number | null | undefined) =>
      v && v > 0 ? formatPace(1000 / v) : 'n/a';
    // Faster speed means lower pace, so max speed is the fast end.
    return `pace between ${toPace(max)} and ${toPace(min)}`;
  }
  const unit =
    targetType === 'HEARTRATE'
      ? 'bpm'
      : targetType === 'POWER'
        ? 'W'
        : targetType === 'CADENCE'
          ? 'spm'
          : '';
  return `${targetType.toLowerCase()} ${min ?? '?'}-${max ?? '?'} ${unit}`.trim();
}

export function buildLiveCoachMessages(
  snapshot: LiveCoachSnapshotDto,
  context: LiveCoachContext = {},
): ChatMessage[] {
  const system = [
    "You are an endurance coach speaking into an athlete's ear during a live workout.",
    `Reply with ONE short sentence (at most ${MAX_CUE_WORDS - 5} words) that will be read aloud.`,
    `Reply in the language with code "${snapshot.language}".`,
    'Be specific and actionable: refer to the numbers and the planned target.',
    'Do not repeat cues the athlete already heard. Do not give medical advice.',
    'If the athlete reports or shows signs of something dangerous, tell them to slow down and stop if needed.',
    `If there is nothing useful to say, reply exactly ${SKIP_TOKEN}.`,
  ].join(' ');

  const lines: string[] = [];
  lines.push(`Trigger: ${snapshot.trigger}`);
  lines.push(`Sport: ${snapshot.sport}`);
  lines.push(
    `Elapsed: ${formatDuration(snapshot.elapsedSec)}, distance: ${(snapshot.distanceM / 1000).toFixed(2)} km`,
  );

  const hr = snapshot.heartRate;
  if (hr && (hr.current != null || hr.average != null)) {
    const zone = hr.zone != null ? `, zone ${hr.zone}` : '';
    lines.push(
      `Heart rate: ${hr.current != null ? Math.round(hr.current) : 'n/a'} bpm now, ${hr.average != null ? Math.round(hr.average) : 'n/a'} bpm average${zone}`,
    );
  }
  if (snapshot.pace) {
    lines.push(
      `Pace: ${formatPace(snapshot.pace.current)} now, ${formatPace(snapshot.pace.average)} average`,
    );
  }
  if (snapshot.cadence != null) {
    lines.push(`Cadence: ${Math.round(snapshot.cadence)} spm`);
  }
  if (snapshot.powerW != null) {
    lines.push(`Power: ${Math.round(snapshot.powerW)} W`);
  }
  if (snapshot.elevationGainM != null) {
    lines.push(`Elevation gain: ${Math.round(snapshot.elevationGainM)} m`);
  }

  const step = snapshot.plannedStep;
  if (step) {
    const parts = [
      step.name || step.stepType || 'current step',
      formatTarget(step.targetType, step.targetMin, step.targetMax),
      step.remainingSec != null
        ? `${formatDuration(step.remainingSec)} left`
        : null,
      step.remainingM != null ? `${Math.round(step.remainingM)} m left` : null,
    ].filter(Boolean);
    lines.push(`Planned step: ${parts.join(', ')}`);
  }

  if (context.sessionTitle) {
    lines.push(`Planned session: ${context.sessionTitle}`);
  }
  if (context.sessionNotes) {
    lines.push(
      `Session notes: ${context.sessionNotes.slice(0, MAX_NOTES_CHARS)}`,
    );
  }
  if (context.heartRateZones?.length) {
    const zones = [...context.heartRateZones]
      .sort((a, b) => a.index - b.index)
      .map(
        (z) =>
          `Z${z.index + 1} ${z.name} ${Math.round(z.min)}-${Math.round(z.max)}`,
      )
      .join('; ');
    lines.push(`Heart rate zones (bpm): ${zones}`);
  }
  if (snapshot.recentCues.length) {
    lines.push(`Already said: ${snapshot.recentCues.join(' | ')}`);
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') },
  ];
}

/**
 * Turns the raw model output into one speakable sentence, or null when the
 * model chose to stay quiet or returned nothing usable.
 */
export function sanitizeCue(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let text = raw
    .replace(/[*_`#>]/g, '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.toUpperCase().startsWith(SKIP_TOKEN)) return null;

  // Keep only the first sentence.
  const firstSentence = text.match(/^.*?[.!?](\s|$)/);
  if (firstSentence) text = firstSentence[0].trim();

  const words = text.split(' ');
  if (words.length > MAX_CUE_WORDS) {
    text =
      words
        .slice(0, MAX_CUE_WORDS)
        .join(' ')
        .replace(/[,;:]$/, '') + '.';
  }
  return text;
}
