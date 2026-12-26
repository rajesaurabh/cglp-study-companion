# Cglp Study Companion

Build a mobile-first web app called "CGLP Assistant" — a friendly AI tutor for students of the Certified Gold Loan Professional (CGLP) programme in India. This stage is UI only: no real AI connections yet. Use placeholder replies.

DESIGN SYSTEM ("Softly" — calm, tactile, slow, like a quiet study room)
- Colours: background #FDFCF8; Sage #E8EFE8; Lavender #EFEDF4; Coral #FFB7B2 (primary accent / main buttons); soft gold #E9D8A6 (only for the small "CGLP" badge); text #292524; muted text #78716C. Define these as Tailwind theme tokens.
- Fonts (Google Fonts): "Outfit" for all text; "Reenie Beanie" for occasional handwritten accent words only. Headings use tracking-tight (-0.025em) and sentence case only.
- Shapes: large radius on all containers (2rem–4rem; cards 24px). Soft shadow: 0 4px 20px -2px rgba(0,0,0,0.05).
- Grain overlay: a fixed full-screen div, z-index 50, pointer-events none, mix-blend-mode overlay, opacity 0.35, background = inline SVG with feTurbulence fractalNoise (baseFrequency 0.65).
- Background: two large blurred blobs (#FFE4E1 and #E6E6FA, 60% opacity, heavy blur) that float slowly (6s loop, translateY ±10px).
- Animations: slow and gentle only. Reveal-on-scroll (translateY 30px→0, opacity 0→1, 0.8s ease-out). Respect prefers-reduced-motion.

LAYOUT
1. Floating pill nav bar at top (sticky): 70% white, 20px backdrop blur, width = 100% minus 32px on mobile, max ~720px on desktop, centred. Left: circular coral logo with a small white dot in the centre + "CGLP Assistant" text (14px Outfit Medium) + tiny soft-gold "CGLP" badge. Right: a dark stone (#292524) pill button "Help" that scrolls to the FAQ.
2. Hero (short, centred): headline ~40px mobile / 64px desktop: "Learn gold loans," followed by the word "gently" in Reenie Beanie, coral, slightly larger. Sub-line (max-width 500px, muted): "Your friendly CGLP tutor. Ask questions, get Indian examples, revise fast, and practise MCQs — by chat or by voice." Two pill buttons: primary coral "Start chatting" (soft shadow) and secondary white "Talk to me" (1px stone-200 border). Each switches to the matching mode and scrolls to it.
3. Mode switcher: large segmented pill toggle "💬 Chat" / "🎙️ Voice" with an animated sliding white background. Remember last-used mode in localStorage.
4. CHAT MODE panel (white rounded card, most of screen height on mobile):
   - Empty state: short friendly greeting, then a horizontally scrollable row of starter prompt cards (260px × 140px, white, rounded 24px, soft shadow, scroll-snap). Top-left label 14px stone-400; bottom text 18–20px stone-800 that turns coral on hover/tap. Prompts:
     • Concept — "Explain LTV in simple terms"
     • Example — "Give me a 22K gold loan example"
     • Practice — "Quiz me with 3 MCQs"
     • Revision — "Summarise gold purity and karat for revision"
     • Concept — "What does a gold loan officer check during appraisal?"
     • Example — "How is interest calculated on a gold loan?"
     Tapping a card sends it as a message.
   - Messages: student right-aligned in Sage bubbles; assistant left-aligned in white bubbles with thin stone-100 border and tiny coral dot avatar. Render assistant replies as Markdown (headings, bold, lists, tables). Gentle 3-dot "thinking…" animation while waiting.
   - Input bar pinned to bottom of panel: rounded-full input (bg stone-50), placeholder "Ask anything about gold loans…", round dark (#292524) send button that scales up slightly on hover. Enter sends; Shift+Enter new line. Disable send while loading.
   - Small "New chat" button at top of panel that clears the conversation.
   - Save the conversation in localStorage.
   - For now, reply with placeholder "(Demo reply) I'll be connected to the CGLP tutor soon!" after 1 second.
5. VOICE MODE panel (same card style, Lavender background):
   - Big circular coral "Tap to talk" button (~160px) centred with a slow soft pulsing ring.
   - Status line: "Ready", "Connecting…", "Listening…", "Speaking…", "Call ended".
   - When active, button becomes "End call" (dark stone) and ring pulses faster.
   - Live transcript area styled like a paper note card rotated -1deg.
   - Tip: "Use headphones in a noisy room. Speak naturally — English or Hinglish is fine."
   - For now, button only toggles demo states.
6. Help / FAQ accordion (white cards, 16px radius, 1px stone-100 border; header padding 24px, weight 500; "+" icon rotating 45° when open; smooth 500ms ease-in-out height). Questions:
   • "What can the CGLP Assistant help me with?"
   • "How do I use Voice Mode?"
   • "The mic isn't working — what do I do?" (allow microphone permission in the browser, use Chrome, check no other app is using the mic)
   • "Are the answers always correct?" (based on CGLP course material; confirm with your trainer for exams)
   • "Is my chat saved?" (only on this device; tap New chat to clear)
7. Footer: muted "CGLP Assistant · Certified Gold Loan Professional programme" and a signature line: 32px horizontal line followed by "study gently" in Reenie Beanie 24px stone-500.

QUALITY
- Mobile first (test at 360px). Tap targets ≥44px. No horizontal page scroll except the starter-prompt row.
- Light and fast for budget Android phones.
- Accessible labels, visible focus rings, good contrast.
- Components: Nav, Hero, ModeSwitcher, ChatPanel, StarterPrompts, VoicePanel, FAQ, GrainOverlay, BackgroundBlobs.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://cglp-study-companion.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/02cfe9e5-67ba-48b2-a85a-df84dd2b4df9).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
