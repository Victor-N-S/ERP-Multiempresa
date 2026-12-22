import type { NextFunction, Request, Response } from 'express';

type Bucket = { count: number; resetAt: number };

export function createLoginRateLimit(options: { maxAttempts?: number; windowMs?: number } = {}) {
  const maxAttempts = options.maxAttempts ?? 10;
  const windowMs = options.windowMs ?? 15 * 60_000;
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    buckets.set(key, bucket);
    res.setHeader('x-ratelimit-limit', maxAttempts);
    res.setHeader('x-ratelimit-remaining', Math.max(0, maxAttempts - bucket.count));
    res.setHeader('x-ratelimit-reset', Math.ceil(bucket.resetAt / 1000));
    if (bucket.count > maxAttempts) {
      res.status(429).json({ statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde antes de tentar novamente.' });
      return;
    }
    next();
  };
}
