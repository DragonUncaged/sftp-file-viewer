const TEXT_EXTENSIONS = new Set([
  'c', 'cfg', 'conf', 'cpp', 'cs', 'css', 'csv', 'env', 'go', 'gradle', 'h',
  'html', 'ini', 'java', 'js', 'json', 'jsx', 'kt', 'log', 'lua', 'md', 'mjs',
  'php', 'pl', 'properties', 'py', 'rb', 'rs', 'scss', 'sh', 'sql', 'svg',
  'swift', 'toml', 'ts', 'tsx', 'txt', 'xml', 'yaml', 'yml', 'zsh',
]);

const IMAGE_EXTENSIONS = new Set([
  'apng', 'avif', 'bmp', 'gif', 'ico', 'jpeg', 'jpg', 'png', 'svg', 'webp',
]);

/** Maps a file extension to the language CodeBlock highlights it as. */
const LANGUAGES: Record<string, string> = {
  cjs: 'javascript',
  jsx: 'javascript',
  js: 'javascript',
  mjs: 'javascript',
  md: 'markdown',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'bash',
  ts: 'typescript',
  tsx: 'typescript',
  yml: 'yaml',
  zsh: 'bash',
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export type PreviewKind = 'text' | 'image' | 'pdf' | 'none';

export function previewKindOf(name: string): PreviewKind {
  const ext = extensionOf(name);
  if (ext === 'pdf') return 'pdf';
  // SVG is in both sets; rendering beats reading the markup.
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (TEXT_EXTENSIONS.has(ext)) return 'text';
  return 'none';
}

export function languageOf(name: string): string {
  const ext = extensionOf(name);
  return LANGUAGES[ext] ?? (TEXT_EXTENSIONS.has(ext) ? ext : 'plaintext');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

export function formatDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** Splits an absolute posix path into cumulative breadcrumb segments. */
export function breadcrumbsFor(dir: string): {name: string; path: string}[] {
  const parts = dir.split('/').filter(Boolean);
  const crumbs = [{name: 'Root', path: '/'}];
  let current = '';
  for (const part of parts) {
    current += `/${part}`;
    crumbs.push({name: part, path: current});
  }
  return crumbs;
}

export function parentOf(dir: string): string {
  if (dir === '/') return '/';
  const parent = dir.slice(0, dir.lastIndexOf('/'));
  return parent === '' ? '/' : parent;
}
