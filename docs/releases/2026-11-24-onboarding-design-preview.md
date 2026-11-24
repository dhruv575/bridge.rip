# Onboarding design preview

This is a review build, not a production release or iOS OTA publication.

Review source: `1d08529`. Vercel preview `dpl_7itMKvXv74J6B3cF4DnDj2bk9NBd` reached READY and its authenticated page returned HTTP 200 with the Bridge bundle. Playground: https://bridge-kf1ygqh7u-dhruv575s-projects.vercel.app/?preview=onboarding . Existing Vercel authentication remains enabled. Production aliases and iOS OTA are unchanged.

The web and native onboarding now use a warm canvas, a live server artwork preview, four colors, three symbols and two finishes. The chosen artwork is a PNG stored through the existing server icon field; it remains the actual server icon after creation. Photo uploads remain supported. Selected conversations assemble beneath that icon. Completion stays visible until the user chooses to enter the server.

The footer playground remains isolated: no model is supplied, so it cannot load account data or create a server. Web also supports `?preview=onboarding`, which does not mount App or its account/network hooks. Closing this standalone playground restarts it. Existing retries retain the creation request ID and selected chats.

The laptop scene explains the existing two-scan workflow. It does not introduce same-phone Signal linking. The illustrative intro uses example conversations; it does not claim to have loaded the user's chats. No backend schema or native dependency changes are required.

Verification covers root and native typechecks, root and native tests, an iOS Hermes export, browser interaction tests for retry/isolation/saved artwork, and native-component browser previews at 320, 393 and 430 pixels. Physical iPhone haptics, keyboard movement and screen reader behavior remain unverified. Reduced motion skips the artwork and channel entrance animations.

The design includes a live channel miniature and welcome note. It does not implement a shared-element transition from the onboarding tile into the app sidebar; entering uses the existing workspace navigation.
