/** Jadwal musim: satu musim tiga bulan kalender, berganti pukul 00.00 WIB. Dipakai Ranked dan semua yang mengikuti musim. Sengaja tanpa impor. */
export interface Season { /** Mulai dari 1. */ no: number; /** Milidetik epoch. */ start: number; /** Sudah termasuk musim berikutnya. */ end: number }
const WIB = 7 * 3600e3, FIRST = 2027
/** Musim 1 mulai 1 Januari 2027, lalu berganti tiap 1 April, 1 Juli, 1 Oktober, dan 1 Januari. */
const startOf = (no: number) => Date.UTC(FIRST, (no - 1) * 3, 1) - WIB
export const seasonOf = (no: number): Season => ({ no, start: startOf(no), end: startOf(no + 1) })
/** Musim yang sedang berjalan. Sebelum Musim 1 dimulai pun dianggap Musim 1. */
export function seasonAt(now = Date.now()): Season {
  const d = new Date(now + WIB)
  return seasonOf(Math.max(1, (d.getUTCFullYear() - FIRST) * 4 + Math.floor(d.getUTCMonth() / 3) + 1))
}
/** Tema musim dari motif batik, berulang setiap tahun: Januari, April, Juli, Oktober. */
export const THEMES: { id: string; name: string }[] = [{ id: 'parang', name: 'Parang' }, { id: 'megamendung', name: 'Mega Mendung' }, { id: 'truntum', name: 'Truntum' }, { id: 'sekarjagad', name: 'Sekar Jagad' }]
export const themeOf = (no: number) => THEMES[(no - 1) % THEMES.length]
