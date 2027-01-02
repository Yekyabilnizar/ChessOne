<img src="public/icon-512.png" width="120" alt="Ikon ChessOne">

# ChessOne

Game catur online dan offline dengan bidak Staunton 3D, papan HD, dan Jaka, maskot pecatur 3D yang hidup: berkedip, melirik papan, dan bereaksi pada tiap langkah. Satu kode untuk website, aplikasi yang bisa dipasang dari browser, dan aplikasi Android.

Main di https://chessone.getcomput.com

## Fitur

- **Classic**: lawan komputer (5 tingkat) dan dua pemain satu perangkat, semuanya tanpa internet. Secara online bisa mencari lawan atau main bareng teman lewat kode. Classic menaikkan level saja.
- **Ranked**: 30 menit per pemain, lawan dipilih dari yang Chess Point-nya terdekat. Menaikkan level dan Chess Point (CP). Bila 15 detik belum ada lawan, pemain bisa memilih bot dengan perubahan CP setengahnya.
- **Musim Ranked**: tiga bulan sekali, berganti tiap 1 Januari, 1 April, 1 Juli, dan 1 Oktober pukul 00.00 WIB. Saat berganti, CP menjadi setengahnya (paling tinggi 1.000). Pemain yang menyelesaikan 5 pertandingan ranked mendapat Token One, gelar, dan bingkai batik sesuai rank tertingginya. Papan, CP tertinggi, pencapaian, dan riwayat tidak berubah.
- **Akun**: email (kode 6 angka), tamu, atau Google. Akun tamu bisa disimpan ke email atau Google tanpa kehilangan kemajuan.
- **Cari lawan**: dipasangkan otomatis dengan pemain yang sedang mencari; pencarian juga tampil di lobi pemain lain.
- **Turnamen custom**: siapa pun bisa mengadakan turnamen gugur, liga, atau Swiss untuk 3 sampai 32 pemain, dengan waktu, batas ronde, jadwal, dan undangan sendiri. Undian, papan, dan klasemen berjalan otomatis. Halamannya menunjukkan langkahmu berikutnya, peta jalur menuju juara, dan cara mainnya.
- **Teman dan klub**: tambah teman lewat kode, lihat siapa yang online, tantang langsung, dan bandingkan poin pekanan antaranggota klub.
- **Pesan**: teman dan anggota satu klub bisa saling berkirim pesan, dengan tombol blokir. Kabar sistem (pembaruan, hadiah, penjualan di Market, permintaan berteman, turnamen) muncul di percakapan ChessOne. Pesan disimpan 180 hari dan kabar akun 90 hari.
- **Ajak teman**: pemain baru yang datang lewat tautan atau kode teman, dan pengundangnya, masing-masing mendapat 100 Token One setelah pemain baru itu menyelesaikan 5 pertandingan online di 2 hari berbeda. Dihitung dan dibayar server; akunnya harus tersimpan, pertandingan melawan pengundang atau sesama undangannya tidak dihitung, dan pengundang dibayar paling banyak untuk 10 teman dalam 30 hari. Angkanya ada di `INVITE` (`economy.ts`).
- **Teka-teki**: satu soal skakmat setiap hari dengan hitungan hari beruntun, dan ratusan soal latihan.
- **Belajar catur**: 23 pelajaran interaktif bersama Jaka atau Rara, dari cara jalan bidak sampai taktik dasar, di halaman Teka-teki. Tiap pelajaran memberi 20 XP, tiap bab memberi Token One, dan semuanya selesai membuka gelar Lulusan Kelas Catur. Bisa dikerjakan offline; server memeriksa jawabannya sebelum memberi hadiah.
- **Ludo dan Ular Tangga**: permainan selingan di papan dan dengan bidak catur, untuk 2 sampai 4 pemain: lawan komputer, satu perangkat, cari lawan online, atau lewat kode. Tidak menambah XP dan tidak mengubah CP.
- **Putar ulang**: setiap pertandingan bisa diputar ulang, dianalisis, dibagikan lewat tautan, dan disalin sebagai PGN.
- **Pratinjau tautan**: tautan ajakan, room, turnamen, meja, dan putar ulang yang dibagikan di WhatsApp atau media sosial menampilkan gambar, judul, dan deskripsi. Teksnya disusun server di `pratinjau.ts`; gambarnya ada di `public/bagikan` dan dibuat ulang dengan `node scripts/bagikan.mjs`.
- **Lobi 3D**: Jaka berdiri di papan raksasa dengan bidak dan latar yang sedang dipakai; geser untuk memutarnya.
- **Maskot pilihan**: Jaka atau Rara, dipilih di Lemari, menemani di lobi, papan, dan teka-teki.
- **Lemari**: maskot, jas, papan, set bidak, efek gerak, latar lobi, bingkai profil, dan gelar, dengan empat tingkat kelangkaan. Semuanya langsung dicoba di panggung 3D.
- **Coin One dan Token One**: Coin One hanya dari top up, untuk membeli item di Shop dan memutar Magic Roulette. Token One dari misi harian (75 sehari), kelas catur, musim, tiket, ajak teman, atau ditukar dari Coin One, untuk jual beli item antarpemain di Market dan membeli item di Shop. Coin bisa menjadi token, tidak sebaliknya, dan keduanya tidak bisa diuangkan.
- **Magic Roulette**: lima bundel yang bisa dipilih (Pusaka Gerhana, Kawung Agung, Garuda Kencana, Naga Samudra, Keris Pamor). Tiap bundel punya tiga Legendaris: bidak, efek gerak, dan papan. Peluangnya ditampilkan, dan jaminan Epik serta Legendaris dihitung per bundel. Legendaris yang belum dimiliki selalu keluar lebih dulu, mendapatkannya disambut adegan layar penuh, dan efek gerak Legendaris menutup skakmat dengan pertunjukan singkat di sekitar raja. Semua efek berada di bawah bidak dan selesai sekitar setengah detik setelah bidak mendarat. Bundel baru cukup ditambahkan ke `EVENTS`.
- **Efek gerak**: animasi saat bidak melangkah, dipasang di Lemari. Di pertandingan online, lawan ikut melihatnya.
- **Koleksi**: setiap item di Lemari memberi poin sesuai kelangkaannya, termasuk salinannya. Delapan tingkat, dari Pemula sampai Mahakolektor, masing-masing membuka hadiah khusus yang tidak dijual: gelar, bingkai, jas bermotif, papan, bidak, dan latar lobi. Mulai Kolektor ada keistimewaan yang terlihat oleh lawan: nama emas, sambutan di awal pertandingan online, dan nomor urut di Dinding Pusaka.
- **Market**: pemain menjual item dengan harganya sendiri; 5% dipotong saat laku.
- **Tiket Musim**: 50 tingkat hadiah per musim tiga bulan, terbuka dengan poin dari misi harian dan pertandingan. Jalur gratis untuk semua pemain, jalur emas dibuka sekali dengan Coin One. Isinya sedikit barang tampilan, paling tinggi Epik, dan Token One. Semua hadiah terlihat sejak awal, tidak memberi keuntungan bertanding, dan tingkatnya tidak bisa dibeli. Pintu masuknya ada di Misi harian dan Shop.
- **Misi harian**: enam misi yang dihitung server, berganti pukul 00.00 UTC (07.00 WIB), bersama teka-teki harian.
- **Profil**: statistik, grafik CP, 21 pencapaian, dan riwayat pertandingan.
- **Notifikasi**: kabar ke HP atau komputer saat teman menantang, saat giliran turnamen tiba, dan saat misi harian berganti. Tiap jenis dinyalakan dan dimatikan sendiri di Pengaturan, per perangkat. Teman yang menyalakannya bisa ditantang walau sedang tidak online.
- **Lapor pemain**: lawan bisa dilaporkan dari hasil pertandingan, putar ulang, atau profilnya. Pertandingan online yang sudah selesai juga diperiksa Stockfish di server, dan akun yang polanya mirip mesin ditandai untuk ditinjau di halaman admin. Tidak ada hukuman otomatis.
- **Halaman admin**: pengelola melihat pemain, top up, dan saldo, mengoreksi saldo beserta alasannya, dan memeriksa pesanan ke Midtrans. Lihat bagian Memasang di internet.
- **Kebijakan dan hapus akun**: Kebijakan Privasi (`/privasi`), Syarat Layanan (`/syarat`), dan hapus akun (`/hapus-akun`) dalam bahasa Indonesia dan Inggris, bisa dibuka tanpa masuk. Alamat `/hapus-akun` dan `/privasi` bisa langsung diisikan di Google Play Console. Pemain menghapus akunnya sendiri lewat Pengaturan.
- **Offline**: hasil main offline disimpan di perangkat dan dikirim saat tersambung lagi.

## Level, Chess Point, dan papan

| Pertandingan | Menang | Seri | Kalah |
|---|---|---|---|
| Classic lawan Jaka, tingkat 1 sampai 5 | 35 sampai 95 XP | setengahnya | 10 XP |
| Classic online | 80 XP | 40 XP | 20 XP |
| Ranked | 100 XP dan CP | 50 XP dan CP | 30 XP, CP berkurang |

Papan terbuka berdasarkan CP tertinggi yang pernah dicapai, jadi tidak hilang saat CP turun.

CP yang didapat bertingkat: Pion sampai Benteng mudah naik, mulai Menteri makin berat. Angka di bawah untuk lawan setara; selisih CP dengan lawan mengubahnya paling banyak 40%.

| Tingkat | CP | Menang | Seri | Kalah | Papan |
|---|---|---|---|---|---|
| Pion | 0 | +45 | +10 | −4 | Jati dan Mapel |
| Prajurit | 100 | +42 | +9 | −6 | Hijau Turnamen |
| Kuda | 250 | +38 | +8 | −9 | Biru Samudra |
| Gajah | 450 | +34 | +6 | −11 | Sonokeling |
| Benteng | 700 | +30 | +5 | −14 | Marmer |
| Menteri | 1000 | +25 | +3 | −17 | Perak dan Perunggu |
| Raja | 1400 | +21 | +1 | −20 | Bima Sakti |
| Maharaja | 2000 | +16 | 0 | −24 | Emas Majapahit |

Semua angka ini ada di `src/shared/progress.ts`. Harga, peluang, potongan Market, dan hadiah misi ada di `src/shared/economy.ts`.

## Menjalankan di komputer

Butuh Node.js 24.

```bash
npm install
npm run build
npm start        # buka http://localhost:8787
```

Untuk mengembangkan, jalankan `npm run dev`. Pengujian: `npm test`.

## Memasang di internet

1. **Database.** Buat database Postgres, misalnya di [Neon](https://neon.com), lalu salin alamat koneksinya. Postgres gratis dari Render dihapus setelah 30 hari, jadi jangan dipakai untuk data pemain.
2. **Server.** Di [Render](https://dashboard.render.com/blueprints), pilih New Blueprint Instance dan repository ini. Isi `DATABASE_URL`. Kosongkan dulu kedua isian Google. Alamat website (`chessone.getcomput.com`) diatur di `render.yaml`; di pengelola DNS domainnya, buat CNAME `chessone` ke alamat `onrender.com` layanan ini. Paket gratis tidur setelah 15 menit sepi dan butuh sekitar satu menit untuk bangun. Pertandingan yang sedang berjalan dilanjutkan setelah server dimulai ulang.
3. **Login email.** Nyalakan Neon Auth di project Neon, lalu isi `EMAIL_AUTH_URL` dengan Auth URL-nya. Untuk banyak pemain, pasang SMTP sendiri di pengaturan Neon Auth karena pengirim bawaannya dibatasi.
4. **Login Google.** Di [Google Auth Platform](https://console.developers.google.com/auth/clients), buat client bertipe Web application. Isi Authorized redirect URI dengan `https://chessone.getcomput.com/auth/google/callback`. Salin Client ID dan Client secret ke `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di Render. Secret hanya ditampilkan sekali. Jangan pernah menyimpannya di repository.
5. **Aplikasi Android.** APK dari workflow "Aplikasi Android" memakai server `https://chessone.getcomput.com` dan muncul di halaman Releases. Untuk server lain, isi variabel `SERVER_URL` di GitHub (Settings, Secrets and variables, Actions, Variables), lalu jalankan ulang workflow itu.
6. **Top up lewat Midtrans.** Selama `MIDTRANS_SERVER_KEY` kosong, top up tertutup untuk pemain.
   - **Percobaan:** di dashboard Midtrans pilih Sandbox, salin Server Key dari Settings, Access Keys, lalu isi `MIDTRANS_SERVER_KEY` di Render. Isi juga `TOPUP_UJI` dengan email akun penguji (dipisah koma), atau `semua` di server uji coba. Hanya penguji yang bisa top up, karena kartu contoh sandbox bisa dipakai siapa pun.
   - **Uang asli:** setelah akun disetujui, ganti dengan Server Key Production dan isi `MIDTRANS_LIVE` dengan `1`. Top up langsung terbuka untuk semua pemain yang akunnya tersimpan.
   - **Notifikasi:** isi Payment Notification URL di dashboard, Sandbox dan Production, dengan `https://chessone.getcomput.com/api/midtrans`. Status pembayaran selalu ditanyakan langsung ke Midtrans, jadi notifikasi palsu tidak memberi coin.
   - Pengembalian dana dari dashboard Midtrans tidak menarik Coin One kembali. Kurangi lewat halaman admin.
   - Jangan pernah menyimpan Server Key di repository.
7. **Notifikasi.** Di browser langsung jalan: kuncinya dibuat server sekali dan disimpan di database. Workflow "Bangunkan server" mengunjungi server tiap jam supaya kabar harian dan jadwal turnamen tetap jalan di paket gratis; GitHub mematikannya bila repository tidak berubah selama 60 hari, dan bisa dinyalakan lagi di tab Actions. Di aplikasi Android, pengingat misi harian juga langsung jalan, sedangkan tantangan dan turnamen butuh Firebase (gratis):
   - Di [Firebase Console](https://console.firebase.google.com), buat project, tambahkan aplikasi Android dengan nama paket `id.chessone.app`, lalu unduh `google-services.json`.
   - Di GitHub, buka Settings, Secrets and variables, Actions, lalu buat secret `GOOGLE_SERVICES_JSON` berisi seluruh isi berkas itu.
   - Di Firebase, buka Project settings, Service accounts, Generate new private key. Isi `FCM_SERVICE_ACCOUNT` di Render dengan seluruh isi berkasnya. Jangan pernah menyimpannya di repository.
   - Jalankan ulang workflow "Aplikasi Android", lalu pasang APK yang baru.
8. **Halaman admin.** Isi `ADMIN_EMAIL` di Render dengan email akun ChessOne milikmu (dipisah koma bila lebih dari satu), lalu masuk ke game dengan email itu. Tautannya muncul di Profil, atau buka `https://chessone.getcomput.com/#admin`. Akun yang masuk lewat Google belum punya email, jadi simpan dulu ke email di Profil. Siapa pun yang bisa membuka kotak email itu bisa menjadi admin, jadi amankan dengan verifikasi dua langkah.
8. **Cadangan database.** Paket gratis Neon hanya bisa mundur 6 jam, jadi server membuat cadangan harian sendiri ke penyimpanan privat di project Neon lain. Kalau project database terhapus, cadangannya tetap ada.
   - Di [Neon Console](https://console.neon.tech), buat project baru khusus cadangan di region yang sama, lalu buat bucket `cadangan` dengan akses private.
   - Di project itu, buat credential dengan izin `storage:read` dan `storage:write`. Isi `BACKUP_ENDPOINT` (alamat S3 branch-nya), `BACKUP_KEY_ID`, dan `BACKUP_SECRET` di Render. Jangan pernah menyimpannya di repository.
   - Cadangan disimpan 30 hari. Workflow "Periksa cadangan" berjalan tiap hari; bila cadangan berhenti, GitHub mengirim email. Cadangannya sendiri tidak pernah melewati GitHub, karena repository ini publik.
   - Supaya tidak menghabiskan jatah data keluar Neon (5 GB sebulan), jaraknya melebar sampai paling lama 7 hari bila datanya sudah besar. Saat itu, pertimbangkan paket berbayar.

### Memulihkan data

- **Salah ubah kurang dari 6 jam lalu:** di Neon Console, buka project `chessone`, lalu Backup & Restore, dan pilih jam sebelum kejadian. Ini yang paling lengkap.
- **Lebih lama, atau database hilang:** buat database Postgres baru yang kosong. Di Render, isi `DATABASE_URL` dengan alamatnya dan `RESTORE_FROM` dengan `terbaru` atau tanggal seperti `2027-01-31`, lalu rilis ulang. Server mengisi database itu sebelum menerima pemain. Setelah selesai, hapus `RESTORE_FROM`.
- `RESTORE_FROM` tidak pernah menimpa database yang sudah berisi pemain. Cadangan yang rusak atau tidak lengkap ditolak seluruhnya.
- Ikut dipulihkan: akun, sesi masuk, saldo, pesanan, riwayat, teman, klub, dan turnamen. Tidak ikut: pertandingan yang sedang berjalan dan catatan error. Login email memakai Neon Auth; bila project-nya baru, nyalakan lagi dan ganti `EMAIL_AUTH_URL`.
- Akun yang dihapus setelah tanggal cadangan akan muncul lagi, jadi hapus ulang.

## Pemantauan error

Error di browser, aplikasi Android, dan server tercatat di database dan tampil di halaman admin, bagian Error. Masalah yang sama digabung, dihapus setelah 30 hari, dan error baru dikabarkan ke perangkat admin yang menyalakan notifikasi, paling sering sekali sejam.

- Yang dicatat hanya pesan error, lokasi di kode, versi game, dan jenis sistem serta browser. Tidak ada nama, email, id akun, atau alamat IP; pesannya dibersihkan lagi oleh `clean()` di `src/server/errors.ts`.
- Lokasinya menunjuk ke baris di `src`. Di aplikasi Android, lokasinya bisa tetap dalam bentuk padat karena peta kodenya tidak ikut ke APK.
- Error saat offline disimpan di perangkat, lalu dikirim setelah tersambung.

APK ditandatangani dengan satu kunci tetap dan nomor versinya naik tiap kali dibangun, jadi versi baru bisa langsung dipasang di atas yang lama. Kuncinya dibuat sekali:

- Buka `scripts/kunci-android.html` di Chrome atau Edge di komputer, lalu ikuti tiga langkahnya: buat kunci, simpan cadangan, dan isi secret `ANDROID_SIGNING_KEY` di GitHub. Kunci dibuat di komputer itu dan tidak dikirim ke mana pun.
- Simpan cadangannya di dua tempat pribadi. Tanpa kunci ini, aplikasi yang sudah terpasang tidak bisa diperbarui lagi. Jangan pernah menyimpannya di repository.
- Selama secret itu kosong, APK memakai kunci uji coba yang berganti tiap kali dibangun, jadi versi lama perlu dihapus dulu. Pemain yang memakai APK seperti itu perlu menghapusnya sekali lagi saat pindah ke kunci tetap; akun tamu harus disimpan ke email sebelumnya.
- Aplikasi memeriksa `versi.json` di halaman Releases saat dibuka. Bila ada versi baru, pemain diberi tahu dan bisa memperbaruinya dari dalam aplikasi atau dari Pengaturan (`src/client/versi.ts` dan `UpdatePlugin.java`). Untuk Google Play, hapus dulu izin `REQUEST_INSTALL_PACKAGES` dan `UPDATE_PACKAGES_WITHOUT_USER_ACTION` serta plugin itu, karena Play memperbarui sendiri.
- APK baru hanya dibangun bila aplikasinya berubah, bukan saat hanya server yang berubah.
- Workflow menolak menerbitkan APK bila kuncinya berbeda dari APK yang sudah terbit (`scripts/cek-apk.sh`). Nomor versi memakai nomor urut workflow, jadi jangan mengganti nama berkas `android.yml`.

Pertandingan catur serta meja Ludo dan Ular Tangga yang sedang berjalan disimpan di database setiap kali berubah, jadi bisa dilanjutkan setelah rilis atau server dimulai ulang:

- Jam catur hanya berkurang selama server hidup, lalu berhenti sampai pemain yang mendapat giliran kembali.
- Pemain punya 2 menit untuk kembali. Bila hanya satu yang kembali, dia menang; bila tidak ada, pertandingannya dibatalkan tanpa hasil. Bila server mati lebih dari 10 menit, semua pertandingannya dibatalkan.
- Hasil, XP, dan CP kedua pemain dicatat bersama penutupan pertandingannya dalam satu transaksi, jadi tidak bisa tercatat dua kali.

Antrean pencarian lawan tetap di memori, dan hanya satu server yang memegang pertandingan pada satu waktu: yang terakhir menerima pemain. Jadi jalankan satu instance saja, dan jangan menyambungkan server percobaan ke database pemain.

## Susunan kode

- `src/shared`: mesin catur, aturan XP dan CP, format pesan. Dipakai bersama oleh aplikasi dan server.
- `src/shared/tourney.ts`: aturan turnamen. `src/shared/puzzles.json`: bank teka-teki, dibuat dan dibuktikan oleh `scripts/puzzles.ts`.
- `src/shared/lessons.ts`: pelajaran kelas catur dan pemeriksaannya; `tests/kelas.test.ts` mencocokkan jawabannya dengan mesin catur. Terjemahannya di `src/client/en-kelas.ts`.
- `src/shared/economy.ts`: item, harga, peluang, dan misi. `src/server/bank.ts`: semua perubahan saldo, tercatat di tabel `ledger`. `src/server/midtrans.ts`: pembayaran top up.
- `src/server/admin.ts`: data halaman admin dan tabel `admin_log`, yang mencatat setiap koreksi saldo dengan alasannya. Alamat baru dipasang lewat `adminRoute` di `app.ts`, dan bagian halaman baru lewat `SECTIONS` di `src/client/Admin.tsx`. Halaman ini hanya berbahasa Indonesia.
- `scripts/ekonomi.ts`: simulasi Token One selama setahun, dijalankan dengan `npm run ekonomi` setiap kali hadiah atau harga diubah. Kebiasaan pemainnya masih perkiraan.
- `src/shared/collection.ts`: poin dan album koleksi, dihitung dari `COLLECTION` sehingga item baru ikut terhitung. Tingkat, syarat poin, dan hadiahnya ada di `KEEPS` (`economy.ts`).
- `src/shared/pass.ts`: isi, harga, dan poin Tiket Musim. Tiap musim perlu satu tiket baru di `PASSES`; tanpa itu halamannya menampilkan keterangan sedang disiapkan. Jadwal musim ada di `src/shared/season.ts`.
- `src/shared/season.ts`: jadwal dan tema musim. `src/shared/musim.ts`: pengaturan ulang CP dan hadiah musim. Server mengganti musim lewat `turn()` di `src/server/db.ts`, termasuk bila sedang tidur saat musimnya berganti.
- `src/shared/selingan.ts`: aturan Ludo dan Ular Tangga. `src/server/tables.ts`: meja onlinenya; dadu dikocok server.
- `src/server/errors.ts`: catatan error, `src/client/Lapor.tsx` dan `public/jaga.js`: pengirimnya. `src/server/backup.ts`: isi, jadwal, dan pemulihan cadangan.
- `src/server/lead.ts`: penyimpanan pertandingan yang berjalan dan serah terima dari server lama ke server baru saat rilis.
- `src/server/news.ts`: kabar pembaruan untuk semua pemain. Tambahkan satu baris berbahasa Indonesia dan Inggris di tiap rilis yang terasa bagi pemain; terbit sekali saat server baru menyala. `src/server/chat.ts`: penyimpanan pesan, blokir, dan kabar.
- `src/server/push.ts`: isi dan pengiriman notifikasi. `src/client/kabar.ts`: izin dan pendaftaran perangkat. `public/notif.js`: bagian service worker yang menampilkannya.
- `src/shared/fair.ts`: cara menilai bantuan mesin dan ambangnya. `src/server/fair.ts`: laporan, hasil pemeriksaan, dan keputusan admin; laporan dan hasil pemeriksaan dihapus setelah 180 hari. `src/server/inspector.ts`: antrean pemeriksaan, yang beristirahat di antara posisi dan hampir berhenti selama ada pertandingan.
  - Ambangnya dicoba pada 100 pertandingan manusia dari Lichess (rating sekitar 900 sampai 2000) dan 16 pertandingan Stockfish. Dalam simulasi 20 pertandingan per akun, 0,1% pemain manusia ikut tertandai, sekitar 1% untuk yang ratingnya 1800 ke atas, dan hampir semua yang selalu menyalin Stockfish. Yang hanya sesekali menyalin bisa lolos.
  - Stockfish dipakai lewat paket `stockfish.js` (GPL-3.0) di proses terpisah di server, dan tidak ikut di aplikasi pemain.
- `src/server/erase.ts`: hapus akun. Tabel baru yang menunjuk ke `users` harus memakai `on delete cascade` atau `set null`; yang tetap disimpan hanya catatan pembayaran lunas tanpa pemilik dan tanda hadiah ajakan selama 12 bulan.
- `src/server/legal.ts`: isi halaman kebijakan. Setiap ada data baru yang disimpan atau layanan baru yang dipakai, ubah kedua bahasanya dan tanggalnya. Teksnya belum diperiksa ahli hukum.
- `src/client`: tampilan (React). Gaya bidak bisa dipilih: 3D atau 2D.
- `src/client/pusaka.ts`: gambar dan gerakan lima efek gerak Legendaris; efek bawaan ada di `fx.ts`.
- `src/server`: akun, pertandingan online (WebSocket), dan database.
- `android`: proyek Android (Capacitor).
- `art`: model 3D bidak, bahan papan, latar lobi, dan Jaka, dibuat lewat Python.
- `src/client/jaka`: model Jaka, gerakannya (`motion.ts`), tampilan three.js (`stage.ts`), dan panggung lobi (`arena.ts`).

## Membuat ulang gambar

Gambar jadi sudah ada di `public/art`. Untuk mengubah bentuk, bahan, atau menambah papan (Python 3.13):

```bash
pip install bpy numpy scikit-image pillow opencv-python-headless
mkdir render
python -c "import sys; sys.path.insert(0, 'art'); import pieces; pieces.save_models('render/model.blend')"
python art/skins.py render/model.blend render
python art/pusaka.py render/model.blend render   # bidak, papan, dan gambar pameran lima bundel Legendaris
npm run art render
npm run art:latar render   # gambar pameran bundel
python art/panggung.py render/model.blend src/client/jaka/bidak.bin
python art/latar.py render/model.blend render-latar
npm run art:latar render-latar
python art/koin.py render/model.blend render-koin
python art/selingan.py huruf.ttf render-selingan   # papan Ludo, papan Ular Tangga, dan baki dadu; huruf.ttf = Plus Jakarta Sans tebal
node scripts/logo.mjs               # ikon aplikasi, Android, dan notifikasi dari src/shared/logo.ts
node scripts/koin.mjs render-koin   # Coin One dan Token One
node scripts/selingan.mjs render-selingan
node scripts/koleksi.mjs            # lambang tingkat koleksi dan bingkai hadiahnya
```

Jaka dan Rara dibangun dari data manusia MakeHuman berlisensi CC0 (bebas dipakai, juga untuk komersial), yang diambil dari paket npm `ara3d-data`:

```bash
npm pack ara3d-data && tar xzf ara3d-data-*.tgz
python art/jaka.py package/assets src/client/jaka/jaka.bin rambut-wajah.png
node scripts/jaka-tex.mjs package/assets/textures rambut-wajah.png
python art/jaka.py package/assets src/client/jaka/rara/rara.bin rambut-rara.png rara
node scripts/jaka-tex.mjs package/assets/textures rambut-rara.png rara
node scripts/jaka-poster.mjs        # atau: node scripts/jaka-poster.mjs rara
node scripts/bidak-poster.mjs             # bidak besar untuk judul halaman dan kartu tingkat
```

## Musik dan suara

Lagunya digubah khusus untuk ChessOne lewat `scripts/musik.py`, lalu dirender dengan bunyi alat musik FluidR3 GM karya Frank Wen (lisensi MIT). Lagu pertandingan adalah iringan yang lebih sepi dari lagu yang sama.

Transisi naik tingkat ada di `src/client/naik.ts` (gambar) dan `RISE` di `src/client/sound.ts` (bunyi). Keduanya memakai ketukan yang sama dari `SHOWS`, jadi ubah waktunya cukup di sana.

Ucapan Jaka dan Rara dibuat lewat `scripts/suara.py` dengan Kokoro (lisensi Apache 2.0). Kalimatnya ada di `src/client/lines.ts`.

## Bahasa

Tulisan di kode memakai bahasa Indonesia di dalam `` tr`...` ``, dan terjemahan Inggrisnya ada di `src/client/en.ts`. `tests/bahasa.test.ts` gagal bila ada yang belum diterjemahkan.
