// CI sets TEST_LANDING_SLUG to the landing page's path (e.g. "landing/hello-superpilot", leading
// slash optional). Normalize it to a single leading slash, keeping the default when it is unset.
const landingPath = (process.env.TEST_LANDING_SLUG || '').replace(/^\/+/, '');

const redirectPath = (process.env.TEST_REDIRECT_SLUG || '').replace(/^\/+/, '');

export const config = {
  hostname: process.env.B2C_HOSTNAME || 'blwf-001.my.commercecloud.salesforce.com',
  siteId: process.env.B2C_SITE_ID || 'RefArch',
  pagePath: landingPath ? `/${landingPath}` : '/landing/hello-superpilot',
  // A path the test environment redirects; its test is skipped when unset.
  redirectPath: redirectPath ? `/${redirectPath}` : null,
};

export function buildUrl(path) {
  const base = `https://${config.hostname}/s/${config.siteId}/`;
  return new URL(path.replace(/^\//, ''), base).href;
}

/** A controller's own URL, which storefront paths under /s/<site>/ do not route to. */
export function buildControllerUrl(controller) {
  return `https://${config.hostname}/on/demandware.store/Sites-${config.siteId}-Site/default/${controller}`;
}
