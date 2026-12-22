import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(
  new URL('../cartridges/plugin_superpilot/cartridge/controllers/SiteMap.js', import.meta.url),
  'utf8'
);

/** Runs the controller's `Google` step outside B2C, for a shopper's request to `path`. */
function run(path) {
  const fetch = vi.fn(() => ({ ok: true, status: 200, headers: [], body: '<urlset/>' }));
  const next = vi.fn();
  let step;
  const modules = {
    'dw/system/Logger': { getLogger: () => ({ isDebugEnabled: () => false, error: vi.fn() }) },
    'dw/web/URLRedirectMgr': { getRedirectOrigin: () => path },
    server: { get: (_name, fn) => (step = fn), exports: () => ({}) },
    '*/cartridge/scripts/superpilot/proxy': { fetch, applyHeaders: vi.fn() },
    '*/cartridge/scripts/superpilot/config': { ENABLED: true, SITEMAP_SUFFIX: 'pages' },
  };
  const response = { setContentType: vi.fn(), getWriter: () => ({ print: vi.fn() }) };
  new Function('require', 'module', 'response', source)((id) => modules[id], {}, response);
  step({}, {}, next);
  return { fetch, next };
}

describe('SiteMap-Google', () => {
  it.each([
    ['/sitemap-pages.xml', '/sitemap.xml'],
    ['/sitemap-pages.xml?a=1&b=2', '/sitemap.xml?a=1&b=2'],
  ])('asks Superpilot for %s as %s', (path, upstream) => {
    const { fetch, next } = run(path);
    expect(fetch).toHaveBeenCalledWith(upstream);
    expect(next).not.toHaveBeenCalled();
  });

  it.each(['/sitemap-pages.xml.gz', '/sitemap_index.xml'])(
    'leaves %s to the storefront',
    (path) => {
      const { fetch, next } = run(path);
      expect(fetch).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledOnce();
    }
  );
});
