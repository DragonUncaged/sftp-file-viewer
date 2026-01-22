'use client';

import {useCallback, useState} from 'react';
import {ConnectForm, type ConnectValues} from '@/components/ConnectForm';
import {FileBrowser} from '@/components/FileBrowser';
import {FilePreview} from '@/components/FilePreview';
import type {RemoteEntry} from '@/lib/sftp';

interface Listing {
  path: string;
  entries: RemoteEntry[];
}

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return body.error ?? `Request failed (${response.status})`;
}

export default function Home() {
  const [connection, setConnection] = useState<{
    host: string;
    username: string;
  } | null>(null);
  const [listing, setListing] = useState<Listing>({path: '/', entries: []});
  const [selectedFile, setSelectedFile] = useState<RemoteEntry | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async (values: ConnectValues) => {
    setIsBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/sftp/connect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const data = (await response.json()) as Listing;
      setListing(data);
      setConnection({host: values.host, username: values.username});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setIsBusy(false);
    }
  }, []);

  const navigate = useCallback(async (target: string) => {
    setIsBusy(true);
    setError(null);
    setSelectedFile(null);
    try {
      const response = await fetch(
        `/api/sftp/list?path=${encodeURIComponent(target)}`,
      );
      if (response.status === 401) {
        setConnection(null);
        throw new Error('Session expired — please reconnect.');
      }
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setListing((await response.json()) as Listing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not list directory');
    } finally {
      setIsBusy(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    await fetch('/api/sftp/disconnect', {method: 'POST'}).catch(() => {});
    setConnection(null);
    setListing({path: '/', entries: []});
    setSelectedFile(null);
    setError(null);
  }, []);

  if (connection == null) {
    return (
      <ConnectForm
        onConnect={connect}
        isConnecting={isBusy}
        error={error}
        onDismissError={() => setError(null)}
      />
    );
  }

  return (
    <FileBrowser
      host={connection.host}
      username={connection.username}
      currentPath={listing.path}
      entries={listing.entries}
      selectedFile={selectedFile}
      isLoading={isBusy}
      error={error}
      onNavigate={navigate}
      onSelectFile={setSelectedFile}
      onRefresh={() => void navigate(listing.path)}
      onDisconnect={disconnect}>
      {selectedFile && (
        <FilePreview key={selectedFile.path} file={selectedFile} />
      )}
    </FileBrowser>
  );
}
