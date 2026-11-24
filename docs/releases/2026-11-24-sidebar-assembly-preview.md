# Sidebar assembly onboarding preview

The server icon stays mounted as it moves from the naming canvas into the server rail. Chat choices insert channel rows beside it, preserving selection order. Completing setup expands that workspace; on mobile a channel opens a local conversation preview with a back control, while desktop can show the guide and conversation together.

Custom image upload and the existing artwork presets remain available. No example messages are represented as account data. Conversation previews do not fetch history or send messages. The real account flow saves through the existing idempotent server API, then uses the existing Open server handoff to enter the live workspace. The footer and standalone playground still receive no data source.

Motion respects Reduce Motion, stops on unmount and handles reversing to the naming step. The web hides inactive guide controls from keyboard and accessibility navigation; native hides inactive panes from accessibility. No native dependency or backend changes are required.

Validation: web build, native typecheck and Hermes export; web real-flow save/retry/upload tests; isolated web and native-component browser flows at 320/393/430 pixels, including icon docking geometry, retained Back state, opening/closing a preview channel and zero mock API requests. The walkthrough is a recording of native components rendered in a browser. Physical iPhone motion and keyboard behavior remain unverified.

This is a preview for review. Production web and iOS OTA are unchanged.

## Identity editor revision

The name is now edited directly in the server header. Tapping the large icon or Change icon opens a compact gallery: twelve complete artwork choices, two finishes, and Upload your own icon. The gallery can close without discarding the choice; uploaded images remain selected through back navigation. The previous standalone name input and Color / Symbol / Finish form rows are removed. The sidebar assembly and completed workspace behavior are retained.

The revised web and native-component browser checks cover opening/closing the gallery, retaining its choice, custom upload, real save/retry, and mock isolation at 320/393/430 pixels. Browser renderings do not verify the physical iPhone photo sheet or keyboard.

## Preset artwork revision

The picker now contains twelve distinct illustrations (Afterglow, Clover, Orbit, Moonrise, Cherries, Lightning, Saturn, Alpine, Records, Tide, Lucky dice, Checkmate), replacing three symbols repeated in four colors. Both finishes and custom uploads remain. Artwork is generated locally as PNG with no external asset requests or new dependencies; existing saved icons are unchanged. Selection, upload, save/retry, and isolated mock checks pass on web and the native browser preview.

## Bridge mark family

Replaced the illustrative presets with twelve geometric marks based on Bridge's circular silhouette, opposing cuts and connecting forms. The first uses the canonical path from src/brand.ts directly. Graphite, lichen, clay and slate backgrounds pair with pale marks; Smooth is flat and Sculpted adds restrained relief. The picker and custom upload remain unchanged. Web/native interaction checks, typechecks and iOS export pass; browser visual review covers the gallery at phone sizes. Existing saved server images remain unchanged.
