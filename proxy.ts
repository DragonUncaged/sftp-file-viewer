import {NextResponse, type NextRequest} from 'next/server';
import {isAuthorized} from '@/lib/basic-auth';

/** Puts the whole app behind HTTP Basic auth when BASIC_AUTH is set. */
export function proxy(request: NextRequest) {
  const expected = process.env.BASIC_AUTH;
  if (!expected || isAuthorized(request.headers.get('authorization'), expected)) {
    return NextResponse.next();
  }
  return new NextResponse('Authentication required', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="SFTP File Viewer", charset="UTF-8"',
    },
  });
}

export const config = {
  // Build assets hold no user data, so they skip the check.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
