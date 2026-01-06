import path from 'node:path';
import SftpClient from 'ssh2-sftp-client';
import {cookies} from 'next/headers';
import {SESSION_COOKIE, unseal, type SftpCredentials} from './session';

export interface RemoteEntry {
  name: string;
  path: string;
  type: 'file' | 'directory' | 'link';
  size: number;
  modifiedAt: number;
}

/** Collapses `..`/`.` and guarantees a single leading slash. */
export function normalizeRemotePath(input: string | null | undefined): string {
  const raw = (input ?? '/').trim() || '/';
  const resolved = path.posix.normalize(raw.startsWith('/') ? raw : `/${raw}`);
  return resolved.length > 1 ? resolved.replace(/\/+$/, '') : '/';
}

export async function readSession(): Promise<SftpCredentials | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? unseal(token) : null;
}

/**
 * Opens a connection, runs `fn`, and always closes it. Serverless invocations
 * are stateless, so every request pays a fresh handshake rather than pooling.
 */
export async function withSftp<T>(
  creds: SftpCredentials,
  fn: (client: SftpClient) => Promise<T>,
): Promise<T> {
  const client = new SftpClient();
  try {
    await client.connect({
      host: creds.host,
      port: creds.port,
      username: creds.username,
      ...(creds.password ? {password: creds.password} : {}),
      ...(creds.privateKey ? {privateKey: creds.privateKey} : {}),
      ...(creds.passphrase ? {passphrase: creds.passphrase} : {}),
      readyTimeout: 15000,
    });
    return await fn(client);
  } finally {
    await client.end().catch(() => {});
  }
}

export async function listDirectory(
  creds: SftpCredentials,
  dir: string,
): Promise<RemoteEntry[]> {
  const target = normalizeRemotePath(dir);
  const entries = await withSftp(creds, client => client.list(target));

  return entries
    .map(entry => ({
      name: entry.name,
      path: path.posix.join(target, entry.name),
      type:
        entry.type === 'd'
          ? ('directory' as const)
          : entry.type === 'l'
            ? ('link' as const)
            : ('file' as const),
      size: entry.size,
      modifiedAt: entry.modifyTime,
    }))
    .sort((a, b) => {
      if (a.type === 'directory' && b.type !== 'directory') return -1;
      if (a.type !== 'directory' && b.type === 'directory') return 1;
      return a.name.localeCompare(b.name);
    });
}

export function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown SFTP error';
}
