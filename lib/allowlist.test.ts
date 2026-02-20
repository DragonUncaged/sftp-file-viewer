import {describe, expect, it} from 'vitest';
import {isHostAllowed} from './allowlist';

describe('isHostAllowed', () => {
  it('allows every host when no list is set', () => {
    expect(isHostAllowed('anything.example.net', undefined)).toBe(true);
    expect(isHostAllowed('10.0.0.5', '')).toBe(true);
    expect(isHostAllowed('10.0.0.5', ' , ')).toBe(true);
  });

  it('matches exact hostnames whatever the case or spacing', () => {
    const list = ' sftp.example.com , Files.Example.org ';
    expect(isHostAllowed('SFTP.example.com', list)).toBe(true);
    expect(isHostAllowed('files.example.org.', list)).toBe(true);
    expect(isHostAllowed('other.example.com', list)).toBe(false);
  });

  it('matches subdomains for a wildcard, but not the bare domain', () => {
    const list = '*.example.com';
    expect(isHostAllowed('a.example.com', list)).toBe(true);
    expect(isHostAllowed('a.b.example.com', list)).toBe(true);
    expect(isHostAllowed('example.com', list)).toBe(false);
  });

  it('is not fooled by lookalike names', () => {
    const list = 'sftp.example.com,*.example.com';
    expect(isHostAllowed('evilexample.com', list)).toBe(false);
    expect(isHostAllowed('sftp.example.com.evil.net', list)).toBe(false);
  });

  it('does not let an address stand in for an allowed name', () => {
    expect(isHostAllowed('127.0.0.1', 'localhost')).toBe(false);
    expect(isHostAllowed('169.254.169.254', 'sftp.example.com')).toBe(false);
  });
});
