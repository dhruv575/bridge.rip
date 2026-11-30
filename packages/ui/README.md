# Bridge UI

Local web and React Native controls used by Bridge. Modify this source directly; it has no synchronization dependency on another checkout.

The migration into this package preserves component behavior, CSS values, SVG geometry and motion. `DotLoader` and `DotMark` describe the existing dot-pattern loading animation; the product's Bridge mark remains in `src/brand.ts` and its web/native wrappers. Geist font bytes are bundled by each client with the upstream OFL notice.

Web imports use `@bridge/ui`; native imports use relative paths so Metro resolves the native app's React instance. Keep the Metro resolver rule when changing package structure. Do not rewrite authenticated image URLs through a public CDN.
