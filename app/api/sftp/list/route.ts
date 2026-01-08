import {NextResponse} from 'next/server';
import {
  listDirectory,
  normalizeRemotePath,
  readSession,
  toMessage,
} from '@/lib/sftp';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const creds = await readSession();
  if (!creds) {
    return NextResponse.json({error: 'Not connected'}, {status: 401});
  }

  const target = normalizeRemotePath(
    new URL(request.url).searchParams.get('path'),
  );

  try {
    return NextResponse.json({
      path: target,
      entries: await listDirectory(creds, target),
    });
  } catch (error) {
    return NextResponse.json({error: toMessage(error)}, {status: 502});
  }
}
