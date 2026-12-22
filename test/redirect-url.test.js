import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(
  new URL('../cartridges/plugin_superpilot/cartridge/controllers/RedirectURL.js', import.meta.url),
  'utf8'
);

/** Runs the controller's `Start` step outside B2C, with Superpilot answering `upstream`. */
function run({ method, upstream }) {
  const fetch = vi.fn(() => {
    if (upstream instanceof Error) throw upstream;
    return { url: 'u', requestId: 'id', headers: [], body: '', ...upstream };
  });
  const print = vi.fn();
  const response = {
    setStatus: vi.fn(),
    setExpires: vi.fn(),
    setHttpHeader: vi.fn(),
    redirect: vi.fn(),
    getWriter: () => ({ print }),
  };
  const request = {
    httpMethod: method,
    httpHeaders: new Map([['content-type', 'application/json']]),
    httpParameterMap: { requestBodyAsString: '{"a":1}' },
  };
  const log = { isDebugEnabled: () => false, warn: vi.fn(), error: vi.fn() };
  let step;
  const modules = {
    'dw/system/Logger': { getLogger: () => log },
    'dw/web/URLRedirectMgr': { getRedirectOrigin: () => '/landing/page/_sp/p' },
    server: { extend() {}, prepend: (_name, fn) => (step = fn), exports: () => ({}) },
    '*/cartridge/scripts/superpilot/proxy': { fetch, applyHeaders: vi.fn() },
    '*/cartridge/scripts/superpilot/config': {
      ENABLED: true,
      CACHE_TIME: 60,
      matchesPathPrefix: () => true,
    },
  };
  new Function('require', 'module', 'request', 'response', source)(
    (id) => modules[id],
    {},
    request,
    response
  );
  const next = vi.fn();
  step({}, {}, next);
  return { fetch, response, print, next };
}

describe('RedirectURL-Start', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('forwards a %s uncached', (method) => {
    const { fetch, response, next } = run({ method, upstream: { ok: true, status: 204 } });
    expect(fetch).toHaveBeenCalledWith('/landing/page/_sp/p', {
      method,
      contentType: 'application/json',
      body: '{"a":1}',
    });
    expect(response.setStatus).toHaveBeenCalledWith(204);
    expect(response.setExpires).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("answers a POST with Superpilot's error, not the storefront's", () => {
    const { response, print, next } = run({
      method: 'POST',
      upstream: { ok: false, status: 400, body: 'bad' },
    });
    expect(response.setStatus).toHaveBeenCalledWith(400);
    expect(print).toHaveBeenCalledWith('bad');
    expect(next).not.toHaveBeenCalled();
  });

  it('answers a POST with 502 when Superpilot cannot be reached', () => {
    const { response, next } = run({ method: 'POST', upstream: new Error('timeout') });
    expect(response.setStatus).toHaveBeenCalledWith(502);
    expect(next).not.toHaveBeenCalled();
  });

  it.each(['GET', 'HEAD'])('serves a %s as a cached GET', (method) => {
    const { fetch, response, print } = run({
      method,
      upstream: { ok: true, status: 200, body: 'page' },
    });
    expect(fetch).toHaveBeenCalledWith('/landing/page/_sp/p');
    expect(response.setExpires).toHaveBeenCalledOnce();
    expect(print).toHaveBeenCalledWith('page');
  });

  it.each([
    [301, 301],
    [302, 302],
    [303, 302],
    [307, 307],
    [308, 301],
  ])('sends a %i on to the shopper as a %i, uncached', (status, sent) => {
    const { response, next } = run({
      method: 'GET',
      upstream: { ok: false, status, location: '/blogs/news/x?a=1' },
    });
    expect(response.redirect).toHaveBeenCalledWith('/blogs/news/x?a=1', sent);
    expect(response.setHttpHeader).toHaveBeenCalledWith('X-SF-CC-Superpilot-Request-Id', 'id');
    expect(response.setExpires).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('falls back to the storefront when a GET fails', () => {
    const { next } = run({ method: 'GET', upstream: { ok: false, status: 404 } });
    expect(next).toHaveBeenCalledOnce();
  });
});
