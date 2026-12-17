'use strict';

const LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
const HTTPClient = require('dw/net/HTTPClient');
const HashMap = require('dw/util/HashMap');
const System = require('dw/system/System');
const Site = require('dw/system/Site');

/**
 * Returns a case-insensitive getter for a headers map.
 * @param {dw.util.Map} map - Response headers map.
 * @returns {Function} Getter function that accepts a header name.
 */
function createHeaderGetter(map) {
  const normalized = new HashMap();
  for (let key in map) {
    normalized.put(key.toLowerCase(), map[key]);
  }
  return function (name) {
    return normalized.get(name.toLowerCase());
  };
}

var DEFAULT_TIMEOUT = 5000;

/**
 * Everything the storefront knows about where the shopper is, for Superpilot to pick a page by. The
 * cartridge decides nothing with it: it sends it all, so a new way a brand addresses its markets
 * needs no new cartridge. `url` is the address the shopper asked for, from the web tier's own
 * headers, since `request.httpURL` is the internal pipeline URL.
 * @param {dw.system.Request} req - The storefront request.
 * @returns {Object} The shopper's url, host, locale, currency and country.
 */
function shopperContext(req) {
  const headers = req.httpHeaders;
  const host = headers.get('x-is-host') || req.httpHost;
  const pathInfo = headers.get('x-is-path_info');
  const query = headers.get('x-is-query_string');
  const country = req.geolocation ? req.geolocation.countryCode : null;
  return {
    url: host && pathInfo ? 'https://' + host + pathInfo + (query ? '?' + query : '') : null,
    host: host,
    locale: req.locale,
    currency: session.currency ? session.currency.currencyCode : null,
    country: country,
  };
}

/** The X-Superpilot-* request headers a shopper context becomes; empty values are left out. */
const SHOPPER_HEADERS = {
  url: 'X-Superpilot-Url',
  host: 'X-Superpilot-Host',
  locale: 'X-Superpilot-Locale',
  currency: 'X-Superpilot-Currency',
  country: 'X-Superpilot-Country',
};

/**
 * Fetches a path from the Superpilot origin.
 * @param {string} path - Path and query to fetch.
 * @param {Object} [shopper] - Where the shopper is ({@link shopperContext}), or for a job just the
 *   `host` its sitemap is for. Sent as X-Superpilot-* headers with the current site's id.
 * @returns {Object} The response.
 */
function fetch(path, shopper) {
  const service = LocalServiceRegistry.createService('Superpilot', {
    execute: function (svc) {
      const client = new HTTPClient();

      // Don't follow redirects
      client.setAllowRedirect(false);

      // Respect service timeout from profile, fallback to default
      const profile = svc.getConfiguration().getProfile();
      const timeout = (profile && profile.getTimeoutMillis()) || DEFAULT_TIMEOUT;
      client.setTimeout(timeout);

      client.open('GET', svc.getURL());
      client.setRequestHeader('X-B2C-Instance', System.getInstanceHostname());
      client.setRequestHeader('X-Superpilot-Site', Site.getCurrent().getID());
      Object.keys(SHOPPER_HEADERS).forEach(function (key) {
        const value = shopper && shopper[key];
        if (value) client.setRequestHeader(SHOPPER_HEADERS[key], String(value));
      });
      client.send();
      return client;
    },
    parseResponse: function (_svc, client) {
      const getHeader = createHeaderGetter(client.getAllResponseHeaders());
      return {
        status: client.statusCode,
        body: client.text,
        ok: client.statusCode >= 200 && client.statusCode < 300,
        requestId: getHeader('x-amz-cf-id') || null,
      };
    },
  });

  const serviceCredentials = service.getConfiguration().getCredential();
  const url = serviceCredentials.getURL() + path;
  service.setURL(url);

  const result = service.call();
  if (!result.ok) {
    throw new Error('Service error: ' + result.errorMessage);
  }

  const response = result.object;
  response.url = url;
  return response;
}

module.exports = {
  fetch: fetch,
  shopperContext: shopperContext,
};
