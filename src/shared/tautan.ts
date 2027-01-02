/**
 * Tautan yang dibagikan pemain, misalnya /ajak/ABC234. Bagian setelah # tidak pernah sampai ke server, jadi tautan yang butuh pratinjau
 * memakai alamat biasa; begitu terbuka, aplikasi mengubahnya menjadi alamat # yang setara.
 */
const HASH = { ajak: 'ajak', gabung: 'gabung', turnamen: 'turnamen', putar: 'putar', ludo: 'meja', ular: 'meja' } as const
export type LinkKind = keyof typeof HASH
export const linkTo = (base: string, kind: LinkKind, key: string) => `${base}/${kind}/${key}`
export function readLink(path: string): { kind: LinkKind; key: string } | null {
  const m = /^\/(ajak|gabung|turnamen|putar|ludo|ular)\/([\w.-]{5,140})\/?$/.exec(path)
  return m && { kind: m[1] as LinkKind, key: m[2] }
}
export const hashOf = (path: string) => { const l = readLink(path); return l && `#${HASH[l.kind]}=${l.key}` }
