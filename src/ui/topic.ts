/** A stable, soft color per topic (Renal, Cardio…), used as a small dot. */
export function topicColor(topic: string): string {
  let h = 0
  for (const ch of topic) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h} 62% 52%)`
}

/** One color per mastery level: red under 50%, amber 50–74%, green 75% and up. */
export const masteryColor = (pct?: number) => (pct === undefined ? 'var(--soft)' : pct < 50 ? '#E5484D' : pct < 75 ? '#F5A524' : '#30A46C')
