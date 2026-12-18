# Phase 3: Extras

**Spec:** `docs/superpowers/specs/2026-12-16-study-app-design.md` (Phases → 3). Already shipped: icon shortcuts and badge (widget substitute), haptics, image occlusion.

## Decisions
- Adaptive blocks: after 10+ minutes of a focus block, if fewer than 65% of the last 12 answers were correct, suggest an early break (one tap). Pure `shouldSuggestBreak(ratings, elapsedMs)`.
- Ambient sound: generated in the browser with Web Audio (brown noise, rain, off), so no audio files. Plays during focus blocks; choice saved in settings.
- Break prompts: a rotating list (20-20-20 eye rule, stretch, water, shoulder rolls, short walk, breathing), picked by block number.
- iPad Pencil: a scribble pad in Classic mode for writing an answer before revealing it (pen, touch or mouse; pressure-sensitive line width). Cleared per card.
- Study buddies: share streaks with friends by a short friend code. Needs cloud sync; Supabase tables `profiles` and `buddies` with row-level security so you only see friends who added you back. Shows each friend's streak and whether they studied today.

## Tasks
1. `adaptive.ts` + tests (`shouldSuggestBreak`, `breakPrompt`).
2. `ambient.ts` (Web Audio) + sound picker on Review and the break screen.
3. Break prompts on the break screen; adaptive suggestion banner in Review.
4. Scribble pad in Classic.
5. Buddies: schema SQL, `buddies.ts`, panel in Settings (only when sync is set up).
6. Verify: tests, build, browser run.
