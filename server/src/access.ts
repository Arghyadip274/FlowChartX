import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

export const MIN_PASSWORD = 12;
const LOCAL = ['localhost', '127.0.0.1'];

/** Refuse to put the app on a network without a proper password. */
export function checkAccess(host: string, password: string | undefined): void {
  if (LOCAL.includes(host)) return;
  if (!password || password.length < MIN_PASSWORD) {
    throw new Error(`APP_PASSWORD must be set to at least ${MIN_PASSWORD} characters when HOST is ${host}.`);
  }
}

/** Local use without a password: only accept local host names (DNS rebinding). */
export const localOnly: RequestHandler = (req, res, next) => {
  if (LOCAL.includes(req.hostname)) next();
  else res.status(403).end();
};

const digest = (value: string) => createHash('sha256').update(value).digest();

/** One shared password through the browser's own sign-in box. Any user name works. */
export function requirePassword(password: string, delayMs = 800): RequestHandler {
  const expected = digest(password);
  return (req, res, next) => {
    const [scheme, encoded = ''] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'basic') {
      const given = Buffer.from(encoded, 'base64').toString('utf8');
      if (timingSafeEqual(digest(given.slice(given.indexOf(':') + 1)), expected)) return next();
    }
    // Slow down guessing; the first, credential-free request is answered at once.
    setTimeout(() => {
      res.set('WWW-Authenticate', 'Basic realm="FlowChartX", charset="UTF-8"').status(401).send('Password required');
    }, encoded ? delayMs : 0);
  };
}
