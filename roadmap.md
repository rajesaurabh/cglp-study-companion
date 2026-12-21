# Connect existing CGLP agents
- [x] Connect Lyzr chat with anonymous sessions, retries, copy, and server-only credentials.
- [x] Connect Smallest AI voice with fresh single-use tokens, captions, cleanup, and the 600-second daily allowance.
- [x] Remove demo wording and update help.
- [x] Fix typecheck errors and test server adapters, chat behaviour, and voice lifecycle.
- [x] Live Lyzr test: “Explain LTV in simple terms” returned a real Markdown explanation and practice question.
- [x] Live Smallest AI test: token registration succeeded; SDK session started and ended; finished usage was stored.
- [x] Enable the confirmed table-based throttle: 30 messages per anonymous student per 10-minute window.
- [x] Check desktop and 360px mobile interactions, persistence, New chat, and page overflow.

# Final polish
- [ ] Add calm chat validation, offline state, and preserved-message retries.
- [ ] Add voice recovery actions, one automatic token retry, and reconnect with a fresh token.
- [ ] Add dynamic-viewport chat, smart scrolling, safe areas, 16px inputs, scrollable tables, and press feedback.
- [ ] Add home-screen manifest/icons and WhatsApp share metadata/image.
- [ ] Verify credential boundaries, six starter prompts, persistence, voice recovery, 360px/390px/desktop layouts, slow 3G, and Lighthouse scores.

Live voice was checked with a simulated browser microphone, not human speech or audible playback. Abrupt browser termination may prevent the final usage report; the existing server reservation conservatively preserves the daily cap.
