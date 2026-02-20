import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import {CREDENTIALS, startSftpServer} from '../test/sftp-server';
import type {SftpCredentials} from './session';
import {listDirectory, normalizeRemotePath, openFile} from './sftp';

describe('normalizeRemotePath', () => {
  it('defaults to the root', () => {
    expect(normalizeRemotePath(null)).toBe('/');
    expect(normalizeRemotePath('')).toBe('/');
    expect(normalizeRemotePath('  ')).toBe('/');
    expect(normalizeRemotePath('.')).toBe('/');
  });

  it('makes paths absolute and drops trailing slashes', () => {
    expect(normalizeRemotePath('var/log/')).toBe('/var/log');
    expect(normalizeRemotePath('//var//log')).toBe('/var/log');
  });

  it('cannot climb above the root', () => {
    expect(normalizeRemotePath('/var/../../etc')).toBe('/etc');
    expect(normalizeRemotePath('../../..')).toBe('/');
  });
});

describe('against a live SFTP server', () => {
  const payload = crypto.randomBytes(2 * 1024 * 1024);
  let root: string;
  let server: Awaited<ReturnType<typeof startSftpServer>>;
  let creds: SftpCredentials;

  const allClosed = () =>
    vi.waitFor(() => expect(server.openConnections()).toBe(0));

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'sftp-viewer-'));
    fs.mkdirSync(path.join(root, 'zeta'));
    fs.mkdirSync(path.join(root, 'alpha'));
    fs.writeFileSync(path.join(root, 'alpha', 'inner.txt'), 'inner');
    fs.writeFileSync(path.join(root, 'b.txt'), 'bee');
    fs.writeFileSync(path.join(root, 'a.txt'), 'hello');
    fs.writeFileSync(path.join(root, 'payload.bin'), payload);
    fs.symlinkSync('alpha', path.join(root, 'to-alpha'));
    fs.symlinkSync('a.txt', path.join(root, 'to-a'));
    fs.symlinkSync('nowhere', path.join(root, 'dangling'));

    server = await startSftpServer(root);
    creds = {host: '127.0.0.1', port: server.port, ...CREDENTIALS};
  });

  afterAll(async () => {
    await server.close();
    fs.rmSync(root, {recursive: true, force: true});
  });

  it('lists directories first, then files, each by name', async () => {
    const entries = await listDirectory(creds, '/');
    expect(entries.map(entry => entry.name)).toEqual([
      'alpha',
      'to-alpha',
      'zeta',
      'a.txt',
      'b.txt',
      'dangling',
      'payload.bin',
      'to-a',
    ]);
    expect(entries.find(entry => entry.name === 'a.txt')).toMatchObject({
      path: '/a.txt',
      type: 'file',
      size: 5,
    });
    await allClosed();
  });

  it('reports a symlink as its target and flags a broken one', async () => {
    const entries = await listDirectory(creds, '/');
    const byName = Object.fromEntries(entries.map(e => [e.name, e]));

    expect(byName['to-alpha']).toMatchObject({
      type: 'directory',
      link: 'resolved',
    });
    expect(byName['to-a']).toMatchObject({
      type: 'file',
      link: 'resolved',
      size: 5,
    });
    expect(byName['dangling']).toMatchObject({type: 'file', link: 'broken'});
    expect(byName['a.txt'].link).toBeUndefined();
  });

  it('lists through a symlinked directory', async () => {
    const entries = await listDirectory(creds, '/to-alpha');
    expect(entries).toMatchObject([
      {name: 'inner.txt', path: '/to-alpha/inner.txt'},
    ]);
  });

  it('rejects wrong credentials and closes the connection', async () => {
    await expect(
      listDirectory({...creds, password: 'wrong'}, '/'),
    ).rejects.toThrow();
    await allClosed();
  });

  it('streams a file byte for byte, then closes the connection', async () => {
    const {size, body} = await openFile(creds, '/payload.bin');
    const received = Buffer.from(await new Response(body).arrayBuffer());

    expect(size).toBe(payload.length);
    expect(received.equals(payload)).toBe(true);
    await allClosed();
  });

  it('closes the connection when the reader cancels midway', async () => {
    const {body} = await openFile(creds, '/payload.bin');
    const reader = body.getReader();
    await reader.read();
    await reader.cancel();
    await allClosed();
  });

  it('refuses anything it should not stream before opening it', async () => {
    await expect(openFile(creds, '/alpha')).rejects.toThrow(/directory/);
    await expect(openFile(creds, '/missing.txt')).rejects.toThrow(/No such file/);
    await expect(openFile(creds, '/dangling')).rejects.toThrow(/No such file/);
    await expect(openFile(creds, '/payload.bin', 1024)).rejects.toThrow(
      /previews stop at 1.0 KB/,
    );
    await allClosed();
  });
});
