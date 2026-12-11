export function RulesScreen({ onExit }: { onExit: () => void }) {
  return (
    <div className="page">
      <header className="topbar" style={{ padding: '0.6rem 0' }}>
        <button type="button" className="btn btn--sm" onClick={onExit}>
          Menu
        </button>
        <div className="topbar__title">Aturan &amp; Cara Pakai</div>
      </header>

      <section className="panel">
        <h2>Aturan Gaple</h2>
        <ul>
          <li>
            <strong>28 kartu</strong> (0-0 s.d. 6-6) dikocok lalu dibagi <strong>7 kartu</strong> untuk masing-masing dari 4 pemain. Tidak ada kartu tersisa di tengah.
          </li>
          <li>
            Pemain duduk melingkar: <strong>Aku</strong> (bawah), <strong>Bot 1</strong> (kanan), <strong>Bot 2</strong> (seberang, partner), <strong>Bot 3</strong> (kiri). Giliran berjalan berurutan ke kanan. Tim: Aku + Bot 2 melawan Bot 1 + Bot 3.
          </li>
          <li>
            Ronde pertama dibuka oleh pemilik <strong>6-6</strong> dan kartu itu wajib dimainkan. Ronde berikutnya dibuka oleh pemenang ronde sebelumnya (bebas kartu apa pun).
          </li>
          <li>
            Setiap giliran, pemain memasang satu kartu yang cocok dengan salah satu <strong>ujung meja</strong> (kiri atau kanan). Kartu kembar dipasang melintang.
          </li>
          <li>
            Bila tidak ada kartu yang cocok, pemain harus <strong>pass</strong>. Pass memberi informasi penting: pemain itu pasti tidak punya kartu dengan kedua nilai ujung meja saat itu.
          </li>
          <li>
            Ronde berakhir bila seorang pemain <strong>habis tangan (domino)</strong> atau meja <strong>macet</strong> (empat pass berturut-turut).
          </li>
        </ul>
      </section>

      <section className="panel">
        <h2>Domino Rantai</h2>
        <ul>
          <li>
            Keping domino hanya boleh dipasang di <strong>ujung kiri atau kanan</strong> meja.
          </li>
          <li>
            <strong>Tidak boleh disisipkan di tengah</strong> rantai kartu yang sudah ada.
          </li>
          <li>
            Kartu yang cocok dengan kedua ujung memberi dua pilihan sisi. Kalau kedua ujung sama nilainya, kartu cukup dipasang di satu sisi.
          </li>
        </ul>
      </section>

      <section className="panel">
        <h2>Skor</h2>
        <ul>
          <li>
            <strong>Domino:</strong> tim pemenang mendapat poin sebesar jumlah pip yang tersisa di kedua tangan lawan.
          </li>
          <li>
            <strong>Gaple:</strong> bila kartu penutup membuat kedua ujung meja sama, poin digandakan.
          </li>
          <li>
            <strong>Macet:</strong> tim dengan total pip terkecil menang dan mendapat selisih pip. Bila sama, seri tanpa poin.
          </li>
          <li>Pertandingan selesai saat salah satu tim mencapai target skor (50, 100, atau 200).</li>
        </ul>
      </section>

      <section className="panel">
        <h2>AI Nightmare</h2>
        <p className="muted">
          Bot tidak mengintip kartu Anda. Setiap giliran, AI membuat ribuan simulasi pembagian kartu lawan yang konsisten dengan kartu yang sudah keluar dan catatan pass, lalu memainkan sisa ronde di setiap simulasi. Langkah dengan rata-rata hasil terbaik yang dipilih. Karena partner ikut dipertimbangkan, AI belajar kapan harus memblokir lawan dan kapan membuka jalan untuk partner.
        </p>
      </section>

      <section className="panel">
        <h2>Mode Advisor</h2>
        <ol>
          <li>
            <strong>Kartu saya:</strong> ketuk kartu yang ada di tangan Anda.
          </li>
          <li>
            <strong>Meja:</strong> bila mulai di tengah permainan, catat kartu yang sudah di meja dengan mengaktifkan &ldquo;Pemain tidak diketahui&rdquo;, lalu sesuaikan jumlah kartu lawan.
          </li>
          <li>
            <strong>Catat langkah:</strong> pilih pemain, lalu ketuk kartu yang ia mainkan (atau tombol Pass). Ujung meja dipilih otomatis; bila kartu cocok dengan kedua ujung, Anda diminta memilih sisi.
          </li>
          <li>
            <strong>Rekomendasi:</strong> saat giliran Anda, daftar kartu terbaik muncul otomatis lengkap dengan peluang menang dan alasannya. Semua langkah bisa di-undo.
          </li>
        </ol>
      </section>

      <section className="panel">
        <h2>Offline</h2>
        <p className="muted">
          Setelah halaman dimuat pertama kali, aplikasi ini bisa dibuka dan dimainkan tanpa internet. Permainan dan catatan advisor disimpan di perangkat Anda (localStorage) dan dapat dilanjutkan kapan saja.
        </p>
      </section>
    </div>
  );
}
