# Private collection storage

`worker.js` exposes an internal authenticated ciphertext store over a private R2 binding. It does not provide a public media catalog or anonymous media URLs. The application encrypts original bytes before PUT and authenticates account ownership before GET/DELETE.

Deploy with `npx wrangler deploy --config infra/collection/wrangler.jsonc`. Configure `STORAGE_TOKEN` as a Worker secret and the matching `COLLECTION_STORAGE_TOKEN` on the API service; set `COLLECTION_STORAGE_URL` to the Worker URL. Never put the token in source, Expo public variables, or browser bundles. Rotate both ends together. The 20 MB Worker bound accommodates the encrypted/base64 envelope of a 10 MB original.

The application database is the collection index and source of ownership; R2 keys are SHA-256(account ID)/UUID. Back up both the database and bucket. User recovery keys remain client-held under the existing vault model. The collection starts empty and accepts explicit uploads only.
