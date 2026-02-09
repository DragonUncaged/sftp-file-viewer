import {NextResponse} from 'next/server';
import {isHostAllowed} from '@/lib/allowlist';
import {SESSION_COOKIE, seal, type SftpCredentials} from '@/lib/session';
import {listDirectory, normalizeRemotePath, toMessage} from '@/lib/sftp';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({error: 'Invalid JSON body'}, {status: 400});
  }

  const host = String(body.host ?? '').trim();
  const username = String(body.username ?? '').trim();
  const password = String(body.password ?? '');
  const privateKey = String(body.privateKey ?? '');
  const passphrase = String(body.passphrase ?? '');
  const port = Number(body.port ?? 22);

  if (!host || !username) {
    return NextResponse.json(
      {error: 'Host and username are required'},
      {status: 400},
    );
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return NextResponse.json({error: 'Port must be 1-65535'}, {status: 400});
  }
  if (!isHostAllowed(host)) {
    return NextResponse.json(
      {error: `This deployment does not allow connections to ${host}`},
      {status: 403},
    );
  }
  if (!password && !privateKey) {
    return NextResponse.json(
      {error: 'Provide either a password or a private key'},
      {status: 400},
    );
  }

  const creds: SftpCredentials = {
    host,
    port,
    username,
    ...(password ? {password} : {}),
    ...(privateKey ? {privateKey} : {}),
    ...(passphrase ? {passphrase} : {}),
  };

  const token = seal(creds);
  // Cookies cap out around 4KB; a large RSA key can blow past that.
  if (token.length > 3500) {
    return NextResponse.json(
      {error: 'Credentials too large to store. Try an ed25519 key.'},
      {status: 413},
    );
  }

  const startPath = normalizeRemotePath(String(body.path ?? ''));

  try {
    // Listing the start directory doubles as the credential check.
    const entries = await listDirectory(creds, startPath);
    const response = NextResponse.json({path: startPath, entries});
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
    return response;
  } catch (error) {
    return NextResponse.json({error: toMessage(error)}, {status: 502});
  }
}
