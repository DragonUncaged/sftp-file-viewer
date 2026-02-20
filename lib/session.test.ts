import {afterEach, describe, expect, it, vi} from 'vitest';
import {seal, unseal, type SftpCredentials} from './session';

const creds: SftpCredentials = {
  host: 'sftp.example.com',
  port: 22,
  username: 'demo',
  password: 'correct horse battery staple',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('seal and unseal', () => {
  it('round-trips credentials', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', 'test-secret');
    expect(unseal(seal(creds))).toEqual(creds);
  });

  it('produces a different, opaque token every time', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', 'test-secret');
    const first = seal(creds);
    expect(first).not.toBe(seal(creds));
    expect(Buffer.from(first, 'base64url').toString('latin1')).not.toContain(
      'correct horse',
    );
  });

  it('rejects a token that was altered', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', 'test-secret');
    const raw = Buffer.from(seal(creds), 'base64url');
    raw[raw.length - 1] ^= 1;
    expect(unseal(raw.toString('base64url'))).toBeNull();
    expect(unseal('not-a-token')).toBeNull();
    expect(unseal('')).toBeNull();
  });

  it('rejects a token sealed under another secret', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', 'first-secret');
    const token = seal(creds);
    vi.stubEnv('SFTP_SESSION_SECRET', 'second-secret');
    expect(unseal(token)).toBeNull();
  });

  it('refuses to run in production without a secret', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => seal(creds)).toThrow(/SFTP_SESSION_SECRET/);
  });

  it('falls back to a throwaway key outside production', () => {
    vi.stubEnv('SFTP_SESSION_SECRET', '');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(unseal(seal(creds))).toEqual(creds);
  });
});
