# CI and deploy

GitHub Actions checks the code. Vercel ships `main`. Nothing in Actions deploys the site or Convex, so a green check is not a deploy.

## Workflows

| Workflow | When | Check names |
|---|---|---|
| CI | pull request, push to `main` | `lint`, `typecheck`, `test`, `build`, `check` |
| Apple | manual `workflow_dispatch` | `apple` |
| Desktop | manual `workflow_dispatch` | `desktop-macos`, `desktop-windows` |
| Dependency audit | pull request, push to `main`, Mondays 05:17 UTC | `pnpm audit` |
| Release | tag `v*`, or a manual dispatch | `release-version`, `web`, `apple-macos`, `apple-ios`, `desktop-macos`, `desktop-windows`, `android`, `publish` |

Apple (`.github/workflows/apple.yml`) and Desktop (`.github/workflows/desktop.yml`) do not run on a pull request or a push to `main`. Dispatch them from the Actions tab when a native build is needed. Android has no workflow of its own. The `android` job is only in Release, which does not run on a pull request or a push to `main`.

CI, Apple, Desktop, and the audit each cancel an older run of the same workflow and event on that ref. The release workflow does not cancel an in-progress publish.

CI and audit install with pnpm 12.26.0, Node 26.14.0, and the pnpm lockfile cache (`.github/actions/setup-pnpm`). Apple, Desktop, and Release pin the same versions. `lint`, `typecheck`, `test`, and `build` run the whole JS workspace (`apps/*` and `packages/*`). They do not use path filters. A skipped required check blocks the pull request, which is what happened when `version` was required and the Release workflow did not run.

`build` also checks that `packages/backend/convex/pushNode.ts` bundles `web-push`, builds every JS package, verifies the `api/` bundles, and uploads `apps/web/dist`. Desktop's package `build` is the Vite bundle. The Tauri installers stay in the Desktop workflow, which runs only when dispatched.

`check` passes only when `lint`, `typecheck`, `test`, and `build` pass. It uses `if: always()` so a failed job makes `check` fail instead of skip.

`pnpm audit` is allowed to fail while known advisories are being removed. Do not require it.

## Required status checks

Ruleset [CI check blocks main](https://github.com/labdm/manager/rules/28060452) on `refs/heads/main`.

Require these check names, from the GitHub Actions app:

- `lint`
- `typecheck`
- `test`
- `build`

`check` may stay required until those four replace it. It is the name the ruleset requires today.

Do not require any of these. They do not run on every pull request, or they are allowed to fail:

- `version`
- `version check`
- `release-version`
- `web`, `apple-macos`, `apple-ios`, `desktop-macos`, `desktop-windows`, `android`, `publish` from the Release workflow
- `apple` from the Apple workflow
- `desktop-macos` and `desktop-windows` from the Desktop workflow
- `pnpm audit`
- `Proof`
- `Cursor Bugbot`

`apple`, `desktop-macos`, and `desktop-windows` from Apple and Desktop no longer report on a pull request or a push to `main`. Remove them from the ruleset if they are required. A required check that never appears blocks the merge. Release still uses the check names `desktop-macos` and `desktop-windows` on a tag or a release dispatch. Those runs do not happen on a pull request or a push to `main`. `android` already stays off those events.

## Production deploy

Vercel project `manager` (team labdm) builds with `bash scripts/vercel-build.sh`.

`Deploy Convex (production)` runs only when `VERCEL_ENV` is `production` (the `main` branch) and `CONVEX_DEPLOY_KEY` is set. The Convex CLI then builds the SPA with that deployment's `CONVEX_URL`. Preview builds log `Skip Convex deploy` and only build the SPA. There is no GitHub Actions deploy, so a push does not deploy twice.

The Git integration clones `labdm/manager` and starts the production deployment on a push to `main`. GitHub's own deployment and commit-status APIs stay empty until Vercel is allowed to write them. A missing GitHub deployment is not proof that Vercel skipped the push.

## Settings outside this repo

1. Ruleset `CI check blocks main`: require `lint`, `typecheck`, `test`, and `build`. Remove `check` after those four are required. Remove `apple`, `desktop-macos`, and `desktop-windows` if they are required: Apple and Desktop no longer report them on a pull request or a push to `main`. Do not add `version`, `version check`, or `release-version`.
2. Vercel → `manager` → Settings → Git: repository `labdm/manager`, production branch `main`, Ignored Build Step empty. `vercel.json` has no `ignoreCommand`.
3. GitHub → organization `labdm` → GitHub Apps → Vercel: repository access includes `manager`, with permission to write commit statuses and deployments. Reconnect the project if a push to `main` still leaves the commit with no Vercel status.
4. Keep `CONVEX_DEPLOY_KEY` on the Vercel **production** environment. Do not copy it into GitHub Actions or the repo. The preview key is unused by the build script.
5. Web Push still needs `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` on the Convex production deployment, and `VITE_VAPID_PUBLIC_KEY` (the same public key) on the Vercel project. The build does not read them.
6. Invitation email needs `RESEND_API_KEY` and `INVITE_FROM_EMAIL` on the Convex production deployment. `APP_URL` is optional and defaults to `https://manager.labdm.dev`. Without the two required values, invite creation still works and the email action logs `invite_email_skipped`; the in-app message and Web Push still go out when the recipient has a subscription.
7. After the merge, confirm the Vercel production deployment of that SHA is `READY` and https://manager.labdm.dev serves it. Then dispatch Release. A green Actions run does not publish the downloadable clients.
