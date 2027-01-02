import { expect, it } from 'vitest'
import { SHOWS } from '../src/client/naik'
import { TIERS } from '../src/shared/progress'

it('setiap tingkat punya transisi, makin tinggi makin panjang, dan urutannya masuk akal', () => {
  expect(SHOWS).toHaveLength(TIERS.length)
  SHOWS.forEach((s, i) => {
    expect(s.gone).toBeLessThan(s.land)
    expect(s.land).toBeLessThan(s.end)
    expect(s.beats.every((b, k) => b < s.land && (!k || b > s.beats[k - 1]))).toBe(true)
    if (i) expect(s.end).toBeGreaterThan(SHOWS[i - 1].end)
  })
})
