import { describe, it, expect } from 'vitest';
import { config, buildUrl, buildControllerUrl } from './config.js';

const testTags = (process.env.TEST_TAGS || '').split(',').filter(Boolean);
const hasTag = (tag) => testTags.includes(tag);

describe('Superpilot Landing Pages', () => {
  it('should return 200 for a valid landing page', async () => {
    const url = buildUrl(config.pagePath);
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const body = await response.text();
    expect(body, `GET ${url}`).toContain('<');
  });

  it('should return 4xx for a non-existent landing page', async () => {
    const url = buildUrl(`nonexistent/page/404`);
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBeGreaterThanOrEqual(400).toBeLessThan(500);
  });

  it('should include X-SF-CC-Superpilot-Request-Id header on success', async () => {
    const url = buildUrl(config.pagePath);
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const requestId = response.headers.get('X-SF-CC-Superpilot-Request-Id');
    expect(requestId, 'Expected X-SF-CC-Superpilot-Request-Id header').toBeTruthy();
  });

  it("should pass Superpilot's headers through, such as the Markdown copy's noindex", async () => {
    const url = buildUrl(config.pagePath + '.md');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    expect(response.headers.get('content-type'), `GET ${url}`).toMatch(/^text\/markdown/);
    expect(response.headers.get('x-robots-tag'), `GET ${url}`).toBe('noindex');
  });

  it('should forward query strings to proxied pages', async () => {
    const url = buildUrl(config.pagePath + '?utm_source=test&utm_campaign=e2e');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);

    // Superpilot refuses an unsigned request naming a Shopify store, so this is only an error, and
    // the storefront's own 404, when the query reaches it.
    const refused = await fetch(buildUrl(config.pagePath + '?shop=e2e.myshopify.com'));
    expect(refused.status).toBe(404);
  });

  it.runIf(config.redirectPath)("should pass Superpilot's redirect to the shopper", async () => {
    const url = buildUrl(config.redirectPath);
    const response = await fetch(url, { redirect: 'manual' });

    expect(response.status, `GET ${url}`).toBeOneOf([301, 302]);
    const location = new URL(response.headers.get('location'), url);
    expect(location.hostname).not.toMatch(/\.superpilot\.net$/);
    expect(response.headers.get('X-SF-CC-Superpilot-Request-Id')).toBeTruthy();
  });

  it.runIf(hasTag('cache'))(
    '[cache] should return cached response on subsequent requests',
    async () => {
      const url = buildUrl(config.pagePath);

      const response1 = await fetch(url);
      expect(response1.status, `GET ${url}`).toBe(200);
      const requestId1 = response1.headers.get('X-SF-CC-Superpilot-Request-Id');

      // Small delay then second request
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const response2 = await fetch(url);
      expect(response2.status, `GET ${url}`).toBe(200);
      const requestId2 = response2.headers.get('X-SF-CC-Superpilot-Request-Id');

      // If caching is enabled, both requests should have the same request ID
      // (the cached response contains the original request ID)
      expect(requestId1, 'Expected request ID on first request').toBeTruthy();
      expect(requestId2, 'Expected request ID on second request').toBeTruthy();
      expect(requestId2, 'Expected cached response with same request ID').toBe(requestId1);
    }
  );
});

describe('Superpilot analytics', () => {
  // Analytics consent is denied, so Superpilot checks the event, answers 204 and stores nothing.
  const event = {
    type: 'page',
    messageId: 'e2e',
    anonymousId: '00000000-0000-4000-8000-000000000000',
    timestamp: new Date().toISOString(),
    properties: { url: 'https://example.com/landing/e2e', path: '/landing/e2e' },
    context: { consent: { analytics: 'denied' } },
  };
  const post = (body) =>
    fetch(buildUrl(config.pagePath + '/_sp/p'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('should forward a POST with its body', async () => {
    const response = await post(event);

    expect(response.status).toBe(204);
    expect(response.headers.get('X-SF-CC-Superpilot-Request-Id')).toBeTruthy();
  });

  it('should keep the body in UTF-8', async () => {
    // 128 characters is the longest messageId taken. Mis-decoded, each é would count as two.
    const response = await post({ ...event, messageId: 'é'.repeat(128) });

    expect(response.status).toBe(204);
  });

  it("should pass on Superpilot's error status and message", async () => {
    const response = await post({ ...event, messageId: '' });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain('messageId');
  });

  it("should forward other methods and pass on Superpilot's answer", async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const response = await fetch(buildUrl(config.pagePath + '/_sp/p'), { method });
      expect(response.status, method).toBe(405);
    }
  });
});

describe('Superpilot Sitemap', () => {
  it('should return 200 for Superpilot sitemap', async () => {
    const url = buildUrl('/sitemap-pages.xml');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const contentType = response.headers.get('content-type');
    expect(contentType).toContain('application/xml');
    const body = await response.text();
    expect(body).toContain('<urlset');
  });

  it('should return 200 for sitemap index', async () => {
    const url = buildUrl('/sitemap_index.xml');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const body = await response.text();
    expect(body).toContain('<sitemapindex');
  });

  it('should include X-SF-CC-Superpilot-Request-Id header on sitemap', async () => {
    const url = buildUrl('/sitemap-pages.xml');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const requestId = response.headers.get('X-SF-CC-Superpilot-Request-Id');
    expect(requestId, 'Expected X-SF-CC-Superpilot-Request-Id header').toBeTruthy();
  });
});

describe('Superpilot-Show Endpoint', () => {
  it.runIf(hasTag('info'))('[info] should return JSON response', async () => {
    const url = buildControllerUrl('Superpilot-Show');
    const response = await fetch(url);

    expect(response.status, `GET ${url}`).toBe(200);
    const data = await response.json();
    expect(data.superpilot).toMatchObject({
      version: expect.any(String),
      enabled: true,
      pathPrefix: expect.any(String),
    });
  });
});
