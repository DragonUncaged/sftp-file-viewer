import {describe, expect, it} from 'vitest';
import {
  breadcrumbsFor,
  contentDisposition,
  formatBytes,
  languageOf,
  parentOf,
  previewKindOf,
} from './files';

describe('previewKindOf', () => {
  it('goes by extension, ignoring case', () => {
    expect(previewKindOf('notes.MD')).toBe('text');
    expect(previewKindOf('photo.JPG')).toBe('image');
    expect(previewKindOf('paper.pdf')).toBe('pdf');
  });

  it('renders SVG as an image rather than as markup', () => {
    expect(previewKindOf('logo.svg')).toBe('image');
  });

  it('has no preview for unknown types, dotfiles, or bare names', () => {
    expect(previewKindOf('archive.zip')).toBe('none');
    expect(previewKindOf('.bashrc')).toBe('none');
    expect(previewKindOf('Makefile')).toBe('none');
  });
});

describe('languageOf', () => {
  it('maps extensions that differ from their language name', () => {
    expect(languageOf('app.tsx')).toBe('typescript');
    expect(languageOf('build.cjs')).toBe('javascript');
    expect(languageOf('deploy.sh')).toBe('bash');
  });

  it('falls back to the extension, then to plaintext', () => {
    expect(languageOf('main.go')).toBe('go');
    expect(languageOf('archive.zip')).toBe('plaintext');
  });
});

describe('formatBytes', () => {
  it('keeps one decimal below ten units and none above', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(60 * 1024 * 1024)).toBe('60 MB');
  });

  it('stops at terabytes', () => {
    expect(formatBytes(5000 * 1024 ** 4)).toBe('5000 TB');
  });
});

describe('breadcrumbsFor', () => {
  it('builds a cumulative path for each segment', () => {
    expect(breadcrumbsFor('/')).toEqual([{name: 'Root', path: '/'}]);
    expect(breadcrumbsFor('/var/log')).toEqual([
      {name: 'Root', path: '/'},
      {name: 'var', path: '/var'},
      {name: 'log', path: '/var/log'},
    ]);
  });
});

describe('parentOf', () => {
  it('stops at the root', () => {
    expect(parentOf('/')).toBe('/');
    expect(parentOf('/var')).toBe('/');
    expect(parentOf('/var/log')).toBe('/var');
  });
});

describe('contentDisposition', () => {
  it('passes plain names through', () => {
    expect(contentDisposition('attachment', 'report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    );
  });

  it('keeps spaces and non-ASCII characters in the exact name', () => {
    expect(contentDisposition('inline', 'résumé final.txt')).toBe(
      `inline; filename="r_sum_ final.txt"; filename*=UTF-8''r%C3%A9sum%C3%A9%20final.txt`,
    );
  });

  it('cannot be broken out of with quotes, backslashes, or newlines', () => {
    const header = contentDisposition('attachment', 'a"b\\c\r\nX-Evil: 1.txt');
    expect(header).toContain('filename="a_b_c__X-Evil: 1.txt"');
    expect(header).not.toMatch(/[\r\n]/);
  });

  it('escapes the characters RFC 5987 reserves', () => {
    expect(contentDisposition('attachment', "it's (1)*.txt")).toContain(
      "filename*=UTF-8''it%27s%20%281%29%2A.txt",
    );
  });
});
