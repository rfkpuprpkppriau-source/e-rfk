/* SARAN — isi panel Pemberitahuan: apa yang perlu dikerjakan, alasannya, dan langkahnya, menurut peran dan data terkini. */
'use strict';
const HARI = 86400000, selisihHari = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / HARI);
const tahunLewat = () => !!S.konteks.tahun && String(S.konteks.waktu || '').slice(0, 4) > String(S.konteks.tahun);
const terbuka = (b) => !b.kc && !b.rk && !S.simpan[b.id];
const alokasiSub = (b) => ((S.paket[b.id] || {}).alokasi || []).filter((a) => a.ikut && Hitung.kontrakDihitung(S.kontrak[a.id_kontrak])).map((a) => [a, S.kontrak[a.id_kontrak]]);
/** Nilai kontrak pada satu rincian sesudah addendum, sama seperti pada rumus laporan. */
const nilaiAlokasi = (a, k) => { const awal = Hitung.sen(k.nilai_total); return awal ? Math.round(Hitung.sen(a.nilai) * (Hitung.nilaiEfektif(k) / awal)) : Hitung.sen(a.nilai); };
const MASA_DEKAT = 14, SERAP_TERTINGGAL = 10, UMUR_DATA = 7;   // hari, poin persen, hari

/** Uji per subkegiatan. Jumlah pada panel dan isi daftar sesudah "Lihat" memakai uji yang sama, jadi selalu sama. */
const UJI_SARAN = {
  rk: (b) => !!b.rk && !b.kc,
  pagu: (b) => b.kc === 'pagu',
  dpa: (b) => b.kc === 'dpa' && b.p > 0,
  draf: (b) => !!S.draf[b.id] && !S.simpan[b.id],
  kosong: (b) => terbuka(b) && !b.lp,
  lebihPagu: (b) => terbuka(b) && !!b.lp && Hitung.sen(b.lp.i) > Hitung.sen(b.p),
  spjfPagu: (b) => b.p > 0 && ada(b.sj) && Hitung.sen(b.sj) > Hitung.sen(b.p),
  kurang: (b) => terbuka(b) && Hitung.selisih(b) > 0,
  lebih: (b) => terbuka(b) && Hitung.selisih(b) < 0,
  rak: (b) => terbuka(b) && !!Hitung.selisihTarget(b, S.konteks.bulan),
  fisik0: (b) => terbuka(b) && Hitung.penanda(b, S.konteks.bulan).includes('fisik_kosong'),
  fisik: (b) => terbuka(b) && !UJI_SARAN.fisik0(b) && Hitung.penanda(b, S.konteks.bulan).includes('fisik_bawah'),
  masa: (b) => lewatMasa(b),
  dekat: (b) => terbuka(b) && alokasiSub(b).some(([a, k]) => !!k.selesai && Number(a.fisik || 0) < 100 && k.selesai >= S.konteks.tanggal && selisihHari(S.konteks.tanggal, k.selesai) <= MASA_DEKAT),
  bayar: (b) => terbuka(b) && alokasiSub(b).some(([a, k]) => Number(a.fisik || 0) >= 100 && Hitung.sen(a.pembayaran) < nilaiAlokasi(a, k)),
  lama: (b) => terbuka(b) && !!b.lp && !!S.konteks.waktuSpjf && b.lp.w < S.konteks.waktuSpjf && Hitung.fisik(b) < 99.995 && !['kurang', 'lebih', 'rak', 'fisik0', 'fisik'].some((k) => UJI_SARAN[k](b)),
  serap: (b) => b.p > 0 && ada(b.sj) && !!b.rb && (Hitung.rak(b, S.konteks.bulan) - b.sj) / b.p * 100 > SERAP_TERTINGGAL,
  sp2d: (b) => sp2dSiap() && terbuka(b) && belumSp2d(b) > 0,
  blud: (b) => b.bm === 'luar' && !b.kc && !!S.konteks.posisiSpjf && (!b.bt || b.bt < S.konteks.posisiSpjf),
  tanpaRak: (b) => b.p > 0 && !!S.konteks.batchRak && !b.rb,
  tanpaSpjf: (b) => b.p > 0 && !!S.konteks.batchSpjf && !ada(b.sj)
};
/** Judul tiap uji: [kalimat sesudah jumlah, saran untuk Operator, saran untuk Admin]. */
const KATA_SARAN = {
  rk: ['perlu dicocokkan dengan DPA baru', 'Buka subkegiatannya, pasangkan rincian lama dengan rincian baru, lalu simpan. Isian lama ikut pindah sesuai pasangannya.', 'Ingatkan Operator untuk mencocokkan rincian lama dengan DPA baru. Angkanya belum dihitung sampai selesai dicocokkan.'],
  pagu: ['terkunci karena DPA baru belum terbit', 'Belum bisa diisi. Minta Administrator menerbitkan DPA yang sesuai dengan pagu terbaru.', 'Unggah dan terbitkan DPA yang pagunya sama dengan pagu revisi aktif, supaya Operator bisa mengisi lagi.'],
  dpa: ['belum memiliki DPA aktif', 'Belum bisa diisi. Minta Administrator menerbitkan DPA-nya.', 'Unggah DPA-nya, periksa rinciannya, lalu terbitkan supaya Operator bisa mulai mengisi.'],
  draf: ['memiliki isian yang belum disimpan', 'Isian ini baru ada di perangkat Anda. Buka kembali, periksa, lalu tekan Simpan RFK.', ''],
  kosong: ['belum memiliki laporan', 'Isi fisik, realisasi, dan keterangannya, lalu tekan Simpan RFK. Mulai dari pagu yang paling besar.', 'Ingatkan Operator unitnya. Sebelum diisi, fisik dan keuangannya dihitung nol pada dashboard.'],
  lebihPagu: ['memiliki realisasi melebihi pagu', 'Periksa jumlah angka nol dan pembayaran yang tercatat dua kali.', 'Minta Operator memeriksa angka yang salah ketik atau tercatat dua kali.'],
  spjfPagu: ['memiliki SPJF melebihi pagu', '', 'Periksa berkas SPJF yang diimpor dan pagu revisi aktif. Salah satunya kemungkinan belum yang terbaru.'],
  kurang: ['realisasinya masih kurang dari SPJF', 'Tambahkan pembayaran yang belum tercatat menurut SPM atau SP2D pada rekening yang ditandai kurang.', 'Minta Operator menambahkan pembayaran yang belum tercatat menurut SPM atau SP2D.'],
  lebih: ['realisasinya melebihi SPJF', 'Periksa pembayaran yang tercatat dua kali atau salah rekening. Bila SP2D-nya baru terbit, tunggu SPJF berikutnya.', 'Impor SPJF terbaru lebih dahulu. Bila masih berbeda, minta Operator memeriksa pembayaran ganda atau salah rekening.'],
  rak: ['targetnya berbeda dari RAK', 'Sesuaikan target tiap rekening dengan RAK bulan berjalan.', 'Pastikan RAK yang aktif sudah yang terbaru, lalu minta Operator menyesuaikan targetnya.'],
  fisik0: ['sudah ada realisasi keuangan, tetapi fisiknya 0%', 'Isi persentase fisiknya sesuai kemajuan pekerjaan di lapangan.', 'Minta Operator mengisi fisiknya sesuai kemajuan di lapangan.'],
  fisik: ['fisiknya lebih rendah dari keuangan', 'Perbarui fisiknya. Bila memang benar, misalnya karena uang muka, jelaskan pada keterangan.', 'Minta Operator memperbarui fisik, atau menjelaskan penyebabnya pada keterangan.'],
  masa: ['memiliki kontrak yang lewat masa pelaksanaan, tetapi fisiknya belum 100%', 'Perbarui fisiknya bila sudah selesai. Bila ada perpanjangan, ubah tanggal selesai pada data kontraknya.', 'Minta Operator memperbarui fisik atau tanggal selesai kontraknya. Tanyakan kendalanya bila pekerjaan memang terlambat.'],
  dekat: [`memiliki kontrak yang berakhir dalam ${MASA_DEKAT} hari, tetapi fisiknya belum 100%`, 'Pastikan pekerjaan selesai tepat waktu. Bila perlu perpanjangan, siapkan addendum sebelum masa kontrak habis.', 'Pantau penyelesaiannya bersama unit terkait sebelum masa kontrak habis.'],
  bayar: ['memiliki kontrak yang fisiknya 100%, tetapi belum dibayar penuh', 'Periksa apakah tagihan atau retensinya masih berjalan. Catat pembayarannya setelah SP2D terbit.', 'Tanyakan kepada unit terkait apakah tagihan atau retensinya masih berjalan.'],
  lama: ['terakhir disimpan sebelum SPJF terbaru masuk', 'Angkanya masih cocok. Periksa apakah fisik dan keterangannya perlu diperbarui.', 'Angkanya masih cocok. Fisik dan keterangannya mungkin perlu diperbarui Operator.'],
  serap: [`penyerapannya tertinggal lebih dari ${SERAP_TERTINGGAL} poin dari RAK`, 'Tuliskan kendala dan rencana percepatannya pada keterangan, supaya pimpinan mengetahui penyebabnya.', 'Bahas kendalanya dengan unit terkait, mulai dari yang pagunya paling besar.'],
  sp2d: ['memiliki pembayaran SP2D yang belum dipilih', 'Buka laporannya, tekan Cocokkan otomatis, periksa hasilnya, lalu Simpan RFK. Yang tidak ditemukan pasangannya dipilih sendiri.', 'Minta Operator menekan Cocokkan otomatis di laporannya, memeriksa hasilnya, lalu menyimpan.'],
  blud: ['nilai BLUD-nya lebih lama dari posisi SPJF', 'Perbarui nilai kumulatif dan tanggal posisinya pada menu BLUD.', 'Perbarui nilainya pada menu BLUD, atau minta unitnya mengisi.'],
  tanpaRak: ['tidak ditemukan pada RAK', '', 'Periksa kode subkegiatan pada berkas RAK, lalu impor ulang. Tanpa RAK, targetnya tidak punya pembanding.'],
  tanpaSpjf: ['tidak ditemukan pada SPJF', '', 'Wajar bila belum ada realisasi. Bila sudah ada, periksa kode subkegiatan pada berkas SPJF.']
};
/** Urutan dan golongan: 1 = kerjakan dahulu, 2 = sebaiknya diperiksa, 3 = informasi. */
const SARAN_PERAN = {
  OPERATOR: { draf: 1, rk: 1, kosong: 1, lebihPagu: 1, kurang: 1, lebih: 1, fisik0: 1, masa: 1, sp2d: 2, rak: 2, fisik: 2, dekat: 2, bayar: 2, blud: 2, pagu: 3, dpa: 3, serap: 3, lama: 3 },
  ADMIN: { pagu: 1, dpa: 1, spjfPagu: 1, rk: 1, kosong: 1, lebihPagu: 1, kurang: 1, lebih: 1, masa: 1, fisik0: 2, rak: 2, fisik: 2, sp2d: 2, tanpaRak: 2, dekat: 2, bayar: 2, blud: 2, serap: 3, tanpaSpjf: 3 },
  KEPALA: { rk: 1, pagu: 1, kosong: 1, kurang: 1, lebih: 1, masa: 1, rak: 2, dekat: 2, serap: 3 },
  PIMPINAN: { rk: 1, pagu: 1, kosong: 1, kurang: 1, lebih: 1, rak: 2, serap: 3 }
};
SARAN_PERAN.SUBADMIN = SARAN_PERAN.ADMIN;
const IKON_SARAN = { draf: 'edit_note', kosong: 'edit_note', rk: 'sync', pagu: 'lock', dpa: 'folder_open', masa: 'calendar_month', dekat: 'calendar_month', bayar: 'payments', sp2d: 'payments', blud: 'account_balance_wallet', serap: 'monitoring', lama: 'history' };
const adminSaran = () => ['ADMIN', 'SUBADMIN'].includes(S.saya.peran);
/** Kontrak ikut dimuat bersama isian. Admin baru dihitung bila isian semua subkegiatan sudah dimuat, supaya jumlahnya tidak sebagian. */
const kontrakSiap = () => !adminSaran() || S.sub.every((b) => b.kc || (S.paket[b.id] || {}).tanda === tandaPaket(b));
/** Sebaran per unit, terbanyak dahulu. */
function sebaran(d) {
  if (S.unit.length < 2) return ''; const n = {}; d.forEach((b) => { n[b.u] = (n[b.u] || 0) + 1; });
  const u = Object.keys(n).sort((a, b) => n[b] - n[a]), sisa = u.length - 4; return u.slice(0, 4).map((x) => `${unitSingkat(x)} ${n[x]}`).join(' · ') + (sisa > 0 ? ` · ${sisa} unit lain` : '');
}

/** Saran tentang data induk, khusus Administrator dan Subadmin. */
function saranData() {
  const k = S.konteks, A = S.saya.peran === 'ADMIN', I = A || S.saya.hakImpor, d = [], taruh = (g, i, t, s, ke, tb, r) => d.push({ g, i, t, s, ke, tb, r });
  if (!k.tahun) { if (A) taruh(1, 'calendar_month', 'Belum ada tahun anggaran aktif', 'Siapkan unit kerja, lalu buat tahun anggaran dan aktifkan revisinya.', 'tahun', 'Buka'); return d; }
  const resmi = S.arsip.filter((a) => a.sumber === 'resmi').reduce((m, a) => (a.tgl > m ? a.tgl : m), ''), tutup = tahunLewat(), umur = k.posisiSpjf ? selisihHari(k.posisiSpjf, k.tanggal) : null;
  if (I && !k.batchRak) taruh(1, 'upload_file', 'RAK belum diimpor', 'Impor Anggaran Kas dari SIPD, supaya target punya pembanding.', 'impor:RAK', 'Impor');
  if (I && !k.posisiSpjf) taruh(1, 'upload_file', 'SPJF belum diimpor', 'Impor LPJ/SPJF dari SIPD, supaya realisasi punya pembanding.', 'impor:SPJF', 'Impor');
  else if (I && umur > 0 && (tutup || umur >= UMUR_DATA)) taruh(1, 'upload_file', `SPJF terakhir masih posisi ${tgl(k.posisiSpjf)}`, `Impor LPJ/SPJF posisi ${tutup ? tgl(k.tanggal) : 'terbaru'} lebih dahulu, sebelum meminta Operator mencocokkan angkanya.`, 'impor:SPJF', 'Impor');
  if (I && S.saya.semua && sp2dSiap() && S.sub.length) {
    if (!k.batchSp2d) taruh(2, 'payments', 'SP2D belum diimpor', 'Impor "Laporan Realisasi Per Dokumen" dari SIPD, supaya Operator melihat pembayaran tiap rekening dan memilih item atau pekerjaannya.', 'impor:SP2D', 'Impor');
    else if (k.posisiSpjf && k.posisiSp2d.slice(0, 7) < k.posisiSpjf.slice(0, 7)) taruh(2, 'payments', `SP2D baru sampai ${tgl(k.posisiSp2d)}`, `SPJF sudah posisi ${tgl(k.posisiSpjf)}. Impor SP2D bulan sesudahnya supaya keduanya sebanding.`, 'impor:SP2D', 'Impor');
  }
  if (k.bedaBulan) taruh(2, 'calendar_month', `Bulan RAK (${namaBulan(k.bulan)}) berbeda dari bulan SPJF (${tgl(k.posisiSpjf)})`, A ? 'Impor SPJF bulan yang sama, atau atur Bulan RAK pada Sistem, tab Pemeliharaan.' : 'Impor SPJF bulan yang sama, atau minta Administrator mengatur Bulan RAK.', A ? 'sistem:pelihara' : '', 'Atur');
  if (!A) return d;
  const X = S.admin && S.admin.unit ? S.admin : null, adaSub = new Set(S.sub.map((b) => b.u));
  if (X) {
    const dr = X.dpa.filter((x) => x.st === 'draft' && S.sub.some((b) => b.id === x.sub)).length, op = X.pengguna.filter((u) => u.peran === 'OPERATOR' && u.st === 'aktif'), tanpa = X.unit.filter((u) => u.st === 'aktif' && adaSub.has(u.id) && !op.some((o) => o.unit === '*' || String(o.unit).split(',').includes(u.id))), baru = X.pengguna.filter((u) => u.st === 'aktif' && u.ganti);
    if (tanpa.length) taruh(1, 'settings', `${tanpa.length} unit belum memiliki Operator aktif`, 'Buat atau aktifkan akun Operatornya, supaya laporan unit itu bisa diisi.', 'sistem:pengguna', 'Atur', tanpa.slice(0, 4).map((u) => u.singkat || u.nama).join(' · ') + (tanpa.length > 4 ? ` · ${tanpa.length - 4} unit lain` : ''));
    if (dr) taruh(2, 'folder_open', `${dr} draf DPA belum diterbitkan`, 'Periksa rinciannya, lalu terbitkan. Draf belum dipakai pada laporan.', 'dpa:unggah', 'Periksa');
    if (baru.length) taruh(3, 'lock_reset', `${baru.length} akun masih memakai kata sandi awal`, 'Minta pemiliknya masuk dan mengganti kata sandi. Nonaktifkan akun yang tidak dipakai.', 'sistem:pengguna', 'Lihat', baru.slice(0, 3).map((u) => u.nama).join(' · ') + (baru.length > 3 ? ` · ${baru.length - 3} akun lain` : ''));
  }
  if (tutup) taruh(2, 'inventory_2', `Tahun anggaran ${k.tahun} sudah berakhir`, resmi === k.tanggal ? `Arsip ${tgl(resmi)} sudah disimpan. Bila laporan berubah sesudahnya, simpan lagi sebelum mengaktifkan tahun ${+k.tahun + 1}.` : `Urutannya: impor SPJF ${tgl(k.tanggal)}, selesaikan semua laporan, simpan arsip, baru aktifkan tahun ${+k.tahun + 1}.`, 'ringkasan', 'Buka');
  else if (S.sub.length && (!resmi || selisihHari(resmi, k.tanggal) >= UMUR_DATA)) taruh(3, 'inventory_2', resmi ? `Arsip terakhir ${tgl(resmi)}` : 'Belum ada arsip periode', 'Tekan Simpan Periode Hari Ini setelah laporan selesai, supaya grafik bulanan dan riwayatnya lengkap.', 'ringkasan', 'Buka');
  return d;
}
function pemberitahuan() {
  const d = [], k = S.konteks, p = S.saya.peran, A = adminSaran(), O = p === 'OPERATOR', kon = kontrakSiap();
  if (k.maintenance) d.push({ g: 1, i: 'build', t: 'Portal sedang dalam pemeliharaan', s: p === 'ADMIN' ? 'Operator belum bisa menyimpan. Matikan Maintenance Mode setelah pekerjaan selesai.' : O ? 'Penyimpanan dihentikan sementara. Coba simpan lagi setelah pemeliharaan selesai.' : 'Penyimpanan dihentikan sementara.', ke: p === 'ADMIN' ? 'sistem:pelihara' : '', tb: 'Buka' });
  if (A) d.push(...saranData());
  else if (k.bedaBulan) d.push({ g: 3, i: 'calendar_month', t: `Bulan RAK (${namaBulan(k.bulan)}) berbeda dari bulan SPJF (${tgl(k.posisiSpjf)})`, s: O ? 'Selisih target dan realisasi bisa berubah setelah Administrator mengimpor data terbaru.' : '' });
  if (k.tahun) Object.entries(SARAN_PERAN[p] || {}).forEach(([u, g]) => {
    if (['masa', 'dekat', 'bayar', 'sp2d'].includes(u) && !kon) return; if (u === 'blud' && O && !S.unit.some((x) => x.b)) return;
    const x = S.sub.filter(UJI_SARAN[u]); if (!x.length) return; const K = KATA_SARAN[u], beda = u === 'kurang' || u === 'lebih' ? 'Selisih ' + singkat(Math.abs(x.reduce((a, b) => a + Hitung.selisih(b), 0))) : '';
    d.push({ g, u, n: x.length, i: IKON_SARAN[u] || (g === 1 ? 'error' : 'warning'), t: `${x.length} subkegiatan ${K[0]}`, s: O ? K[1] : A ? K[2] : '', r: [beda, sebaran(x)].filter(Boolean).join('. '), ke: 'uji:' + u, tb: O && g < 3 && x.length === 1 && u !== 'blud' ? 'Kerjakan' : 'Lihat' });
  });
  if (O && tahunLewat() && S.sub.some((b) => !b.kc)) d.push({ g: 3, i: 'inventory_2', t: `Tahun anggaran ${k.tahun} sudah berakhir`, s: 'Lengkapi pembayaran, fisik, dan keterangan sampai 31 Desember sebelum Administrator menyimpan arsip akhir tahun.' });
  return d.sort((a, b) => a.g - b.g);
}

/* ---------- Panel ---------- */
const GOLONGAN = { 1: 'Kerjakan dahulu', 2: 'Sebaiknya diperiksa', 3: 'Informasi' };
function isiSaranPanel() {
  const d = pemberitahuan(), A = adminSaran(), w = S.sub.filter((b) => Hitung.sen(b.p) || Hitung.lapor(b)), jam = new Date(S.waktu || Date.now()).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const ukur = (t, n) => h`<div><dt>${t}</dt><dd>${n} <small>dari ${w.length}</small></dd>${batang(w.length ? n / w.length * 100 : 0)}</div>`;
  return h`${w.length ? h`<dl class="saran-ukur">${ukur('Terisi', w.filter(Hitung.lapor).length)}${ukur('Cocok SPJF', w.filter((b) => Hitung.selisih(b) === 0).length)}${ukur('Cocok RAK', w.filter((b) => Hitung.selisihTarget(b, S.konteks.bulan) === 0).length)}</dl>` : ''}
  ${A && teksPengingat() ? h`<div class="saran-ingat"><p><b>Pengingat untuk Operator</b><small>Daftar tugas tiap unit, siap ditempel ke WhatsApp.</small></p>${tombol('Salin', 'saranSalin', { i: 'content_copy' })}</div>` : ''}
  ${[1, 2, 3].map((g) => { const x = d.filter((y) => y.g === g); return x.length ? h`<section><h3>${GOLONGAN[g]} <span>${x.length}</span></h3><ul class="daftar-pemberitahuan g${g}">${x.map((y) => h`<li>${ik(y.i)}<div><b>${y.t}</b>${y.s ? h`<p>${y.s}</p>` : ''}${y.r ? h`<small>${y.r}</small>` : ''}</div>${y.ke ? tombol(y.tb, 'lihatPemberitahuan', { id: y.ke }) : ''}</li>`)}</ul></section>` : ''; })}
  ${d.some((y) => y.g < 3) ? '' : h`<div class="kosong">${ik('check_circle')}<p>Tidak ada yang perlu dikerjakan sekarang.</p></div>`}
  <p class="saran-waktu">${ik('sync', 'kecil')}Data pukul ${jam}. Daftar ini diperbarui sendiri selama aplikasi terbuka.</p>`;
}
/** Perbarui angka pada lonceng, dan isi panel bila sedang terbuka. */
function segarkanSaran() {
  const L = $('#lonceng'); if (!L || !S.saya) return; const n = pemberitahuan().filter((x) => x.g < 3).length; L.classList.toggle('ada', n > 0); L.dataset.n = n; L.setAttribute('aria-label', n ? `Pemberitahuan, ${n} hal perlu diperhatikan` : 'Pemberitahuan');
  const P = $('#panel-saran'); if (!P) return; const a = document.activeElement, f = P.contains(a) ? `[data-klik="${a.dataset.klik}"]` + (a.dataset.id ? `[data-id="${CSS.escape(a.dataset.id)}"]` : '') : ''; P.innerHTML = isiSaranPanel(); if (f && $(f, P)) $(f, P).focus({ preventScroll: true });
}
AKSI.lonceng = () => {
  lapis(h`<div class="lapis-isi" id="panel-saran">${isiSaranPanel()}</div>`, { judul: 'Pemberitahuan dan Saran', drawer: true, lebar: 480 });
  if (Date.now() - (S.waktu || 0) > 20000) segarkan({ latar: true }); if (S.saya.peran === 'ADMIN') adminMuat().then(segarkanSaran).catch(() => {});
};
/** Buka halaman lalu gulir ke daftarnya, karena di ponsel daftar berada jauh di bawah kartu angka. */
const keDaftar = (x) => { const gulir = () => { const t = $('.pita-saran'); if (t) t.scrollIntoView(); }; if (location.hash === '#/' + x) { ke(x); gulir(); } else { window.addEventListener('hashchange', gulir, { once: true }); ke(x); } };
AKSI.lihatPemberitahuan = (e) => {
  const [t, x] = e.dataset.id.split(':'), p = S.saya.peran; tutupLapis();
  if (t === 'impor') { const f = FI(); if (!f.p && !f.proses && f.tab !== x) { f.tab = x; f.d = null; } return ke('impor'); }
  if (t === 'dpa') { const f = FD(); f.tab = x; return ke('dpa'); }
  if (t === 'sistem') { S.f.sistem = { ...S.f.sistem, tab: x, stat: null, log: null }; return ke('sistem'); }
  if (t !== 'uji') return ke(t);
  if (x === 'blud' && (p === 'OPERATOR' || adminSaran())) return ke('blud');
  if (adminSaran() && ['dpa', 'pagu'].includes(x)) { Object.assign(FD(), { tab: 'status', kurang: true, unit: '', hal: 1 }); return ke('dpa'); }
  if (p === 'OPERATOR') { const d = S.sub.filter(UJI_SARAN[x]); S.f.laporan = { saran: x }; return keDaftar(d.length === 1 ? 'isi/' + d[0].id : 'laporan'); }
  if (adminSaran()) { S.f.sub = { saran: x }; return keDaftar('subkegiatan'); }
  ke(p === 'KEPALA' ? 'unit' : 'pimpinan');
};
/** Pita di atas daftar yang sedang disaring dari panel. */
const pitaSaran = (f) => (f.saran ? h`<div class="pita-saran">${banner('biru', 'info', h`<b>Hanya subkegiatan yang ${KATA_SARAN[f.saran][0]}</b><br>${KATA_SARAN[f.saran][S.saya.peran === 'OPERATOR' ? 1 : 2]}`, tombol('Tampilkan semua', 'saranHapus'))}</div>` : '');
AKSI.saranHapus = () => { ['laporan', 'sub'].forEach((k) => { if (S.f[k]) Object.assign(S.f[k], { saran: '', hal: 1 }); }); gambar(); };

/* ---------- Pengingat untuk Operator ---------- */
function teksPengingat() {
  const k = S.konteks, jenis = ['rk', 'kosong', 'lebihPagu', 'kurang', 'lebih', 'rak', 'fisik0', 'fisik'];
  const isi = S.unit.map((u) => { const d = S.sub.filter((b) => b.u === u.id), x = jenis.map((j) => [d.filter(UJI_SARAN[j]).length, KATA_SARAN[j][0]]).filter((y) => y[0]); return x.length ? `*${u.n}*\n${x.map((y) => `- ${y[0]} subkegiatan ${y[1]}`).join('\n')}` : ''; }).filter(Boolean);
  return isi.length ? `Pengingat pengisian E-RFK ${k.tahun}\nPosisi SPJF ${k.posisiSpjf ? tgl(k.posisiSpjf) : 'belum diimpor'}, RAK ${k.bulan ? BULAN[k.bulan - 1] : 'belum berjalan'}\n\n${isi.join('\n\n')}\n\nMohon dilengkapi melalui E-RFK${/^https/.test(location.protocol) ? ': ' + location.origin + location.pathname : '.'}` : '';
}
AKSI.saranSalin = async () => {
  const t = teksPengingat(); try { await navigator.clipboard.writeText(t); toast('Pengingat disalin. Tempel di grup WhatsApp Operator.'); } catch (e) { lapis(h`<div class="lapis-isi"><p>Salin teks berikut.</p><textarea rows="14" readonly aria-label="Pengingat untuk Operator">${t}</textarea></div>`, { judul: 'Pengingat untuk Operator', lebar: 520 }); $('#lapis textarea').select(); }
};
