# PRODUCT SPEC — LOOP



*A context-aware capture inbox for unfinished thoughts*







---







## 0. CORE IDEA (NON-NEGOTIABLE)







Loop is **not**:



- a notes app



- a task manager



- a second brain



- a bookmarking tool







Loop **is**:



> A background system that captures thoughts instantly and resurfaces them **only when context makes them relevant**, so mental loops get closed instead of silently dying.







The product optimizes for:



- zero friction at capture



- zero guilt afterward



- zero manual organization



- minimal, high-signal re-engagement







If a feature adds “management”, it does not ship.







---







## 1. CORE USER PROBLEMS (FIRST PRINCIPLES)







### Problem 1: Capture is easy, retrieval never happens



Humans save things to offload memory. The act of saving already gives psychological closure. Retrieval requires effort and context, so it rarely happens.







### Problem 2: Saved information is passive



Notes, bookmarks, saved posts wait for the user to remember them. Humans do not proactively retrieve information unless urgency or relevance is obvious.







### Problem 3: Context decays



When you return to a saved item later, you’ve lost the mental state that made it valuable.







### Loop’s thesis:



> Thoughts should come back **when the situation that made them useful reappears**, not when a timer fires or a user feels guilty.







---







## 2. PLATFORM & SCOPE (V1)







- Desktop app only (macOS / Windows)



- Runs continuously in the system tray



- No mobile app in v1 (by design)



- No web dashboard in v1 (by design)







Desktop is chosen because:



- context is strongest at OS/app level



- keyboard shortcuts are essential



- ambient presence is required







---







## 3. INSTALLATION & FIRST RUN EXPERIENCE







### On install:



The app launches once.







Permissions requested (with plain-language explanations):



- Microphone access



“Used only when you press the capture shortcut.”



- Screen capture access



“Used only to capture context when you record a thought.”



- Global shortcut access



“So you can capture from anywhere.”







No account creation required initially.







### First screen (single screen, no tour):



- Title: “Loop runs quietly in the background.”



- Subtitle: “Press Ctrl + Space to capture a thought. That’s it.”



- Button: “Got it”







After clicking, the app disappears into the system tray.







---







## 4. IDLE STATE (DEFAULT)







- No window



- No notifications



- No badge counts



- No reminders







Loop is invisible unless:



- the user invokes it



- or a context-based indicator activates







---







## 5. CAPTURE FLOW (THE HEART OF THE PRODUCT)







### Trigger



User presses **Ctrl + Space** anywhere in the OS.







### Immediate feedback (within ~50ms)



A small, non-blocking overlay appears:



- Location: near bottom center or bottom-right



- Shape: minimal pill or dot



- Text: “Listening…”



- Subtext: “Speak freely. Release to save.”







No buttons. No controls.







### While the user speaks



Loop records audio and **passively captures context**.







Context captured automatically:



- Active application (bundle ID + name)



- Window title



- If browser:



- domain



- URL



- Screenshot of the active window



- Selected text or highlighted link (if any)







User does **not** need to do anything special.







### Ending capture



User releases **Ctrl + Space**.







Overlay updates briefly:



- Text: “Saved”



- Small checkmark



- Fades out within ~400ms







No confirmation dialog. No prompt to edit.







---







## 6. WHAT A “LOOP ITEM” CONTAINS (INTERNAL MODEL)







Each capture creates one Loop Item with:



- Voice transcript



- Timestamp



- App + window metadata



- Screenshot (lightweight, compressed)



- Optional selected text or URL



- Inferred “intent hint” (optional, system-generated)







User does not manage or see this directly.







---







## 7. POST-CAPTURE BEHAVIOR (IMPORTANT)







After capture:



- Nothing happens



- No immediate resurfacing



- No notifications



- No inbox view







This preserves the feeling of relief and avoids noise.







---







## 8. CONTEXT-AWARE RESURFACING (KILLER FEATURE)







### Core principle



> Loop resurfaces thoughts **only when the user re-enters a similar context**.







Context examples:



- Same application (VS Code, Discord, Figma)



- Same website/domain (Twitter, GitHub)



- Same general work mode (browser vs IDE)







### Resurfacing indicator (ambient UI)







A small, subtle indicator:



- Shape: dot or thin pill



- Location: fixed screen corner



- Default: invisible or neutral gray







When active:



- Color shifts slightly (e.g. soft blue)



- No text



- No animation beyond a gentle pulse







### Activation rules (strict)



The indicator activates only if:



1. User opens the same app or domain as capture



2. There exists at least one unresolved Loop Item from that context



3. That item has not been shown recently



4. Cooldown has passed (e.g. 24 hours)







Never more than one active indicator at a time.







---







## 9. USER INTERACTION WITH THE INDICATOR







### If the user ignores it



- Nothing happens



- No escalation



- No reminders







### If the user clicks the indicator



A small anchored card appears near the indicator.







Card content:



- Shortened version of the original thought



- One visual anchor (icon or screenshot)



- Context line:



“You saved this while working here.”







Prompt:



> “Does this matter right now?”







---







## 10. LOOP RESOLUTION ACTIONS (ONLY FOUR)







User can choose exactly one:







1. **Use**



- Meaning: “I acted on this.”



- Result: item is closed permanently







2. **Later**



- Meaning: “Not now.”



- Result: item goes back into dormancy







3. **Not relevant**



- Meaning: “This no longer matters.”



- Result: item is archived/deleted







4. **Add one line**



- Meaning: clarify intent



- Limit: one sentence only



- No editing beyond that







All actions take <1 second.







No tagging. No moving. No folders.







---







## 11. MANUAL ACCESS (INTENTIONALLY DE-EMPHASIZED)







Clicking the system tray icon shows:



- “Review 1 item” (if something is pending)



- Or: “Nothing urgent right now”







No full list by default.







An archive exists but is hidden behind an explicit “View archive” action.







---







## 12. WHAT LOOP NEVER DOES







Loop never:



- shows item counts



- shows scrolling lists



- shows streaks or productivity metrics



- nags or sends guilt-based reminders



- asks users to “clean up”



- auto-opens content



- tries to be a second brain







---







## 13. WHY THIS WORKS PSYCHOLOGICALLY







- Capture gives immediate relief



- Context-based resurfacing restores relevance



- Scarcity (one item at a time) lowers activation energy



- Forced resolution closes mental loops



- User always feels in control







Loop manages **unfinished intentions**, not information.







---







## 14. PRICING PSYCHOLOGY







### Target audience



- Knowledge workers



- Founders



- Developers



- Students



- Creators



People who think a lot and context-switch frequently.







### Key insight



This is not a utility.



This is a **cognitive safety net**.







Users pay not for features, but for:



- mental relief



- fewer dropped ideas



- less cognitive clutter







### Pricing model







**Free tier**



- Limited number of active Loop Items (e.g. 30)



- Full capture + resurfacing experience



- Enough to feel value, not enough to hoard







**Paid tier**



- Unlimited Loop Items



- Advanced context matching



- Longer history



- Priority context resurfacing



- Price: **$8–$12 per month**







This pricing:



- is low enough to be an impulse buy



- is high enough to signal seriousness



- aligns with “mental infrastructure” tools







No annual discounts initially.



No enterprise plans initially.







---







## 15. PRODUCT NORTH STAR (DO NOT VIOLATE)







> “Loop quietly catches your thoughts and brings back only the ones that still matter.”







If a feature does not support this sentence, it does not ship.

## 16. TECHNOLOGY STACK

We will prioritize **Semantic Intelligence, Privacy, and Low Latency**. The app runs locally using embedded AI models to ensure user data remains private and context matching is fast.

### Core Framework
* **Runtime:** **Electron** (using TypeScript).
    * *Rationale:* Mature API for global shortcuts, screen capture, and transparency.
* **Frontend:** **React** + **Tailwind CSS**.
    * *Rationale:* Fast UI component development; minimal overhead.
* **State Management:** **Zustand**.

### AI & Vector Engine (Local-First)
* **Embedding Model:** **`Xenova/transformers.js`**
    * *Model:* `all-MiniLM-L6-v2` (Quantized).
    * *Rationale:* Runs entirely in-app (Node.js). Creates vector embeddings of user context without sending data to OpenAI. Zero cost per embedding.
* **Vector Database:** **`LanceDB`** (Node.js).
    * *Rationale:* Embedded vector DB (like SQLite but for AI). Allows querying "nearest neighbor" contexts.
* **Voice-to-Text:** **Deepgram API** (Nova-2 Model).
    * *Rationale:* Best-in-class speed/accuracy. Critical for "utterance end" detection.

### Storage & OS Integration
* **Metadata Storage:** **SQLite** (via `better-sqlite3`) for relational data (timestamps, status).
* **Context Capture:** `active-win` to retrieve active window title, app name, and URL.
* **Screenshots:** `screenshot-desktop`.

---

## 17. TECHNICAL ARCHITECTURE & DATA FLOW

### A. Data Schema (Hybrid Relational + Vector)

**1. SQLite Table (`loops`)**
```sql
CREATE TABLE loops (
    id TEXT PRIMARY KEY,
    created_at DATETIME,
    status TEXT,                     -- 'active', 'archived', 'deleted'
    transcript TEXT,                 -- Deepgram output
    app_name TEXT,                   -- "VS Code"
    window_title TEXT,               -- "Loop PRD.md"
    screenshot_path TEXT,            -- Local path
    last_shown_at DATETIME
);
2. LanceDB Table (context_vectors)

Fields: id (FK), vector (384-dimension array), metadata (JSON).

Usage: Used strictly for similarity search.

B. The Semantic Capture Pipeline (Ingestion)
Trigger: User holds Ctrl + Space.

Record: Audio recorded via microphone.

Release:

Audio sent to Deepgram -> Returns Text.

Context Construction: Combine App Name + Window Title + Transcript.

Embedding: transformers.js converts text -> Vector.

Storage: Save metadata to SQLite; Save Vector to LanceDB.

C. The Context Heartbeat (Retrieval)
The system does not poll every millisecond. It uses intelligent event listeners.

Event: OS Window Change (detected via active-win listener).

Debounce: Wait 3 seconds (ensure user has settled).

Embed Current State:

Grab current Window Title + App Name.

Generate Vector via transformers.js.

Vector Search (RAG):

Query LanceDB: Find vectors with similarity > 0.75 (adjustable threshold).

Filter: status == 'active' AND cooldown > 24h.

Action: If match found -> Fade in Ambient Indicator.

18. PHASE-WISE BUILD PLAN
Phase 1: The "Silent" Skeleton (Weeks 1-2)
Goal: A tray app that listens for keys and handles permissions.

Deliverables:

Electron boilerplate (TypeScript).

Global Shortcut (Ctrl+Space) listener.

"Listening" Overlay (React) visuals.

Microphone & Screen Capture permission handling.

Phase 2: Capture & Vector Storage (Weeks 3-4)
Goal: Speaking creates a memory and an embedding.

Deliverables:

Deepgram Integration: Audio -> Text pipeline.

Local AI Setup: Integrate transformers.js (download model on first run).

Ingestion Logic: Create vectors from dummy text and store in LanceDB.

Debug View: Verify vectors are being stored.

Phase 3: The Semantic Engine (Weeks 5-6)
Goal: The app "thinks" and resurfaces relevant content.

Deliverables:

Heartbeat Logic: Listener for window changes.

Retrieval Logic: Query LanceDB with current context.

Tuning: Adjust similarity thresholds (start at 0.75) to balance noise vs. silence.

UI: Implement the Ambient Dot and the Recall Card.

Phase 4: Polish & Optimization (Week 7)
Goal: Production readiness.

Deliverables:

Optimistic UI: "Saved" checkmark appears instantly (processing happens in background).

Performance: CPU profiling (ensure embedding doesn't spike CPU > 10%).

Memory: Ensure app idles <150MB RAM.

Risk,Impact,Mitigation
False Positives,App nags user with irrelevant notes.,"Implement a ""Not Relevant"" button that auto-tunes the threshold higher for that specific context."
Model CPU Usage,Laptop fan spins when switching windows.,Use quantized models (q4). Only run embedding on significant window changes (debounce 3s).
Deepgram Costs,High usage spikes API bill.,Cache short audio locally; only transcribe if audio > 1s. strict API limits per user in beta.
Privacy Concerns,User fears screen recording.,"Store all screenshots/vectors locally. Explicit ""Offline Mode"" guarantee."