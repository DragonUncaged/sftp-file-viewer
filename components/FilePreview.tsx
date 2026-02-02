'use client';

import {useEffect, useState, type CSSProperties} from 'react';
import {VStack, HStack} from '@astryxdesign/core/Layout';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Banner} from '@astryxdesign/core/Banner';
import {Divider} from '@astryxdesign/core/Divider';
import {CodeBlock} from '@astryxdesign/core/CodeBlock';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import type {RemoteEntry} from '@/lib/sftp';
import {readError} from '@/lib/api';
import {
  formatBytes,
  formatDate,
  languageOf,
  previewKindOf,
} from '@/lib/files';

const MAX_TEXT_PREVIEW = 512 * 1024;

const previewImage: CSSProperties = {
  maxWidth: '100%',
  borderRadius: 'var(--radius-medium)',
};
const previewFrame: CSSProperties = {
  width: '100%',
  height: 480,
  border: 'none',
  borderRadius: 'var(--radius-medium)',
};

interface FilePreviewProps {
  file: RemoteEntry;
}

export function FilePreview({file}: FilePreviewProps) {
  const isBroken = file.link === 'broken';
  const kind = isBroken ? 'none' : previewKindOf(file.name);
  const src = `/api/sftp/file?path=${encodeURIComponent(file.path)}`;

  // Callers remount per file (keyed on path), so initial state is per-file.
  const willFetch = kind === 'text' && file.size <= MAX_TEXT_PREVIEW;

  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(willFetch);

  useEffect(() => {
    if (!willFetch) {
      return;
    }

    const controller = new AbortController();

    fetch(src, {signal: controller.signal})
      .then(async response => {
        if (!response.ok) {
          throw new Error(await readError(response));
        }
        return response.text();
      })
      .then(setText)
      .catch((err: Error) => {
        if (err.name !== 'AbortError') {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [src, willFetch]);

  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Text type="label">{file.name}</Text>
        <Text type="supporting">
          {isBroken
            ? 'Broken link — its target is missing or unreadable.'
            : `${formatBytes(file.size)} · ${formatDate(file.modifiedAt)}`}
        </Text>
      </VStack>

      <HStack gap={2}>
        <Button
          label="Download"
          variant="primary"
          size="sm"
          isDisabled={isBroken}
          onClick={() => {
            window.location.href = `${src}&download=1`;
          }}
        />
        <Button
          label="Open"
          variant="secondary"
          size="sm"
          isDisabled={isBroken}
          onClick={() => window.open(src, '_blank', 'noopener')}
        />
      </HStack>

      <Divider />

      {isLoading && (
        <HStack gap={2} vAlign="center">
          <Spinner size="sm" />
          <Text type="supporting">Loading preview…</Text>
        </HStack>
      )}

      {error != null && (
        <Banner status="error" title="Preview failed" description={error} />
      )}

      {kind === 'image' && (
        // eslint-disable-next-line @next/next/no-img-element -- remote SFTP bytes, not an optimizable static asset
        <img src={src} alt={file.name} style={previewImage} />
      )}

      {kind === 'pdf' && <iframe src={src} title={file.name} style={previewFrame} />}

      {kind === 'text' && file.size > MAX_TEXT_PREVIEW && (
        <Text type="supporting">
          File is larger than {formatBytes(MAX_TEXT_PREVIEW)} — download it to
          view the contents.
        </Text>
      )}

      {kind === 'text' && text != null && (
        <CodeBlock
          code={text}
          language={languageOf(file.name)}
          hasLineNumbers
          isWrapped
          width="100%"
          maxHeight={480}
          size="sm"
        />
      )}

      {kind === 'none' && (
        <MetadataList title="Information">
          <MetadataListItem label="Size">
            {formatBytes(file.size)}
          </MetadataListItem>
          <MetadataListItem label="Modified">
            {formatDate(file.modifiedAt)}
          </MetadataListItem>
          <MetadataListItem label="Path">{file.path}</MetadataListItem>
        </MetadataList>
      )}
    </VStack>
  );
}
