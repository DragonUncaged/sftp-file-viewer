import path from 'node:path';
import {NextResponse} from 'next/server';
import {contentDisposition} from '@/lib/files';
import {
  normalizeRemotePath,
  openFile,
  readSession,
  toMessage,
} from '@/lib/sftp';

/** Downloads stream without a cap; this only stops accidental giant previews. */
const MAX_PREVIEW_BYTES = 25 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.csv': 'text/csv',
  '.gif': 'image/gif',
  '.html': 'text/html',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.log': 'text/plain',
  '.md': 'text/markdown',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
  '.xml': 'application/xml',
  '.yaml': 'text/yaml',
  '.yml': 'text/yaml',
};

// Types the browser would execute in our origin on direct navigation. These are
// always sent as attachments so an untrusted file can't run script; the inline
// image preview uses an <img> tag, which renders bytes without executing them.
const ACTIVE_TYPES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xml',
]);

export async function GET(request: Request) {
  const creds = await readSession();
  if (!creds) {
    return NextResponse.json({error: 'Not connected'}, {status: 401});
  }

  const params = new URL(request.url).searchParams;
  const rawPath = params.get('path');
  if (!rawPath) {
    return NextResponse.json({error: 'path is required'}, {status: 400});
  }
  const target = normalizeRemotePath(rawPath);
  const isDownload = params.get('download') === '1';

  try {
    const {size, body} = await openFile(
      creds,
      target,
      isDownload ? Infinity : MAX_PREVIEW_BYTES,
    );

    const name = path.posix.basename(target);
    const type =
      CONTENT_TYPES[path.posix.extname(name).toLowerCase()] ??
      'application/octet-stream';
    const disposition =
      isDownload || ACTIVE_TYPES.has(type) ? 'attachment' : 'inline';

    return new Response(body, {
      headers: {
        'Content-Type': type,
        'Content-Length': String(size),
        'Content-Disposition': contentDisposition(disposition, name),
        // Stop the browser from MIME-sniffing text into executable HTML.
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return NextResponse.json({error: toMessage(error)}, {status: 502});
  }
}
