# Shared client code

`shared/` contains platform-independent message types, response decoding, request deadlines, encrypted history decoding, cache/outbox state, search scopes, mention ranges and server models used by web and native clients. React hooks here may use React, but must not import React DOM, React Native, Expo, browser storage or server modules.

Platform adapters stay at their edges:

- `src/api.ts`, `src/webVault.ts` and web cache adapters handle browser sessions/storage.
- `mobile/vault.ts`, `mobile/chatStorage.ts` and `mobile/notifications.ts` handle device keys, persistence and OS APIs.
- `server/notifications.ts` owns push registration and durable delivery. Signal ingestion only reports accepted message IDs.
- `desktop/policy.cjs` owns URL and window-bound validation; the Electron entry point owns native lifecycle.

Add shared behavior once and test it through its public API. Use account/scoped keys, preserve stable request IDs, and never move platform globals into a shared module just to reduce line count. The native screen and backend application remain large; this extraction creates boundaries for further focused refactoring without rewriting their UI.
