# Deployment and release baseline

Last OTA check: November 29, 2026; binary/Apple checks remain dated November 24 below. Historical release notes describe events at the time; this file is the current operational reference. Local source is not proof of what a device has installed.

## Services

| Component | Deployment |
| --- | --- |
| Web | React/Vite on Vercel project `dhruv575s-projects/bridge`, https://bridge.rip |
| API and Signal workers | Railway `bridge`, https://bridge-production-66be6215.up.railway.app |
| Native iOS | Expo project `dg16z/coslack`, EAS Build + EAS Update, Apple TestFlight |
| Desktop | Electron HTTPS shell; manually dispatched `.github/workflows/desktop.yml` packages unsigned installers |
| Private collection | Cloudflare Worker + R2; see `infra/collection/README.md` |

Vercel's `vercel.json` proxies `/api/*` to Railway with no-store headers. Native uses the Railway URL directly, overridable by `EXPO_PUBLIC_BRIDGE_URL` at bundle time. Never put credentials in Expo public variables.

Railway builds the root Dockerfile: Node 24, Java 25 and signal-cli 0.14.10. Keep one replica in `us-west2`, a persistent volume mounted at `/data`, `HOST=0.0.0.0`, `PORT=4310`, and exact browser origins configured. SQLite and per-account Signal worker ownership are not distributed. The entrypoint requires Linux tmpfs for transient Signal data. Never reset the volume as part of a release. `/api/health` reports application readiness, not Signal delivery.

The legacy `coslack.co` domain exists for older clients/sessions. Browser cookies are host-specific; pairing transfers access without relinking Signal.

## iOS identity and compatibility

- Display name: `Bridge.rip`; bundle identifier: `co.cosign.coslack`.
- Expo project ID: `18a23c91-2950-4b72-8c17-923baf189b35`; Apple app ID: `6834538685`.
- Preserve bundle ID, Expo project, URL scheme, and secure storage keys across branding changes.
- Run Expo/EAS commands from `mobile/`, not the repository root.
- `mobile/app.json` owns the app version and uses `runtimeVersion.policy = appVersion`.
- `mobile/eas.json` uses remote build numbers and production auto-increment. Production binaries request the `production` update channel; preview binaries request `preview`.
- Native dependencies, plugins, permissions or native configuration changes require an app-version bump and new binary. An unchanged app version does not automatically prove native compatibility.
- Compatible JavaScript/assets can ship through OTA. A backend or Vercel deployment does not publish an iOS update.

## November 30 reliability release

Backend `ffad44bd-bb86-4e72-9a90-7bb73489c477` is SUCCESS and Vercel `dpl_CNxbWRzHSWwFBADzWv1zdet8bmHQ` is Ready on bridge.rip. Windows desktop 0.1.1 is published. iOS 0.1.3 build 15 adds native notification support and requires installation of the new binary; no OTA was published for this release. See [validation and release receipts](releases/2026-11-30-reliability-validation.md) for Apple availability and limitations. The older runtime 0.1.2 OTA below remains compatible with older binaries.

## Prior runtime 0.1.2 OTA

Backend update after this OTA: `458846fa-ee3d-4478-a07b-57ce5f5d79e3` succeeded November 29 Pacific (`2026-11-30T04:37:32Z`) from `429ba5b`, fixing self-mention labels and refreshing cached affected messages. Direct and proxied health passed. See [self mentions](releases/2026-11-29-self-mentions.md). OTA remains unchanged.

Production is active and serves iOS update group `69b66414-f5b1-4029-8a8d-0e224fc95cec`, runtime `0.1.2`, from clean source `fe17b1ce6261112f01883b37159b5c277400d71c`. Published November 29 Pacific (`2026-11-30T04:19:49Z`), it restores transcript alignment, assigns existing-avatar-column gesture ownership, and removes Try onboarding. Channel and device endpoint confirmed exact update `01a22aae-32aa-7cd6-b6ae-9f6d3faafd67`. Vercel `dpl_ET4u2hWfnbaenDPG6EpsM2a21Z1r` is Ready and aliased to bridge.rip; live mocked browser flow and same-origin API health passed. Backend remains `1dee2ae3-ad96-476e-975a-dac114c1c486`. See [avatar gesture correction](releases/2026-11-29-avatar-gestures.md) for checks and limits. No new binary.

## Verified binary and prior release state

Read-only EAS and App Store Connect checks on November 24:

| Release | State |
| --- | --- |
| 0.1.2 build 13 | EAS `FINISHED`; Apple `VALID`, internal `IN_BETA_TESTING`, external `READY_FOR_BETA_SUBMISSION` |
| 0.1.1 build 11 | OTA-enabled, but cannot receive runtime 0.1.2 updates |
| Build 9 | External `BETA_APPROVED`; no OTA support |

Build 13 EAS ID: `21589de1-9b9d-45e0-9628-d78496ee462f`; Apple build ID: `0a6d9695-50ab-49d6-b961-9644eafcc52f`. Minimum iOS version reported by Apple: 16.4.

At the November 24 check, the production channel pointed to the production branch with iOS update group: `33ddc82a-1cba-4968-a84a-3650c176123d`, runtime `0.1.2`, message "Approved sidebar onboarding with Bridge icon family and custom uploads," published November 24 from clean source `f641e240a02623a4cc7140444b081f53088cb240`. The production update endpoint returned exact update `01a20f61-109e-7326-8d7c-8bd5fc1720d3`. Vercel deployment `dpl_35JHHF6uGDQwYxQL5iQ5pxnnYVBm` is READY and aliased to bridge.rip; the live mock flow and same-origin API health passed. Railway remains at deployment `1062bffa-73a1-4215-8d20-98bc7a43c155`. This establishes publication, not installation on a specific phone. See [approved onboarding release](releases/2026-11-24-approved-onboarding.md).

Earlier releases were uploaded from a dirty working tree. Their recorded commit `1ede3d83ac997e4b4f9df33c8f9bdf4165612ffa` does not reproduce the complete release. The repository baseline preserves the current source; it is not asserted to be byte-identical to those artifacts.

## Release procedure

1. Review and commit the intended source. Record the commit, checks and any remaining device-validation limits. UI changes require the user's preview approval before shipping, per the established project workflow.
2. Run `npm run build`, `npm test`, `npm run typecheck --prefix mobile`, `npm run export --prefix mobile`, `npm test --prefix mobile` (after root dependencies are installed) and relevant Playwright flows. Inspect native interaction changes on an iPhone; web previews and Hermes export do not establish device behavior.
3. When new API behavior is required, deploy Railway first with `railway up --service bridge --detach`. Verify that exact deployment succeeds and check health/authenticated behavior.
4. Deploy the web separately through the existing Vercel project; verify the production alias and same-origin API behavior.
5. For compatible OTA changes, run `eas update --channel production --platform ios --environment production --message "<release summary>"` from `mobile/`. Verify the resulting group, runtime and channel mapping.
6. For native changes, bump `expo.version`, then run `eas build --platform ios --profile production`. Submit the exact resulting build with `eas submit --platform ios --profile production --id <build-id>`. Verify Apple processing and the intended tester group's availability separately. External testing needs its own beta review state.
7. Record deployment IDs, update/runtime or build numbers, verification and rollback target in a dated release note. Keep compatible prior artifacts available; do not assume old clients can consume new endpoints or runtimes.

Useful read-only checks from `mobile/`: `eas build:list --platform ios`, `eas channel:view production`, and `eas update:list --branch production`. App Store Connect is authoritative for Apple processing and tester eligibility; EAS upload success alone is insufficient.

## Repository hygiene

Secrets, account data, history exports, signing files and generated bundles stay outside Git. `.env.example` contains placeholders only. `.tools/` contains local operational helpers and is intentionally excluded; a fresh clone must use authenticated EAS/App Store Connect tooling instead of assuming those helpers exist.

There is no iOS auto-release workflow in this repository. Creating or pushing to GitHub does not itself publish a binary or OTA update. Do not connect automatic production deployments without a deliberate release decision.
