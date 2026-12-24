import { randomInt } from 'node:crypto';

import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { TokenType } from '@openathlete/database';
import type {
  AuthResponseDto,
  WatchPairingCodeResponseDto,
} from '@openathlete/shared';

import { AuthUser } from 'src/modules/auth/decorators/user.decorator';
import { AuthService } from 'src/modules/auth/services/auth.service';
import { PrismaService } from 'src/modules/prisma/services/prisma.service';

export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 10;
const CODE_PREFIX = 'watch-pairing:';

/**
 * Pairs an Apple Watch with an OpenAthlete account.
 *
 * The athlete shows a 6-digit code in OpenAthlete settings and types it on the
 * watch. The watch exchanges it once for a normal access/refresh token pair,
 * so sign-in works the same for password and Google accounts.
 */
@Injectable()
export class WatchPairingService {
  /** Failed attempts per client, to slow down guessing. In memory, per instance. */
  private readonly attempts = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  async createCode(user: AuthUser): Promise<WatchPairingCodeResponseDto> {
    if (!user.athlete) {
      throw new ForbiddenException('Only athletes can pair a watch');
    }

    // One active code per user.
    await this.prisma.token.deleteMany({
      where: { userId: user.userId, type: TokenType.WATCH_PAIRING },
    });

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
      try {
        const token = await this.prisma.token.create({
          data: {
            token: CODE_PREFIX + code,
            type: TokenType.WATCH_PAIRING,
            user: { connect: { userId: user.userId } },
          },
        });
        return {
          code,
          expiresAt: new Date(
            token.createdAt.getTime() + PAIRING_CODE_TTL_MS,
          ).toISOString(),
        };
      } catch (error) {
        // Another user holds this code right now (unique constraint); try again.
        if ((error as { code?: string })?.code !== 'P2002') throw error;
      }
    }
    throw new HttpException(
      'Could not create a pairing code, try again',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  async pair(code: string, clientKey: string): Promise<AuthResponseDto> {
    this.assertNotRateLimited(clientKey);

    const token = await this.prisma.token.findFirst({
      where: { token: CODE_PREFIX + code, type: TokenType.WATCH_PAIRING },
      include: { user: { select: { userId: true, email: true } } },
    });

    const expired =
      token && Date.now() - token.createdAt.getTime() > PAIRING_CODE_TTL_MS;
    if (!token || expired) {
      this.recordFailure(clientKey);
      if (token) {
        await this.prisma.token.delete({ where: { tokenId: token.tokenId } });
      }
      throw new UnauthorizedException('Invalid or expired pairing code');
    }

    // Single use.
    await this.prisma.token.delete({ where: { tokenId: token.tokenId } });
    this.attempts.delete(clientKey);

    return this.authService.issueTokensForUser(token.user);
  }

  private assertNotRateLimited(clientKey: string) {
    const entry = this.attempts.get(clientKey);
    if (
      entry &&
      entry.resetAt > Date.now() &&
      entry.count >= MAX_ATTEMPTS_PER_WINDOW
    ) {
      throw new HttpException(
        'Too many pairing attempts, wait a few minutes',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailure(clientKey: string) {
    const now = Date.now();
    const entry = this.attempts.get(clientKey);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(clientKey, {
        count: 1,
        resetAt: now + PAIRING_CODE_TTL_MS,
      });
    } else {
      entry.count += 1;
    }
  }
}
