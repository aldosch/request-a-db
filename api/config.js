// Returns the app's public configuration so the form can show
// what will happen before anyone configures a token.

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    region: process.env.DB_REGION || null,
    dryRun: process.env.DRY_RUN !== 'false',
    tokenConfigured: Boolean(process.env.VERCEL_TOKEN),
    teamConfigured: Boolean(process.env.VERCEL_TEAM_ID),
    integrationSlug: process.env.INTEGRATION_SLUG || 'neon',
  });
}
