# Gaple Nightmare

Domino Gaple 4 pemain dengan 3 bot **AI Nightmare**, **Mode Advisor** untuk meja sungguhan, dan PWA yang bisa dimainkan **tanpa internet**.

<table>
<tr>
<td><img src="docs/screenshots/game-landscape.png" alt="Permainan di ponsel, layar mendatar" width="100%"></td>
<td><img src="docs/screenshots/game-desktop.png" alt="Permainan di layar lebar" width="100%"></td>
<td><img src="docs/screenshots/game-mobile.png" alt="Permainan di ponsel, layar tegak" width="230"></td>
</tr>
</table>

## Fitur

- **Mesin domino 28 kartu** (0-0 s.d. 6-6), 7 kartu untuk masing-masing dari 4 pemain.
- **Sistem giliran dan aturan Gaple**: pembuka 6-6, pass, domino, gaple (poin ganda), meja macet, skor tim.
- **3 bot AI Nightmare** yang bermain dengan informasi jujur — tidak mengintip kartu Anda.
- **Mode Advisor** untuk permainan nyata: masukkan kartu Anda, catat langkah di meja, dapatkan rekomendasi kartu terbaik.
- **Rekomendasi kartu** lengkap dengan peluang menang, perkiraan poin, dan alasannya.
- **Undo** (di permainan dan di Advisor).
- **Riwayat permainan terperinci**: siapa memasang kartu apa di ujung mana, siapa yang pass, dan ringkasan jumlah kartu serta pass tiap pemain.
- **Efek suara** saat kartu diletakkan di meja, dengan tombol untuk mematikan atau menyalakannya.
- **Offline**: PWA + service worker; semua data tersimpan di perangkat.
- **Tata letak meja**: bingkai kayu mengelilingi meja hijau gelap. Di layar mendatar, lawan duduk di kiri, atas, dan kanan meja, dan Aku di bawah. Di layar tegak, ketiga lawan ditampilkan di atas meja.
- **Papan skor** per pemain (di layar mendatar) dan jumlah kartu yang tersisa di tiap kursi.
- **Tema meja hijau gelap dengan aksen emas**, nyaman di ponsel maupun desktop.

## Menjalankan di komputer

Persyaratan: Node.js 20.19+ (atau 22.12+) dan npm.

```bash
npm install
npm run dev        # server pengembangan (http://localhost:5173)
npm test           # 82 pengujian engine
npm run build      # build produksi ke dist/
npm run preview    # sajikan dist/ (http://localhost:4173)
npm run bench      # uji kekuatan AI lewat self-play
```

## Memasang di ponsel dan bermain offline

Aplikasi ini adalah PWA. Setelah dibuka satu kali, semua aset tersimpan di cache perangkat, sehingga aplikasi tetap bisa dibuka dan dimainkan tanpa internet. Di ponsel, gunakan menu browser **"Tambahkan ke layar utama"** untuk memasang seperti aplikasi biasa.

Permainan yang sedang berjalan, riwayat, data Advisor, dan pengaturan disimpan di `localStorage` perangkat — tidak ada server dan tidak ada data yang dikirim ke mana pun.

## Deploy ke GitHub Pages

1. Push repositori ini ke GitHub (branch `main`).
2. Buka **Settings → Pages**, lalu pada **Build and deployment → Source** pilih **GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` akan menjalankan `npm ci`, `npm test`, `npm run build`, lalu mengunggah `dist/`.

Aplikasi memakai `base: './'`, jadi bisa dipasang di sub-path mana pun (misalnya `https://nama.github.io/gaple-nightmare/`) tanpa konfigurasi tambahan.

## Cara bermain

### Melawan bot

- **Aku** duduk di bawah dan berpartner dengan **Bot 2** (di atas). **Bot 1** (kanan) dan **Bot 3** (kiri) adalah lawan. Di layar mendatar, posisi mereka mengelilingi meja; di layar tegak, ketiganya tampil di atas meja.
- Kartu yang bisa dimainkan berkilau. Ketuk kartu, lalu pilih sisi kiri atau kanan bila kedua ujung cocok. Bila kedua ujung meja sama nilainya, Anda tetap boleh memilih sisi kiri atau kanan.
- **Undo** mundur ke sebelum langkah terakhir Anda. **Saran AI** menampilkan rekomendasi langkah. **Riwayat** menampilkan langkah ronde ini secara terperinci: siapa memasang kartu apa di ujung mana dan siapa yang pass. Di menu utama, **Riwayat** menampilkan ronde yang sudah selesai beserta seluruh langkahnya.

<img src="docs/screenshots/history-mobile.png" alt="Riwayat permainan terperinci" width="260"> **Ulangi dari awal** memulai ronde baru.
- Tombol bergambar pengeras suara di bilah atas mematikan atau menyalakan bunyi kartu. Pengaturannya tersimpan.
- Permainan disimpan otomatis. Dari menu utama, pilih **Lanjutkan Permainan** untuk melanjutkannya.
- Target skor 50, 100, atau 200.

### Mode Advisor

Untuk menemani permainan gaple sungguhan:

1. Tab **Kartu saya**: ketuk kartu yang ada di tangan Anda (maksimal 7).
2. Tab **Catat langkah**: catat setiap kartu yang dimainkan. Untuk langkah awal yang tidak Anda ketahui, pakai **Pemain tidak diketahui (meja awal)**.
3. Atur giliran dengan tombol **Saya / Kanan / Seberang / Kiri**, dan sesuaikan jumlah kartu lawan bila perlu.
4. Saat giliran Anda, rekomendasi muncul otomatis: kartu terbaik, peluang menang, perkiraan poin, dan alasannya.

Mode Advisor tidak pernah meminta kartu lawan. AI menebak kartu lawan dari jumlah kartu dan dari pass. Panel **Info lawan** menampilkan nilai yang pasti tidak dimiliki seorang pemain (karena ia pass saat nilai itu di ujung meja).

**Undo** membatalkan catatan terakhir, **Reset** mengosongkan semuanya.

![Mode Advisor](docs/screenshots/advisor-desktop.png)

## Aturan yang diterapkan

- 28 kartu dikocok, 7 kartu untuk masing-masing pemain, tidak ada kartu tersisa.
- Ronde pertama dibuka oleh pemilik 6-6; ronde berikutnya oleh pemenang ronde sebelumnya.
- **Domino Rantai**: keping domino hanya boleh dipasang di ujung kiri atau kanan meja, tidak boleh disisipkan di tengah. Kartu yang cocok dengan kedua ujung memberi pilihan sisi, termasuk saat kedua ujung sama nilainya.
- Setiap giliran, pemain memasang satu kartu yang cocok dengan salah satu ujung meja.
- Pass hanya sah jika tidak ada kartu yang cocok. Pass memberi informasi: pemain itu tidak punya kartu dengan nilai ujung meja saat itu.
- Ronde berakhir saat seorang pemain habis kartu (**domino**) atau setelah 4 pass berturut-turut (**meja macet**).
- Skor: domino → jumlah pip lawan yang tersisa; macet → selisih pip kedua tim (seri jika sama); **gaple** (menang dengan kedua ujung sama) → poin dikali dua.

Opsi aturan ada di `RuleOptions` (`src/engine/scoring.ts`): `firstStarter`, `forceDoubleSixOpening`, `blockedScore` (`'difference'` atau `'sum'`), dan `gapleBonus`.

## AI Nightmare

### Cara kerja

Nightmare hanya memakai informasi yang diketahui pemain sungguhan: kartu di tangannya, kartu di meja, jumlah kartu lawan, dan pass.

1. **Dunia yang konsisten** — untuk setiap langkah, AI mengambil sampel pembagian kartu lawan yang memenuhi semua informasi yang ada (jumlah kartu, kartu yang sudah keluar, nilai yang tidak dimiliki karena pass).
2. **Rollout** — setiap langkah kandidat dicoba pada dunia-dunia tersebut, lalu permainan diteruskan sampai ronde selesai dengan kebijakan heuristik.
3. **Nilai** — hasil tiap dunia dirata-ratakan menjadi perkiraan selisih poin dan peluang menang.
4. **Peringkat** — kandidat diurutkan, dan langkah terpilih ditampilkan beserta alasannya.

Kebijakan rollout (`src/engine/policy.ts`) menilai kemenangan langsung, bantuan kepada partner, blokir terhadap lawan, jumlah pip, kelenturan tangan, dan kartu yang tersangkut. Bobotnya disetel lewat self-play (lihat `npm run bench -- --weights '{...}'`).

### Hasil uji kekuatan

`npm run bench` memainkan Nightmare melawan bot heuristik dengan posisi duduk bergantian. Win-rate dihitung per pemain-ronde (seri tidak dihitung); galat baku sekitar ±1,4 poin persen untuk 600 ronde.

| Bobot kebijakan | Ronde | Dunia/langkah | Nightmare menang | Bot heuristik menang | Poin/ronde (Nightmare) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sekarang | 600 (seed 1) | 300 | 72,2% | 26,0% | 13,79 |
| Sekarang | 600 (seed 5000) | 300 | 71,3% | 27,0% | 14,91 |
| Sekarang | 480 (seed 1 + 5000) | 1000 | 69,0% | 28,3% | 14,50 |
| Sebelumnya | 600 (seed 1) | 300 | 67,8% | 30,3% | 12,54 |
| Sebelumnya | 600 (seed 5000) | 300 | 67,3% | 30,8% | 13,66 |

Satu langkah memakan waktu sekitar 13 ms untuk 200 dunia, sehingga bot di dalam game bisa memakai 300–450 dunia per langkah dengan nyaman. Di dalam game, langkah bot muncul dalam waktu sekitar setengah detik.

### Batasan dan rencana

- Rollout memakai satu kebijakan untuk semua pemain, jadi gaya bermain tiap lawan belum dimodelkan.
- Pencarian masih sebatas evaluasi satu langkah (bukan pencarian pohon penuh).
- Rekomendasi Advisor bergantung pada ketepatan catatan; makin lengkap catatan, makin tajam rekomendasinya.

Rencana pengembangan: pencarian pohon dengan informasi tidak sempurna (ISMCTS), pemodelan lawan, solver endgame, pemrosesan di Web Worker, dan penyetelan bobot otomatis.

## Struktur proyek

```
src/
  engine/        mesin murni tanpa UI (semua diuji)
    tiles.ts       28 kartu, id 0..27, masker nilai
    board.ts       rantai meja, sisi, ujung
    scoring.ts     aturan skor dan opsi aturan
    round.ts       state ronde, langkah legal, pass, hasil
    match.ts       pertandingan multi-ronde
    belief.ts      informasi yang diketahui seorang pemain
    sim.ts         simulator cepat untuk rollout
    policy.ts      kebijakan heuristik
    sampling.ts    sampling dunia yang konsisten
    nightmare.ts   determinized Monte Carlo
    explain.ts     alasan rekomendasi
    advisor.ts     state Mode Advisor
    bots.ts        bot acak, heuristik, dan Nightmare
  components/    TileView, ChainBoard, RecommendationList, Sheet, MoveLog, SoundToggle
  screens/       Home, Game, Advisor, History, Rules
  lib/           format, storage, layout, sound, useMedia
tests/           pengujian vitest
scripts/         selfplay.ts (benchmark), make_icons.py (ikon PWA)
docs/            tangkapan layar
```

## Pengujian

`npm test` menjalankan 82 pengujian: kartu, meja (termasuk aturan Domino Rantai), skor, ronde, pertandingan, AI (termasuk uji kekuatan lewat self-play), Mode Advisor, dan efek suara.

Ikon PWA di `public/icons/` dibuat oleh `scripts/make_icons.py` (butuh Pillow) dan tidak perlu dijalankan ulang kecuali ikonnya ingin diubah.
