/** A stable, soft color per topic (Renal, Cardio…), used as a small dot. */
export function topicColor(topic: string): string {
  let h = 0
  for (const ch of topic) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h} 62% 52%)`
}
