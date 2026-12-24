import client, { routes } from '@/utils/axios';
import { useMutation, useQuery } from '@tanstack/react-query';

import type { WatchPairingCodeResponseDto } from '@openathlete/shared';

export class LiveCoachAPI {
  static async getStatus(): Promise<{ available: boolean }> {
    const res = await client.get(routes.liveCoach.status);
    return res.data;
  }

  static async createPairingCode(): Promise<WatchPairingCodeResponseDto> {
    const res = await client.post(routes.liveCoach.pairingCode);
    return res.data;
  }
}

export const useLiveCoachStatusQuery = () =>
  useQuery({
    queryKey: ['live-coach', 'status'],
    queryFn: () => LiveCoachAPI.getStatus(),
    staleTime: 5 * 60 * 1000,
  });

export const useCreateWatchPairingCodeMutation = () =>
  useMutation({
    mutationFn: () => LiveCoachAPI.createPairingCode(),
  });
