/* PANDUAN — langkah pengisian satu subkegiatan untuk Operator, satu halaman, dapat dicetak atau disimpan sebagai PDF. */
'use strict';
const PANDUAN_LIHAT = 'erfk_tip_panduan', panduanSudah = () => { try { return localStorage.getItem(PANDUAN_LIHAT) === '1'; } catch (e) { return true; } }, panduanTandai = () => { try { localStorage.setItem(PANDUAN_LIHAT, '1'); } catch (e) { /* mode privat */ } };
/** Contoh tombol yang dilihat Operator di layar. Hanya gambar, tidak dapat ditekan. */
const contohTombol = (t, k, i) => h`<span class="btn ${k || ''}">${i ? ik(i) : ''}${t}</span>`;
const LANGKAH = [
  ['Masuk dengan akun sendiri', 'Pada masuk pertama, ganti kata sandi sementara dengan kata sandi Anda. Jangan memakai akun bersama, karena setiap simpanan mencatat nama pengisinya.', () => contohTombol('Masuk', 'utama')],
  ['Buka subkegiatan', h`Tekan <b>Mulai kerjakan</b> untuk membuka yang belum selesai, atau tekan <b>Isi</b> pada subkegiatan yang Anda pilih. <b>Layar penuh</b> membuat tabelnya lebih lega.`, () => h`${contohTombol('Mulai kerjakan', 'kuning', 'arrow_forward')}${contohTombol('Isi', 'utama', 'edit')}`],
  ['Lengkapi kontrak lebih dahulu', h`Di bawah item yang berkontrak, tekan <b>+&nbsp;Kontrak</b>, lalu isi nomor, tanggal, penyedia, nilai, dan masa pelaksanaannya. Perubahan kontrak dicatat lewat <b>+&nbsp;Addendum</b>. Bila tidak ada kontrak, lanjut ke langkah berikutnya.`, () => h`<span class="pn-tautan">${ik('add')}Kontrak</span><span class="pn-tautan">${ik('add')}Addendum</span>`],
  ['Cocokkan pembayaran SP2D', h`Tekan <b>Cocokkan otomatis</b>, lalu buka tombol SP2D pada tiap rekening dan periksa hasilnya. Yang belum dipilih, Anda pilih sendiri. Bila realisasinya berbeda, tekan <b>Gunakan jumlah SP2D</b>.`, () => h`${contohTombol('Cocokkan otomatis', 'utama')}<span class="k-laci s-laci perlu">${ik('payments')}<span>4 SP2D, 1 belum dipilih</span></span>`],
  ['Isi target, realisasi, dan fisik', 'Kotak hijau diisi setiap bulan, kotak kuning bergaris putus masih kosong. Target dapat mengikuti RAK. Pada item yang berkontrak, realisasi dan fisik diisi di baris kontraknya.', () => h`<span class="pn-kotak">85,00</span><span class="pn-kotak kosong">Fisik %</span>`],
  ['Periksa, lalu simpan', h`Isi <b>Keterangan fisik dan keuangan</b>, karena wajib. Tekan <b>Pemeriksaan</b> dan lihat yang perlu perhatian. Tekan <b>Simpan RFK</b>, lalu tunggu sampai tertulis Tersimpan.`, () => h`${contohTombol('Pemeriksaan (2)')}${contohTombol('Simpan RFK', 'utama', 'save')}`]
];
const TANDA = [
  [() => h`<span class="lencana hijau">Cocok SPJF</span>`, 'Isian sama dengan SPJF. Tidak perlu diubah.'],
  [() => h`<span class="lencana kuning">Kurang</span> <span class="lencana kuning">Lebih</span>`, 'Isian di bawah atau di atas SPJF. Lengkapi, atau periksa angka yang terketik.'],
  [() => h`<span class="lencana kuning">Belum dipilih</span>`, 'Ada pembayaran SP2D yang belum masuk ke item, pekerjaan, atau kontrak mana pun.'],
  [() => h`<span class="lencana kuning">Perlu diperiksa</span>`, 'Pilihan Anda berbeda dari usulan sistem. Periksa keterangannya sebelum menyimpan.']
];
const KENDALA = [
  ['Belum sempat menyimpan?', 'Isian dipulihkan bila laporan dibuka lagi di perangkat dan browser yang sama. Jangan menekan Keluar sebelum menyimpan, karena isiannya terhapus.'],
  ['Formulir terkunci?', 'Baca pita di atas formulir. Biasanya DPA belum terbit atau pagunya sedang diperbarui. Hubungi Administrator.'],
  ['Muncul pesan galat?', 'Ambil tangkapan layar, catat kode subkegiatannya, lalu kirim ke Administrator.']
];
HAL.panduan = {
  judul: () => 'Panduan Singkat', tanpaStrip: true,
  isi() {
    panduanTandai(); const O = S.saya.peran === 'OPERATOR';
    return h`<article class="panduan"><header><div><h2>Panduan Singkat Operator E-RFK</h2><p>Enam langkah mengisi satu subkegiatan, dari masuk sampai tersimpan.</p></div><div class="pn-aksi">${tombol('Cetak atau simpan PDF', 'panduanCetak', { i: 'download' })}${O ? tombol('Mulai mengisi', 'ke', { id: 'laporan', i: 'arrow_forward', k: 'utama' }) : ''}</div></header>
    <ol class="pn-langkah">${LANGKAH.map(([t, x, c], i) => h`<li><span class="pn-no" aria-hidden="true">${i + 1}</span><div><h3>${t}</h3><p>${x}</p><p class="pn-contoh" aria-hidden="true">${c()}</p></div></li>`)}</ol>
    <div class="pn-bawah"><section><h3>Arti tanda</h3><dl>${TANDA.map(([c, x]) => h`<div><dt>${c()}</dt><dd>${x}</dd></div>`)}</dl></section><section><h3>Bila ada kendala</h3><dl class="pn-kendala">${KENDALA.map(([t, x]) => h`<div><dt>${t}</dt><dd>${x}</dd></div>`)}</dl></section></div>
    <footer>Alamat aplikasi: <b>${window.PANDUAN_ALAMAT || (location.host + location.pathname).replace(/\/(index\.html)?$/, '')}</b></footer></article>`;
  }
};
AKSI.panduanCetak = () => window.print();
/** Ajakan di atas daftar subkegiatan, sampai Operator membuka atau menutupnya. */
const ajakPanduan = () => (S.saya.peran !== 'OPERATOR' || panduanSudah() ? '' : banner('biru', 'info', h`<b>Baru memakai E-RFK?</b> Panduan singkatnya enam langkah, sekali baca.`, h`<div class="pn-ajak">${tombol('Nanti saja', 'panduanTutup')}${tombol('Buka panduan', 'ke', { id: 'panduan', k: 'utama' })}</div>`));
AKSI.panduanTutup = () => { panduanTandai(); gambar(); toast('Panduan tetap dapat dibuka dari menu.', 'biru'); };
