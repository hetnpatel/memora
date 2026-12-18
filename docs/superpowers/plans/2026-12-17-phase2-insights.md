# Phase 2: Planning and insight

**Spec:** `docs/superpowers/specs/2026-12-16-study-app-design.md` (Phases → 2)

**Goal:** Show what to study and where you're weak: daily plan, exam pace and cram mode, a mastery map, review forecast, heatmap, retention trend, leech and time-sink rescue, and UWorld question unlocks.

**Architecture:** One pure-ish module `src/core/insights.ts` (unit-tested against fake-indexeddb) feeds an Insights screen and the Today screen. Drill sessions reuse Review with an explicit card list (`#/review?drill=<id>`, keys kept in sessionStorage).

## Decisions
- Topic of a card: AnKing `^Systems::<X>` tag if present, else the first plain tag, else its second `::` segment; `#`, `^`, numbering (`01_`) and underscores cleaned.
- Mastery = share of reviews in the last 60 days rated above Again, per topic; at least 5 reviews to show a percentage.
- Leech = FSRS lapses ≥ 4. Time sink = average answer time over 30 s (at least 2 reviews in the last 90 days).
- Plan time = due × average review seconds + new × average new-card seconds (last 7 days; defaults 8 s and 20 s); blocks = ceil(minutes / focus minutes).
- Pace: remaining new cards ÷ new per day → finish date; behind if it lands after the exam.
- Cram (exam ≤ 14 days away): the 200 reviewed cards with the lowest current recall probability.
- UWorld: AnKing tags ending `::#UWorld::…::<qid>`; pasted QIDs unsuspend matching cards (as new if never reviewed) and start a drill.

## Tasks
1. `insights.ts` + tests: topicOf, forecast, heatmap, mastery, weeklyTrend, leeches, timeSinks, plan, pace, cramKeys, unlockUWorld.
2. Review supports drill sessions (card list).
3. Insights screen (mastery tiles → topic drill, forecast, heatmap, trend, leeches, time sinks, UWorld box).
4. Today: plan line, pace line, Insights button, cram button near the exam.
5. Verify: tests, build, browser run.
