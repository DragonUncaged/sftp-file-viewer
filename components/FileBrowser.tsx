'use client';

import {useState, type CSSProperties} from 'react';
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
import {TextInput} from '@astryxdesign/core/TextInput';
import {Switch} from '@astryxdesign/core/Switch';
import {
  ChevronLeftIcon,
  ArrowPathIcon,
  DocumentIcon,
  LinkIcon,
  FolderOpenIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import {FolderIcon} from '@heroicons/react/24/solid';
import type {RemoteEntry} from '@/lib/sftp';
import {breadcrumbsFor, formatBytes, formatDate, parentOf} from '@/lib/files';

const page: CSSProperties = {height: '100dvh'};
const columns: CSSProperties = {overflow: 'hidden'};
const scrollable: CSSProperties = {overflowY: 'auto'};
const listColumn: CSSProperties = {flexGrow: 1, minWidth: 0};
const listBody: CSSProperties = {...scrollable, flexGrow: 1, minHeight: 0};
const detailColumn: CSSProperties = {...scrollable, flexShrink: 0};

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

  const [showHidden, setShowHidden] = useState(true);
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  const visible = entries.filter(
    entry =>
      (showHidden || !entry.name.startsWith('.')) &&
      entry.name.toLowerCase().includes(query),
  );

  const open = (path: string) => {
    setFilter('');
    onNavigate(path);
  };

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
                onClick={() => open(parentOf(currentPath))}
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
                    onClick={() => open(crumb.path)}>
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
            <VStack style={listColumn}>
              <Toolbar
                label="Filter this folder"
                size="sm"
                dividers={['bottom']}
                startContent={
                  <TextInput
                    label="Filter by name"
                    isLabelHidden
                    placeholder="Filter by name"
                    value={filter}
                    onChange={setFilter}
                    startIcon={MagnifyingGlassIcon}
                    hasClear
                  />
                }
                endContent={
                  <>
                    <Text type="supporting">
                      {visible.length === entries.length
                        ? `${entries.length} items`
                        : `${visible.length} of ${entries.length} items`}
                    </Text>
                    <Switch
                      label="Hidden files"
                      value={showHidden}
                      onChange={setShowHidden}
                    />
                  </>
                }
              />

              <Section padding={2} variant="transparent" style={listBody}>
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

                {entries.length > 0 && visible.length === 0 && (
                  <EmptyState
                    title="Nothing to show"
                    description={
                      query
                        ? `No names here contain "${filter.trim()}".`
                        : 'This folder only holds hidden files.'
                    }
                    icon={<Icon icon={MagnifyingGlassIcon} size="lg" />}
                  />
                )}

                {visible.length > 0 && (
                  <List density="compact" hasDividers={false}>
                    {visible.map(entry => (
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
                              entry.type === 'directory'
                                ? 'accent'
                                : 'secondary'
                            }
                            size="sm"
                          />
                        }
                        isSelected={selectedFile?.path === entry.path}
                        onClick={() => {
                          if (entry.type === 'directory') {
                            open(entry.path);
                          } else {
                            onSelectFile(entry);
                          }
                        }}
                      />
                    ))}
                  </List>
                )}
              </Section>
            </VStack>

            {selectedFile && (
              <Section
                width={420}
                padding={5}
                variant="transparent"
                dividers={['start']}
                style={detailColumn}>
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
