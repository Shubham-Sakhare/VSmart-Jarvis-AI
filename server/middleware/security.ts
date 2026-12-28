import type express from 'express';
import { logger } from '../services/logger.ts';

const LOCAL_ORIGIN_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/**
 * Applies defensive security headers to every HTTP response.
 * Allows SAMEORIGIN framing only on /api/projects/:name/preview so Code Studio iframes keep working.
 */
export function securityHeadersMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const isProjectPreview = /^\/api\/projects\/[^/]+\/preview(?:\/|$)/.test(req.path);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', isProjectPreview ? 'SAMEORIGIN' : 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  next();
}

/**
 * Checks whether an HTTP Origin header refers to localhost / loopback or matches the request host.
 */
export function isAllowedLocalOrigin(originHeader: string, hostHeader?: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const originHost = parsed.hostname.toLowerCase();
  if (LOCAL_ORIGIN_HOSTS.has(originHost)) {
    return true;
  }
  if (hostHeader) {
    const cleanHost = hostHeader.split(':')[0]?.trim().toLowerCase();
    if (cleanHost && originHost === cleanHost) {
      return true;
    }
  }
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl) {
    try {
      const appOrigin = new URL(configuredAppUrl).origin;
      if (parsed.origin === appOrigin) return true;
    } catch {
      // Ignore invalid APP_URL
    }
  }
  return false;
}

/**
 * Blocks cross-origin browser requests from mutating local /api/* endpoints (CSRF protection).
 * Non-browser clients without an Origin header (curl, tests, Electron IPC) pass through.
 */
export function apiOriginGuardMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  // Authority mode license endpoints may be called remotely by licensed desktop clients
  if (
    process.env.VSMART_LICENSE_SERVER_MODE === 'authority' &&
    req.path.startsWith('/api/license/')
  ) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim().length > 0) {
    if (!isAllowedLocalOrigin(origin.trim(), req.headers.host)) {
      logger.warn('Blocked cross-origin API mutation', {
        method: req.method,
        path: req.path,
        origin,
      });
      res.status(403).json({ error: 'Cross-origin request blocked by VSmart local security policy.' });
      return;
    }
  }
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Creates a lightweight sliding-window in-memory rate limiter for Express routes.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}): express.RequestHandler {
  const buckets = new Map<string, RateBucket>();

  return (req, res, next) => {
    const now = Date.now();
    // Periodically prune stale buckets to prevent unbounded memory growth
    if (buckets.size > 500) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
        retryAfterSec,
      });
      return;
    }
    next();
  };
}

/**
 * Global Express error handler returning structured JSON without leaking stack traces in production.
 */
export function globalErrorHandler(
  err: unknown,
  req: express.Request,
  res: express.Response,
  _next: express.NextFunction
): void {
  const statusCandidate =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 500;
  const status = Number.isInteger(statusCandidate) && statusCandidate >= 400 && statusCandidate < 600
    ? statusCandidate
    : 500;

  logger.error('Unhandled Express route error', {
    method: req.method,
    path: req.path,
    status,
    error: err,
  });

  if (res.headersSent) {
    res.end();
    return;
  }

  const message =
    status < 500 && err instanceof Error
      ? err.message
      : process.env.NODE_ENV === 'production'
        ? 'Internal server error.'
        : err instanceof Error
          ? err.message
          : 'Internal server error.';

  res.status(status).json({ error: message });
}
