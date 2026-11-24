# Media presentation and privacy invariants

- iOS photos and videos open in a full-screen black viewer. Media uses contain sizing; controls overlay the content rather than reserving a small fixed-ratio player in a sheet.
- The header receives sender and timestamp from the existing authorized message. Captions retain the message body. Sharing is explicit and invokes the OS share sheet; opening or previewing never sends a message.
- Photo paging is clamped to the attachment set and supports native pinch zoom. Video playback starts paused, has play/pause, seek, elapsed/remaining time, and tap-to-hide chrome.
- Video posters are generated on the client because the server cannot decrypt existing vault attachments. Automatic extraction is limited to files up to 25 MiB, delayed until the row remains mounted, and limited to two concurrent decoder jobs. Larger files retain a playable tile. Preview failure never prevents opening the original.
- Poster geometry remains fixed while loading to avoid scroll jumps. Decoders and temporary files are released after extraction; posters remain only in component memory. Playback files are deleted on dismissal, account/URL change, unmount or background. A late download after dismissal deletes its result.
- Sharing uses a separate temporary file and removes it when the OS share interaction completes. MIME type comes from the decrypted attachment, not a guessed filename.
- Existing vault decoding, authorization, account-generation checks, and bounded media caches remain in force. No private attachment is sent to a third-party media or inference service.

Verification: concurrency/failure regression test, native typecheck, actual component browser preview, and iOS export. Native thumbnail extraction, physical pinch/zoom and OS sharing still require a device check; browser evidence must not be presented as an iPhone capture.

Release: iOS production runtime 0.1.2, OTA group `2eee3965-675b-4cab-a8c6-dbaf527789f9`. Browser checks verified 430x932 video sizing, initially paused playback, play/pause, midpoint seeking, options and player removal on dismissal; 320x568 controls remain in bounds. Native typecheck and the final 1,444-module iOS export passed.

Follow-up: share/save sits beside the caption. Downward drags on the media dismiss after 100 points or a deliberate flick; horizontal paging, multiple touches and zoomed photos do not dismiss. Short/cancelled drags spring back. Controls and caption scrolling are outside the dismissal responder. Browser rendering verified inline alignment and downward dismissal; policy tests cover horizontal, upward, pinch and short gestures.
