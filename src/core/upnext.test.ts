import { expect, test } from 'vitest'
import { previewText } from '../screens/UpNext'

test('up-next previews never show cloze answers', () => {
  expect(previewText('ACE inhibitor cough is caused by increased {{c1::bradykinin}}.')).toBe('ACE inhibitor cough is caused by increased […].')
  expect(previewText('{{c2::Furosemide::drug}} blocks NKCC2')).toBe('[drug] blocks NKCC2')
  expect(previewText('Where is <b>Na</b> reabsorbed? [sound:a.mp3]')).toBe('Where is Na reabsorbed?')
  expect(previewText('x'.repeat(200)).length).toBeLessThanOrEqual(110)
})
