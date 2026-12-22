import { describe, expect, it, vi } from 'vitest';
import { createLoginRateLimit } from '../src/auth/rate-limit';

describe('limite de tentativas de login', () => {
  it('bloqueia após o limite por endereço', () => {
    const middleware = createLoginRateLimit({ maxAttempts: 2, windowMs: 60_000 });
    const request = { ip: '127.0.0.1', socket: {} };
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const response = { setHeader: vi.fn(), status };
    const next = vi.fn();

    middleware(request as never, response as never, next);
    middleware(request as never, response as never, next);
    middleware(request as never, response as never, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'RATE_LIMITED' }));
  });
});
