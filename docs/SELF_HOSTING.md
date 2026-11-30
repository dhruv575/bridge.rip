# Self-hosting and forks

Bridge builds from this checkout with public npm dependencies and the local `packages/ui` package. You do not need access to another source repository or a private asset CDN. See the README for the trust model and Linux requirements.

## Web and backend

Install Node 24, Java 25 and the pinned signal-cli release described in the README, or build the root Dockerfile. Configure `.env` from `.env.example`. Use a private persistent `/data` volume and Linux tmpfs for transient Signal files; never mount that volume into a public file server. Start one replica. Configure `PUBLIC_ORIGIN` to the exact browser origin and serve HTTPS.

The backend serves its built web client. To host the frontend separately, change the `/api` proxy in `vercel.json` to your backend; use your own hosting project. `npm run dev` uses the local development proxy. Do not expose it publicly.

## Native and desktop

Set `EXPO_PUBLIC_BRIDGE_URL` to your backend before exporting or building native. Public Expo variables are bundled into the app: never put a secret in them.

For your own binary, update `mobile/app.json` with your Expo owner/project, update URL, app slug, URL scheme and unique bundle identifier. Update `mobile/eas.json` to your App Store app. Do not submit to the upstream project's EAS channels or Apple app. Existing upstream identifiers remain in the repository solely to preserve installed-user compatibility; they grant no access to those accounts.

For desktop, set `BRIDGE_URL` or provide `server.json` in the app's user-data directory as described in the README. Choose your own `build.appId` and product name for a separately distributed app. Desktop signing is not configured. Resolve the desktop dependency audit findings in SECURITY.md before distributing new binaries.

## Optional services

Private collections use the optional R2 Worker under `infra/collection`; configure your own deployment and credential. The optional GIF catalog and Desktop history importer are not necessary to build or use basic messaging. Read their guides before enabling them. Never commit exported message history or private selection files.

## Validation

Run the checks in CONTRIBUTING.md before deploying. Automated fixtures do not connect to Signal or send real messages. Verify linking, expiry, membership revocation and restart with consenting test accounts before inviting users.
