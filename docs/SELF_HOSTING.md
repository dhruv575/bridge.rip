# Self-hosting and forks

Bridge builds from this checkout with public npm dependencies and the local `packages/ui` package. You do not need access to another source repository or a private asset CDN. See the README for the trust model and Linux requirements.

## Web and backend

For a single Linux host with Docker Compose:

```sh
cp .env.example .env
# Set PUBLIC_ORIGIN to your exact HTTPS browser origin for remote access.
docker compose up --build -d
docker compose ps
```

The service binds only to `127.0.0.1:4310`. Put your HTTPS reverse proxy in front of that address; local experimentation can use `http://localhost:4310`. The named `bridge-data` volume persists account keys/history, and `/dev/shm` provides transient memory storage. Do not remove that volume when updating. `docker compose down` retains it; adding `--volumes` destroys it. This is one replica, not a distributed deployment. Size the host for your configured worker cap; the template alone is not a capacity benchmark.

See [privacy and scaling](PRIVACY_AND_SCALING.md) for the trust tradeoffs and the worker-ownership architecture needed before adding replicas.

Install Node 24, Java 25 and the pinned signal-cli release described in the README, or build the root Dockerfile. Configure `.env` from `.env.example`. Use a private persistent `/data` volume and Linux tmpfs for transient Signal files; never mount that volume into a public file server. Start one replica. Configure `PUBLIC_ORIGIN` to the exact browser origin and serve HTTPS.

The backend serves its built web client. To host the frontend separately, change the `/api` proxy in `vercel.json` to your backend; use your own hosting project. `npm run dev` uses the local development proxy. Do not expose it publicly.

## Native and desktop

Set `EXPO_PUBLIC_BRIDGE_URL` to your backend before exporting or building native. Public Expo variables are bundled into the app: never put a secret in them.

For your own binary, update `mobile/app.json` with your Expo owner/project, update URL, app slug, URL scheme and unique bundle identifier. Update `mobile/eas.json` to your App Store app. Do not submit to the upstream project's EAS channels or Apple app. Existing upstream identifiers remain in the repository solely to preserve installed-user compatibility; they grant no access to those accounts.

For desktop, set `BRIDGE_URL` or provide `server.json` in the app's user-data directory as described in the README. Choose your own `build.appId` and product name for a separately distributed app. Desktop signing is not configured. Resolve the desktop dependency audit findings in SECURITY.md before distributing new binaries.

## Optional services

Native notifications require your own Expo project and APNs/FCM credentials. Configure them through EAS, build a new binary with `expo-notifications`, and set `EXPO_ACCESS_TOKEN` on the server if your project requires authenticated push delivery. A fork must replace the upstream Expo project identifiers before registering tokens. Previews default on; users can hide them in native Settings. Server queue tests use a fake provider and do not establish device delivery.

Private collections use the optional R2 Worker under `infra/collection`; configure your own deployment and credential. The optional GIF catalog and Desktop history importer are not necessary to build or use basic messaging. Read their guides before enabling them. Never commit exported message history or private selection files.

## Validation

Run the checks in CONTRIBUTING.md before deploying. Automated fixtures do not connect to Signal or send real messages. Verify linking, expiry, membership revocation and restart with consenting test accounts before inviting users.
