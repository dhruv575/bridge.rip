# Reusable GIF catalog pipeline

This is a curated, source-attributed catalog, not a claim about global GIF usage rankings. No GIPHY/KLIPY content or API is used.

1. `node scripts/gif-catalog/discover.mjs`: Commons discovery, file-level reuse-license checks, size/animation validation, SHA-256 deduplication, durable JSONL checkpoints.
2. `node scripts/gif-catalog/discover-noto.mjs`: official Google Noto animated GIFs, CC BY 4.0, source labels retained.
3. `node scripts/gif-catalog/discover-fluent.mjs`: official Microsoft Fluent APNGs converted to animated GIFs. The full MIT notice is embedded in each GIF comment. Download and conversion can resume from the discovery manifest.
4. `node scripts/gif-catalog/enrich-trusted.mjs`: source metadata and reaction aliases for publisher-labeled emoji; 256px WebP thumbnails. It does not invent visual descriptions or OCR text.
5. `python scripts/gif-catalog/enrich.py --watch`: optional local Florence-2 captions and OCR for unlabeled content. It samples frames; output is fallible and not published automatically. The model revision is recorded. Source content never goes to an external inference API. GPU recommended.
6. Review Commons candidates; place approved IDs in `.tools/gif-catalog/approved-commons.json`. Only explicitly approved Commons items and the publisher-labeled emoji set are publishable.
7. `npx tsx scripts/gif-catalog/publish.ts`: upload original GIFs and small thumbnails, checkpoint each completed pair, then atomically replace the manifest. Set `BRIDGE_STORAGE_CONFIG` to an outside-repository JSON containing the existing Worker URL and token. Never commit this credential file. The catalog caps at 10,000 and reports the actual count.

The default working directory is `.tools/gif-catalog` (gitignored). Source attribution, licenses, source URLs, byte hashes, dimensions, frame counts, captions, OCR and tags remain with each record. Failed downloads do not count as imports. Exact duplicate bytes are excluded. A static image is never counted as a GIF animation.

The app exposes authenticated, paginated `/api/catalog` search using an in-memory MiniSearch index (titles/tags/captions/OCR, fuzzy prefix matching). A single-flight loader refreshes the manifest every minute; no per-user copy of the catalog is created. Media is fetched through the authenticated API, integrity-checked and encrypted to the requesting account vault key in transit to the app. R2 catalog originals are reusable public-source assets behind the service-authenticated Worker; they are separate from encrypted personal uploads. Personal uploads and chats are never scanned or added to this catalog.

Both pickers display license/source links. CC attribution is inserted in the draft with the GIF; it is never silently sent. Microsoft conversions include the MIT copyright/license notice in the GIF itself. Source metadata is searchable immediately; model captions require review to avoid hallucinated tags and text.

## Initial source import (2026-11-16)

The verified initial set has 3,120 unique animations: 880 Google Noto, 2,235 Microsoft Fluent, and five manually reviewed Wikimedia Commons animations. Most are animated emoji/stickers. This does not fulfill a 10,000-item reaction-GIF collection or establish a global popularity ranking. Unreviewed Commons candidates remain outside the published manifest. Exact-byte duplicates are excluded; visually similar emoji variants remain distinct.

Web and iOS runtime 0.1.2 expose the same server catalog. Adding reviewed media and replacing the manifest requires no client release. The source import is operator-run and resumable, not a scheduled crawler. Florence-2 enrichment is local and review-gated; publisher-labeled emoji use source descriptions and reaction aliases.
