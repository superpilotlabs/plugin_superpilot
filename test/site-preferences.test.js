import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const cartridgeDir = fileURLToPath(new URL('../cartridges', import.meta.url));
const xml = readFileSync(new URL('../data/meta/site-preferences.xml', import.meta.url), 'utf8');

/** Every `.js` file under `dir`, recursively. */
function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return jsFiles(path);
    return entry.isFile() && entry.name.endsWith('.js') ? [path] : [];
  });
}

describe('site preferences', () => {
  it('every preference the cartridge reads is defined in site-preferences.xml, same spelling', () => {
    const defined = new Set(
      [...xml.matchAll(/<attribute-definition attribute-id="([^"]+)"/g)].map((m) => m[1])
    );

    const read = [];
    for (const file of jsFiles(cartridgeDir)) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/getCustomPreferenceValue\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        read.push({ key: match[1], file });
      }
    }

    expect(read.length).toBeGreaterThan(0);
    const undefinedReads = read.filter((r) => !defined.has(r.key));
    expect(undefinedReads).toEqual([]);
  });
});
