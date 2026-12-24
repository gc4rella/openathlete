import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { PrismaService } from '../prisma/services/prisma.service';
import { LiveCoachController } from './live-coach.controller';
import { LiveCoachService } from './live-coach.service';
import { WatchPairingService } from './watch-pairing.service';

@Module({
  imports: [AuthModule],
  controllers: [LiveCoachController],
  providers: [LiveCoachService, WatchPairingService, PrismaService],
})
export class LiveCoachModule {}
