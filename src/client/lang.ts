import { BOT_LEVELS } from '../shared/engine'
import { COLLECTION, EVENTS, GIFTS, KEEPS, MISSIONS } from '../shared/economy'
import { PASS_GIFTS, PASSES } from '../shared/pass'
import { THEMES } from '../shared/season'
import { ACHIEVEMENTS, FRAMES, GONE, MASCOTS, RARITIES, SCENES, SUITS, TIERS } from '../shared/progress'
import { SEASON_FRAMES, TITLE_WORD } from '../shared/musim'
import { CUP_WINDOWS, FORMATS } from '../shared/tourney'
import { EN, EN_RARITIES } from './en'
import { heard, VOICED } from './lines'

export type Lang = 'id' | 'en'
const KEY = 'chessone.bahasa'
const read = (): Lang => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'id' } catch { return 'id' } }
/** Bahasa dibaca sekali saat aplikasi dibuka, jadi daftar yang dibuat di luar komponen juga ikut. */
export const lang: Lang = read()
export const locale = lang === 'en' ? 'en-GB' : 'id-ID'
if (typeof document !== 'undefined') document.documentElement.lang = lang
/** Mengganti bahasa memuat ulang halaman; hanya ditawarkan di luar pertandingan. */
export function setLang(next: Lang) { if (next === lang) return; try { localStorage.setItem(KEY, next) } catch { return } location.reload() }

const fill = (s: string, v: unknown[]) => s.replace(/\{(\d)\}/g, (_, i) => { const x = v[Number(i)]; return x === false || x == null ? '' : String(x) })
/** tr`Level ${n}` mencari "Level {0}" di kamus. Kalimat Indonesia adalah kuncinya. */
export function tr(s: TemplateStringsArray | string, ...v: unknown[]): string {
  const key = typeof s === 'string' ? s : s.reduce((a, x, i) => a + (i ? `{${i - 1}}` : '') + x, '')
  const out = fill(lang === 'en' ? EN[key] ?? key : key, v)
  if (key in VOICED) heard.set(out, { key, v })
  return out
}

/** Nama pemain apa adanya, kecuali pengganti nama akun yang sudah dihapus. */
export const nameOf = (name: string) => (name === GONE ? tr`Pemain terhapus` : name)

/** Pesan dari server selalu berbahasa Indonesia dan bisa berisi nama, jadi dicocokkan dengan pola di kamus. */
let patterns: [RegExp, string][] | null = null
export function fromServer(text: string): string {
  if (lang === 'id' || !text) return text
  if (EN[text]) return EN[text]
  patterns ??= Object.entries(EN).filter(([k]) => /\{0\}/.test(k) && /[a-z]{3}/i.test(k.replace(/\{\d\}/g, ''))).map(([k, e]) => [new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)')}$`), e])
  for (const [re, e] of patterns) { const m = re.exec(text); if (m) return fill(e, m.slice(1)) }
  return text
}

// Nama barang, tingkat, dan pencapaian ada di kode bersama yang juga dipakai server; di aplikasi cukup diganti di tempatnya.
if (lang === 'en') {
  const put = (list: readonly { name: string; blurb?: string }[]) => { for (const x of list as { name: string; blurb?: string }[]) { x.name = tr(x.name); if (x.blurb) x.blurb = tr(x.blurb) } }
  put(TIERS); put(TIERS.map((t) => t.skin)); put(ACHIEVEMENTS); put(MASCOTS); put(SUITS); put(SCENES); put(FRAMES); put(BOT_LEVELS); put(Object.values(FORMATS)); put(COLLECTION); put(PASSES); put(THEMES); put(PASSES.flatMap((p) => p.levels.flatMap((l) => [l.gratis, l.emas].flatMap((x) => x?.gifts ?? [])))); put(PASS_GIFTS); put(EVENTS); put(MISSIONS); put(KEEPS); put(KEEPS.flatMap((k) => k.gifts)); put(KEEPS.flatMap((k) => k.perks ?? [])); put(GIFTS); put(SEASON_FRAMES); put([TITLE_WORD])
  EN_RARITIES.forEach((n, i) => { (RARITIES as unknown as string[])[i] = n })
  for (const w of CUP_WINDOWS as unknown as [number, string][]) w[1] = tr(w[1])
}
