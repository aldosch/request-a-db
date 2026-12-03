// Shared helpers for the request-a-db API routes.

export function authorized(req) {
  const expected = process.env.APP_TOKEN;
  if (!expected) return true; // no gate configured — deploy behind SSO instead
  const given =
    req.headers['x-app-token'] ||
    new URL(req.url, 'https://example.vercel.app').searchParams.get('token');
  return given === expected;
}

export function api(path, options = {}) {
  const token = process.env.VERCEL_TOKEN;
  const teamId = process.env.VERCEL_TEAM_ID;
  const url = new URL(`https://api.vercel.com${path}`);
  if (teamId) url.searchParams.set('teamId', teamId);
  return fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
}

export async function resolveIntegration() {
  let configId = process.env.INTEGRATION_CONFIGURATION_ID;
  if (!configId) {
    const slug = process.env.INTEGRATION_SLUG || 'neon';
    const r = await api('/v1/integrations/configurations');
    if (!r.ok) throw new Error(`Could not list integration configurations: ${r.status}`);
    const configs = await r.json();
    const list = Array.isArray(configs) ? configs : configs.configurations || [];
    const match = list.find((c) => c.integration?.slug === slug);
    if (!match) {
      throw new Error(
        `Integration "${slug}" is not installed for this team. An admin must install it from the Marketplace first.`
      );
    }
    configId = match.id;
  }

  let productSlug = process.env.INTEGRATION_PRODUCT_SLUG;
  if (!productSlug) {
    const r = await api(`/v1/integrations/configuration/${configId}/products`);
    if (!r.ok) throw new Error(`Could not list products for configuration: ${r.status}`);
    const data = await r.json();
    const products = Array.isArray(data) ? data : data.products || [];
    const storage = products.find((p) => p.primaryProtocol === 'storage') || products[0];
    if (!storage) throw new Error('No products found for this integration.');
    productSlug = storage.slug;
  }

  return { configId, productSlug };
}
