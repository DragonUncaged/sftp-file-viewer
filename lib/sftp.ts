import path from 'node:path';
import SftpClient from 'ssh2-sftp-client';
import {cookies} from 'next/headers';
import {SESSION_COOKIE, unseal, type SftpCredentials} from './session';

export interface RemoteEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  /** Set on symlinks. A resolved link reports its target's type, size, and date. */
  link?: 'resolved' | 'broken';
  size: number;
  modifiedAt: number;
}

/** Keeps the client's per-call listeners under Node's 10-per-event warning. */
const STAT_BATCH = 8;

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
    await client.connect({...creds, readyTimeout: 15000});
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

  return withSftp(creds, async client => {
    const entries = (await client.list(target)).map(
      (item): RemoteEntry => ({
        name: item.name,
        path: path.posix.join(target, item.name),
        type: item.type === 'd' ? 'directory' : 'file',
        ...(item.type === 'l' ? {link: 'broken'} : {}),
        size: item.size,
        modifiedAt: item.modifyTime,
      }),
    );

    // A link stays marked broken unless its target can be read.
    const links = entries.filter(entry => entry.link);
    for (let i = 0; i < links.length; i += STAT_BATCH) {
      await Promise.all(
        links.slice(i, i + STAT_BATCH).map(async entry => {
          const stat = await client.stat(entry.path).catch(() => null);
          if (stat) {
            entry.link = 'resolved';
            entry.type = stat.isDirectory ? 'directory' : 'file';
            entry.size = stat.size;
            entry.modifiedAt = stat.modifyTime;
          }
        }),
      );
    }

    return entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  });
}

export function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown SFTP error';
}
