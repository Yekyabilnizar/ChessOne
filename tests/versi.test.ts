import { expect, it } from 'vitest'
import { offer, unreadUpdate } from '../src/client/versi'

const now = Date.UTC(2027, 0, 2), hour = 36e5
const found = { installed: 60, latest: 61, size: 22e6, allowed: true }
it('versi baru ditawarkan, versi yang sama atau lebih lama tidak', () => {
  expect(offer({ found, later: null }, now)).toBe(true)
  expect(offer({ found: { ...found, latest: 60 }, later: null }, now)).toBe(false)
  expect(offer({ found: { ...found, latest: 59 }, later: null }, now)).toBe(false)
  expect(offer({ found: null, later: null }, now)).toBe(false)
})
it('setelah "Nanti", tawaran muncul lagi besoknya', () => {
  expect(offer({ found, later: { build: 61, at: now - hour } }, now)).toBe(false)
  expect(offer({ found: { ...found, latest: 62 }, later: { build: 61, at: now - hour } }, now)).toBe(false)
  expect(offer({ found, later: { build: 61, at: now - 25 * hour } }, now)).toBe(true)
  // Jam HP yang pernah salah tidak menyembunyikan pembaruan selamanya.
  expect(offer({ found, later: { build: 61, at: now + 99 * hour } }, now)).toBe(true)
})
it('kabar di Pesan dihitung belum dibaca sampai versinya dibuka', () => {
  expect(unreadUpdate({ found, read: 0 })).toBe(1)
  expect(unreadUpdate({ found, read: 61 })).toBe(0)
  expect(unreadUpdate({ found: { ...found, latest: 62 }, read: 61 })).toBe(1)
  expect(unreadUpdate({ found: { ...found, latest: 60 }, read: 0 })).toBe(0)
})
