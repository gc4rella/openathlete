import { HttpException, UnauthorizedException } from '@nestjs/common';

import {
  PAIRING_CODE_TTL_MS,
  WatchPairingService,
} from './watch-pairing.service';

const user = { userId: 3, email: 'a@example.com', athlete: { athleteId: 9 } };
const tokens = { accessToken: 'access', refreshToken: 'refresh' };

function setup(stored: { createdAt: Date } | null) {
  const prisma = {
    token: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockImplementation(({ data }) =>
        Promise.resolve({
          tokenId: 1,
          token: data.token,
          createdAt: new Date(),
        }),
      ),
      findFirst: jest
        .fn()
        .mockResolvedValue(
          stored && { tokenId: 1, createdAt: stored.createdAt, user },
        ),
      delete: jest.fn().mockResolvedValue({}),
    },
  };
  const auth = { issueTokensForUser: jest.fn().mockReturnValue(tokens) };
  return {
    prisma,
    auth,
    service: new WatchPairingService(prisma as never, auth as never),
  };
}

describe('WatchPairingService', () => {
  it('creates a 6-digit code and cancels older ones', async () => {
    const { service, prisma } = setup(null);

    const result = await service.createCode(user);

    expect(result.code).toMatch(/^\d{6}$/);
    expect(prisma.token.deleteMany).toHaveBeenCalledWith({
      where: { userId: 3, type: 'WATCH_PAIRING' },
    });
  });

  it('exchanges a fresh code once for tokens', async () => {
    const { service, prisma, auth } = setup({ createdAt: new Date() });

    await expect(service.pair('123456', 'ip')).resolves.toEqual(tokens);
    expect(prisma.token.delete).toHaveBeenCalledWith({ where: { tokenId: 1 } });
    expect(auth.issueTokensForUser).toHaveBeenCalledWith(user);
  });

  it('rejects expired codes', async () => {
    const { service, auth } = setup({
      createdAt: new Date(Date.now() - PAIRING_CODE_TTL_MS - 1000),
    });

    await expect(service.pair('123456', 'ip')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(auth.issueTokensForUser).not.toHaveBeenCalled();
  });

  it('slows down guessing after repeated failures', async () => {
    const { service } = setup(null);

    for (let i = 0; i < 10; i++) {
      await expect(service.pair('000000', 'ip')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    }
    await expect(service.pair('000000', 'ip')).rejects.toBeInstanceOf(
      HttpException,
    );
    await expect(service.pair('000000', 'other-ip')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
