# Study app design (Anki-style, for MCAT / USMLE / boards)

## Intent
A personal exam-prep flashcard app that imports Anki decks, schedules with FSRS, wraps review in Pomodoro focus blocks, and is easy to use on the go. Built well enough that others could use it later.

## Goals
- Import `.apkg` / `.colpkg` (cards, clozes, images, tags, review history when present).
- FSRS scheduling; history converted into FSRS memory state.
- Review modes: **Glance** (default; tap to flip, swipe to grade), **Classic** (4 buttons + type-in), **Hands-free audio** (TTS reads, voice grades).
- Pomodoro focus blocks (25/5 default, adjustable) wrapping review; break recap.
- Installable, offline-first web app; phone, iPad, laptop layouts.
- Cloud sync of progress only (review log, settings) at $0.
- Light theme by default, dark-mode toggle.

## Non-goals (Phase 1)
Card authoring beyond quick-edit, AI generation, native apps, syncing media/decks.

## Anti-goals
Any running cost; a cluttered review screen; losing review history.

## Constraints
- $0: static hosting (Netlify free) + Supabase free tier (pauses after ~1 week idle).
- Media can be several GB: stays on device (IndexedDB), never synced.
- Cards matched across devices by Anki note id + card ordinal.

## Approaches (picked: A)
- **A. React + TypeScript + Vite PWA** — ts-fsrs, sql.js (read Anki SQLite), JSZip, Dexie (IndexedDB), Supabase. Biggest ecosystem. **Chosen.**
- B. Svelte — smaller/snappier, fewer ready parts.
- Rejected: AnkiWeb sync (undocumented, not sanctioned).

## Visual design (decided)
Reference: user's dashboard + smart-home shots; canvas "Study app mockups" (row "New look").
- Base `#E9EAEC`, cards white, radius 24–36px, pill buttons.
- Accent orange `#FF9F1C`, black `#111` for primary actions, hatched orange/gray fills for "current/best" and "missed".
- Large light-weight numerals (Inter 300), body Inter.
- Text on orange is black (contrast).
- Dark mode: same layout, `#0E1116` base, `#171B22` cards, same orange.

## Phases
1. **Core** (this build): import with history, FSRS, Glance + Classic + Audio review, Pomodoro + break recap, Today screen, settings (theme, block lengths, daily new limit), PWA offline, Supabase email sign-in + review-log sync.
2. Planning/insight: daily plan, load forecast, exam countdown + cram, mastery map, heatmap/streaks, trends, time sinks, leech rescue, UWorld tags.
3. Extras: Lock Screen/widgets, adaptive blocks, ambient sound, haptics, study buddies, image occlusion polish, iPad Pencil.

## Data model (builder's call, recorded)
- `notes` (id, fields, tags, model), `cards` (id, noteId, ord, deckId, fsrs state), `revlog` (id, cardId, rating, time, elapsed), `media` (name → Blob), `settings`.
- Sync: append-only `revlog` + last-write-wins `settings` in Supabase; card state is recomputed by replaying revlog, so merges never conflict.

## Left to the builder
Folder layout, component split, test framework (Vitest), exact animations.
