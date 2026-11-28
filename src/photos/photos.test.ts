import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// The manifest require()s .webp files, which Node can't import, so check it as text.
const root = join(__dirname, '..', '..');
const manifest = readFileSync(join(__dirname, 'manifest.ts'), 'utf8');
const entries = [...manifest.matchAll(/id: '(p\d{3})', file: require\('..\/..\/assets\/photos\/(p\d{3})\.webp'\).*?photographerUrl: "([^"]+)".*?theme: '(\w+)'/g)].map(
  (m) => ({ id: m[1], file: m[2], url: m[3], theme: m[4] }),
);

describe('photo manifest', () => {
  it('has 120 photos with matching files on disk', () => {
    expect(entries).toHaveLength(120);
    for (const e of entries) {
      expect(e.file).toBe(e.id);
      expect(existsSync(join(root, 'assets', 'photos', `${e.id}.webp`))).toBe(true);
      expect(e.url).toMatch(/^https:\/\/www\.pexels\.com\//);
    }
  });

  it('never shows two photos of the same theme in a row, and starts with an animal', () => {
    expect(entries[0].theme).toBe('animals');
    for (let i = 1; i < entries.length; i++) expect(entries[i].theme, `at ${entries[i].id}`).not.toBe(entries[i - 1].theme);
  });
});
