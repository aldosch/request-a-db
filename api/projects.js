// Lists the team's projects for the request form's dropdown.

import { authorized, api } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });

  if (!process.env.VERCEL_TOKEN) {
    return res.status(503).json({ error: 'VERCEL_TOKEN is not configured on this deployment' });
  }
  if (!process.env.VERCEL_TEAM_ID) {
    return res.status(503).json({ error: 'VERCEL_TEAM_ID is not configured on this deployment' });
  }

  try {
    const r = await api('/v9/projects?limit=100');
    if (!r.ok) {
      return res.status(r.status).json({ error: `Vercel API error: ${r.status}` });
    }
    const data = await r.json();
    const projects = (data.projects || []).map((p) => ({ id: p.id, name: p.name }));
    return res.status(200).json({ projects });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
