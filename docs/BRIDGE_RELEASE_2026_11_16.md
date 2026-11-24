# Bridge release — 2026-11-16

> Historical record. See [current deployment status](DEPLOYMENT.md) for the verified release baseline. Later entries supersede earlier pending states.

## Identity and UI

- User selected abstract logo option 03: split disc. `src/brand.ts` owns the geometry shared by web, native, and generated assets.
- Product display name is Bridge. Stable App Store bundle ID, Expo slug/project, keychain entries, and IndexedDB names intentionally retain their old identifiers to preserve installed-app updates and history access.
- `src/dark.css` owns the web palette; the vendored native token export is fixed to dark colors. Do not overwrite the native palette with a generic UI sync without preserving this customization.
- Removed Cosign marks/loaders from product screens and public assets. Internal library imports and provenance are not product branding.
- Native updates include dark surfaces, differentiated message bubbles, compact chat navigation, account actions in Settings, and searchable server editing with photo icons.

## Hosting

- Vercel project: `dhruv575s-projects/bridge`, ID `prj_kUI7MynhRb20fNFzAqW8Um5R3ybA`.
- Frontend domains: `bridge.rip`, `www.bridge.rip`; fallback production alias `bridge-phi-eight.vercel.app`.
- `/api/*` rewrites to the existing Railway bridge service. Secure HttpOnly cookies remain same-origin; API responses must not be cached.
- Cloudflare DNS: apex A `216.198.79.1` and `64.29.17.1`; www CNAME `90e18e7e357f58ee.vercel-dns-017.com`; DNS-only.
- Cloudflare registration and public DNS are active. Both custom domains verified correctly in Vercel; HTTPS on bridge.rip returned 200. Live same-origin session creation, Secure/HttpOnly cookie forwarding, encrypted-history registration and authenticated reads through the Vercel proxy passed; the disposable verification session was signed out.
- Original `coslack.co` remains available for existing sessions. The new Connect existing account flow redeems a one-use pairing code and transfers the encrypted history key locally, allowing migration without relinking Signal or resetting data.

## iOS release

- Old build 5 predates encrypted-history setup; its direct Signal-link request fails against the current server.
- Current source awaits history setup before linking. Concurrent startup requests now share one preparation promise so they cannot register competing keys.
- Native API calls use the Railway service hostname, independent of frontend DNS rollout.
- Builds 6 and 7 were superseded by build 8 after the login screen redesign. Only announce build 8 for testing.
- Build 7 ID: `ee94bab6-2fc7-495b-881b-056a94cf6e18`.
- Submission: `c0ede25b-c6f7-464d-92bc-c443041850fd`.
- App Store app: `6834538685`. Preserve bundle ID `co.cosign.coslack`.

## Verification

- Web production build passed; native typecheck and iOS Hermes export passed.
- Server browser test, private search/library test, and extended phone/browser pairing test passed.
- Seven pairing/encryption backend tests passed.
- Actual native vault module was bundled with delayed SecureStore mocks: ten concurrent initializations registered exactly one persisted key; restart restored it; registration failure retried without key rotation.
- Vercel live page rendered the independent mark/dark palette and pairing form; proxied API health returned 200 including the bridge.rip Origin header.
- Native interactions have not been exercised on a physical iPhone from this Windows session. TestFlight notification must wait for Apple processing and tester availability, not merely EAS build success.

## Login polish follow-up

- Published to bridge.rip via Vercel deployment `dpl_JAquEfS7ufnacxrjx8AgSJpVnugR`.
- Focused branded entrance, full-width Signal action, separate existing-account form, and matching native layout. Account pairing still passes end-to-end.
- Live mobile viewport verified without overflow; pairing field and Welcome back state render correctly. Native typecheck passed.
- iOS build 8: `6f77949b-1c35-43f5-9a08-557091d3ae40`; submission `d14c1268-aa82-4f51-b2b0-1df01f71c31e`. Awaiting build/Apple availability at handoff.
- Background watcher `.tools/watch-bridge-testflight.mjs` checks the submission and Apple internal testing availability, then sends one release notice to exact thread `01a1e2b7-b3fc-7e30-a406-b03ac168146c`. Status log: `.tools/testflight-8-watch.log`. It expires after 24 hours; machine must remain running.
- Existing browser account successfully paired from coslack.co into bridge.rip; original servers/channels and decrypted history rendered without vault warnings.

## Apple upload rejection and build 9

- Apple buildUploads API exposed error 90129 for builds 6, 7, and 8: bundle/display name already taken. EAS upload success did not imply Apple processing success. Earlier waiting status was incomplete.
- iOS display name is now Bridge.rip, CFBundleName BridgeRip; product UI remains Bridge. Expo introspection confirms both generated plist names.
- Build 9: `175a2710-bfa2-4d1f-b3cf-ee4b7f5467c1`; submission `f5117930-ccb6-48d9-bcc5-fc6fe7503df1`.
- Stopped build 8 watcher. Updated status scripts to query Apple buildUploads when a build is absent. Watcher now reports rejection instead of waiting indefinitely; verified against failed build 8.
- Replacement build 9 watcher logs to `.tools/testflight-9-watch.log` and notifies the same exact thread on readiness or explicit failure. Build 9 supersedes all previous test instructions.

## Minimal login preview and external testing

- Build 9 passed Apple processing and became available for internal testing; ready notice sent at 10:43 UTC.
- User requested another reduction of welcome/pairing UI and explicitly requires consult_user previews before shipping. New minimal UI changes are LOCAL ONLY; do not deploy web, publish OTA, or submit a new binary until user approves the previews.
- Consult: `consult:04c2ed0631bc424adf8bb0d60912c12d9bb1ed44f61cd19caa56451a6640a110`. Actual mobile-web screenshots attached; explicitly not native screenshots. Native typecheck and web build passed.
- Created external group `09cec2a4-3e0b-4a1b-89f8-00435f568a47`, public link https://testflight.apple.com/join/jjhEQwej, 1000 tester limit. Associated existing build 9 (`79cdf3cb-cc21-47f0-8670-5c747a2100c4`). Not yet available externally or submitted for review.
- Added en-US beta description (`99a7b39b-1270-4957-b161-e7ecf37615e0`) and build testing notes (`7a96dfe6-1ca0-4afd-83f0-3611cd279ad2`).
- Awaiting user review contact phone and email; Apple beta review contact fields are empty. Asked in same consult. Complete review metadata and submit betaAppReviewSubmissions when available. No demo credentials exist; never share the user's own Signal account.
- Native project currently has no expo-updates/OTA configuration. Approved UI changes currently require a new binary unless OTA is deliberately configured first.

## Review submitted; UI preview v3 pending

- User supplied Apple review contact details; saved to betaAppReviewDetails and feedback email. Build 9 review submission `79cdf3cb-cc21-47f0-8670-5c747a2100c4` returned 201 with WAITING_FOR_REVIEW.
- New preview v3 adds real secondary button and top-aligned pairing form. Web build/native typecheck passed; mobile-web screenshots inspected with no overflow. No deployment.
- Awaiting explicit preview approval: `consult:005dc762de9c66adb26ab96704742812ef5fdd48761b2b3f4bfe8029574d4f34`.

## Approved UI shipped and OTA bootstrap

- User approved preview v3 and requested OTA. Web deployed READY as `dpl_HHSt7Hztoj4gpu2hEFdq9NB25Paf`; live pairing heading/input and secondary surface verified at bridge.rip.
- Build 9 had no expo-updates support, so cannot receive OTA. Added SDK-compatible expo-updates and production/preview channels.
- Build 10 failed fingerprint runtime validation: managed prebuild changed inferred platforms (added/removed web) and native-directory input. No binary shipped.
- Switched to Expo appVersion runtime policy with explicit platforms and version 0.1.1. IMPORTANT: bump app version before any future native dependency, plugin, permission, or native configuration change. Do not publish incompatible native changes under an existing runtime.
- OTA production runtime 0.1.1 published: group `513c3f65-7f9f-42e0-abee-a58cda520349`, iOS update `01a1e3ff-2338-71ab-88dd-f5ed4bed4f44`.
- Build 11: `8f6f4085-8a86-4b83-8fa5-4ab2e8877ba6`; submission `1d7df905-f669-437a-9ff5-1a8d16c3ec2f`. Includes approved screens and OTA bootstrap. Pending processing verification.
- Earlier fingerprint update is only compatible with its unused fingerprint runtime and cannot affect build 9 or runtime 0.1.1.

- Build 11 completed and Apple reports VALID / IN_BETA_TESTING with personal group access. Apple build ID `dde9720f-a547-4c4e-8173-f515c1d1833a`.
- Downloaded actual IPA and verified Expo.plist: EXUpdatesEnabled true, runtime 0.1.1, correct update URL, production request header. Update endpoint returned 200 and the expected OTA ID for runtime 0.1.1.
- Ready notice sent through consult_user request `bridge-build11-ota-ready`. User must install build 11 once; build 9 cannot OTA.
- A background watcher command was rejected by policy; did not retry it. Completed readiness verification directly and sent notification through the connected tool instead.

## QR pairing implemented; preview approval pending

- QR is generated locally from the existing pairing credential with non-URL prefix bridge-pair:v1. Transfer key is not sent to the server. Added shared strict parser for pasted/scanned payloads.
- Web PairPhone displays QR, expiry, copy/regenerate/cancel, collapsed manual code. End-to-end browser pairing verifies QR visibility, cancellation, account/session and decrypted history.
- Native PairingScanner uses expo-camera QR-only camera, permission handling, background unmount, duplicate callback guard, invalid QR handling and manual fallback. Scan fills credential; Continue confirms redemption.
- Camera dependency requires runtime bump to 0.1.2/new binary. Explicit camera permission is shared by image-picker and camera plugins to avoid removal by image-picker. Introspection confirms camera usage text and no microphone permission.
- Web build and native typecheck pass; five protocol/backend tests and pairing browser test pass. Physical iPhone scanning not verified.
- Nothing deployed or built for release. Awaiting consult_user approval request `bridge-qr-pairing-preview`; user previously required preview before shipping UI.
