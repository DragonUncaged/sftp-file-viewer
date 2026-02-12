import crypto from 'node:crypto';

function digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

/**
 * Checks an Authorization header against `user:password`. Both sides are
 * hashed first so the comparison takes the same time whatever was sent.
 */
export function isAuthorized(header: string | null, expected: string): boolean {
  if (!header?.startsWith('Basic ')) return false;
  const sent = Buffer.from(header.slice(6), 'base64').toString('utf8');
  return crypto.timingSafeEqual(digest(sent), digest(expected));
}
