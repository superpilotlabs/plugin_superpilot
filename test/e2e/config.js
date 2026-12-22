// CI sets TEST_LANDING_SLUG to a bare page slug; the tests need a full path under the Superpilot
// prefix. Compose it here, keeping the default when the variable is unset or empty.
const landingSlug = (process.env.TEST_LANDING_SLUG || '').replace(/^\/+/, '');

export const config = {
  hostname: process.env.B2C_HOSTNAME || 'blwf-001.my.commercecloud.salesforce.com',
  siteId: process.env.B2C_SITE_ID || 'RefArch',
  pagePath: landingSlug ? `/landing/${landingSlug}` : '/landing/hello-superpilot',
};

export function buildUrl(path) {
  const base = `https://${config.hostname}/s/${config.siteId}/`;
  return new URL(path.replace(/^\//, ''), base).href;
}

/** A controller's own URL, which storefront paths under /s/<site>/ do not route to. */
export function buildControllerUrl(controller) {
  return `https://${config.hostname}/on/demandware.store/Sites-${config.siteId}-Site/default/${controller}`;
}
