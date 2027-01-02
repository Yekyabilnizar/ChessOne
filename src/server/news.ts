import type { NewsText } from '../shared/protocol'

/**
 * Kabar pembaruan yang muncul di Pesan semua pemain, dari ChessOne. Tambahkan satu baris di sini pada rilis yang terasa bagi pemain.
 * `id` tidak boleh berubah atau dipakai ulang; `url` adalah halaman yang dibuka saat ditekan, misalnya '#musim'.
 */
export const NEWS: readonly { id: string; title: NewsText; body: NewsText; url?: string }[] = [
  {
    id: 'pesan', url: '#teman',
    title: { id: 'Pesan sudah hadir', en: 'Messages are here' },
    body: {
      id: 'Sekarang kamu bisa berkirim pesan dengan teman dan anggota klubmu. Kabar pembaruan, hadiah, dan turnamen juga muncul di sini.',
      en: 'You can now message your friends and club members. News about updates, rewards, and tournaments shows up here too.',
    },
  },
]
