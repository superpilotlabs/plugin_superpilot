import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(
  new URL('../cartridges/plugin_superpilot/cartridge/scripts/superpilot/proxy.js', import.meta.url),
  'utf8'
);

/** Runs `fetch` outside B2C, with the service credential at `credentialURL`. */
function run({ credentialURL = 'https://o-e.example', status = 200, headers = {} }) {
  const open = vi.fn();
  let url;
  const service = {
    getConfiguration: () => ({
      getProfile: () => null,
      getCredential: () => ({ getURL: () => credentialURL }),
    }),
    setURL: (value) => (url = value),
    getURL: () => url,
  };
  function HTTPClient() {
    return {
      setAllowRedirect() {},
      setTimeout() {},
      setRequestHeader() {},
      send() {},
      open,
      statusCode: status,
      getAllResponseHeaders: () => headers,
    };
  }
  const modules = {
    'dw/svc/LocalServiceRegistry': {
      createService: (_id, { execute, parseResponse }) => ({
        ...service,
        call: () => ({ ok: true, object: parseResponse(service, execute(service)) }),
      }),
    },
    'dw/net/HTTPClient': HTTPClient,
    'dw/system/System': { getInstanceHostname: () => 'host' },
    'dw/system/Logger': { getLogger: () => ({ info() {} }) },
    'dw/system/Response': {},
  };
  const module = {};
  new Function('require', 'module', source)((id) => modules[id], module);
  return { response: () => module.exports.fetch('/landing/x?a=1'), open };
}

describe('fetch', () => {
  it.each(['https://o-e.example', 'https://o-e.example/'])(
    'adds the path to %s',
    (credentialURL) => {
      const { response, open } = run({ credentialURL });
      expect(response().url).toBe('https://o-e.example/landing/x?a=1');
      expect(open).toHaveBeenCalledWith('GET', 'https://o-e.example/landing/x?a=1');
    }
  );

  it('refuses a credential that is not https', () => {
    const { response, open } = run({ credentialURL: 'http://o-e.example' });
    expect(response).toThrow('https://');
    expect(open).not.toHaveBeenCalled();
  });

  it("gives a 3xx's location, and no other status's", () => {
    const headers = { Location: '/blogs/news/x' };
    expect(run({ status: 301, headers }).response()).toMatchObject({
      ok: false,
      location: '/blogs/news/x',
    });
    expect(run({ status: 200, headers }).response().location).toBeNull();
    expect(run({ status: 304 }).response().location).toBeNull();
  });
});
