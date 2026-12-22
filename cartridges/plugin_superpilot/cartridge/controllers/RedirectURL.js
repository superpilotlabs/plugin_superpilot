'use strict';

const Logger = require('dw/system/Logger');
const URLRedirectMgr = require('dw/web/URLRedirectMgr');
const server = require('server');
const { fetch, applyHeaders } = require('*/cartridge/scripts/superpilot/proxy');
const { ENABLED, CACHE_TIME, matchesPathPrefix } = require('*/cartridge/scripts/superpilot/config');

const logger = Logger.getLogger('superpilot', 'superpilot.controllers.RedirectURL');

/**
 * Forwards a request that is not a page view, such as the page's analytics POST to
 * `<page>/_sp/p`, and answers with whatever Superpilot answered. It never falls back to the
 * storefront, which has nothing at these URLs and answers a POST with a 500. The status matters to
 * the sender: analytics drops an event on a 4xx and sends it again on a 5xx. Never cached.
 * @param {string} path - Path and query to forward.
 */
function forward(path) {
  let fetchResponse;
  try {
    fetchResponse = fetch(path, {
      method: request.httpMethod,
      contentType: request.httpHeaders.get('content-type'),
      // B2C gives a script the body of a POST or PUT only, and not a form-encoded one.
      body: request.httpParameterMap.requestBodyAsString,
    });
  } catch (error) {
    logger.error(
      'Forward error: method={0}, path={1}, message={2}',
      request.httpMethod,
      path,
      error.message
    );
    response.setStatus(502);
    return;
  }

  if (!fetchResponse.ok) {
    logger.warn(
      'Forward: method={0}, url={1}, status={2}, requestId={3}',
      request.httpMethod,
      fetchResponse.url,
      fetchResponse.status,
      fetchResponse.requestId
    );
  }
  response.setStatus(fetchResponse.status);
  applyHeaders(response, fetchResponse.headers);
  if (fetchResponse.requestId) {
    response.setHttpHeader('X-SF-CC-Superpilot-Request-Id', fetchResponse.requestId);
  }
  if (fetchResponse.body) {
    response.getWriter().print(fetchResponse.body);
  }
}

/**
 * Sends the shopper where Superpilot redirects them, such as from a page that moved. A path stays
 * on the storefront. Never cached here, so `superpilotCacheTime` can't outlive a removed redirect.
 * @param {Object} fetchResponse - Superpilot's 3xx response, from `fetch`.
 */
function redirect(fetchResponse) {
  const headers = fetchResponse.headers.filter(function (pair) {
    return pair[0] !== 'location';
  });
  applyHeaders(response, headers);
  if (fetchResponse.requestId) {
    response.setHttpHeader('X-SF-CC-Superpilot-Request-Id', fetchResponse.requestId);
  }
  // B2C redirects with these statuses only. For a page view, 308 means what 301 does, and 303 what
  // 302 does.
  const status = { 301: 301, 307: 307, 308: 301 }[fetchResponse.status] || 302;
  response.redirect(fetchResponse.location, status);
}

function SuperpilotPage(_req, _res, next) {
  if (!ENABLED) {
    return next();
  }

  const path = URLRedirectMgr.getRedirectOrigin();
  if (!matchesPathPrefix(path)) {
    return next();
  }

  if (logger.isDebugEnabled()) {
    logger.debug('Page: {0} {1}', request.httpMethod, path);
  }

  // A HEAD is served as a GET, and B2C drops the body.
  if (request.httpMethod !== 'GET' && request.httpMethod !== 'HEAD') {
    forward(path);
    return;
  }

  try {
    const fetchResponse = fetch(path);
    if (fetchResponse.ok) {
      applyHeaders(response, fetchResponse.headers);
      if (CACHE_TIME) {
        response.setExpires(new Date(Date.now() + CACHE_TIME * 1000));
      }
      if (fetchResponse.requestId) {
        response.setHttpHeader('X-SF-CC-Superpilot-Request-Id', fetchResponse.requestId);
      }
      response.getWriter().print(fetchResponse.body);
      return;
    }
    if (fetchResponse.location) {
      redirect(fetchResponse);
      return;
    }
    logger.error(
      'Page error: url={0}, status={1}, requestId={2}',
      fetchResponse.url,
      fetchResponse.status,
      fetchResponse.requestId
    );
  } catch (error) {
    logger.error('Page error: path={0}, message={1}', path, error.message);
  }

  return next();
}

server.extend(module.superModule);
server.prepend('Start', SuperpilotPage);
module.exports = server.exports();
