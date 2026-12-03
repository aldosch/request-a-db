# request-a-db

A tiny self-service form for teams whose builders can't (or shouldn't) create
databases themselves. A user picks their project, clicks once, and gets a
provisioned database **in the region your policy mandates** — the region is an
environment variable on the server, not a choice in the UI.

Built for the pattern where Marketplace integration installs are gated to admins
(by omitting the Integrations Manager permission) but builders still need
databases without filing tickets. Region compliance happens by construction:
nobody can request a database in the wrong region, because nobody can request
a region.

```
form → resolve project → create store (metadata.region = DB_REGION) → connect to project
                                                                    └─ DATABASE_URL etc. auto-added
```

## Deploy

```bash
vercel deploy --prod
```

Set environment variables:

| Variable | What it does |
| --- | --- |
| `VERCEL_TOKEN` | A Vercel API token with rights to create stores on your team. The app's whole point — this is the admin credential that lets unprivileged users provision through it. |
| `VERCEL_TEAM_ID` | The team to provision on. |
| `DB_REGION` | The mandated region, in the **provider's** format (Neon: AWS ids like `aws-ap-southeast-2`). With it unset, live mode refuses to create anything. |
| `APP_TOKEN` | Optional gate for the form. If unset, the form is open — deploy behind SSO (e.g. Vercel Authentication on your team) instead. |
| `DRY_RUN` | Defaults to `true`: the form resolves the project and shows exactly what it would create, but provisions nothing. Set `false` to go live. |
| `INTEGRATION_SLUG` | Defaults to `neon`. Any Marketplace storage integration works. |
| `INTEGRATION_PRODUCT_SLUG` | Optional. If unset, the app picks the integration's first `storage` product automatically. |
| `INTEGRATION_CONFIGURATION_ID` | Optional. If unset, resolved from `INTEGRATION_SLUG` via the API. |

## One-time setup

An admin must install the integration (e.g. Neon) on the team once from the
[Marketplace](https://vercel.com/marketplace), accepting its terms — after
that, the app provisions stores through the team's existing installation and
billing stays on Marketplace.

Pair it with [audit-drain-alerts](https://github.com/aldosch/audit-drain-alerts)
for the audit trail: every store this app creates fires a `storage-create` audit
event, and that app can alert your channel on any store that lands outside
`DB_REGION`.

## How it works

- Creates the store with `POST /v1/storage/stores/integration/direct`, passing
  the pinned region in the store's `metadata` — the same API v0 uses.
- Connects it with `POST /v1/storage/stores/{id}/connections`, which adds the
  provider's env vars (`DATABASE_URL` etc.) to the project for production,
  preview, and development — so v0 previews pick them up automatically.
- Region values are the provider's, not Vercel's. Check the product's
  `metadataSchema` for valid values; the response includes the store's actual
  `metadata.region` so you can verify the pin worked.

## Notes

- `DRY_RUN=true` is the default so a fresh deployment can be explored safely.
- Keep `VERCEL_TOKEN` scoped to a service account; rotate it if it leaks.
- If free-plan auto-discovery isn't right for your team, pass a `billingPlanId`
  via the API (not exposed in this form yet).

## License

MIT
