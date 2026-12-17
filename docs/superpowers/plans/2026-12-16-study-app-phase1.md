# Study App Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offline-first PWA that imports Anki decks with history, schedules with FSRS, and runs Glance/Classic/Audio review inside Pomodoro blocks, with optional Supabase sync.

**Architecture:** Pure-logic modules (`src/core/*`) are unit-tested with Vitest; React screens consume them. IndexedDB (Dexie) is the source of truth on device; card scheduling state is derived by replaying the review log, so sync only moves revlog rows.

**Tech Stack:** Vite + React 18 + TypeScript, ts-fsrs, sql.js, jszip, fzstd, Dexie, @supabase/supabase-js, vite-plugin-pwa, Vitest + fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-16-study-app-design.md`

## Global Constraints
- $0 running cost; no paid services.
- Light theme default, dark toggle; base `#E9EAEC`, cards `#FFFFFF`, accent `#FF9F1C`, primary `#111`; dark base `#0E1116`, cards `#171B22`. Text on orange is `#111`.
- Pomodoro defaults: focus 25 min, break 5 min; adjustable.
- Card identity across devices: `${noteId}:${ord}`.
- Media never synced.

## Review Focus
1. Modern exports use `collection.anki21b` (zstd) + protobuf `media` map with zstd-compressed files → importer must detect and decode both legacy and new formats.
2. A 35k-card deck must import without freezing the tab → batch writes (1000/tx), progress callback.
3. Cloze notes with c1..cN produce N cards, each hiding only its own cloze.
4. Missing media file → card renders with a placeholder, no crash.
5. Browser without SpeechRecognition (Firefox, some iOS) → Audio mode falls back to TTS + tap grading.

---

### Task 1: Scaffold, theme, shell
**Files:** `package.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/theme.css`, `src/ui/*`
- [ ] Vite React TS; add deps above; `npm run build` and `npx vitest run` pass.
- [ ] `theme.css` with CSS vars for light/`[data-theme=dark]`; `.hatch`/`.hatchg` utilities.
- [ ] `App` with hash routes: `#/` Today, `#/review/:mode`, `#/import`, `#/settings`. Theme persisted in localStorage `theme`.
- [ ] Commit.

### Task 2: Anki package reader
**Files:** `src/core/anki.ts`, test `src/core/anki.test.ts` (builds a fixture .apkg in-test with sql.js + jszip)
**Produces:** `readAnkiPackage(file: Blob, onProgress?: (p:number)=>void): Promise<AnkiPackage>` where
`AnkiPackage = { notes: Note[]; cards: Card[]; revlog: Rev[]; models: Record<string, Model>; decks: Record<string,string>; media: Map<string, Blob> }`,
`Note = {id:number; mid:string; fields:string[]; tags:string[]}`, `Card={id:number; nid:number; ord:number; did:string}`, `Rev={id:number; cid:number; ease:1|2|3|4; ivl:number; time:number; type:number}`, `Model={name:string; type:0|1; flds:string[]; tmpls:{name:string;qfmt:string;afmt:string}[]; css:string}`.
- [ ] Test `reads legacy apkg`: fixture with 1 basic note, 1 cloze note (c1,c2), 2 revlog rows, media map `{"0":"a.png"}` → 3 cards, revlog length 2, media has `a.png`.
- [ ] Test `reads anki21b`: same fixture with collection zstd-compressed (use `fzstd` only for decode; build fixture by storing uncompressed and flagging — skip if no encoder; assert detection picks `collection.anki21b` first).
- [ ] Implement: prefer `collection.anki21b` (fzstd decompress) > `collection.anki21` > `collection.anki2`; models/decks from `col` JSON columns, else from `notetypes`/`fields`/`templates`/`decks` tables (new schema). Media: JSON map, else protobuf (minimal varint reader for `MediaEntries{entries{name=1}}`), files zstd if magic `28 B5 2F FD`.
- [ ] Commit.

### Task 3: Template rendering
**Files:** `src/core/render.ts`, test `render.test.ts`
**Produces:** `renderCard(model: Model, note: Note, ord: number, side: 'q'|'a', mediaUrl: (n:string)=>string|undefined): string`
- [ ] Tests: `{{Front}}` substitution; `{{#Extra}}..{{/Extra}}` and `{{^X}}`; `{{cloze:Text}}` q-side shows `[...]` (or hint) only for `ord+1`, other clozes plain; a-side highlights answer in `<span class="cloze">`; `{{FrontSide}}` on a-side; `<img src="a.png">` → mediaUrl; missing media → `<span class="missing-media">a.png</span>`; `{{type:Field}}` → removed (type-in handled by UI).
- [ ] Commit.

### Task 4: Storage
**Files:** `src/core/db.ts`, test `db.test.ts` (fake-indexeddb)
**Produces:** Dexie `db` with tables `notes(id)`, `cards(key, nid, did)` (key=`${nid}:${ord}`), `models(id)`, `decks(id)`, `media(name)`, `revlog(id, cardKey, synced)`, `kv(k)`; `importPackage(pkg: AnkiPackage, onProgress?): Promise<{cards:number; revs:number}>`.
- [ ] Test: import fixture twice → no duplicates; revlog cardKey mapped from cid via cards.
- [ ] Batch writes 1000 rows per transaction.
- [ ] Commit.

### Task 5: Scheduler
**Files:** `src/core/scheduler.ts`, test `scheduler.test.ts`
**Produces:** `stateFromLog(revs: RevRow[], now: Date): FsrsCard`; `buildQueue(now: Date, opts:{newLimit:number; deckId?:string; tag?:string}): Promise<QueueItem[]>` (due reviews oldest first, then up to `newLimit` new); `grade(key: string, rating: 1|2|3|4, elapsedMs:number): Promise<{next: Record<1|2|3|4,string>}>` (appends revlog, returns interval labels like `1m`,`3d`); `previewIntervals(key): Promise<Record<1|2|3|4,string>>`.
`RevRow = {id:number; cardKey:string; rating:1|2|3|4; ts:number; ms:number; source:'anki'|'app'}`.
- [ ] Tests: new card + Good → due > now; replay of imported Anki revs equals stepwise grading; queue order and new limit respected.
- [ ] Use ts-fsrs `fsrs().repeat`/`next` replaying revs (Anki ease 1–4 map 1:1).
- [ ] Commit.

### Task 6: Pomodoro
**Files:** `src/core/pomodoro.ts`, test; `src/ui/Ring.tsx`
**Produces:** `usePomodoro(cfg:{focusMin:number; breakMin:number})` → `{phase:'focus'|'break'|'idle'; remainingMs; block:number; start(); skip(); stats}`; pure reducer `pomodoroReducer(state, action)` tested with fake timers; block stats (cards, correct %, avg ms, weakest tag).
- [ ] Commit.

### Task 7: Review screens
**Files:** `src/screens/Review.tsx`, `src/screens/modes/Glance.tsx`, `Classic.tsx`, `Audio.tsx`, `src/screens/BreakRecap.tsx`, `src/core/speech.ts`
- [ ] Glance: card in orange card, tap flips, swipe left=1 right=3 (pointer events, 80px threshold), long-press Got it=4; keys Space/1–4.
- [ ] Classic: 4 buttons with `previewIntervals`; type-in box when template had `{{type:}}`; undo last grade.
- [ ] Audio: `speech.ts` exports `speak(text)`, `listen(words:string[]): Promise<string|null>`, `canListen(): boolean`; strip HTML before TTS; commands again/good/repeat/skip; fallback buttons when `!canListen()`.
- [ ] Pomodoro ring in header; on focus end → BreakRecap with stats, breathing orb, next-block button.
- [ ] Manual check in browser; commit.

### Task 8: Today, Import, Settings screens
**Files:** `src/screens/Today.tsx`, `Import.tsx`, `Settings.tsx`
- [ ] Today: due/new counts, start buttons (2 min, 5 min, focus block), streak from revlog days, mode picker.
- [ ] Import: file input `.apkg,.colpkg`, progress bar, result counts.
- [ ] Settings: theme, focus/break minutes, new/day, default mode, sign-in.
- [ ] Commit.

### Task 9: PWA + sync
**Files:** `vite.config.ts`, `src/core/sync.ts`, `supabase/schema.sql`
- [ ] vite-plugin-pwa autoUpdate, manifest (name "Recall", theme `#FF9F1C`).
- [ ] `schema.sql`: table `revlog(user_id uuid, id bigint, card_key text, rating int, ts bigint, ms int, source text, primary key(user_id,id))` + RLS `user_id = auth.uid()`; `settings(user_id pk, data jsonb, updated_at)`.
- [ ] `sync()`: push unsynced revlog, pull rows newer than `kv.lastPull`; no-op when env `VITE_SUPABASE_URL` unset. Email magic-link sign-in.
- [ ] `npm run build` passes; commit.

### Task 10: Verify
- [ ] `npx vitest run` all green; build; load in headless browser, import fixture, review 3 cards, see break recap with shortened timer.
