<img src="public/icon.svg" width="120" alt="Jaka, maskot ChessOne">

# ChessOne

Game catur online dan offline bareng Jaka, si kuda berblangkon. Satu kode untuk website, aplikasi yang bisa dipasang dari browser, dan aplikasi Android.

## Fitur

- **Classic**: lawan Jaka (5 tingkat) dan dua pemain satu perangkat, semuanya tanpa internet. Secara online bisa mencari lawan atau main bareng teman lewat kode. Classic menaikkan level saja.
- **Ranked**: 10 menit per pemain, lawan dipilih dari yang Chess Point-nya terdekat. Menaikkan level dan Chess Point (CP). Bila 15 detik belum ada lawan, pemain bisa memilih bot dengan perubahan CP setengahnya.
- **Akun**: tamu atau Google. Akun tamu bisa dinaikkan menjadi akun Google tanpa kehilangan kemajuan.
- **Profil**: statistik, grafik CP, 16 pencapaian, dan riwayat pertandingan.
- **Offline**: hasil main offline disimpan di perangkat dan dikirim saat tersambung lagi.

## Level, Chess Point, dan papan

| Pertandingan | Menang | Seri | Kalah |
|---|---|---|---|
| Classic lawan Jaka, tingkat 1 sampai 5 | 35 sampai 95 XP | setengahnya | 10 XP |
| Classic online | 80 XP | 40 XP | 20 XP |
| Ranked | 100 XP, 12 sampai 40 CP | 50 XP, −6 sampai 12 CP | 30 XP, −6 sampai −28 CP |

Papan terbuka berdasarkan CP tertinggi yang pernah dicapai, jadi tidak hilang saat CP turun.

| Tingkat | CP | Papan |
|---|---|---|
| Pion | 0 | Kayu Jati |
| Prajurit | 100 | Daun Pandan |
| Kuda | 250 | Laut Banda |
| Gajah | 450 | Batik Parang |
| Benteng | 700 | Batu Candi |
| Menteri | 1000 | Senja Bromo |
| Raja | 1400 | Bima Sakti |
| Maharaja | 2000 | Emas Majapahit |

Semua angka ini ada di `src/shared/progress.ts`.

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
2. **Server.** Di [Render](https://dashboard.render.com/blueprints), pilih New Blueprint Instance dan repository ini. Isi `DATABASE_URL`. Kosongkan dulu kedua isian Google. Paket gratis tidur setelah 15 menit sepi dan butuh sekitar satu menit untuk bangun. Pertandingan yang sedang berjalan hilang bila server dimulai ulang.
3. **Login Google.** Di [Google Auth Platform](https://console.developers.google.com/auth/clients), buat client bertipe Web application. Isi Authorized redirect URI dengan `https://ALAMAT-SERVER/auth/google/callback`. Salin Client ID dan Client secret ke `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di Render. Secret hanya ditampilkan sekali. Jangan pernah menyimpannya di repository.
4. **Aplikasi Android.** Di GitHub, buka Settings, Secrets and variables, Actions, Variables, lalu tambahkan `SERVER_URL` berisi alamat server. Jalankan ulang workflow "Aplikasi Android". APK muncul di halaman Releases. Tanpa `SERVER_URL`, aplikasi tetap bisa dipakai untuk main offline.

APK dari workflow ditandatangani dengan kunci uji coba yang berganti tiap kali dibangun, jadi versi lama perlu dihapus sebelum memasang yang baru. Untuk Google Play, bangun versi release dengan kunci milik sendiri.

Server menyimpan antrean dan pertandingan yang berjalan di memori, jadi jalankan satu instance saja.

## Susunan kode

- `src/shared`: mesin catur, aturan XP dan CP, format pesan. Dipakai bersama oleh aplikasi dan server.
- `src/client`: tampilan (React). Bidak, papan, dan Jaka digambar dengan kode di `art.ts` dan `Jaka.tsx`.
- `src/server`: akun, pertandingan online (WebSocket), dan database.
- `android`: proyek Android (Capacitor).
