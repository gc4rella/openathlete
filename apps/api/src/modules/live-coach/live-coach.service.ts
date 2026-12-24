import OpenAI from 'openai';

import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  ApiEnvSchemaType,
  LiveCoachCueResponseDto,
  LiveCoachSnapshotDto,
} from '@openathlete/shared';

import { AuthUser } from 'src/modules/auth/decorators/user.decorator';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

import {
  type ChatMessage,
  type LiveCoachContext,
  buildLiveCoachMessages,
  sanitizeCue,
} from './live-coach.prompt';

/** The watch gives up waiting after this, so the API should too. */
export const LIVE_COACH_TIMEOUT_MS = 4000;

export type LiveCoachCompletion = (
  messages: ChatMessage[],
  signal: AbortSignal,
) => Promise<string | null>;

@Injectable()
export class LiveCoachService {
  private readonly logger = new Logger(LiveCoachService.name);
  private readonly complete: LiveCoachCompletion | null;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService<ApiEnvSchemaType, true>,
  ) {
    this.complete = createCompletion(configService);
  }

  /** Whether a live coaching model is configured on this server. */
  isAvailable(): boolean {
    return this.complete !== null;
  }

  async getCue(
    user: AuthUser,
    snapshot: LiveCoachSnapshotDto,
  ): Promise<LiveCoachCueResponseDto> {
    const athleteId = user.athlete?.athleteId;
    if (!athleteId) {
      throw new ForbiddenException('Live coaching is for athletes only');
    }

    const settings = await this.prisma.athleteSettings.findUnique({
      where: { athleteId },
      select: { liveCoachingConsentAt: true },
    });
    if (!settings?.liveCoachingConsentAt) {
      throw new ForbiddenException(
        'Turn on live coaching in OpenAthlete settings first',
      );
    }

    if (!this.complete) {
      return { message: null, skipped: 'NO_PROVIDER' };
    }

    const context = await this.loadContext(athleteId, snapshot);
    const messages = buildLiveCoachMessages(snapshot, context);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LIVE_COACH_TIMEOUT_MS);
    try {
      const raw = await this.complete(messages, controller.signal);
      return { message: sanitizeCue(raw) };
    } catch (error) {
      if (controller.signal.aborted) {
        return { message: null, skipped: 'TIMEOUT' };
      }
      // Never log the snapshot itself: it is health data.
      this.logger.warn(
        `Live coach completion failed: ${(error as Error)?.message ?? error}`,
      );
      return { message: null, skipped: 'ERROR' };
    } finally {
      clearTimeout(timer);
    }
  }

  private async loadContext(
    athleteId: number,
    snapshot: LiveCoachSnapshotDto,
  ): Promise<LiveCoachContext> {
    const [event, zones] = await Promise.all([
      snapshot.eventId
        ? this.prisma.event.findFirst({
            where: { eventId: snapshot.eventId, athleteId },
            select: { name: true, training: { select: { description: true } } },
          })
        : Promise.resolve(null),
      this.prisma.trainingZone.findMany({
        where: { athleteId, type: 'HEARTRATE' },
        select: {
          index: true,
          name: true,
          values: { select: { min: true, max: true, sports: true } },
        },
      }),
    ]);

    const heartRateZones = zones.flatMap((zone) => {
      // Prefer the value for this sport, then a value that applies to all sports.
      const value =
        zone.values.find((v) =>
          (v.sports as string[]).includes(snapshot.sport),
        ) ?? zone.values.find((v) => v.sports.length === 0);
      return value
        ? [
            {
              index: zone.index,
              name: zone.name,
              min: value.min,
              max: value.max,
            },
          ]
        : [];
    });

    return {
      sessionTitle: event?.name ?? null,
      sessionNotes: event?.training?.description || null,
      heartRateZones,
    };
  }
}

/**
 * Builds the model call from configuration. Any OpenAI-compatible chat
 * endpoint works (OpenAI, Mistral, a self-hosted vLLM or Ollama server...).
 * Returns null when LIVE_COACH_MODEL is not set, which turns the feature off.
 */
function createCompletion(
  configService: ConfigService<ApiEnvSchemaType, true>,
): LiveCoachCompletion | null {
  const model = configService.get('LIVE_COACH_MODEL', { infer: true });
  if (!model) return null;

  const client = new OpenAI({
    apiKey:
      configService.get('LIVE_COACH_API_KEY', { infer: true }) ||
      configService.get('OPENAI_API_KEY', { infer: true }) ||
      '',
    baseURL:
      configService.get('LIVE_COACH_BASE_URL', { infer: true }) || undefined,
    maxRetries: 0,
  });

  return async (messages, signal) => {
    const completion = await client.chat.completions.create(
      { model, messages },
      { signal },
    );
    return completion.choices[0]?.message?.content ?? null;
  };
}
