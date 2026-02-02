'use client';

import type {CSSProperties} from 'react';
import {Layout, LayoutContent, HStack, VStack} from '@astryxdesign/core/Layout';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {Section} from '@astryxdesign/core/Section';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Button} from '@astryxdesign/core/Button';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Banner} from '@astryxdesign/core/Banner';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Breadcrumbs, BreadcrumbItem} from '@astryxdesign/core/Breadcrumbs';
import {
  ChevronLeftIcon,
  ArrowPathIcon,
  DocumentIcon,
  LinkIcon,
  FolderOpenIcon,
} from '@heroicons/react/24/outline';
import {FolderIcon} from '@heroicons/react/24/solid';
import type {RemoteEntry} from '@/lib/sftp';
import {breadcrumbsFor, formatBytes, formatDate, parentOf} from '@/lib/files';

const page: CSSProperties = {height: '100dvh'};
const columns: CSSProperties = {overflow: 'hidden'};
const scrollable: CSSProperties = {overflowY: 'auto'};
const listColumn: CSSProperties = {flexGrow: 1, minWidth: 0};
const detailColumn: CSSProperties = {flexShrink: 0};

function describe(entry: RemoteEntry): string {
  if (entry.link === 'broken') return 'Broken link';
  const details = [formatDate(entry.modifiedAt)];
  if (entry.type === 'file') details.unshift(formatBytes(entry.size));
  if (entry.link) details.unshift('Link');
  return details.join(' · ');
}

interface FileBrowserProps {
  host: string;
  username: string;
  currentPath: string;
  entries: RemoteEntry[];
  selectedFile: RemoteEntry | null;
  isLoading: boolean;
  error: string | null;
  onNavigate: (path: string) => void;
  onSelectFile: (file: RemoteEntry | null) => void;
  onRefresh: () => void;
  onDisconnect: () => void;
  children?: React.ReactNode;
}

export function FileBrowser({
  host,
  username,
  currentPath,
  entries,
  selectedFile,
  isLoading,
  error,
  onNavigate,
  onSelectFile,
  onRefresh,
  onDisconnect,
  children,
}: FileBrowserProps) {
  const crumbs = breadcrumbsFor(currentPath);

  return (
    <Layout
      style={page}
      height="fill"
      header={
        <Toolbar
          label="SFTP browser"
          size="sm"
          dividers={['bottom']}
          startContent={
            <>
              <IconButton
                variant="ghost"
                size="sm"
                icon={<Icon icon={ChevronLeftIcon} size="sm" />}
                onClick={() => onNavigate(parentOf(currentPath))}
                isDisabled={currentPath === '/' || isLoading}
                label="Go to parent directory"
              />
              <IconButton
                variant="ghost"
                size="sm"
                icon={<Icon icon={ArrowPathIcon} size="sm" />}
                onClick={onRefresh}
                isDisabled={isLoading}
                label="Refresh"
              />
              <Breadcrumbs variant="supporting" label="Directory path">
                {crumbs.map((crumb, index) => (
                  <BreadcrumbItem
                    key={crumb.path}
                    isCurrent={index === crumbs.length - 1}
                    onClick={() => onNavigate(crumb.path)}>
                    {crumb.name}
                  </BreadcrumbItem>
                ))}
              </Breadcrumbs>
            </>
          }
          endContent={
            <>
              <Text type="supporting">
                {username}@{host}
              </Text>
              <Button
                label="Disconnect"
                variant="ghost"
                size="sm"
                onClick={onDisconnect}
              />
            </>
          }
        />
      }
      content={
        <LayoutContent padding={0} isScrollable={false}>
          <HStack height="100%" style={columns}>
            <Section
              padding={2}
              variant="transparent"
              dividers={selectedFile ? ['end'] : undefined}
              style={{...scrollable, ...listColumn}}>
              {error != null && (
                <Banner
                  status="error"
                  title="Could not load directory"
                  description={error}
                />
              )}

              {isLoading && entries.length === 0 && (
                <HStack gap={2} vAlign="center" padding={4}>
                  <Spinner size="sm" />
                  <Text type="supporting">Loading {currentPath}…</Text>
                </HStack>
              )}

              {!isLoading && error == null && entries.length === 0 && (
                <EmptyState
                  title="This folder is empty"
                  description={`No files or directories in ${currentPath}.`}
                  icon={<Icon icon={FolderOpenIcon} size="lg" />}
                />
              )}

              {entries.length > 0 && (
                <List density="compact" hasDividers={false}>
                  {entries.map(entry => (
                    <ListItem
                      key={entry.path}
                      label={entry.name}
                      description={describe(entry)}
                      startContent={
                        <Icon
                          icon={
                            entry.type === 'directory'
                              ? FolderIcon
                              : entry.link
                                ? LinkIcon
                                : DocumentIcon
                          }
                          color={
                            entry.type === 'directory' ? 'accent' : 'secondary'
                          }
                          size="sm"
                        />
                      }
                      isSelected={selectedFile?.path === entry.path}
                      onClick={() => {
                        if (entry.type === 'directory') {
                          onNavigate(entry.path);
                        } else {
                          onSelectFile(entry);
                        }
                      }}
                    />
                  ))}
                </List>
              )}
            </Section>

            {selectedFile && (
              <Section
                width={420}
                padding={5}
                variant="transparent"
                style={{...scrollable, ...detailColumn}}>
                <VStack gap={3}>
                  <HStack hAlign="end">
                    <Button
                      label="Close"
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectFile(null)}
                    />
                  </HStack>
                  {children}
                </VStack>
              </Section>
            )}
          </HStack>
        </LayoutContent>
      }
    />
  );
}
