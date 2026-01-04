import crypto from 'node:crypto';

export const SESSION_COOKIE = 'sftp_session';

export interface SftpCredentials {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  passphrase?: string;
}

let devSecret: Buffer | null = null;

function getKey(): Buffer {
  const secret = process.env.SFTP_SESSION_SECRET;
  if (secret) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SFTP_SESSION_SECRET must be set in production. Generate one with: openssl rand -hex 32',
    );
  }
  // Dev only: an ephemeral key means sessions drop whenever the server restarts.
  if (!devSecret) {
    devSecret = crypto.randomBytes(32);
    console.warn('[sftp] SFTP_SESSION_SECRET unset — using an ephemeral dev key.');
  }
  return devSecret;
}

export function seal(creds: SftpCredentials): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(creds), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export function unseal(token: string): SftpCredentials | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getKey(),
      raw.subarray(0, 12),
    );
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(json) as SftpCredentials;
  } catch {
    return null;
  }
}
