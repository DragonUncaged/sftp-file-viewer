'use client';

import {useState, type CSSProperties} from 'react';
import {VStack, HStack} from '@astryxdesign/core/Layout';
import {Card} from '@astryxdesign/core/Card';
import {Text} from '@astryxdesign/core/Text';
import {Heading} from '@astryxdesign/core/Heading';
import {Button} from '@astryxdesign/core/Button';
import {TextInput} from '@astryxdesign/core/TextInput';
import {TextArea} from '@astryxdesign/core/TextArea';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {Banner} from '@astryxdesign/core/Banner';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';

const page: CSSProperties = {
  minHeight: '100dvh',
  backgroundColor: 'var(--color-background-body)',
};
const portField: CSSProperties = {maxWidth: 120};

export interface ConnectValues {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  passphrase?: string;
  path: string;
}

interface ConnectFormProps {
  onConnect: (values: ConnectValues) => Promise<void>;
  isConnecting: boolean;
  error: string | null;
  onDismissError: () => void;
}

export function ConnectForm({
  onConnect,
  isConnecting,
  error,
  onDismissError,
}: ConnectFormProps) {
  const [authMode, setAuthMode] = useState<'password' | 'key'>('password');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('22');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [startPath, setStartPath] = useState('/');

  const canSubmit =
    host.trim() !== '' &&
    username.trim() !== '' &&
    (authMode === 'password' ? password !== '' : privateKey.trim() !== '');

  const submit = async () => {
    if (!canSubmit || isConnecting) {
      return;
    }
    await onConnect({
      host: host.trim(),
      port: Number(port) || 22,
      username: username.trim(),
      ...(authMode === 'password'
        ? {password}
        : {privateKey: privateKey.trim(), passphrase}),
      path: startPath.trim() || '/',
    });
  };

  return (
    <VStack
      style={page}
      padding={6}
      gap={4}
      hAlign="center"
      vAlign="center">
      <Card maxWidth={520} padding={6}>
        <form
          onSubmit={event => {
            event.preventDefault();
            void submit();
          }}>
          <VStack gap={5}>
            <VStack gap={1}>
              <Heading level={1}>SFTP File Viewer</Heading>
              <Text type="supporting">
                Credentials are encrypted into a session cookie and used only to
                talk to your server.
              </Text>
            </VStack>

            {error != null && (
              <Banner
                status="error"
                title="Could not connect"
                description={error}
                isDismissable
                onDismiss={onDismissError}
              />
            )}

            <FormLayout>
              <HStack gap={3} vAlign="start">
                <TextInput
                  label="Host"
                  value={host}
                  onChange={setHost}
                  placeholder="sftp.example.com"
                  isRequired
                  hasAutoFocus
                />
                <TextInput
                  label="Port"
                  value={port}
                  onChange={setPort}
                  style={portField}
                />
              </HStack>

              <TextInput
                label="Username"
                value={username}
                onChange={setUsername}
                isRequired
              />

              <SegmentedControl
                value={authMode}
                onChange={value => setAuthMode(value as 'password' | 'key')}
                label="Authentication method">
                <SegmentedControlItem value="password" label="Password" />
                <SegmentedControlItem value="key" label="Private key" />
              </SegmentedControl>

              {authMode === 'password' ? (
                <TextInput
                  label="Password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  isRequired
                />
              ) : (
                <>
                  <TextArea
                    label="Private key"
                    value={privateKey}
                    onChange={setPrivateKey}
                    description="Paste the full PEM key. ed25519 keys are recommended — large RSA keys may exceed the cookie size limit."
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                    rows={5}
                    isRequired
                  />
                  <TextInput
                    label="Key passphrase"
                    type="password"
                    value={passphrase}
                    onChange={setPassphrase}
                    isOptional
                  />
                </>
              )}

              <TextInput
                label="Start directory"
                value={startPath}
                onChange={setStartPath}
                placeholder="/"
              />
            </FormLayout>

            <Button
              label={isConnecting ? 'Connecting…' : 'Connect'}
              variant="primary"
              type="submit"
              isLoading={isConnecting}
              isDisabled={!canSubmit}
            />
          </VStack>
        </form>
      </Card>
    </VStack>
  );
}
