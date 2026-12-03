// Provisions a database in the pinned region and connects it to the
// requester's project. Self-service: the user picks the project, the
// region is policy, not a choice.
//
// Flow: resolve project → resolve integration config + storage product →
// POST /v1/storage/stores/integration/direct (with metadata.region) →
// POST /v1/storage/stores/{id}/connections (adds DATABASE_URL etc. to the
// project for production/preview/development).

import { authorized, api, resolveIntegration } from './_lib.js';

const ENV_TARGETS = ['production', 'preview', 'development'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });

  const { project, requester } = req.body || {};
  if (!project) return res.status(400).json({ error: 'project is required' });

  for (const env of ['VERCEL_TOKEN', 'VERCEL_TEAM_ID']) {
    if (!process.env[env]) {
      return res.status(503).json({ error: `${env} is not configured on this deployment` });
    }
  }

  const dryRun = process.env.DRY_RUN !== 'false';
  const region = process.env.DB_REGION || '';
  const suffix = Math.random().toString(36).slice(2, 8);
  const name = `db-${String(project).replace(/[^a-z0-9-]/gi, '-')}-${suffix}`.toLowerCase();

  try {
    // 1. Resolve the project (accepts name or id).
    const pr = await api(`/v9/projects/${encodeURIComponent(project)}`);
    if (!pr.ok) {
      return res.status(pr.status === 404 ? 404 : 500).json({
        error: pr.status === 404 ? `Project "${project}" not found` : `Vercel API error: ${pr.status}`,
      });
    }
    const projectData = await pr.json();

    // 2. Resolve the integration (Neon by default) and its storage product.
    const { configId, productSlug } = await resolveIntegration();

    if (dryRun) {
      return res.status(200).json({
        dryRun: true,
        note: 'DRY_RUN is enabled — nothing was created. Set DRY_RUN=false to go live.',
        plan: {
          project: { id: projectData.id, name: projectData.name },
          integration: process.env.INTEGRATION_SLUG || 'neon',
          product: productSlug,
          storeName: name,
          region: region || '(none configured — set DB_REGION!)',
          requester: requester || null,
        },
      });
    }

    if (!region) {
      return res.status(503).json({ error: 'DB_REGION is not configured — refusing to create a store in an unknown region' });
    }

    // 3. Create the store with the region pinned by policy.
    const cr = await api('/v1/storage/stores/integration/direct', {
      method: 'POST',
      body: JSON.stringify({
        name,
        integrationConfigurationId: configId,
        integrationProductIdOrSlug: productSlug,
        metadata: { region },
        source: 'cli',
      }),
    });
    if (!cr.ok) {
      const body = await cr.text();
      return res.status(cr.status).json({ error: `Store creation failed: ${body.slice(0, 500)}` });
    }
    const { store } = await cr.json();
    const storeId = store?.id || store?.externalResourceId;

    // 4. Connect it to the project — this adds the env vars
    //    (DATABASE_URL etc.) for all three environments.
    const kr = await api(`/v1/storage/stores/${storeId}/connections`, {
      method: 'POST',
      body: JSON.stringify({ projectId: projectData.id, envVarEnvironments: ENV_TARGETS }),
    });
    if (!kr.ok) {
      const body = await kr.text();
      return res.status(500).json({
        error: `Store created but connecting it to the project failed: ${body.slice(0, 500)}`,
        storeId,
      });
    }

    return res.status(200).json({
      dryRun: false,
      store: {
        id: storeId,
        name: store?.name || name,
        region: store?.metadata?.region || region,
      },
      connectedTo: { id: projectData.id, name: projectData.name },
      envVarEnvironments: ENV_TARGETS,
      note: 'DATABASE_URL (and friends) are now on the project — v0 previews pick them up automatically.',
      requester: requester || null,
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
