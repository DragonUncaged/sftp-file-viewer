import fs from 'node:fs';
import type {AddressInfo} from 'node:net';
import path from 'node:path';
import ssh2, {type Attributes} from 'ssh2';

const {Server, utils} = ssh2;
const {STATUS_CODE} = utils.sftp;

export const CREDENTIALS = {username: 'demo', password: 'secret'};

interface Handle {
  fd?: number;
  names?: string[];
  dir?: string;
}

function attrsOf(stats: fs.Stats): Attributes {
  return {
    mode: stats.mode,
    uid: stats.uid,
    gid: stats.gid,
    size: stats.size,
    atime: Math.floor(stats.atimeMs / 1000),
    mtime: Math.floor(stats.mtimeMs / 1000),
  };
}

/** The client reads the entry type from the first character, as in `ls -l`. */
function longnameOf(name: string, stats: fs.Stats): string {
  const type = stats.isDirectory() ? 'd' : stats.isSymbolicLink() ? 'l' : '-';
  return `${type}rw-r--r-- 1 demo demo ${stats.size} Jan 1 00:00 ${name}`;
}

/**
 * A read-only SFTP server over `root`, on a random local port. It implements
 * only the requests the client makes for listing, stat, and reading.
 */
export async function startSftpServer(root: string) {
  const local = (remote: string) =>
    path.join(root, path.posix.normalize(`/${remote}`));
  let connections = 0;

  const server = new Server(
    {hostKeys: [utils.generateKeyPairSync('ed25519').private]},
    client => {
      client.on('error', () => {});
      client.on('authentication', ctx => {
        if (
          ctx.method === 'password' &&
          ctx.username === CREDENTIALS.username &&
          ctx.password === CREDENTIALS.password
        ) {
          ctx.accept();
        } else {
          ctx.reject(['password']);
        }
      });
      client.on('ready', () => {
        connections++;
        client.on('close', () => connections--);
        client.on('session', acceptSession => {
          acceptSession().on('sftp', acceptSftp => {
            const sftp = acceptSftp();
            const handles = new Map<number, Handle>();
            let nextHandle = 0;

            const open = (handle: Handle) => {
              const id = Buffer.alloc(4);
              id.writeUInt32BE(nextHandle);
              handles.set(nextHandle++, handle);
              return id;
            };
            const lookup = (id: Buffer) => handles.get(id.readUInt32BE(0));
            const fail = (reqId: number, error: unknown) =>
              sftp.status(
                reqId,
                (error as NodeJS.ErrnoException).code === 'ENOENT'
                  ? STATUS_CODE.NO_SUCH_FILE
                  : STATUS_CODE.FAILURE,
              );
            const stat =
              (read: (file: string) => fs.Stats) =>
              (reqId: number, remote: string) => {
                try {
                  sftp.attrs(reqId, attrsOf(read(local(remote))));
                } catch (error) {
                  fail(reqId, error);
                }
              };

            sftp.on('STAT', stat(fs.statSync));
            sftp.on('LSTAT', stat(fs.lstatSync));
            sftp.on('OPENDIR', (reqId, remote) => {
              try {
                const dir = local(remote);
                sftp.handle(reqId, open({dir, names: fs.readdirSync(dir)}));
              } catch (error) {
                fail(reqId, error);
              }
            });
            sftp.on('READDIR', (reqId, id) => {
              const handle = lookup(id);
              const names = handle?.names?.splice(0) ?? [];
              if (!handle?.dir || names.length === 0) {
                sftp.status(reqId, STATUS_CODE.EOF);
                return;
              }
              const dir = handle.dir;
              sftp.name(
                reqId,
                names.map(name => {
                  const stats = fs.lstatSync(path.join(dir, name));
                  return {
                    filename: name,
                    longname: longnameOf(name, stats),
                    attrs: attrsOf(stats),
                  };
                }),
              );
            });
            sftp.on('OPEN', (reqId, remote) => {
              try {
                sftp.handle(reqId, open({fd: fs.openSync(local(remote), 'r')}));
              } catch (error) {
                fail(reqId, error);
              }
            });
            sftp.on('READ', (reqId, id, offset, length) => {
              const fd = lookup(id)?.fd;
              if (fd === undefined) {
                sftp.status(reqId, STATUS_CODE.FAILURE);
                return;
              }
              const chunk = Buffer.alloc(length);
              const read = fs.readSync(fd, chunk, 0, length, offset);
              if (read === 0) {
                sftp.status(reqId, STATUS_CODE.EOF);
              } else {
                sftp.data(reqId, chunk.subarray(0, read));
              }
            });
            sftp.on('CLOSE', (reqId, id) => {
              const fd = lookup(id)?.fd;
              if (fd !== undefined) fs.closeSync(fd);
              handles.delete(id.readUInt32BE(0));
              sftp.status(reqId, STATUS_CODE.OK);
            });
          });
        });
      });
    },
  );

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

  return {
    port: (server.address() as AddressInfo).port,
    openConnections: () => connections,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}
