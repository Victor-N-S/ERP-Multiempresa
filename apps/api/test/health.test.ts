import { describe, expect, it, vi } from 'vitest';
import { HealthController } from '../src/health.controller';

describe('HealthController', () => {
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) };
  it('informa que a API está saudável', () => expect(new HealthController(prisma as never).check()).toMatchObject({ status: 'ok', service: 'alan-api' }));
  it('confirma prontidão do banco', async () => expect(new HealthController(prisma as never).ready()).resolves.toMatchObject({ status: 'ready', database: 'ok' }));
});
