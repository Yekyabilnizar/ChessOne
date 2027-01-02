import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { EN } from '../src/client/en'
import { slug, VOICED } from '../src/client/lines'
import { BOT_LEVELS } from '../src/shared/engine'
import { COLLECTION, EVENTS, GIFTS, KEEPS, MISSIONS } from '../src/shared/economy'
import { PASS_GIFTS, PASSES } from '../src/shared/pass'
import { THEMES } from '../src/shared/season'
import { ACHIEVEMENTS, FRAMES, MASCOTS, SCENES, SUITS, TIERS } from '../src/shared/progress'
import { SEASON_FRAMES, TITLE_WORD } from '../src/shared/musim'
import { EMOTES } from '../src/shared/protocol'
import { KINDS, SIDES } from '../src/shared/selingan'
import { CUP_WINDOWS, FORMATS } from '../src/shared/tourney'

const dir = 'src/client', files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && f !== 'lang.ts')
/** Membaca isi template mulai setelah tanda kutip pembuka; ${...} menjadi {0}, {1}, dan isinya ikut diperiksa. */
function template(s: string, i: number): { key: string; end: number } {
  let key = '', n = 0
  for (; s[i] !== '`'; i++) {
    if (s[i] === '$' && s[i + 1] === '{') {
      key += `{${n++}}`
      let depth = 1
      for (i += 2; depth; i++) { if (s[i] === '`') i = template(s, i + 1).end; else if (s[i] === '{') depth++; else if (s[i] === '}') depth-- }
      i--
    } else key += s[i]
  }
  return { key, end: i }
}
const holes = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join()

it('setiap tulisan di aplikasi punya terjemahan Inggris', () => {
  const missing = new Set<string>()
  for (const f of files) { const s = readFileSync(join(dir, f), 'utf8').replace(/\/\*\*[\s\S]*?\*\//g, ''); for (const m of s.matchAll(/\btr`/g)) { const { key } = template(s, m.index + 3); if (!(key in EN)) missing.add(`${f}: ${key}`) } }
  const named = [...TIERS, ...TIERS.map((t) => t.skin), ...ACHIEVEMENTS, ...MASCOTS, ...SUITS, ...SCENES, ...FRAMES, ...BOT_LEVELS, ...Object.values(FORMATS), ...COLLECTION, ...EVENTS, ...MISSIONS, ...KEEPS, ...KEEPS.flatMap((k) => k.perks ?? []), ...GIFTS, ...SEASON_FRAMES, TITLE_WORD, ...PASSES, ...PASS_GIFTS, ...THEMES] as { name: string; blurb?: string }[]
  for (const x of [...named.flatMap((n) => [n.name, n.blurb]), ...EMOTES, ...SIDES, ...Object.values(KINDS).flatMap((k) => [k.name, ...k.rules]), ...CUP_WINDOWS.map((w) => w[1])]) if (x && !(x in EN)) missing.add(x)
  expect([...missing]).toEqual([])
})
it('pesan galat server punya terjemahan Inggris', () => {
  const missing: string[] = []
  for (const f of ['app', 'bank', 'cups', 'email', 'hub', 'tables', 'midtrans', 'admin']) for (const m of readFileSync(`src/server/${f}.ts`, 'utf8').matchAll(/(?:HttpError\(\d+, |CupError\(|BankError\(|PayError\(|BankError\(coin < 0 \? |t: 'wallet', text: |EmailError\(\d+, |t: 'error', text: )(?:'([^']+)'|`([^`]+)`)/g)) {
    let n = 0; const key = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, () => `{${n++}}`)
    if (!(key in EN)) missing.push(key)
  }
  expect(missing).toEqual([])
})
it('isian di terjemahan sama dengan aslinya', () => { expect(Object.entries(EN).filter(([k, v]) => holes(k) !== holes(v))).toEqual([]) })
it('setiap ucapan maskot punya terjemahan dan rekaman untuk Jaka dan Rara', () => {
  const keys = Object.keys(VOICED)
  expect(new Set(keys.map(slug)).size).toBe(keys.length)
  expect(keys.filter((k) => !(k in EN))).toEqual([])
  expect(keys.flatMap((k) => ['jaka', 'rara'].map((w) => `${dir}/suara/${w}.${slug(k)}.mp3`)).filter((f) => !existsSync(f))).toEqual([])
})
