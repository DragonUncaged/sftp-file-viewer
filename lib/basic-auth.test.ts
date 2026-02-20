import {describe, expect, it} from 'vitest';
import {isAuthorized} from './basic-auth';

const basic = (credentials: string) =>
  `Basic ${Buffer.from(credentials).toString('base64')}`;

describe('isAuthorized', () => {
  it('accepts the exact user and password', () => {
    expect(isAuthorized(basic('admin:s3cret'), 'admin:s3cret')).toBe(true);
  });

  it('rejects a wrong user or password', () => {
    expect(isAuthorized(basic('admin:wrong'), 'admin:s3cret')).toBe(false);
    expect(isAuthorized(basic('root:s3cret'), 'admin:s3cret')).toBe(false);
    expect(isAuthorized(basic('admin:s3cret-and-more'), 'admin:s3cret')).toBe(
      false,
    );
  });

  it('rejects a missing, malformed, or non-Basic header', () => {
    expect(isAuthorized(null, 'admin:s3cret')).toBe(false);
    expect(isAuthorized('', 'admin:s3cret')).toBe(false);
    expect(isAuthorized('Basic !!!', 'admin:s3cret')).toBe(false);
    expect(isAuthorized('Bearer admin:s3cret', 'admin:s3cret')).toBe(false);
  });

  it('handles colons and non-ASCII characters in the password', () => {
    expect(isAuthorized(basic('admin:pa:ss:wörd'), 'admin:pa:ss:wörd')).toBe(
      true,
    );
  });

  it('never matches an expected value with no colon', () => {
    expect(isAuthorized(basic('admin:'), 'admin')).toBe(false);
  });
});
