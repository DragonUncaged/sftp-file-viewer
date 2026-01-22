import type {Metadata} from 'next';
import {Theme} from '@astryxdesign/core';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';

export const metadata: Metadata = {
  title: 'SFTP File Viewer',
  description: 'Browse, preview, and download files on a remote SFTP server.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Theme theme={neutralTheme}>{children}</Theme>
      </body>
    </html>
  );
}
