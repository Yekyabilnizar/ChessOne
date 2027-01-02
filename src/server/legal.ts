/**
 * Kebijakan Privasi, Syarat Layanan, dan cara menghapus akun, sebagai halaman biasa yang bisa dibuka tanpa masuk dan tanpa JavaScript.
 * Isinya harus cocok dengan yang dikerjakan game: bila ada data baru yang disimpan atau layanan baru yang dipakai, ubah di kedua bahasa dan ganti UPDATED.
 * Yang dihapus dan yang disimpan saat akun dihapus diatur di erase.ts.
 */
import { MARKET_FEE, ODDS, SURE_EPIC, SURE_LEGEND } from '../shared/economy'

/** Pengelola dan kontak yang disetujui tampil untuk umum. */
const OWNER = { name: 'yeky', email: 'yekyabilnizar@gmail.com' }
const UPDATED = { id: '2 Januari 2027', en: '2 January 2027' }

type Lang = 'id' | 'en'
/** Tiap bagian: judul, lalu paragraf. Daftar ditulis sebagai larik di dalamnya. */
type Section = [title: string, ...body: (string | string[])[]]
interface Page { lang: Lang; title: string; lead: string; sections: Section[]; /** Alamat halaman yang sama dalam bahasa lain. */ other: string; act?: string }

const mail = `<a href="mailto:${OWNER.email}">${OWNER.email}</a>`
const fee = `${Math.round(MARKET_FEE * 100)}%`

const PAGES: Record<string, Page> = {
  '/privasi': {
    lang: 'id', other: '/privacy', title: 'Kebijakan Privasi',
    lead: 'Halaman ini menjelaskan data apa yang disimpan ChessOne, untuk apa, siapa yang ikut memprosesnya, dan cara menghapusnya. Berlaku untuk website dan aplikasi Android ChessOne.',
    sections: [
      ['Siapa pengelolanya', `ChessOne dikelola oleh ${OWNER.name}. Pertanyaan dan permintaan tentang datamu bisa dikirim ke ${mail}.`],
      ['Data yang kami simpan', [
        '<b>Akun.</b> Nama panggilan yang kamu tulis, tanggal akun dibuat, dan kode teman. Kalau masuk dengan email, alamat emailmu. Kalau masuk dengan Google, nomor akun Google dan nama depanmu sebagai nama awal; alamat Gmail dan fotomu tidak kami simpan. Kami tidak meminta kata sandi.',
        '<b>Permainan.</b> Hasil dan langkah pertandingan, level, Chess Point, pencapaian, teka-teki, pelajaran, turnamen, klub, daftar teman, dan siapa yang mengajakmu.',
        '<b>Pesan.</b> Isi pesan yang kamu kirim dan terima, waktunya, apakah sudah dibaca, pemain yang kamu blokir, dan kabar sistem untuk akunmu. Pesan tidak dienkripsi ujung ke ujung, jadi jangan mengirim kata sandi, kode masuk, atau data pribadi.',
        '<b>Barang dan saldo.</b> Isi Lemari, Coin One, Token One, riwayat saldo, hasil Magic Roulette, dan dagangan di Market.',
        '<b>Pembayaran.</b> Nomor pesanan, paket, harga, status, dan waktunya. Nomor kartu, rekening, atau dompet digitalmu diisi di halaman Midtrans dan tidak pernah kami terima.',
        '<b>Notifikasi.</b> Kalau kamu menyalakannya: alamat kiriman perangkatmu, bahasa, dan jenis notifikasi yang dipilih.',
        '<b>Laporan dan pemeriksaan kecurangan.</b> Laporan antarpemain beserta alasan dan catatannya, lama berpikirmu di tiap langkah pertandingan online, angka kecocokan langkahmu dengan mesin catur, dan keputusan pengelola. Pemeriksaannya berjalan di server kami sendiri. Hasilnya hanya menandai akun untuk ditinjau pengelola dan tidak menjatuhkan sanksi secara otomatis.',
        '<b>Laporan error.</b> Saat game rusak: pesan error, letaknya di kode, versi game, serta jenis browser dan sistem. Laporannya tidak memuat nama, email, id akun, atau alamat IP.',
        '<b>Alamat IP.</b> Dipakai sementara di memori server untuk membatasi percobaan berulang, dan tidak kami tulis ke database. Penyedia server kami bisa mencatatnya di log teknis mereka.',
      ], 'Kami tidak meminta lokasi, kontak, foto, kamera, atau mikrofon. Kami tidak memasang iklan atau pelacak, dan tidak menjual data.'],
      ['Untuk apa dipakai', [
        'Menjalankan game: mencocokkan lawan, menyimpan kemajuan, dan menampilkan peringkat.',
        'Memasukkan Coin One setelah pembayaran diterima, dan menyelesaikan masalah pembayaran.',
        'Menemukan dan memperbaiki kerusakan di game.',
        'Mengirim kode masuk dan notifikasi yang kamu nyalakan.',
        'Mencegah kecurangan, penyalahgunaan hadiah, dan percobaan masuk berulang.',
      ], 'Dasarnya adalah persetujuanmu, kesepakatan di <a href="/syarat">Syarat Layanan</a>, kewajiban hukum untuk catatan pembayaran, dan kepentingan menjaga game tetap aman.'],
      ['Yang bisa dilihat orang lain', 'Nama, level, Chess Point, statistik, pencapaian, klub, tanggal bergabung, barang yang dipakai, status online, dan pertandingan terakhirmu bisa dilihat pemain lain. Pertandingan online bisa diputar ulang oleh siapa pun yang punya tautannya. Alamat emailmu tidak ditampilkan ke pemain lain, jadi jangan memakai email atau nama lengkap sebagai nama panggilan.', 'Pengelola bisa melihat data akunmu, termasuk email, saldo, dan pesanan, untuk membantu pemain dan memeriksa masalah. Perubahan saldo oleh pengelola dicatat beserta alasannya. Kalau kamu melaporkan pemain, hanya pengelola yang bisa melihat bahwa kamu pelapornya.', 'Pesan hanya tampil untuk pengirim dan penerimanya. Pesan tidak ditampilkan di halaman admin, tetapi pengelola punya akses teknis ke database dan bisa membacanya bila perlu, misalnya untuk menangani laporan gangguan atau kewajiban hukum. Kalau kamu menyalakan notifikasi pesan, nama pengirim dan awal pesannya dikirim lewat layanan notifikasi di bawah.'],
      ['Layanan yang ikut memproses', [
        '<b>Render</b> menjalankan server game di Singapura.',
        '<b>Neon</b> menyimpan database di Singapura, dan mengirim serta memeriksa kode masuk lewat email.',
        '<b>Google</b> memproses login Google, dan mengantar notifikasi ke aplikasi Android serta Chrome.',
        '<b>Apple, Mozilla, dan Microsoft</b> mengantar notifikasi bila kamu memakai browser mereka.',
        '<b>Midtrans</b> memproses pembayaran. Kami mengirim nomor pesanan, nama paket, dan harganya.',
      ], 'Sebagian layanan ini berada di luar Indonesia. Mereka memproses data menurut kebijakan privasinya masing-masing. Selain itu, data hanya kami berikan bila diwajibkan hukum.'],
      ['Yang disimpan di perangkatmu', 'Sesi masuk, profil terakhir, hasil offline yang belum terkirim, dan pengaturanmu disimpan di browser atau aplikasi supaya game bisa dipakai tanpa internet. Kami tidak memakai cookie untuk melacakmu.'],
      ['Berapa lama disimpan', 'Data akun disimpan selama akunmu ada. Setelah akun dihapus:', [
        'Data akun, permainan, barang, saldo, dan semua pesan yang kamu kirim atau terima langsung terhapus, termasuk dari daftar pesan lawan bicaramu. Namamu di riwayat lawan diganti menjadi "Pemain terhapus".',
        'Catatan pembayaran yang lunas tetap disimpan untuk pembukuan, pajak, dan sengketa selama diwajibkan hukum, tanpa tersambung ke nama atau emailmu. Pesanan yang belum dibayar dihapus paling lambat sekitar seminggu.',
        'Kalau akunmu pernah mendapat hadiah ajak teman, kode acak satu arah dari email atau akun Google-mu disimpan 12 bulan, hanya untuk mencegah hadiah yang sama diambil berulang.',
        'Catatan tindakan pengelola atas akunmu, misalnya koreksi saldo, tetap disimpan tanpa tersambung ke akunmu.',
        'Cadangan database bisa masih memuat data lama paling lama 30 hari.',
      ], 'Pesan antarpemain dihapus setelah 180 hari, dan kabar akun setelah 90 hari. Laporan error dihapus setelah 30 hari. Laporan pemain, hasil pemeriksaan kecurangan, dan catatan lama berpikir dihapus setelah 180 hari; keputusan pengelola disimpan selama akunnya ada.'],
      ['Hakmu', `Kamu bisa meminta salinan datamu, memperbaikinya, menghapusnya, menarik persetujuan, atau keberatan atas pemakaiannya. Nama bisa diganti di Profil, dan akun bisa dihapus di <a href="/hapus-akun">halaman hapus akun</a>. Untuk yang lain, tulis ke ${mail}. Kami menjawab menurut batas waktu di Undang-Undang Pelindungan Data Pribadi. Kami bisa memintamu membuktikan bahwa akun itu milikmu.`],
      ['Anak-anak', `Pemain di bawah 18 tahun perlu izin orang tua atau wali untuk memakai ChessOne. ChessOne tidak ditujukan untuk anak di bawah 13 tahun. Orang tua atau wali yang ingin memeriksa atau menghapus data anaknya bisa menulis ke ${mail}.`],
      ['Keamanan', 'Sambungan ke server dienkripsi, sesi masuk disimpan dalam bentuk tersandi satu arah, dan akses ke database dibatasi. Tidak ada sistem yang sepenuhnya aman. Kalau terjadi kebocoran yang menyangkut datamu, kami akan memberi tahu sesuai hukum.'],
      ['Perubahan', 'Kalau kebijakan ini berubah, tanggal di atas ikut berubah. Perubahan penting akan kami umumkan di dalam game.'],
    ],
  },
  '/privacy': {
    lang: 'en', other: '/privasi', title: 'Privacy Policy',
    lead: 'This page explains what data ChessOne stores, why, who helps process it, and how to delete it. It covers the ChessOne website and Android app.',
    sections: [
      ['Who runs ChessOne', `ChessOne is run by ${OWNER.name}. Send questions and requests about your data to ${mail}.`],
      ['Data we store', [
        '<b>Account.</b> The nickname you enter, the date the account was created, and your friend code. If you sign in with email, your email address. If you sign in with Google, your Google account number and your first name as a starting nickname; we do not store your Gmail address or photo. We never ask for a password.',
        '<b>Play.</b> Game results and moves, level, Chess Points, achievements, puzzles, lessons, tournaments, clubs, your friends list, and who invited you.',
        '<b>Messages.</b> The messages you send and receive, when they were sent, whether they were read, the players you block, and system news for your account. Messages are not end-to-end encrypted, so do not send passwords, sign-in codes, or personal data.',
        '<b>Items and balance.</b> Your Wardrobe, Coin One, Token One, balance history, Magic Roulette results, and Market listings.',
        '<b>Payments.</b> Order number, pack, price, status, and time. Your card, bank, or e-wallet details are entered on the Midtrans page and never reach us.',
        '<b>Notifications.</b> If you turn them on: your device\'s delivery address, language, and the kinds you chose.',
        '<b>Reports and cheating checks.</b> Reports between players with their reason and notes, how long you think on each move in online games, how closely your moves match a chess engine, and the operator\'s decision. The checks run on our own server. They only flag an account for the operator to review and never apply a penalty automatically.',
        '<b>Error reports.</b> When the game breaks: the error message, where it happened in the code, the game version, and the type of browser and system. Reports do not contain your name, email, account id, or IP address.',
        '<b>IP address.</b> Used briefly in server memory to limit repeated attempts, and not written to our database. Our hosting provider may record it in its technical logs.',
      ], 'We do not ask for your location, contacts, photos, camera, or microphone. We run no ads or trackers, and we do not sell data.'],
      ['What we use it for', [
        'Running the game: matching opponents, saving progress, and showing rankings.',
        'Adding Coin One once a payment is received, and solving payment problems.',
        'Finding and fixing faults in the game.',
        'Sending sign-in codes and the notifications you turn on.',
        'Preventing cheating, reward abuse, and repeated sign-in attempts.',
      ], 'We rely on your consent, our agreement in the <a href="/terms">Terms of Service</a>, legal duties for payment records, and our interest in keeping the game safe.'],
      ['What others can see', 'Other players can see your name, level, Chess Points, statistics, achievements, club, join date, equipped items, online status, and recent games. Anyone with the link can replay an online game. Your email address is not shown to other players, so do not use your email or full name as your nickname.', 'The operator can see your account data, including email, balance, and orders, to help players and look into problems. Balance changes made by the operator are logged with the reason. If you report a player, only the operator can see that the report came from you.', 'Messages are shown only to the sender and the recipient. They do not appear on the admin page, but the operator has technical access to the database and can read them when needed, for example to handle a harassment report or a legal duty. If you turn on message notifications, the sender\'s name and the start of the message are sent through the notification services below.'],
      ['Services that process data', [
        '<b>Render</b> runs the game server in Singapore.',
        '<b>Neon</b> stores the database in Singapore, and sends and checks email sign-in codes.',
        '<b>Google</b> handles Google sign-in and delivers notifications to the Android app and Chrome.',
        '<b>Apple, Mozilla, and Microsoft</b> deliver notifications if you use their browsers.',
        '<b>Midtrans</b> processes payments. We send it the order number, pack name, and price.',
      ], 'Some of these services are outside Indonesia. They process data under their own privacy policies. Beyond this, we only hand over data when the law requires it.'],
      ['What is kept on your device', 'Your session, latest profile, unsent offline results, and settings are kept in the browser or app so the game works without internet. We do not use cookies to track you.'],
      ['How long we keep it', 'Account data is kept for as long as your account exists. After you delete it:', [
        'Account, play, item, and balance data, and every message you sent or received, is erased right away, including from the other player\'s messages. Your name in opponents\' histories is replaced with "Deleted player".',
        'Records of completed payments are kept for bookkeeping, tax, and disputes for as long as the law requires, no longer linked to your name or email. Unpaid orders are removed after about a week at most.',
        'If your account ever earned a friend-invite reward, a one-way code made from your email or Google account is kept for 12 months, only to stop the same reward being claimed again.',
        'Logs of operator actions on your account, such as balance corrections, are kept but no longer linked to your account.',
        'Database backups may still contain old data for up to 30 days.',
      ], 'Messages between players are deleted after 180 days, and account news after 90 days. Error reports are deleted after 30 days. Player reports, cheating-check results, and thinking times are deleted after 180 days; the operator\'s decisions are kept while the account exists.'],
      ['Your rights', `You can ask for a copy of your data, correct it, delete it, withdraw consent, or object to how it is used. Change your name in Profile, and delete your account on the <a href="/delete-account">account deletion page</a>. For anything else, write to ${mail}. We answer within the time limits of Indonesia's Personal Data Protection Law. We may ask you to prove that the account is yours.`],
      ['Children', `Players under 18 need permission from a parent or guardian to use ChessOne. ChessOne is not intended for children under 13. Parents or guardians who want to check or delete their child's data can write to ${mail}.`],
      ['Security', 'Connections to the server are encrypted, sessions are stored as one-way hashes, and database access is restricted. No system is completely secure. If a breach affects your data, we will notify you as the law requires.'],
      ['Changes', 'When this policy changes, the date above changes too. We will announce important changes inside the game.'],
    ],
  },
  '/syarat': {
    lang: 'id', other: '/terms', title: 'Syarat Layanan',
    lead: 'Dengan membuat akun atau bermain, kamu menyetujui syarat ini. Kalau tidak setuju, mohon jangan memakai ChessOne.',
    sections: [
      ['Pengelola', `ChessOne dikelola oleh ${OWNER.name}, yang bisa dihubungi lewat ${mail}. Cara kami menangani datamu ada di <a href="/privasi">Kebijakan Privasi</a>.`],
      ['Umur', 'Kalau umurmu di bawah 18 tahun, kamu perlu izin orang tua atau wali untuk memakai ChessOne, dan izin tersendiri untuk setiap top up dan pemakaian Magic Roulette. ChessOne tidak ditujukan untuk anak di bawah 13 tahun. Orang tua atau wali bertanggung jawab atas pembelian yang mereka izinkan.'],
      ['Akunmu', 'Jaga akses ke email atau akun Google yang kamu pakai untuk masuk. Akun tamu hanya tersimpan lewat perangkatmu dan tidak bisa dipulihkan kalau perangkatnya hilang atau kamu keluar. Akun tidak boleh dijual atau dipindahkan ke orang lain.'],
      ['Bermain jujur', 'Yang tidak boleh dilakukan:', [
        'Memakai mesin catur, program, atau bantuan orang lain saat melawan pemain lain.',
        'Mengatur hasil pertandingan, sengaja kalah, atau memakai banyak akun untuk mengumpulkan hadiah.',
        'Memakai nama, klub, turnamen, atau pesan yang menghina, melecehkan, melanggar hukum, atau menyamar sebagai orang lain.',
        'Mengganggu server, mencari celah untuk keuntungan sendiri, atau mengambil akun orang lain.',
      ], 'Kami bisa membatalkan hasil dan hadiah, mengganti nama, membatasi fitur, atau menutup akun yang melanggar. Kalau menurutmu itu keliru, tulis kepada kami dan kami akan memeriksanya lagi.'],
      ['Coin One dan Token One', 'Keduanya hanya berlaku di dalam ChessOne. Coin One didapat dari top up dan bisa ditukar menjadi Token One, tetapi tidak sebaliknya. Keduanya bukan uang, tidak berbunga, dan tidak bisa diuangkan atau dijual di luar game. Item di game adalah izin pakai untuk akunmu, bukan hak milik. Item hanya mengubah tampilan dan tidak memberi keuntungan saat bertanding.'],
      ['Top up dan pengembalian dana', 'Harga ditampilkan dalam Rupiah sebelum kamu membayar, dan pembayaran diproses Midtrans. Coin One masuk setelah pembayaran dikonfirmasi.', [
        'Kalau kamu sudah membayar tetapi coin tidak masuk, atau tertagih dua kali, tulis kepada kami dengan nomor pesanannya. Setelah diperiksa, kami memasukkan coinnya atau mengembalikan dananya.',
        'Coin One yang sudah masuk, sudah ditukar, atau sudah dipakai tidak bisa dikembalikan menjadi uang, kecuali hukum menentukan lain.',
        'Top up yang dilakukan anak tanpa izin bisa dilaporkan orang tua atau walinya kepada kami untuk diperiksa.',
      ], 'Syarat ini tidak mengurangi hakmu sebagai konsumen menurut hukum Indonesia.'],
      ['Magic Roulette', `Hasilnya acak dan dibayar dengan Coin One. Peluang tiap putaran: Umum ${ODDS[0]}%, Langka ${ODDS[1]}%, Epik ${ODDS[2]}%, dan Legendaris ${ODDS[3]}%. Epik atau lebih dijamin paling lambat putaran ke-${SURE_EPIC}, dan Legendaris paling lambat putaran ke-${SURE_LEGEND}, dihitung untuk tiap bundel. Hadiahnya berupa item tampilan, bukan uang. Putaran yang sudah berjalan tidak bisa dibatalkan. Putarlah hanya dengan uang yang siap kamu keluarkan.`],
      ['Market', `Pemain bisa saling menjual item dengan Token One, dan ${fee} dipotong dari harga saat item laku. Penjualan yang sudah terjadi tidak bisa dibatalkan. Jual beli item, coin, token, atau akun dengan uang asli di luar game dilarang.`],
      ['Musim, tiket, dan hadiah', 'Chess Point diatur ulang tiap musim. Hadiah musim, Tiket Musim, misi, dan ajak teman mengikuti syarat yang tampil di game saat itu. Jalur emas Tiket Musim berlaku untuk satu musim saja.'],
      ['Ketersediaan dan perubahan', 'Kami berusaha menjaga ChessOne tetap jalan, tetapi tidak bisa menjamin selalu tersedia atau bebas dari kesalahan. Harga baru, peluang, dan fitur bisa berubah, dan peluang yang berlaku selalu tampil di game. Kalau ChessOne akan ditutup, kami akan mengumumkannya lebih dulu dan menghentikan top up.'],
      ['Berhenti memakai ChessOne', 'Kamu bisa <a href="/hapus-akun">menghapus akun</a> kapan saja. Coin One, Token One, dan item yang tersisa ikut hilang dan tidak diganti uang, kecuali hukum menentukan lain.'],
      ['Tanggung jawab', 'Sejauh diizinkan hukum, kami tidak bertanggung jawab atas kerugian tidak langsung dari pemakaian game. Ini tidak berlaku untuk kerugian yang menurut hukum tetap menjadi tanggung jawab kami.'],
      ['Hukum dan sengketa', `Syarat ini mengikuti hukum Republik Indonesia. Kalau ada masalah, hubungi ${mail} dulu supaya bisa diselesaikan baik-baik. Versi bahasa Indonesia yang berlaku bila ada perbedaan dengan terjemahannya.`],
      ['Perubahan syarat', 'Kalau syarat ini berubah, tanggal di atas ikut berubah, dan perubahan penting kami umumkan di dalam game sebelum berlaku.'],
    ],
  },
  '/terms': {
    lang: 'en', other: '/syarat', title: 'Terms of Service',
    lead: 'By creating an account or playing, you agree to these terms. If you do not agree, please do not use ChessOne.',
    sections: [
      ['Who runs ChessOne', `ChessOne is run by ${OWNER.name}, who can be reached at ${mail}. How we handle your data is in the <a href="/privacy">Privacy Policy</a>.`],
      ['Age', 'If you are under 18, you need permission from a parent or guardian to use ChessOne, and separate permission for every top-up and use of Magic Roulette. ChessOne is not intended for children under 13. Parents or guardians are responsible for the purchases they allow.'],
      ['Your account', 'Keep the email or Google account you sign in with secure. A guest account is tied to your device and cannot be recovered if the device is lost or you sign out. Accounts may not be sold or transferred to someone else.'],
      ['Fair play', 'You may not:', [
        'Use a chess engine, program, or another person\'s help when playing against other players.',
        'Fix results, lose on purpose, or use multiple accounts to collect rewards.',
        'Use names, clubs, tournaments, or messages that insult, harass, break the law, or impersonate someone.',
        'Disrupt the server, exploit bugs for your own gain, or take over other people\'s accounts.',
      ], 'We may cancel results and rewards, change names, limit features, or close accounts that break these rules. If you think we got it wrong, write to us and we will look again.'],
      ['Coin One and Token One', 'Both only work inside ChessOne. Coin One comes from top-ups and can be exchanged for Token One, but not the other way round. Neither is money, earns interest, or can be cashed out or sold outside the game. In-game items are a licence for your account to use, not property. Items only change how things look and give no advantage in play.'],
      ['Top-ups and refunds', 'Prices are shown in Indonesian Rupiah before you pay, and payments are processed by Midtrans. Coin One is added once the payment is confirmed.', [
        'If you paid but the coins did not arrive, or you were charged twice, write to us with the order number. After checking, we will add the coins or return the money.',
        'Coin One that has been added, exchanged, or spent cannot be turned back into money unless the law says otherwise.',
        'Parents or guardians can report a top-up their child made without permission, and we will look into it.',
      ], 'These terms do not reduce your rights as a consumer under Indonesian law.'],
      ['Magic Roulette', `Results are random and paid for with Coin One. The chances on each spin are Common ${ODDS[0]}%, Rare ${ODDS[1]}%, Epic ${ODDS[2]}%, and Legendary ${ODDS[3]}%. Epic or better is guaranteed by spin ${SURE_EPIC}, and Legendary by spin ${SURE_LEGEND}, counted separately for each bundle. Prizes are cosmetic items, not money. A spin cannot be undone. Only spend money you are ready to part with.`],
      ['Market', `Players can sell items to each other for Token One, and ${fee} is taken from the price when an item sells. A completed sale cannot be undone. Trading items, coins, tokens, or accounts for real money outside the game is not allowed.`],
      ['Seasons, passes, and rewards', 'Chess Points are reset every season. Rewards for seasons, the Season Pass, missions, and friend invites follow the rules shown in the game at that time. The Season Pass gold track covers one season only.'],
      ['Availability and changes', 'We try to keep ChessOne running, but cannot promise that it will always be available or free of errors. Future prices, chances, and features may change, and the current chances are always shown in the game. If ChessOne is going to close, we will announce it first and stop top-ups.'],
      ['Leaving ChessOne', 'You can <a href="/delete-account">delete your account</a> at any time. Any remaining Coin One, Token One, and items are lost and not paid out, unless the law says otherwise.'],
      ['Liability', 'As far as the law allows, we are not liable for indirect losses from using the game. This does not apply to losses we remain responsible for by law.'],
      ['Law and disputes', `These terms follow the laws of the Republic of Indonesia. If there is a problem, contact ${mail} first so we can try to settle it. The Indonesian version applies if it differs from this translation.`],
      ['Changes to these terms', 'When these terms change, the date above changes too, and we announce important changes inside the game before they apply.'],
    ],
  },
  '/hapus-akun': {
    lang: 'id', other: '/delete-account', title: 'Hapus akun ChessOne', act: 'Masuk dan hapus akun',
    lead: 'Kamu bisa menghapus akun ChessOne beserta datanya kapan saja, lewat website ini atau aplikasi Android.',
    sections: [
      ['Caranya', ['Tekan tombol di atas, lalu masuk ke akun yang mau dihapus. Di dalam game, bukanya lewat Pengaturan, Hapus akun.', 'Baca apa saja yang akan hilang.', 'Ketik HAPUS, lalu tekan Hapus akun selamanya.'], `Tidak bisa masuk lagi? Tulis ke ${mail} dari alamat email akunmu, dan sebutkan nama pemainmu.`],
      ['Yang dihapus', 'Profil, email, login Google, level, Chess Point, riwayat pertandingan, teman, pesan, klub, item, Coin One, Token One, dan notifikasi. Penghapusan langsung berlaku dan tidak bisa dibatalkan. Saldo yang tersisa tidak diganti uang, kecuali hukum menentukan lain.'],
      ['Yang tetap disimpan', ['Catatan pembayaran yang lunas, tanpa nama dan emailmu, selama diwajibkan hukum.', 'Untuk akun yang pernah mendapat hadiah ajak teman: kode acak satu arah dari email atau akun Google, selama 12 bulan.', 'Cadangan database, paling lama 30 hari.'], 'Penjelasan lengkapnya ada di <a href="/privasi">Kebijakan Privasi</a>.'],
    ],
  },
  '/delete-account': {
    lang: 'en', other: '/hapus-akun', title: 'Delete your ChessOne account', act: 'Sign in and delete account',
    lead: 'You can delete your ChessOne account and its data at any time, on this website or in the Android app.',
    sections: [
      ['How to do it', ['Press the button above and sign in to the account you want to delete. Inside the game, open Settings, then Delete account.', 'Read what will be lost.', 'Type DELETE, then press Delete account forever.'], `Can't sign in any more? Write to ${mail} from your account's email address and mention your player name.`],
      ['What is deleted', 'Your profile, email, Google sign-in, level, Chess Points, game history, friends, messages, club, items, Coin One, Token One, and notifications. Deletion takes effect right away and cannot be undone. Any remaining balance is not paid out, unless the law says otherwise.'],
      ['What is kept', ['Records of completed payments, without your name or email, for as long as the law requires.', 'For accounts that earned a friend-invite reward: a one-way code made from the email or Google account, for 12 months.', 'Database backups, for up to 30 days.'], 'The full explanation is in the <a href="/privacy">Privacy Policy</a>.'],
    ],
  },
}

const STYLE = `:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#0f1012;color:#d9dadd;font:17px/1.65 system-ui,sans-serif}
main,nav,footer{max-width:720px;margin:auto;padding:0 20px}nav{display:flex;gap:16px;align-items:center;padding-block:20px;border-bottom:1px solid #2b2d31}nav a:first-child{margin-right:auto;font-weight:750;font-size:20px;color:#f6f4ef;text-decoration:none}
h1{font-size:clamp(30px,7vw,42px);line-height:1.15;color:#f6f4ef;margin:40px 0 8px;text-wrap:balance}h2{font-size:21px;line-height:1.3;color:#f6f4ef;margin:36px 0 8px}p{margin:0 0 12px}ul,ol{margin:0 0 12px;padding-left:22px}li{margin-bottom:8px}b{color:#f6f4ef}
a{color:#e2b45f;overflow-wrap:anywhere}a:focus-visible{outline:2px solid #e2b45f;outline-offset:3px}.date{color:#a8abb1;font-size:15px}.act{display:inline-block;margin:12px 0 4px;padding:13px 22px;border-radius:5px;background:#a63a3a;color:#fff;font-weight:650;text-decoration:none}
footer{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:48px;padding-block:24px 48px;border-top:1px solid #2b2d31;font-size:15px}`
const FOOT: Record<Lang, [string, string][]> = {
  id: [['/privasi', 'Kebijakan Privasi'], ['/syarat', 'Syarat Layanan'], ['/hapus-akun', 'Hapus akun']],
  en: [['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service'], ['/delete-account', 'Delete account']],
}
const list = (items: string[], tag: string) => `<${tag}>${items.map((x) => `<li>${x}</li>`).join('')}</${tag}>`

/** Halaman untuk alamat ini, atau null bila bukan salah satunya. */
export function legalPage(path: string, publicUrl: string): string | null {
  const key = path.replace(/\/$/, ''), p = Object.hasOwn(PAGES, key) ? PAGES[key] : null
  if (!p) return null
  const id = p.lang === 'id', about = p.lead.replace(/"/g, '&quot;')
  return `<!DOCTYPE html>
<html lang="${p.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${p.title}${p.title.includes('ChessOne') ? '' : ' ChessOne'}</title>
<meta name="description" content="${about}"><meta name="theme-color" content="#0f1012"><link rel="icon" href="/icon-192.png" type="image/png"><link rel="canonical" href="${publicUrl}${key}">
<link rel="alternate" hreflang="${id ? 'en' : 'id'}" href="${publicUrl}${p.other}"><style>${STYLE}</style></head>
<body><nav><a href="/">ChessOne</a><a href="${p.other}" lang="${id ? 'en' : 'id'}" hreflang="${id ? 'en' : 'id'}">${id ? 'English' : 'Bahasa Indonesia'}</a></nav>
<main><h1>${p.title}</h1><p class="date">${id ? 'Terakhir diperbarui' : 'Last updated'} ${UPDATED[p.lang]}</p><p>${p.lead}</p>${p.act ? `<a class="act" href="/#hapus-akun">${p.act}</a>` : ''}
${p.sections.map(([title, ...body], i) => `<h2>${title}</h2>${body.map((x) => (typeof x === 'string' ? `<p>${x}</p>` : list(x, p.act && !i ? 'ol' : 'ul'))).join('')}`).join('\n')}</main>
<footer>${FOOT[p.lang].map(([to, name]) => `<a href="${to}">${name}</a>`).join('')}</footer></body></html>`
}
