# Changelog

## 0.0.4

### Fixes

- **Analytics**: a page's analytics `POST` (`/landing/<page>/_sp/p`) reaches Superpilot. Before, the
  cartridge sent every request on as a `GET` with no body, so the `POST` answered 500 and the page
  view was not recorded. `PUT`, `PATCH`, `DELETE` and `OPTIONS` are forwarded too, and all of them
  answer with Superpilot's own status. A `POST` to a page's own URL now answers 405, where before it
  returned the page. **If your `Superpilot` service has a profile** with a rate limit or circuit
  breaker, raise it before upgrading: each page view now makes at least one more call.
- **Sitemap suffix**: `superpilotSiteMapSuffix` is read under the name the site preference is defined
  with. Before, the setting was ignored and the sitemap always answered at `/sitemap-pages.xml`. If
  you set another suffix, the sitemap moves to it with this version.
- **Redirects**: a redirect set in Superpilot, such as from a page that moved, now sends the shopper
  on. Before, its URL answered with the storefront's 404.
- **Sitemap requests** keep their query string, and only the exact sitemap path is Superpilot's:
  `/sitemap-pages.xml.gz`, for one, is the storefront's.
- **Service URL**: a trailing slash on the `Superpilot` credential's URL is ignored, and a URL that is
  not `https://` is refused with an error in the log.
- **Logging**: each request to Superpilot is logged at info with its URL, status and request ID.

### Development

- e2e reads the test page's path from `TEST_LANDING_SLUG`, which CI sets, in place of
  `TEST_PAGE_PATH`, and checks that the query string reaches Superpilot.

## 0.0.3

### Features

- **Response headers**: Superpilot's response headers now reach the shopper, where before only the
  body did. A blocklist keeps out headers your domain or Superpilot's CDN owns (cookies, HSTS, CORS,
  referrer policy, caching), and only headers B2C lets a script set get through. A page's Markdown
  copy (`/landing/<page>.md`) is now served as `text/markdown` with `X-Robots-Tag: noindex`, so
  search engines index the page, not the copy.

### Fixes

- **`Superpilot-Show`** answered 500: its route was registered as `Start`. It is `Show` again, at
  `/on/demandware.store/Sites-<site>-Site/default/Superpilot-Show`, and `Start` still answers. It
  now reports the cartridge's `version`.
- **Sitemap content type** is `application/xml` unless Superpilot sends another.
- Custom `X-SF-CC-` headers from Superpilot are passed on; a text content type without a charset
  gets `charset=utf-8`.
- A header B2C refuses is skipped and logged as `Header refused by B2C`, never failing the page.

### Development

- Node 26 and pnpm 10.32.1, as in the Superpilot repo.
- `@salesforce/b2c-cli` 0.3 → 2.12, two major versions; a global `b2c` older than 2.x takes different flags than the README and CI use. `actions/checkout` and `actions/setup-node` v7, `pnpm/action-setup` v6,
  prettier 3.9 and eslint 9.39. `pnpm-lock.yaml` is left to pnpm (`.prettierignore`).
- `steptypes.json` names the sitemap import job's module with the file's own casing
  (`importSitemap.js`).
- e2e runs against the sandbox's `*.my.commercecloud.salesforce.com` host, and checks the Markdown
  copy's headers and the `Superpilot-Show` response.
- `test/data/jobs.xml` defines a `CreateSitemap` job for generating a test sandbox's sitemap.

## 0.0.2 (Version 2)

### Features

- **Kill switch**: New `superpilotEnabled` site preference to disable all Superpilot functionality without removing the cartridge
- **Regex path matching**: Path prefix now supports regex patterns with `regex:` prefix (e.g., `regex:^\/(landing|promo)\/`)
- **Configurable sitemap suffix**: New `superpilotSitemapSuffix` site preference to customize the sitemap URL (default: `pages` → `/sitemap-pages.xml`)
- **Page caching**: New `superpilotCacheTime` site preference to set cache duration in seconds for successful responses
- **Query string forwarding**: Proxied requests now include the original query string
- **Request ID header**: Successful responses include `X-SF-CC-Superpilot-Request-Id` header for debugging
- **Instance identification**: Outgoing requests include `X-B2C-Instance` header with the instance hostname

### Improvements

- **Logging**: Added structured logging with `superpilot` category and controller-specific namespaces
- **Debug logging**: Request handling logged at debug level with `isDebugEnabled()` guard
- **Error logging**: Errors include full URL, status code, and CloudFront request ID
- **Service timeout**: Respects timeout from service profile configuration
- **No redirect following**: HTTP client no longer follows redirects automatically
- **Case-insensitive headers**: Response header lookups are now case-insensitive

### Superpilot-Show Endpoint

- Now displays all Superpilot configuration settings including service URL
- Enabled by default on sandbox/development instances
- Validation warning logged if path prefix looks like regex but missing `regex:` prefix

### Site Preferences

| Preference                | Type    | Default    | Description                                |
| ------------------------- | ------- | ---------- | ------------------------------------------ |
| `superpilotEnabled`       | Boolean | `true`     | Kill switch to disable all functionality   |
| `superpilotPathPrefix`    | String  | `/landing` | URL path prefix (supports `regex:` prefix) |
| `superpilotSiteMapSuffix` | String  | `pages`    | Sitemap URL suffix                         |
| `superpilotCacheTime`     | Integer | (none)     | Cache duration in seconds                  |
| `superpilotDebug`         | Boolean | (none)\*   | Enable Superpilot-Show endpoint            |

\* Unset, the endpoint answers on sandbox/development instances only
