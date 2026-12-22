import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('site preferences', () => {
  it('config.js reads only preferences that site-preferences.xml defines, in the same case', () => {
    const config = read('../cartridges/plugin_superpilot/cartridge/scripts/superpilot/config.js');
    const xml = read('../data/meta/site-preferences.xml');
    const reads = [...config.matchAll(/getCustomPreferenceValue\('([^']+)'\)/g)].map((m) => m[1]);
    const defined = [...xml.matchAll(/<attribute-definition attribute-id="([^"]+)"/g)].map(
      (m) => m[1]
    );
    expect(reads.length).toBeGreaterThan(0);
    expect(defined).toEqual(expect.arrayContaining(reads));
  });
});
