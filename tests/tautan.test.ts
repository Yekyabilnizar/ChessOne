import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { openStore, type Store } from '../src/server/db'
import { INVITE } from '../src/shared/economy'
import type { GameRecord } from '../src/shared/progress'
import { hashOf, linkTo } from '../src/shared/tautan'
import type { CupState } from '../src/shared/tourney'

let store: Store, app: ReturnType<typeof createApp>, base = '', dir = ''
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'tautan-'))
  writeFileSync(join(dir, 'index.html'), '<html><head><title>ChessOne</title><meta name="description" content="lama"></head><body>isi</body></html>')
  store = await openStore(undefined, 'memory://')
  app = createApp({ store, webDir: dir, publicUrl: 'https://web.test/', google: null })
  await new Promise<void>((r) => app.server.listen(0, r))
  base = `http://localhost:${(app.server.address() as AddressInfo).port}`
}, 30000)
afterAll(async () => { await app.close(); await store.close(); rmSync(dir, { recursive: true }) })

const open = async (path: string) => {
  const r = await fetch(base + path), html = await r.text(), og = (k: string) => new RegExp(`<meta property="og:${k}" content="([^"]*)">`).exec(html)?.[1]
  return { r, html, title: og('title'), text: og('description'), image: og('image'), url: og('url') }
}
const saved = async (name: string) => { const { profile } = await store.email(`${Math.random()}@contoh.id`, null); await store.edit(profile.id, (p) => ({ ...p, name })); return profile.id }

it('halaman utama punya pratinjau umum', async () => {
  const p = await open('/')
  expect(p).toMatchObject({ image: 'https://web.test/bagikan/utama.jpg', url: 'https://web.test/' })
  expect(p.html).toContain('isi'); expect(p.html).not.toContain('lama')
  expect(p.r.headers.get('x-robots-tag')).toBeNull()
})
it('ajakan menyebut nama pengundang, dan hadiahnya hanya bila ia sudah menyimpan akun', async () => {
  const host = await saved('Ayu'), guest = (await store.guest('Tamu')).profile.id
  const a = await open(`/ajak/${(await store.code(host)).toLowerCase()}`), b = await open(`/ajak/${await store.code(guest)}`)
  expect(a).toMatchObject({ title: 'Ayu mengajakmu main catur di ChessOne', image: 'https://web.test/bagikan/ajak.jpg' })
  expect(a.text).toContain(`${INVITE.token} Token One`); expect(a.r.headers.get('x-robots-tag')).toBe('noindex')
  expect(b.title).toContain('Tamu'); expect(b.text).not.toContain('Token One')
})
it('kode yang tidak dikenal tetap membuka halaman dengan pratinjau umum', async () => {
  for (const k of ['ajak/ZZZZZZ', 'gabung/ZZZZZ', 'turnamen/ZZZZZZ', 'putar/tidak-ada.siapa', 'ludo/ZZZZZ', 'ular/ZZZZZ']) {
    const p = await open(`/${k}`)
    expect(p.r.status).toBe(200); expect(p.title).toContain('ChessOne'); expect(p.image).toBe(`https://web.test/bagikan/${k.split('/')[0]}.jpg`)
  }
  expect((await open('/tidak-ada.js')).r.status).toBe(404)
})
it('nama pemain tidak bisa menyisipkan HTML', async () => {
  const p = await open(`/gabung/${await store.openRoom(await saved(`"><b>$&'`), 10)}`)
  expect(p.title).toBe('&#34;&#62;&#60;b&#62;$&#38;&#39; menantangmu main catur'); expect(p.text).toContain('10 menit')
})
it('nama turnamen berkode hanya muncul lewat kodenya', async () => {
  const me = await saved('Panitia'), rules = { name: 'Piala Rahasia', blurb: '', format: 'gugur', minutes: 10, window: 60, size: 8, rounds: 3, access: 'kode', startAt: null }
  const id = await store.createCup(me, null, { rules, status: 'buka', players: [me], gone: [], rounds: [], champion: null } as CupState), { code } = (await store.cup(id))!
  expect((await open(`/turnamen/${id}`)).html).not.toContain('Rahasia')
  expect(await open(`/turnamen/${code}`)).toMatchObject({ title: 'Piala Rahasia, turnamen catur di ChessOne', text: 'Pendaftaran dibuka. Gugur, 10 menit tiap pemain, 1 dari 8 pemain.' })
})
it('putar ulang menyebut kedua pemain dan hasilnya', async () => {
  const me = await saved('Bima')
  await store.settle(me, { id: 'uji-tautan-1', mode: 'classic', versus: 'player', color: 'b', result: 'win', reason: 'checkmate', opponent: { name: 'Citra', cp: 0 }, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], at: new Date().toISOString() } as GameRecord, false)
  const p = await open(`/putar/uji-tautan-1.${me}`)
  expect(p.title).toBe('Citra lawan Bima di ChessOne'); expect(p.text).toMatch(/^Bima menang dalam 2 langkah/)
})
it('tautan berubah menjadi alamat # yang dikenal aplikasi, dan tiap jenis punya gambar', () => {
  expect(hashOf(new URL(linkTo('https://web.test', 'ajak', 'ABC234')).pathname)).toBe('#ajak=ABC234')
  expect([hashOf('/ludo/ABCDE'), hashOf('/ular/ABCDE/'), hashOf('/putar/a-1.b-2')]).toEqual(['#meja=ABCDE', '#meja=ABCDE', '#putar=a-1.b-2'])
  expect([hashOf('/'), hashOf('/lain/ABCDE'), hashOf('/ajak/<b>xx')]).toEqual([null, null, null])
  expect(readdirSync('public/bagikan').sort()).toEqual(['ajak', 'gabung', 'ludo', 'putar', 'turnamen', 'ular', 'utama'].map((n) => `${n}.jpg`))
})
