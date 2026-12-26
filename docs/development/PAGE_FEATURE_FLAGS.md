# Analytics and Governance page flags

The Analytics and Governance pages are hidden by default. Each page has its own SPA feature flag and can be turned on independently.

These flags control **UI visibility only**: navigation tabs and client routes. They are not authentication or authorization.

## Ownership

| Item | Owner |
|------|--------|
| Flag definitions and defaults | `dorkfi-app` frontend (`src/config/index.ts`) |
| Local enablement | Developer `.env.local` or shell `VITE_*` for `npm run dev` |
| Hosted enablement | Whoever builds and deploys the SPA (CI / host env) |
| Analytics HTTP APIs | Analytics / market-data API operators |
| Governance contracts and governance HTTP API | Protocol / governance operators |

Frontend maintainers own the page flags. API and contract owners still own backend access control.

## Flags

| Page | Config key | Environment variable | Default |
|------|------------|----------------------|---------|
| Analytics | `enableAnalytics` | `VITE_ENABLE_ANALYTICS` | Off |
| Governance | `enableGovernance` | `VITE_ENABLE_GOVERNANCE` | Off |

A flag turns on only when its variable is `true` or `1`. Unset, `false`, `0`, and any other value leave the page off.

Both flags default off in development, test, and production. Development does not auto-enable Governance.

## Environment configuration

Vite bakes `VITE_*` values into the browser bundle at start or build time. Changing a flag requires a restart of `npm run dev`, or a rebuild and redeploy of the hosted SPA.

Local example (`.env.local`):

```bash
# Show Analytics only
VITE_ENABLE_ANALYTICS=true
VITE_ENABLE_GOVERNANCE=false
```

Independent enablement:

| Goal | Set |
|------|-----|
| Hide both pages (default) | Leave both unset, or set both to `false` |
| Analytics only | `VITE_ENABLE_ANALYTICS=true` |
| Governance only | `VITE_ENABLE_GOVERNANCE=true` |
| Both pages | Set both to `true` |

Committed defaults:

- `.env.example` documents both flags as `false`
- `.env.production` sets both flags to `false` for production SPA builds

Host CI can override `.env.production` by setting the same `VITE_*` variables on the build.

When a flag is off:

- The matching Header tab is omitted on desktop and mobile
- `/analytics` or `/governance` is not registered, so a direct visit follows the app catch-all and returns to `/`

When a flag is on, that page’s route and nav tab appear. The other page stays hidden unless its own flag is also on.

## Rollback

1. Set the flag back to `false`, or remove the override so the default off value applies.
2. Restart local dev, or rebuild and redeploy the SPA.
3. Confirm the nav tab is gone and the direct route no longer opens the page.

No data migration is required. Hiding a page does not change on-chain state or API data.

## Authorization

UI flags must not replace backend or API authorization.

- Hiding `/analytics` does not lock analytics HTTP endpoints. Those APIs must keep their own access rules.
- Hiding `/governance` does not lock governance contracts, indexer reads, or the governance HTTP API. Voting, proposal reads, and admin tools still depend on wallet signatures, contract roles, and API policy.
- `/admin` is a separate surface and is not gated by these page flags.

Treat the flags as a product visibility switch. Anyone who can call the underlying APIs or contracts can still do so while the pages are hidden.
