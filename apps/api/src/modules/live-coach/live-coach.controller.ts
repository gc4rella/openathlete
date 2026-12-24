import { Request } from 'express';
import { ZodValidationPipe } from 'nestjs-zod';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import {
  type AuthResponseDto,
  type LiveCoachCueResponseDto,
  type LiveCoachSnapshotDto,
  type WatchPairDto,
  type WatchPairingCodeResponseDto,
  liveCoachSnapshotDtoSchema,
  watchPairDtoSchema,
} from '@openathlete/shared';

import { JwtUser, UserTypeGuard } from 'src/modules/auth';
import { AuthUser } from 'src/modules/auth/decorators/user.decorator';

import { LiveCoachService } from './live-coach.service';
import { WatchPairingService } from './watch-pairing.service';

@ApiTags('Live coach')
@Controller('live-coach')
export class LiveCoachController {
  constructor(
    private readonly liveCoachService: LiveCoachService,
    private readonly pairingService: WatchPairingService,
  ) {}

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Get('status')
  @ApiOperation({
    summary: 'Whether live coaching is configured on this server',
  })
  status(): { available: boolean } {
    return { available: this.liveCoachService.isAvailable() };
  }

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Post('cue')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Get one spoken coaching cue for a live workout',
    description:
      'Called by the Apple Watch app every few minutes during a workout with a snapshot of live data (heart rate, pace, planned step). Returns one short sentence to read aloud, or null. Requires the athlete to have turned on live coaching in settings. The snapshot is not stored.',
  })
  @ApiResponse({ status: 403, description: 'Live coaching consent missing' })
  getCue(
    @JwtUser() user: AuthUser,
    @Body(new ZodValidationPipe(liveCoachSnapshotDtoSchema))
    body: LiveCoachSnapshotDto,
  ): Promise<LiveCoachCueResponseDto> {
    return this.liveCoachService.getCue(user, body);
  }

  @UseGuards(AuthGuard('jwt'), UserTypeGuard)
  @ApiBearerAuth()
  @Post('pairing-code')
  @ApiOperation({
    summary: 'Create a 6-digit code to pair an Apple Watch',
    description:
      'The code is valid for 10 minutes and can be used once. Creating a new code cancels the previous one.',
  })
  createPairingCode(
    @JwtUser() user: AuthUser,
  ): Promise<WatchPairingCodeResponseDto> {
    return this.pairingService.createCode(user);
  }

  @Post('pair')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Exchange a pairing code for tokens (called by the watch)',
  })
  @ApiResponse({ status: 401, description: 'Invalid or expired code' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  pair(
    @Body(new ZodValidationPipe(watchPairDtoSchema)) body: WatchPairDto,
    @Req() req: Request,
  ): Promise<AuthResponseDto> {
    return this.pairingService.pair(body.code, req.ip ?? 'unknown');
  }
}
