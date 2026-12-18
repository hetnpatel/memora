/** Suggest an early break when accuracy dips late in a block: fatigue shows up as misses. */
export function shouldSuggestBreak(ratings: number[], elapsedMs: number): boolean {
  if (elapsedMs < 10 * 60_000) return false
  const last = ratings.slice(-12)
  if (last.length < 12) return false
  return last.filter((r) => r > 1).length / last.length < 0.65
}

export const PROMPTS = [
  'Look at something 20 feet away for 20 seconds.',
  'Stand up and stretch your neck and shoulders.',
  'Drink a glass of water.',
  'Roll your shoulders back ten times.',
  'Take a short walk around the room.',
  'Breathe in for 4, hold for 4, out for 6.',
]
export const breakPrompt = (block: number) => PROMPTS[(Math.max(1, block) - 1) % PROMPTS.length]
