# Chat identity and back gesture — 2026-11-16

Chat header person images and initials use 36px circular frames, up from 24px; titles use 18px semibold, up from 15px medium. The initials fallback is now circular as well.

A leftward swipe on the chat/header returns to the conversation guide. It requires 72px travel or a deliberate 32px fast flick; vertical deviation fails before activation. Canceled gestures do not navigate. Rightward message swipes retain reply and the left-edge drawer opening gesture remains available. The composer is outside the gesture surface so editing/selecting text cannot trigger navigation. Search, message action menus and tools disable the new gesture.

Validation: native typecheck and gesture-policy test pass. Physical iPhone arbitration between scrolling, reply, hold and navigation needs device verification; bundle publication alone does not verify it.
