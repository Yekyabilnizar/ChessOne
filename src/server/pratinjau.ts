/** Judul, deskripsi, dan gambar yang muncul saat tautan ChessOne dibagikan di WhatsApp dan media sosial. Gambarnya dibuat scripts/bagikan.mjs. */
import { INVITE } from '../shared/economy'
import { KINDS } from '../shared/selingan'
import { readLink, type LinkKind } from '../shared/tautan'
import { FORMATS } from '../shared/tourney'
import type { Store } from './db'

interface Preview { title: string; text: string; image: LinkKind | 'utama' }
const HOME: Preview = { title: 'ChessOne: main catur online dan offline', text: 'Tantang teman, naikkan rank, ikut turnamen, dan belajar catur dari nol. Gratis, langsung dari browser.', image: 'utama' }
/** Dipakai bila kodenya sudah tidak berlaku atau database tidak menjawab. */
const PLAIN: Record<LinkKind, Preview> = {
  ajak: { title: 'Temanmu mengajakmu main catur di ChessOne', text: HOME.text, image: 'ajak' },
  gabung: { title: 'Kamu ditantang main catur di ChessOne', text: 'Buka tautannya untuk masuk ke room temanmu.', image: 'gabung' },
  turnamen: { title: 'Turnamen catur di ChessOne', text: 'Buka tautannya untuk melihat jadwal, peserta, dan klasemennya.', image: 'turnamen' },
  putar: { title: 'Putar ulang pertandingan di ChessOne', text: 'Tonton dan analisis pertandingannya langkah demi langkah.', image: 'putar' },
  ludo: { title: `Main ${KINDS.ludo.name} bareng di ChessOne`, text: 'Mejanya sudah siap. Buka tautannya untuk ikut duduk.', image: 'ludo' },
  ular: { title: `Main ${KINDS.ular.name} bareng di ChessOne`, text: 'Mejanya sudah siap. Buka tautannya untuk ikut duduk.', image: 'ular' },
}

async function detail(store: Store, kind: LinkKind, key: string): Promise<Partial<Preview> | null> {
  if (kind === 'ajak') {
    const id = await store.byCode(key.toUpperCase()), host = id && (await store.get(id))
    if (!host) return null
    // Pengundang yang masih tamu belum bisa mendapat hadiah, jadi hadiahnya tidak dijanjikan.
    return { title: `${host.name} mengajakmu main catur di ChessOne`, ...(!host.guest && { text: `Kalian berdua bisa dapat ${INVITE.token} Token One. Daftar lewat tautan ini, lalu selesaikan ${INVITE.games} pertandingan online di ${INVITE.days} hari berbeda.` }) }
  }
  if (kind === 'gabung') {
    const r = await store.room('code', key.toUpperCase())
    return r && { title: `${r.name} menantangmu main catur`, text: `${r.minutes} menit tiap pemain. Papannya sudah siap, buka tautannya untuk mulai.` }
  }
  if (kind === 'turnamen') {
    const c = await store.cup(key)
    // Turnamen berkode hanya dikenali lewat kodenya, sama seperti saat mendaftar.
    if (!c || (c.state.rules.access === 'kode' && key.toUpperCase() !== c.code)) return null
    const { rules: r, status, players } = c.state, facts = `${FORMATS[r.format].name}, ${r.minutes} menit tiap pemain, ${players.length} dari ${r.size} pemain.`
    return { title: `${r.name}, turnamen catur di ChessOne`, text: `${{ buka: 'Pendaftaran dibuka.', jalan: 'Sedang berlangsung.', selesai: 'Sudah selesai.', batal: 'Dibatalkan.' }[status]} ${facts}` }
  }
  if (kind === 'putar') {
    const [id, user] = key.split('.'), g = user ? await store.game(id, user) : null
    return g && { title: `${g.white} lawan ${g.black} di ChessOne`, text: `${g.winner ? `${g.winner === 'w' ? g.white : g.black} menang` : 'Seri'} dalam ${Math.ceil(g.moves.length / 2)} langkah. Putar ulang dan analisis pertandingannya.` }
  }
  return null
}

const WAIT = 2500
/** `open` memeriksa batas permintaan; bila terlewati, pratinjaunya umum saja dan halamannya tetap terbuka. */
export async function preview(store: Store, path: string, open: () => void): Promise<Preview> {
  const link = readLink(path)
  if (!link) return HOME
  const plain = PLAIN[link.kind]
  let timer: NodeJS.Timeout | undefined
  try {
    open()
    const late = new Promise<null>((r) => { timer = setTimeout(r, WAIT, null) })
    return { ...plain, ...(await Promise.race([detail(store, link.kind, link.key), late])) }
  } catch { return plain } finally { clearTimeout(timer) }
}

const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** Menyisipkan pratinjau ke index.html. */
export function dress(html: string, p: Preview, publicUrl: string, path: string) {
  const title = safe(p.title), text = safe(p.text), image = `${publicUrl}/bagikan/${p.image}.jpg`
  const og = { type: 'website', site_name: 'ChessOne', locale: 'id_ID', url: safe(publicUrl + (readLink(path) ? path : '/')), title, description: text, image, 'image:type': 'image/jpeg', 'image:width': '1200', 'image:height': '630', 'image:alt': title }
  const tags = [...Object.entries(og).map(([k, v]) => `<meta property="og:${k}" content="${v}">`), '<meta name="twitter:card" content="summary_large_image">'].join('\n')
  // Pengganti berupa fungsi, karena nama pemain boleh berisi tanda $.
  return html.replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + text).replace('</head>', () => `${tags}\n</head>`)
}
