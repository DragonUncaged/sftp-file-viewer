import {once} from 'node:events';
import path from 'node:path';
import {finished, type Readable} from 'node:stream';
import SftpClient from 'ssh2-sftp-client';
import {cookies} from 'next/headers';
import {isHostAllowed} from './allowlist';
import {formatBytes} from './files';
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

const READY_TIMEOUT_MS = 15000;

/** Keeps the client's per-call listeners under Node's 10-per-event warning. */
const STAT_BATCH = 8;

/** Collapses `..`/`.` and guarantees a single leading slash. */
export function normalizeRemotePath(input: string | null | undefined): string {
  const raw = (input ?? '/').trim() || '/';
  const resolved = path.posix.normalize(raw.startsWith('/') ? raw : `/${raw}`);
  return resolved.length > 1 ? resolved.replace(/\/+$/, '') : '/';
}

/** A session for a host that has since left the allowlist reads as signed out. */
export async function readSession(): Promise<SftpCredentials | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const creds = token ? unseal(token) : null;
  return creds && isHostAllowed(creds.host) ? creds : null;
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
    await client.connect({...creds, readyTimeout: READY_TIMEOUT_MS});
    return await fn(client);
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Readable.toWeb enqueues chunks as they arrive, and ssh2 keeps delivering
 * in-flight reads after a cancel, which throws on the closed controller.
 * Pulling through the iterator never enqueues once the reader has gone.
 */
function toWebStream(source: Readable): ReadableStream<Uint8Array> {
  const chunks = source[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const {done, value} = await chunks.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      await chunks.return?.();
    },
  });
}

/**
 * Opens a remote file as a stream. The connection outlives this call and is
 * closed once the stream ends, fails, or is cancelled by its reader.
 */
export async function openFile(
  creds: SftpCredentials,
  file: string,
  maxBytes = Infinity,
): Promise<{size: number; body: ReadableStream<Uint8Array>}> {
  const client = new SftpClient();
  const close = () => void client.end().catch(() => {});
  try {
    await client.connect({...creds, readyTimeout: READY_TIMEOUT_MS});
    const stat = await client.stat(file);
    if (stat.isDirectory) {
      throw new Error('Path is a directory');
    }
    if (stat.size > maxBytes) {
      throw new Error(
        `File is ${formatBytes(stat.size)}; previews stop at ${formatBytes(maxBytes)}. Download it instead.`,
      );
    }

    const source = client.createReadStream(file);
    // ssh2 skips the 'close' event when a stream fails, so wait on finished().
    finished(source, close);
    // Waiting for the handle surfaces permission errors before any headers go out.
    await once(source, 'open');
    return {size: stat.size, body: toWebStream(source)};
  } catch (error) {
    close();
    throw error;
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
