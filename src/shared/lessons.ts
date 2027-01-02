/**
 * Kelas catur: pelajaran interaktif dari cara jalan bidak sampai taktik dasar, dipandu maskot pilihan pemain.
 * Aplikasi memakainya untuk memandu pemain, server memakainya untuk memeriksa jawaban sebelum memberi hadiah.
 */
import { Chess, type Move } from 'chess.js'
import { ACHIEVEMENTS, uciToMove, type Profile } from './progress'

export interface Step {
  fen: string
  /** Petak yang harus didatangi; lawan tidak ikut melangkah. Dipakai untuk mengenalkan cara jalan. */
  stars?: string[]
  /** Langkah pemain dan balasan lawan berselang-seling. Pilihan langkah yang sama baiknya dipisah `|`; bila akhirnya skakmat, skakmat lain juga benar. */
  line?: string[]
  /** Tugas dan penjelasan setelah berhasil. */
  ask: string; done: string
  /** Petunjuk saat langkahnya belum tepat. */
  miss?: string
}
export interface Lesson { id: string; name: string; /** Bidak di kartunya. */ piece: string; /** Ucapan pembuka maskot. */ intro: string; steps: Step[] }
export interface Chapter { id: string; name: string; blurb: string; /** Token One setelah semua pelajarannya selesai. */ token: number; lessons: Lesson[] }

export const LESSON_XP = 20
export const CHAPTERS: Chapter[] = [
  { id: 'bidak', name: 'Cara jalan bidak', blurb: 'Kenali enam bidak dan cara mereka melangkah.', token: 20, lessons: [
    { id: 'benteng', name: 'Benteng', piece: 'r', intro: 'Kita mulai dari benteng. Jalannya lurus dan jauh.', steps: [
      { fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a7', 'g7'], ask: 'Benteng berjalan lurus ke depan, belakang, dan samping. Ambil kedua bintang.', done: 'Tepat. Benteng boleh melangkah sejauh jalannya kosong.' },
      { fen: '8/8/8/p6p/8/8/8/R7 w - - 0 1', stars: ['a5', 'h5'], ask: 'Mengambil bidak lawan dilakukan dengan menempati petaknya. Ambil kedua pion hitam.', done: 'Bidak yang diambil keluar dari papan, dan bentengmu menempati petaknya.' },
    ] },
    { id: 'gajah', name: 'Gajah', piece: 'b', intro: 'Gajah selalu berjalan miring.', steps: [
      { fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['g5', 'e7'], ask: 'Gajah berjalan miring sejauh jalannya kosong. Ambil kedua bintang.', done: 'Bagus. Gajah kuat saat garis miringnya terbuka.' },
      { fen: '8/8/8/8/8/8/8/2B2B2 w - - 0 1', stars: ['f4', 'b5'], ask: 'Tiap gajah tinggal di satu warna petak selamanya. Pakai gajah yang sesuai untuk tiap bintang.', done: 'Itu sebabnya sepasang gajah saling melengkapi.' },
    ] },
    { id: 'menteri', name: 'Menteri', piece: 'q', intro: 'Ini menteri, bidak terkuat di papan.', steps: [
      { fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['a4', 'e8', 'e2'], ask: 'Menteri bisa berjalan seperti benteng dan gajah sekaligus. Ambil ketiga bintang.', done: 'Lurus atau miring, semuanya bisa. Jaga baik-baik menterimu.' },
      { fen: '8/1p4p1/8/8/4Q3/8/1p6/8 w - - 0 1', stars: ['b7', 'b2', 'g7'], ask: 'Ambil ketiga pion hitam dengan menteri.', done: 'Rapi. Satu menteri bisa mengancam banyak bidak.' },
    ] },
    { id: 'raja', name: 'Raja', piece: 'k', intro: 'Raja berjalan pelan, tetapi seluruh permainan bergantung padanya.', steps: [
      { fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['f3', 'g4'], ask: 'Raja melangkah ke segala arah, satu petak saja. Ambil kedua bintang.', done: 'Benar. Bila rajamu tidak bisa diselamatkan, kamu kalah.' },
      { fen: '7k/8/8/1p2r3/2bK4/8/8/8 w - - 0 1', line: ['d4e5'], ask: 'Raja tidak boleh masuk ke petak yang diserang lawan. Ambil bidak hitam yang tidak dijaga.', done: 'Tepat. Gajah itu dijaga pion, jadi raja tidak boleh mengambilnya.', miss: 'Petak itu aman, tetapi ada benteng yang bisa kamu ambil.' },
    ] },
    { id: 'kuda', name: 'Kuda', piece: 'n', intro: 'Kuda itu unik. Ia melompat.', steps: [
      { fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'e4', 'f6'], ask: 'Kuda melompat membentuk huruf L: dua petak lurus, lalu satu ke samping. Ambil ketiga bintang.', done: 'Bagus. Perhatikan, kuda selalu mendarat di warna yang berbeda.' },
      { fen: '8/8/8/2PPP3/2PNP3/2PPP3/8/8 w - - 0 1', stars: ['e6', 'f4'], ask: 'Hanya kuda yang bisa melompati bidak lain. Keluarkan kuda dan ambil kedua bintang.', done: 'Tidak ada yang bisa mengurung kuda seperti itu.' },
    ] },
    { id: 'pion', name: 'Pion', piece: 'p', intro: 'Pion kecil, tetapi bisa menjadi besar.', steps: [
      { fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', stars: ['e4', 'e5'], ask: 'Pion maju satu petak. Dari petak awalnya, ia boleh maju dua petak. Ambil kedua bintang.', done: 'Pion tidak pernah mundur, jadi pikirkan dulu sebelum mendorongnya.' },
      { fen: '8/8/5p2/4p3/3P4/8/8/8 w - - 0 1', stars: ['e5', 'f6'], ask: 'Pion berjalan lurus, tetapi mengambil miring ke depan. Ambil kedua pion hitam.', done: 'Benar. Bidak yang tepat di depan pion justru menghalanginya.' },
      { fen: '8/8/6P1/8/8/8/8/8 w - - 0 1', stars: ['g8'], ask: 'Antar pion sampai baris terakhir, lalu pilih bidak penggantinya.', done: 'Itu promosi. Hampir selalu, menteri adalah pilihan terbaik.' },
    ] },
  ] },
  { id: 'aturan', name: 'Aturan penting', blurb: 'Skak, skakmat, dan tiga aturan yang sering mengejutkan pemula.', token: 30, lessons: [
    { id: 'skak', name: 'Skak', piece: 'r', intro: 'Menyerang raja disebut skak. Skak wajib dijawab.', steps: [
      { fen: '4k3/8/8/8/8/8/3K4/R7 w - - 0 1', line: ['a1a8|a1e1'], ask: 'Serang raja hitam dengan bentengmu.', done: 'Skak. Sekarang lawan harus menyelamatkan rajanya.', miss: 'Benteng itu belum menyerang raja. Cari garis lurus menuju raja.' },
      { fen: '4r2k/8/8/8/8/8/8/3QKB2 w - - 0 1', line: ['d1e2|f1e2'], ask: 'Rajamu diskak benteng. Tutup jalurnya dengan bidakmu.', done: 'Jalurnya tertutup, rajamu aman.', miss: 'Raja memang bisa lari, tetapi coba tutup jalur bentengnya.' },
      { fen: '4r3/7k/8/1B6/8/8/8/4K3 w - - 0 1', line: ['b5e8'], ask: 'Cara terbaik menjawab skak adalah mengambil penyerangnya. Lakukan.', done: 'Lari, tutup, atau ambil. Itulah tiga cara menjawab skak.', miss: 'Rajamu selamat, tetapi penyerangnya masih ada. Ambil dengan gajah.' },
    ] },
    { id: 'skakmat', name: 'Skakmat', piece: 'k', intro: 'Inilah tujuan permainan: skakmat.', steps: [
      { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', line: ['d1d8'], ask: 'Skakmat berarti raja diskak dan tidak punya jalan keluar. Skakmatkan raja hitam.', done: 'Raja terkurung oleh pionnya sendiri. Permainan selesai.' },
      { fen: '7k/8/6K1/8/8/8/8/2Q5 w - - 0 1', line: ['c1c8'], ask: 'Rajamu menjaga petak di depan raja hitam. Selesaikan dengan menteri.', done: 'Raja dan menteri bekerja sama. Ini sering terjadi di akhir permainan.' },
      { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', line: ['h5f7'], ask: 'Petak f7 hanya dijaga raja. Cari skakmatnya.', done: 'Gajah menjaga menterimu, jadi raja tidak bisa mengambilnya. Waspadai serangan ini saat kamu memegang hitam.' },
    ] },
    { id: 'rokade', name: 'Rokade', piece: 'r', intro: 'Rokade mengamankan raja dan membangunkan benteng sekaligus.', steps: [
      { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1', line: ['e1g1'], ask: 'Geser raja dua petak ke arah benteng terdekat.', done: 'Rokade pendek. Bentengnya melompat ke sisi raja.', miss: 'Pilih raja, lalu petak g1.' },
      { fen: 'r3kb1r/pppqpppp/2n2n2/3p1b2/3P1B2/2N2N2/PPPQPPPP/R3KB1R w KQkq - 0 1', line: ['e1c1'], ask: 'Bisa juga ke sisi yang jauh. Geser raja dua petak ke kiri.', done: 'Rokade hanya boleh bila raja dan benteng itu belum pernah bergerak, jalannya kosong, dan raja tidak melewati serangan.', miss: 'Pilih raja, lalu petak c1.' },
    ] },
    { id: 'enpassant', name: 'En passant', piece: 'p', intro: 'Ini aturan pion yang paling sering dikira kesalahan.', steps: [
      { fen: '4k3/3p4/8/8/4P3/8/8/4K3 w - - 0 1', line: ['e4e5', 'd7d5', 'e5d6'], ask: 'Majukan pionmu ke e5. Saat pion hitam melompat dua petak ke sampingnya, ambil dengan miring ke d6.', done: 'Itulah en passant. Kesempatannya hanya ada tepat satu langkah setelah lompatan itu.', miss: 'Majukan dulu pionmu ke e5, lalu ambil dengan melangkah miring ke d6.' },
    ] },
    { id: 'remis', name: 'Remis', piece: 'q', intro: 'Hati-hati, kemenangan bisa lepas di langkah terakhir.', steps: [
      { fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', line: ['c1c8'], ask: 'Bila lawan tidak diskak tetapi tidak punya langkah, hasilnya seri. Hindari petak c7 dan skakmatkan raja hitam.', done: 'Sebelum melangkah, pastikan lawan masih punya langkah, atau sudah skakmat.', miss: 'Cari langkah yang menyerang raja dan menutup semua jalannya.' },
      { fen: '4k3/8/4K3/8/8/8/7Q/8 w - - 0 1', line: ['h2h8'], ask: 'Sekali lagi. Cari langkah yang menskak dan menutup semua jalan raja hitam.', done: 'Skakmat, bukan remis. Kamu sudah paham bedanya.' },
    ] },
  ] },
  { id: 'dasar', name: 'Dasar bermain', blurb: 'Nilai bidak, pembukaan, dan cara menyelesaikan kemenangan.', token: 40, lessons: [
    { id: 'nilai', name: 'Nilai bidak', piece: 'q', intro: 'Setiap bidak punya nilai. Tukarlah dengan cermat.', steps: [
      { fen: '7k/5p2/2q3r1/4N3/8/8/K7/8 w - - 0 1', line: ['e5c6'], ask: 'Pion bernilai 1, kuda dan gajah 3, benteng 5, menteri 9. Ambil bidak yang paling berharga.', done: 'Sembilan poin untukmu, dan kudamu tetap aman.', miss: 'Masih ada yang lebih berharga. Ingat, menteri bernilai 9.' },
      { fen: '2b3k1/3r1ppp/8/7b/8/8/5PPP/3Q2K1 w - - 0 1', line: ['d1h5'], ask: 'Sebelum mengambil, lihat siapa yang menjaga. Ambil bidak yang tidak dijaga.', done: 'Gajah itu gratis. Bentengnya dijaga, jadi menterimu akan hilang di sana.', miss: 'Periksa lagi. Bidak yang dijaga akan dibalas lawan.' },
    ] },
    { id: 'aman', name: 'Jaga bidakmu', piece: 'n', intro: 'Setiap lawan melangkah, tanyakan apa yang ia ancam.', steps: [
      { fen: '4k3/p4ppp/3p4/1p6/N7/8/1P3PPP/4K3 w - - 0 1', line: ['a4c3'], ask: 'Pion hitam menyerang kudamu. Pindahkan ke petak yang aman.', done: 'Aman, dan sekarang kudamu yang menyerang pion itu.', miss: 'Di sana kudamu tidak selamat. Periksa petak yang dijaga pion hitam.' },
      { fen: '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 w - - 0 1', line: ['b1b8'], ask: 'Terkadang jawaban terbaik bukan bertahan. Lihat raja hitam, lalu serang.', done: 'Skakmat. Periksa skak dulu, baru langkah lainnya.', miss: 'Ada langkah yang langsung mengakhiri permainan. Lihat baris belakang lawan.' },
    ] },
    { id: 'pembukaan', name: 'Pembukaan', piece: 'p', intro: 'Di awal permainan, ada tiga hal yang harus dikejar.', steps: [
      { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['e2e4|d2d4'], ask: 'Pertama, kuasai pusat papan. Majukan pion raja atau pion menteri dua petak.', done: 'Pion di pusat membuka jalan bagi gajah dan menteri.', miss: 'Itu sah, tetapi pusat papan lebih penting. Coba e4 atau d4.' },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', line: ['g1f3', 'b8c6', 'f1c4|f1b5'], ask: 'Kedua, keluarkan kuda dan gajah. Mulai dengan kuda yang menyerang pion e5, lalu gajah di sisi raja.', done: 'Dua langkah, dua bidak aktif. Jangan gerakkan bidak yang sama berkali-kali.', miss: 'Keluarkan kuda ke f3 dulu, lalu gajah ke c4 atau b5.' },
      { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', line: ['e1g1'], ask: 'Ketiga, amankan raja secepatnya. Lakukan rokade.', done: 'Pusat, perwira, raja. Ingat urutan itu di setiap pertandingan.', miss: 'Langkah yang masuk akal, tetapi sekarang amankan rajamu dengan rokade.' },
    ] },
    { id: 'tangga', name: 'Mat dua benteng', piece: 'r', intro: 'Dua benteng bisa menggiring raja seperti menaiki tangga.', steps: [
      { fen: '8/8/4k3/R7/8/8/8/1R4K1 w - - 0 1', line: ['b1b6', 'e6e7', 'a5a7', 'e7e8', 'b6b8'], ask: 'Satu benteng menutup baris, benteng lain memberi skak. Giring raja hitam ke tepi papan.', done: 'Skakmat tangga. Dengan dua benteng, kamu selalu bisa menang seperti ini.', miss: 'Biarkan satu benteng menjaga barisnya, dan beri skak dengan yang lain.' },
    ] },
    { id: 'matmenteri', name: 'Mat raja dan menteri', piece: 'q', intro: 'Menteri tidak bisa memberi skakmat sendirian. Bawa rajamu.', steps: [
      { fen: '6k1/8/8/5K2/8/8/8/3Q4 w - - 0 1', line: ['f5g6', 'g8h8', 'd1d8'], ask: 'Raja hitam sudah di tepi papan. Dekatkan dulu rajamu, lalu skakmatkan dengan menteri.', done: 'Kurung, dekatkan raja, skakmat. Hafalkan caranya, karena akan sering kamu pakai.', miss: 'Menteri butuh bantuan. Tempatkan rajamu berhadapan dengan raja hitam.' },
    ] },
  ] },
  { id: 'taktik', name: 'Taktik dasar', blurb: 'Jurus yang memenangkan sebagian besar pertandingan.', token: 60, lessons: [
    { id: 'garpu', name: 'Garpu', piece: 'n', intro: 'Garpu menyerang dua bidak dengan satu langkah.', steps: [
      { fen: 'q3k3/pp3ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', line: ['d5c7', 'e8d7', 'c7a8'], ask: 'Serang raja dan menteri sekaligus dengan kudamu, lalu ambil menterinya.', done: 'Raja wajib menyingkir, jadi menterinya tidak tertolong.', miss: 'Cari petak tempat kuda menyerang raja dan menteri bersamaan.' },
      { fen: '6k1/5ppp/3n1b2/8/4PP2/8/6PP/6K1 w - - 0 1', line: ['e4e5'], ask: 'Pion pun bisa menggarpu. Serang dua perwira hitam sekaligus.', done: 'Hanya satu yang bisa lari. Pionmu dijaga pion f4, jadi ia aman.', miss: 'Majukan pion supaya kuda dan gajah terserang bersamaan.' },
      { fen: 'r7/5ppk/7p/8/8/8/4QPPP/6K1 w - - 0 1', line: ['e2e4', 'g7g6', 'e4a8'], ask: 'Skak raja hitam sambil menyerang benteng yang tidak dijaga.', done: 'Skak ditambah bidak yang tidak dijaga adalah peluang garpu.', miss: 'Cari petak tempat menteri melihat raja dan benteng a8.' },
    ] },
    { id: 'ikatan', name: 'Ikatan', piece: 'b', intro: 'Bidak yang terikat tidak bisa meninggalkan tempatnya.', steps: [
      { fen: '4k3/ppp2ppp/2q5/8/P7/8/1P3PPP/4KB2 w - - 0 1', line: ['f1b5', 'c6b5', 'a4b5'], ask: 'Menteri hitam segaris dengan rajanya. Ikat dengan gajah, lalu menangkan menteri itu.', done: 'Menteri ditukar dengan gajah. Keuntungan yang besar.', miss: 'Letakkan gajah di garis miring yang menuju raja hitam.' },
      { fen: '4k3/ppp2ppp/3p4/4n3/8/8/PPP2PPP/4R1K1 w - - 0 1', line: ['f2f4', 'f7f6', 'f4e5'], ask: 'Kuda hitam terikat oleh bentengmu. Serang dengan pion, lalu ambil.', done: 'Serang bidak yang terikat, karena ia tidak bisa lari.', miss: 'Jangan terburu-buru menukar benteng. Serang kudanya dengan pion f.' },
    ] },
    { id: 'sate', name: 'Tusuk sate', piece: 'b', intro: 'Bila yang di depan menyingkir, yang di belakang terkena.', steps: [
      { fen: '3q4/8/8/3k4/8/8/6PP/R5K1 w - - 0 1', line: ['a1d1', 'd5e6', 'd1d8'], ask: 'Raja dan menteri hitam berdiri segaris. Skak rajanya, lalu ambil yang di belakang.', done: 'Seperti tusuk sate, dua bidak dalam satu garis.', miss: 'Cari garis lurus yang melewati raja dan menteri hitam.' },
      { fen: 'r7/8/2k5/8/8/8/5P1P/5BK1 w - - 0 1', line: ['f1g2', 'c6d6', 'g2a8'], ask: 'Sekarang lewat garis miring. Pakai gajahmu.', done: 'Benteng untukmu. Selalu perhatikan bidak lawan yang segaris.', miss: 'Raja dan benteng hitam ada di satu garis miring yang panjang. Tempatkan gajahmu di sana.' },
    ] },
    { id: 'terbuka', name: 'Serangan terbuka', piece: 'n', intro: 'Satu bidak melangkah, dan bidak di belakangnya ikut menyerang.', steps: [
      { fen: '4k3/pp3ppp/q7/8/4N3/8/5PPP/4R1K1 w - - 0 1', line: ['e4c5', 'e8d8', 'c5a6'], ask: 'Pindahkan kuda supaya bentengmu menskak raja, sambil menyerang menteri hitam.', done: 'Dua ancaman dalam satu langkah. Lawan hanya sempat menjawab skaknya.', miss: 'Pilih petak tempat kuda menyerang menteri a6.' },
      { fen: 'r4rk1/pp3ppp/8/8/3q4/3B4/PP3PPP/3Q1RK1 w - - 0 1', line: ['d3h7', 'g8h7', 'd1d4'], ask: 'Gajahmu menutupi menterimu. Pindahkan dengan skak, lalu ambil menteri hitam.', done: 'Gajah dikorbankan, menteri didapat. Perhitungan yang cemerlang.', miss: 'Gajah harus pergi sambil memberi skak, supaya lawan tidak sempat menyelamatkan menterinya.' },
    ] },
    { id: 'belakang', name: 'Baris belakang', piece: 'r', intro: 'Raja yang aman di balik pion bisa terjebak di sana.', steps: [
      { fen: 'r2r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', line: ['d2d8', 'a8d8', 'd1d8'], ask: 'Baris belakang hitam dijaga dua benteng. Tembus dengan menteri, lalu skakmatkan.', done: 'Korban menteri yang benar. Semuanya sudah dihitung sampai skakmat.', miss: 'Hitung penyerang dan penjaga di d8. Kamu punya dua, lawan juga.' },
      { fen: '3r2k1/5ppp/8/8/8/1P6/P4PPP/2R3K1 w - - 0 1', line: ['h2h3|g2g3|h2h4|g2g4|f2f3|f2f4'], ask: 'Rajamu juga bisa terjebak. Majukan satu pion di depannya sebagai jalan keluar.', done: 'Satu langkah kecil yang menyelamatkan banyak pertandingan.', miss: 'Majukan salah satu pion di depan rajamu.' },
    ] },
    { id: 'tercekik', name: 'Mat tercekik', piece: 'n', intro: 'Ini skakmat favoritku. Kuda mengalahkan raja yang terkepung bidaknya sendiri.', steps: [
      { fen: '6rk/6pp/8/6N1/8/8/5PPP/6K1 w - - 0 1', line: ['g5f7'], ask: 'Raja hitam tidak punya petak kosong. Selesaikan dengan kuda.', done: 'Skakmat tercekik. Tidak ada yang bisa menutup serangan kuda.' },
      { fen: 'r4r1k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1', line: ['c4g8', 'f8g8', 'h6f7'], ask: 'Paksa lawan mengepung rajanya sendiri. Korbankan menterimu.', done: 'Indah sekali. Lawan dipaksa menutup jalan keluarnya sendiri.', miss: 'Kamu ingin benteng hitam berdiri di g8. Apa yang bisa memaksanya ke sana?' },
    ] },
    { id: 'ujian', name: 'Ujian akhir', piece: 'k', intro: 'Ujian terakhir. Gunakan semua yang sudah kamu pelajari.', steps: [
      { fen: '2r3k1/5ppp/8/3N4/8/8/1q3PPP/3Q2K1 w - - 0 1', line: ['d5e7', 'g8f8', 'e7c8'], ask: 'Cari garpu yang memenangkan benteng.', done: 'Kamu melihatnya. Skak dulu, baru ambil.' },
      { fen: '3k4/8/1p6/p3Q3/P7/P5P1/3KB3/8 w - - 0 1', line: ['e5d6', 'd8e8', 'e2h5'], ask: 'Skakmat dalam dua langkah. Kurung rajanya dulu.', done: 'Tenang dan tepat.' },
      { fen: 'k7/8/8/1Qp2N2/ppP5/P4K2/2P4P/8 w - - 0 1', line: ['f5d6', 'b4b3', 'b5b7'], ask: 'Skakmat dalam dua langkah. Tidak harus dimulai dengan skak.', done: 'Kamu lulus. Sekarang, buktikan di papan yang sebenarnya.', miss: 'Menterimu butuh penjaga di b7. Siapa yang bisa membantunya?' },
    ] },
  ] },
]
export const LESSONS = CHAPTERS.flatMap((c) => c.lessons)
export const lessonOf = (id: string) => LESSONS.find((l) => l.id === id)

/** Posisi setelah langkah-langkah ini; null bila ada yang tidak sah. Di tugas bintang, putih melangkah terus dan papannya boleh tanpa raja. */
export function walk(s: Step, played: string[]): { chess: Chess; moves: Move[]; stars: string[] } | null {
  const chess = new Chess(s.fen, { skipValidation: true }), moves: Move[] = [], stars = new Set(s.stars)
  try { for (const u of played) { const m = chess.move(uciToMove(u)); moves.push(m); stars.delete(m.to); if (s.stars) chess.setTurn('w') } } catch { return null }
  return { chess, moves, stars: [...stars] }
}
/** Apakah langkah pemain berikutnya diterima. Tugas bintang menerima semua langkah yang sah. */
export function stepMove(s: Step, played: string[], uci: string): boolean {
  const at = walk(s, [...played, uci])
  if (!at) return false
  if (!s.line) return true
  return !!s.line[played.length]?.split('|').includes(uci) || (at.chess.isCheckmate() && mates(s))
}
/** Tugas yang jawabannya berakhir skakmat. */
const mates = (s: Step) => !!walk(s, s.line!.map((x) => x.split('|')[0]))?.chess.isCheckmate()
export function stepDone(s: Step, played: string[]): boolean {
  const at = walk(s, played)
  if (!at || !played.length) return false
  if (s.stars) return !at.stars.length
  return played.length === s.line!.length || (played.length % 2 === 1 && at.chess.isCheckmate())
}
/** Langkah yang ditunjukkan sebagai petunjuk. Di tugas bintang: jalan terpendek menuju bintang mana pun. */
export function stepHint(s: Step, played: string[]): string | null {
  if (s.line) return s.line[played.length]?.split('|')[0] ?? null
  const now = walk(s, played)
  if (!now) return null
  // Pencarian melebar: semua bintang harus tercapai, jadi petunjuknya tidak pernah buntu. Posisi yang sama tidak diulang.
  const seen = new Set<string>()
  let edge: string[][] = [[]]
  for (let n = 0; n < 7 && edge.length; n++) {
    const next: string[][] = []
    for (const way of edge) {
      const at = walk(s, [...played, ...way])!
      for (const m of at.chess.moves({ verbose: true })) {
        const left = at.stars.filter((x) => x !== m.to), key = m.after.split(' ')[0] + left
        if (!left.length) return way[0] ?? m.lan
        if (!seen.has(key)) { seen.add(key); next.push([...way, m.lan]) }
      }
    }
    edge = next.sort((a, b) => walk(s, [...played, ...a])!.stars.length - walk(s, [...played, ...b])!.stars.length).slice(0, 250)
  }
  return null
}
/** Memeriksa jawaban satu pelajaran yang dikirim pemain, satu daftar langkah untuk tiap tugas. */
export function lessonSolved(l: Lesson, answers: unknown): answers is string[][] {
  return Array.isArray(answers) && answers.length === l.steps.length && l.steps.every((s, i) => {
    const a = answers[i]
    return Array.isArray(a) && a.length <= 60 && a.every((u) => typeof u === 'string' && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(u))
      && (!!s.stars || a.every((u, n) => (n % 2 ? s.line![n] === u : stepMove(s, a.slice(0, n), u)))) && stepDone(s, a)
  })
}

/* ---------- Kemajuan ---------- */
type Student = Pick<Profile, 'kelas'>
export const learned = (p: Student, id: string) => !!p.kelas?.done.includes(id)
export const chapterDone = (p: Student, c: Chapter) => c.lessons.every((l) => learned(p, l.id))
/** Bab yang hadiah Token One-nya siap diambil. */
export const ripeChapters = (p: Student) => CHAPTERS.filter((c) => chapterDone(p, c) && !p.kelas?.gifts.includes(c.id))
export const nextLesson = (p: Student) => LESSONS.find((l) => !learned(p, l.id))
/** XP hanya diberikan sekali untuk tiap pelajaran. */
export function applyLesson(prev: Profile, id: string): Profile {
  if (!lessonOf(id) || learned(prev, id)) return prev
  const p: Profile = { ...prev, xp: prev.xp + LESSON_XP, achievements: { ...prev.achievements }, kelas: { done: [...(prev.kelas?.done ?? []), id], gifts: prev.kelas?.gifts ?? [] } }
  const at = new Date().toISOString()
  for (const a of ACHIEVEMENTS) if (a.goal && /^(lulus|level)/.test(a.id) && !p.achievements[a.id]) { const [n, need] = a.goal(p); if (n >= need) p.achievements[a.id] = at }
  return p
}
