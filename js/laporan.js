/* LAPORAN — daftar subkegiatan, formulir isian, kontrak, pemeriksaan, dan rekonsiliasi DPA. */
'use strict';
const petaIsian = (d) => Object.fromEntries((d || []).map((i) => [i.id, { ...i }]));
const hitungPaket = (p) => Hitung.laporan({ rincian: p.rincian, isian: petaIsian(p.isian), alokasi: p.alokasi, kontrak: S.kontrak, rakRek: p.rakRek, rakTotal: p.rakTotal, spjfRek: p.spjfRek });

/* ---------- Daftar kerja Operator ---------- */
const TUGAS = { rk: 'Cocokkan DPA baru', kosong: 'Belum diisi', sj: 'Realisasi belum sesuai SPJF', rak: 'Target belum sesuai RAK', fisik: 'Fisik belum menyusul SPJF terbaru' };
/** Yang masih perlu dikerjakan pada satu subkegiatan. Subkegiatan yang terkunci atau sedang disimpan tidak dihitung. */
function tugas(b) {
  if (b.kc || S.simpan[b.id]) return []; if (b.rk) return ['rk']; if (!b.lp) return ['kosong']; const k = S.konteks;
  return [Hitung.selisih(b) && 'sj', Hitung.selisihTarget(b, k.bulan) && 'rak', k.waktuSpjf && b.lp.w < k.waktuSpjf && Hitung.penanda(b, k.bulan).includes('fisik_bawah') && 'fisik'].filter(Boolean);
}
const daftarTugas = () => { const u = (S.f.laporan || {}).unit; return S.sub.filter((b) => (!u || b.u === u) && tugas(b).length); };
/** Subkegiatan berikutnya yang masih perlu dikerjakan sesudah `id`, mengikuti urutan daftar. */
const tugasLanjut = (id) => { const d = daftarTugas().filter((b) => b.id !== id), i = S.sub.findIndex((b) => b.id === id); return { n: d.length, b: d.find((b) => S.sub.indexOf(b) > i) || d[0] }; };
function kartuTugas() {
  if (S.saya.peran !== 'OPERATOR' || !S.sub.some((b) => !b.kc)) return ''; const d = daftarTugas(), f = S.f.laporan, jml = {}; d.forEach((b) => tugas(b).forEach((t) => { jml[t] = (jml[t] || 0) + 1; }));
  if (!d.length) return h`<div class="d-tugas beres">${ik('check_circle')}<div><b>Semua laporan sudah sesuai</b><small>Tidak ada subkegiatan yang perlu dikerjakan. Realisasi sama dengan SPJF dan target sama dengan RAK.</small></div></div>`;
  return h`<div class="d-tugas">${ik('edit_note')}<div><b>${d.length} subkegiatan perlu dikerjakan</b><p>${Object.keys(TUGAS).filter((t) => jml[t]).map((t) => h`<button type="button" class="chip-btn" data-klik="tugasSaring" data-id="${t}" aria-pressed="${f.tugas === t}">${TUGAS[t]} <b>${jml[t]}</b></button>`)}</p></div>${tombol('Mulai kerjakan', 'tugasMulai', { i: 'arrow_forward', k: 'kuning' })}</div>`;
}
AKSI.tugasSaring = (e) => { const f = S.f.laporan; f.tugas = f.tugas === e.dataset.id ? '' : e.dataset.id; f.saran = ''; f.hal = 1; gambar(); };
AKSI.tugasMulai = () => { tutupLapis(); const f = S.f.laporan.tugas, d = daftarTugas().filter((b) => !f || tugas(b).includes(f)); if (d.length) ke('isi/' + d[0].id); };
AKSI.berikutnya = () => { const M = S.M, id = M.b.id; if (M.kotor && !AKSI.simpanRfk()) return; const b = tugasLanjut(id).b; if (b) ke('isi/' + b.id); else ke('laporan'); };

/* ---------- Daftar subkegiatan ---------- */
const PER_L = 20;
function saringLap() { const f = S.f.laporan = S.f.laporan || {}; return S.sub.filter((b) => (!f.saran || UJI_SARAN[f.saran](b)) && (!f.unit || b.u === f.unit) && cocokCari(b, f.q) && (!f.tugas || tugas(b).includes(f.tugas)) && (!f.st || Hitung.status(b) === f.st) && (!f.tanda || (f.tanda === 'selisih' ? !!Hitung.selisih(b) : f.tanda === 'masa' ? lewatMasa(b) : f.tanda === 'dev5' ? devSub(b) !== null && Math.abs(devSub(b)) > 5 : Hitung.penanda(b, S.konteks.bulan).includes(f.tanda)))); }
const devSub = (b) => { const f = Hitung.fisik(b), t = Hitung.rak(b, S.konteks.bulan); return f === null || t === null || !b.p ? null : f - t / b.p * 100; };
HAL.laporan = {
  judul: () => 'Daftar Subkegiatan',
  isi() {
    if (!S.konteks.tahun) return belumTahun(); const f = S.f.laporan = S.f.laporan || {}, d = saringLap().sort((x, y) => !x.p - !y.p), hal = Math.min(f.hal || 1, Math.max(1, Math.ceil(d.length / PER_L))), a = isianAgg(Hitung.agregat(S.sub.filter((b) => !f.unit || b.u === f.unit), S.konteks.bulan));
    return h`${S.konteks.maintenance ? banner('kuning', 'build', 'Portal sedang dalam pemeliharaan. Penyimpanan dihentikan sementara.') : ''}${peringatanBulan()}${S.unit.length > 1 ? h`<div class="segmen" role="group" aria-label="Unit"><button type="button" data-klik="lapUnit" data-id="" aria-pressed="${!f.unit}">Semua unit saya</button>${S.unit.map((u) => h`<button type="button" data-klik="lapUnit" data-id="${u.id}" aria-pressed="${f.unit === u.id}">${u.s}</button>`)}</div>` : ''}
    <div class="d-tiga">${kartuPagu(a, S.unit.length === 1 ? S.unit[0].n : f.unit ? unitNama(f.unit) : 'Semua unit saya')}${kartuFisik(a)}${kartuUang(a)}</div>
    ${ajakPanduan()}${kartuBagi()}${kartuTugas()}${pitaSaran(f)}
    ${panelPenuh('laporan', 'Daftar Subkegiatan', h`<span class="chip">${d.length} subkegiatan</span>`, '', h`<div class="saring dalam"><label class="cari">${ik('search')}<input name="q" value="${f.q || ''}" data-ubah="lapCari" placeholder="Cari kode atau nama subkegiatan" aria-label="Cari subkegiatan"></label>${pilihan('saring', [['', 'Tampilkan semua'], ...Object.keys(STATUS).map((k) => ['st:' + k, STATUS[k][0]]), ['tanda:selisih', 'Realisasi belum sesuai SPJF'], ['tanda:target_beda', 'Target belum sesuai RAK'], ['tanda:dev5', 'Deviasi fisik > 5'], ['tanda:masa', 'Kontrak lewat masa pelaksanaan'], ['tanda:fisik_bawah', 'Fisik di bawah keuangan'], ['tanda:tanpa_keterangan', 'Keterangan belum diisi']], f.st ? 'st:' + f.st : f.tanda ? 'tanda:' + f.tanda : '', { ubah: 'lapSaring', label: 'Saring subkegiatan' })}<span class="regang"></span>${tombol('Isi dari Excel', 'manualBuka', { i: 'upload_file', mati: !!S.konteks.maintenance })}${tombol('Unduh RFK', 'rfkDetail', { i: 'download' })}</div>
    ${tabel([...kolomSub(true), { t: 'Status', f: stLencana }, { t: 'Aksi', k: 'tengah', f: (b) => { const isi = S.saya.peran === 'OPERATOR' && !b.kc, draf = S.draf[b.id] && !S.simpan[b.id]; return tombol(!isi ? 'Lihat' : draf ? 'Lanjutkan' : b.lp ? 'Ubah' : 'Isi', 'ke', { id: 'isi/' + b.id, i: isi ? 'edit' : 'visibility', k: isi && (draf || !b.lp) ? 'utama' : 'halus' }); } }], d.slice((hal - 1) * PER_L, hal * PER_L), { klik: 'bukaIsi', kartu: 1, nama: 'Daftar subkegiatan', kosong: kosong('Tidak ada subkegiatan yang cocok dengan saringan.') })}${halaman(d.length, hal, PER_L, 'lapHal')}`)}`;
  }
};
AKSI.bukaIsi = (e) => ke('isi/' + e.dataset.id); AKSI.lapUnit = (e) => { S.f.laporan.unit = e.dataset.id; S.f.laporan.hal = 1; gambar(); }; AKSI.lapHal = (e) => { S.f.laporan.hal = +e.dataset.id; gambar(); window.scrollTo(0, 0); };
UBAH.lapCari = tunda((e) => { S.f.laporan.q = e.value; S.f.laporan.hal = 1; gambar(); }, 120); UBAH.lapSaring = (e) => { const [k, v] = e.value.split(':'); Object.assign(S.f.laporan, { st: '', tanda: '', saran: '', hal: 1 }, k ? { [k]: v } : {}); gambar(); };

/** Kontrak yang dihitung, tanggal selesainya sudah lewat, dan fisiknya belum 100%. */
const kontrakLewat = (a, K) => { const k = K[a.id_kontrak]; return !!k && a.ikut && Hitung.kontrakDihitung(k) && !!k.selesai && k.selesai < S.konteks.tanggal && Number(a.fisik || 0) < 100; };
const lewatMasa = (b) => !b.kc && !b.rk && ((S.paket[b.id] || {}).alokasi || []).some((a) => kontrakLewat(a, S.kontrak));

/* ---------- Draf lokal ---------- */
S.draf = {};
async function pulihkanDraf() { S.draf = (await IDB.ambil('draf|' + S.saya.id)) || {}; if (Object.keys(S.draf).length) { const M = S.M; if (M && !M.kotor && S.draf[M.b.id]) { S.M = null; } gambarUlang(); } }
const tulisDraf = () => S.saya && IDB.taruh('draf|' + S.saya.id, S.draf);
function simpanDraf(segera) { const M = S.M; if (!M || !M.kotor || M.baca) return; S.draf[M.b.id] = { isian: M.isian, alokasi: M.alokasi, kontrakUbah: M.kontrakUbah, pilih: M.pilih, ket: M.ket, versi: M.versi, id_dpa: M.id_dpa, w: Date.now() }; if (segera) tulisDraf(); else tulisDrafNanti(); }
const tulisDrafNanti = tunda(tulisDraf, 700);
function hapusDraf(id) { delete S.draf[id]; tulisDraf(); }

/* ---------- Formulir ---------- */
function buatM(b, p) {
  const M = { b, p, tanda: p.tanda, versi: p.lap ? p.lap.versi : 0, id_dpa: p.dpa ? p.dpa.id : '', isian: petaIsian(p.isian), alokasi: p.alokasi.map((a) => ({ ...a })), kontrakUbah: {}, pilih: (p.pilih || []).map((x) => ({ ...x })), ket: p.lap ? p.lap.ket : '', kotor: false, salah: {}, tutup: {}, q: '', baca: S.saya.peran !== 'OPERATOR' || !!b.kc || S.konteks.maintenance };
  const d = S.draf[b.id]; if (d && !M.baca) { if (d.versi === M.versi && d.id_dpa === M.id_dpa) { Object.assign(M, { isian: d.isian, alokasi: d.alokasi, kontrakUbah: d.kontrakUbah, pilih: d.pilih || M.pilih, ket: d.ket, kotor: true, pulih: true }); } else { M.drafLama = d; hapusDraf(b.id); } }
  return (S.M = M);
}
const kontrakM = () => ({ ...S.kontrak, ...S.M.kontrakUbah });
const hitungM = () => { const M = S.M; M.h = Hitung.laporan({ rincian: M.p.rincian, isian: M.isian, alokasi: M.alokasi, kontrak: kontrakM(), rakRek: M.p.rakRek, rakTotal: M.p.rakTotal, spjfRek: M.p.spjfRek }); hitungSp2d(M); return M.h; };
const isianM = (id, M = S.M) => M.isian[id] || (M.isian[id] = { id, ts: 'rak', rs: 'spjf', cf: '', f: null, v: null, vt: null, s: '', c: '' });
HAL.isi = {
  judul: (r) => { const b = S.sub.find((x) => x.id === r.id); return b && b.rk ? 'Rekonsiliasi Revisi DPA' : 'Laporan Pekerjaan'; }, menu: () => ({ OPERATOR: 'laporan', KEPALA: 'unit' }[S.saya.peran] || 'subkegiatan'), sempit: true,
  tahan: () => S.M && S.M.kotor && S.r && S.r.h === 'isi' && S.M.b.id === S.r.id,
  isi(r) {
    const b = S.sub.find((x) => x.id === r.id); if (!b) return kartu('', kosong('Subkegiatan tidak ditemukan pada revisi aktif.'));
    const p = S.paket[b.id], siap = p && (p.tanda === tandaPaket(b) || S.simpan[b.id]), M = S.M;
    if (!siap && !(M && M.b.id === b.id && M.kotor)) { S.M = null; return h`${kepalaIsi(b)}${kartu('', h`${muatBesar('Membuka laporan', 'Mengambil rincian DPA, isian, kontrak, RAK, dan SPJF')}<div class="rangka tinggi"></div><div class="rangka"></div><div class="rangka"></div>`)}`; }
    if (b.rk) return halRekon(b, p);
    if (!M || M.b.id !== b.id || (!M.kotor && !S.simpan[b.id] && M.tanda !== p.tanda)) buatM(b, p); else M.b = b;
    return halIsi();
  },
  async siap(r) { const b = S.sub.find((x) => x.id === r.id); if (!b || S.simpan[b.id] || (S.M && S.M.b.id === b.id && S.M.kotor)) return; const p = S.paket[b.id]; if (p && p.tanda === tandaPaket(b)) return; try { await ambilPaket([b.id]); if (S.r.h === 'isi' && S.r.id === b.id) gambar(); } catch (e) { if (S.r.id === b.id && e.kode !== 'SESI') isiHalaman(h`${kepalaIsi(b)}${banner('merah', 'cloud_off', e.message, tombol('Coba lagi', 'ke', { id: 'isi/' + b.id }))}`); } }
};
const asalDaftar = () => ({ OPERATOR: ['laporan', 'Daftar subkegiatan'], KEPALA: ['unit', 'Dashboard Unit'] }[S.saya.peran] || ['subkegiatan', 'RFK per Subkegiatan']);
const kepalaIsi = (b, k) => h`<div class="kepala-isi">${tombol(asalDaftar()[1], 'ke', { id: asalDaftar()[0], i: 'chevron_left' })}<h2><span class="kode">${b.k}</span> ${b.n}</h2><span id="st-isi">${stLencana(b)}</span><span class="regang"></span>${k || ''}</div>`;
function stripAngka() {
  const M = S.M, t = M.h.total, s0 = (v) => (ada(v) ? Hitung.sen(v) : null), rk = s0(M.p.rakTotal), sj = s0(M.p.spjf), dT = rk === null ? null : rk - t.target, dR = sj === null ? null : sj - t.real, teks = (d) => (d === null ? KOSONG : d ? `${rps(Math.abs(d))} (${d > 0 ? 'Kurang' : 'Lebih'})` : 'Cocok');
  if (S.penuh) { const saring = (j, nama) => { const n = Object.keys(M.h[BANDING[j][1]] || {}).length ? jumlahBeda(j) : 0, aktif = M.beda === j; return n || aktif ? h`${nama} <button type="button" class="beda" data-klik="saringBeda" data-id="${j}" aria-pressed="${aktif}" title="${aktif ? 'Tampilkan semua rekening' : 'Tampilkan hanya rekening yang belum cocok'}">${n} rekening</button>` : nama; };
    return [[saring('rk', 'Target terhadap RAK'), teks(dT), dT ? 'teks-merah' : ''], [saring('sj', 'Realisasi terhadap SPJF'), teks(dR), dR ? 'teks-merah' : ''], ['Fisik gabungan', pr(t.fisik), 'tebal']]; }
  return [['Pagu', rps(t.pagu)], ['Anggaran Kas (RAK)', rps(rk)], ['Target isian', h`${rps(t.target)}${dT === null ? '' : capBeda(dT)}`], ['SPJF', rps(sj)], ['Realisasi isian', h`${rps(t.real)}${dR === null ? '' : capBeda(dR)}`], ['Fisik gabungan', pr(t.fisik), 'tebal']];
}
const htmlStrip = () => stripAngka().map((x) => h`<div class="${x[2] || ''}"><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`);
const KUNCI_PESAN = { pagu: 'Pengisian dikunci: pagu baru sudah aktif, DPA baru belum terbit', dpa: 'DPA belum aktif. Pengisian dibuka setelah Administrator menerbitkan DPA.', nol: 'Pagu subkegiatan ini Rp 0,00 sehingga pengisian dikunci.' };
function halIsi() {
  const M = S.M, b = M.b; hitungM();
  const sal = M.alokasi.length ? tombol(M.alokasi.some((a) => !S.lipatK[a.id_rincian]) ? 'Tutup kontrak' : 'Buka kontrak', 'kontrakLipatSemua', { i: 'list_alt', judul: 'Tampilkan atau sembunyikan semua baris kontrak' }) : '', cari = h`<label class="cari">${ik('search')}<input name="cariBaris" value="${M.q}" data-ubah="cariBaris" placeholder="Cari rekening, item, kontrak, penyedia" aria-label="Cari rincian"></label>`;
  if (S.penuh && M.p.rincian.length) return halPenuh(sal, cari);
  return h`${kepalaIsi(b)}
  ${b.kc ? banner('kuning', 'lock', KUNCI_PESAN[b.kc]) : M.baca ? banner('biru', S.konteks.maintenance ? 'build' : 'visibility', S.konteks.maintenance ? 'Portal sedang dalam pemeliharaan. Formulir hanya dapat dibaca.' : 'Hanya baca. Pengisian dilakukan oleh Operator unit.') : ''}${M.pulih ? banner('biru', 'history', 'Isian yang belum disimpan sudah dipulihkan.', tombol('Buang isian ini', 'buangDraf')) : ''}${M.drafLama ? banner('kuning', 'warning', 'Data sudah diperbarui sejak draf Anda dibuat, jadi draf lama tidak dipakai. Periksa kembali isian di bawah.') : ''}${bannerSp2d()}
  ${bannerBagi()}<dl class="strip-angka" id="strip-angka">${htmlStrip()}</dl>
  ${M.p.rincian.length ? h`<div class="alat-tabel">${cari}<span id="tb-beda">${tombolBeda()}</span><span class="regang"></span>${M.baca ? '' : kunciIsi()}${sal}${tombolKolom()}<div class="ajak">${tombol('Layar penuh', 'perbesar', { i: 'fullscreen', k: 'kuning' })}</div>${tipLayar()}</div>${tabelIsi()}` : kartu('', kosong('Rincian DPA belum tersedia.'))}
  <section class="kartu ket-isi"><label class="medan"><span>Keterangan fisik dan keuangan${M.baca ? '' : h` <b class="teks-merah">*</b>`}</span><textarea name="ket" rows="3" maxlength="3000" data-ubah="ket" ${M.baca ? h`readonly` : ''}>${M.ket}</textarea></label>${saranKet()}</section>
  ${M.baca ? '' : h`<div class="kaki-isi" id="kaki-isi">${htmlKaki()}</div>`}`;
}
const kunciIsi = () => h`<p class="kunci-isi"><span>Diisi tiap bulan</span><span class="sekali">Data kontrak, klik untuk mengubah</span></p>`;
/** Satu layar penuh: satu baris di atas, tabel, lalu satu baris tombol di bawah. */
function halPenuh(sal, cari) {
  const M = S.M, b = M.b;
  return h`<div class="bar-penuh"><button type="button" class="btn" data-klik="ke" data-id="${asalDaftar()[0]}" aria-label="Kembali ke ${asalDaftar()[1]}" title="Kembali ke ${asalDaftar()[1]}">${ik('chevron_left')}</button><h2 title="${b.k} ${b.n}"><span class="kode">${b.k}</span> <span>${b.n}</span></h2><dl id="strip-angka">${htmlStrip()}</dl>${cari}${sal}${tombolKolom()}${tombol('Kecilkan', 'perbesar', { i: 'fullscreen_exit', k: 'kuning' })}</div>${tabelIsi()}
  ${S.ketBuka ? h`<section class="ket-isi"><label class="medan"><span>Keterangan fisik dan keuangan${M.baca ? '' : h` <b class="teks-merah">*</b>`}</span><textarea name="ket" rows="3" maxlength="3000" data-ubah="ket" ${M.baca ? h`readonly` : ''}>${M.ket}</textarea></label>${saranKet()}</section>` : ''}<div class="kaki-isi" id="kaki-isi">${htmlKaki()}</div>`;
}
/** Petunjuk sekali saja, sampai Operator mencoba atau menutupnya. */
const tipLihat = () => { try { return localStorage.getItem('erfk_tip_layar') === '1'; } catch (e) { return true; } }, tipTutup = () => { try { localStorage.setItem('erfk_tip_layar', '1'); } catch (e) { /* mode privat */ } };
const tipLayar = () => (tipLihat() ? '' : h`<div class="tip-layar" role="note">${ik('fullscreen')}<p><b>Isi lebih leluasa dengan Layar penuh.</b> Tabel memenuhi seluruh layar, isian tidak hilang, dan tombol Simpan tetap ada. Tekan Esc atau Kecilkan untuk kembali.</p><div>${tombol('Nanti saja', 'tipTutup')}${tombol('Coba sekarang', 'perbesar', { k: 'kuning' })}</div></div>`);
AKSI.tipTutup = () => { tipTutup(); gambar(); };
AKSI.ketBuka = () => { S.ketBuka = !S.ketBuka; gambar(); if (S.ketBuka) $('#isi [name=ket]').focus(); };
function htmlKaki() { const M = S.M, s = S.simpan[M.b.id], n = periksa().filter((x) => x.n).length + (M.ket.trim() ? 0 : 1); const L = M.baca ? { n: 0 } : tugasLanjut(M.b.id);
  return h`<p class="${s ? 'jalan' : ''}">${s ? h`${ik('sync', 'putar')}<b>Menyimpan ke server</b>` : M.kotor ? h`<i class="titik"></i>Perubahan belum disimpan` : M.versi ? h`${ik('check_circle')}Tersimpan ${tglJam(M.b.lp && M.b.lp.w)}` : 'Belum ada laporan'}</p>${S.penuh ? tombol(S.ketBuka ? 'Tutup keterangan' : M.ket.trim() ? 'Keterangan' : 'Isi keterangan', 'ketBuka', { i: 'edit_note', k: M.ket.trim() || M.baca ? '' : 'perlu' }) : ''}${M.baca ? '' : h`${tombol(`Pemeriksaan (${n})`, 'periksa')}${s ? h`<button type="button" class="btn utama sibuk" disabled>Menyimpan</button>` : tombol('Simpan RFK', 'simpanRfk', { i: 'save', k: L.n ? '' : 'utama' })}${L.n ? tombol(h`${M.kotor ? 'Simpan dan berikutnya' : 'Berikutnya'} <small>(sisa ${L.n})</small>`, 'berikutnya', { i: 'arrow_forward', k: 'utama', mati: !!s && M.kotor }) : ''}`}`; }
const teksKontrak = (id) => S.M.alokasi.filter((a) => a.id_rincian === id).map((a) => { const k = kontrakM()[a.id_kontrak]; return k && k.nomor_spk ? `${k.penyedia ? k.penyedia + ' · ' : ''}No. ${k.nomor_spk}` : ''; }).filter(Boolean);
/* ---------- Alat bantu tabel ---------- */
/** Kolom Bobot, Volume, dan Satuan disembunyikan sampai diperlukan, supaya tabel muat tanpa digeser. */
const kolomSemua = () => { try { return localStorage.getItem('erfk_kolom') === 'semua'; } catch (e) { return !!S.kolomSemua; } };
const pakaiVolume = () => S.M.h.daun.some((x) => S.M.h.nilai[x.r.id].cf === 'volume');
const ringkas = () => !kolomSemua() && !pakaiVolume();
const tombolKolom = () => (pakaiVolume() ? '' : tombol(kolomSemua() ? 'Kolom ringkas' : 'Semua kolom', 'kolomGanti', { i: 'view_column', judul: 'Kolom bobot, volume, dan satuan' }));
AKSI.kolomGanti = () => { const v = !kolomSemua(); S.kolomSemua = v; try { localStorage.setItem('erfk_kolom', v ? 'semua' : 'ringkas'); } catch (e) { /* mode privat */ } gambarTetap(); };
/** Kalimat keterangan dari angka laporan. Kalimat yang sama pada keterangan lama dikenali kembali, supaya tanggal dan angkanya tidak tertinggal. */
const kalimatKet = (t) => { const s = tglLengkap(S.konteks.posisiSpjf || S.konteks.tanggal); return t.real ? `Realisasi keuangan s.d. ${s} sebesar ${rps(t.real)} (${pr(t.pagu ? t.real / t.pagu * 100 : null)}) dan fisik ${pr(t.fisik)}.` : `Belum ada realisasi keuangan s.d. ${s}. Fisik ${pr(t.fisik || 0)}.`; };
const POLA_KET = /Realisasi keuangan s\.d\. \d{1,2} [A-Za-z]+ \d{4} sebesar Rp\s?[\d.,]+ \([\d.,]+%\) dan fisik [\d.,]+%\.|Belum ada realisasi keuangan s\.d\. \d{1,2} [A-Za-z]+ \d{4}\. Fisik [\d.,]+%\./;
const ketBaru = (ket, t) => (ket.trim() ? ket.replace(POLA_KET, () => kalimatKet(t)) : kalimatKet(t)), samaKet = (a, b) => a.replace(/\s+/g, ' ') === b.replace(/\s+/g, ' ');
const isiSaran = () => { const M = S.M, t = M.h.total; if (M.baca) return ''; if (!M.ket.trim()) return t.real ? h`Contoh: <button type="button" class="tautan" data-klik="ketPakai">${kalimatKet(t)}</button>` : ''; return samaKet(ketBaru(M.ket, t), M.ket) ? '' : h`${ik('warning', 'kecil')} Tanggal atau angka pada keterangan ini sudah lama. <button type="button" class="tautan" data-klik="ketPakai">Perbarui menjadi: ${kalimatKet(t)}</button>`; };
const saranKet = () => h`<p class="saran-ket" id="saran-ket">${isiSaran()}</p>`;
AKSI.ketPakai = () => { S.M.ket = ketBaru(S.M.ket, S.M.h.total); kotor(); gambarTetap(); };
/* ---------- Simpan banyak laporan dari satu daftar ---------- */
let CS = null;                                               // { gambar, baris: [{ b, M, pilih, st }], sibuk }
UBAH.semuaPilih = (e) => { const z = CS.baris.find((q) => q.b.id === e.dataset.id); z.pilih = e.checked; CS.gambar(); const i = $(`#semua-isi [data-id="${z.b.id}"]`); if (i) i.focus({ preventScroll: true }); };
/** Kirim isian banyak subkegiatan satu per satu. Setiap baris mempunyai ID operasi sendiri, jadi aman diulang. */
AKSI.semuaSimpan = async () => {
  const C = CS; if (!C || C.sibuk) return; const daftar = C.baris.filter((z) => z.pilih && z.st !== 'ok'); C.sibuk = true; let n = 0; const P = proses('Menyimpan laporan', '', 0), segar = () => { if (CS === C) C.gambar(); };
  for (const z of daftar) {
    const id = z.b.id, { p, h: H, isian, alokasi, ket } = z.M, op = z.op = z.op || uid(); if (S.simpan[id]) { z.st = 'Sedang disimpan dari formulir'; continue; } P.ubah(`${daftar.indexOf(z) + 1} dari ${daftar.length}: ${z.b.n}`, daftar.indexOf(z) / daftar.length * 100); z.st = 'Menyimpan'; S.simpan[id] = op; segar();
    try { const r = await api('laporan.simpan', { id_sub: id, versi: p.lap ? p.lap.versi : 0, id_dpa: p.dpa.id, keterangan: ket, isian: Object.values(isian).filter((i) => H.daun.some((x) => x.r.id === i.id)).map((i) => ({ ...i, cf: H.nilai[i.id].cf })), alokasi, kontrak: [] }, { op }); delete S.simpan[id]; terimaHasil(r); if (S.M && S.M.b.id === id) S.M = null; z.b = r.baris; z.st = 'ok'; n++; } catch (e) { delete S.simpan[id]; if (e.kode === 'SESI') return P.buang(); z.st = e.kode === 'VERSI' ? 'Data berubah, buka ulang daftar ini' : e.message; }
  }
  C.sibuk = false; if (n === daftar.length) P.selesai(`${n} laporan tersimpan`); else { P.buang(); toast(`${n} dari ${daftar.length} laporan tersimpan. Lihat keterangan pada baris yang gagal.`, 'galat'); } gambarUlang(); segar();
};

/* ---------- Item yang terlanjur terbagi otomatis ---------- */
/** Isi cepat versi 2.0.8 sampai 2.1.0 membagi SPJF rekening ke item menurut pagu. Hanya laporan yang disimpan pada masa itu yang diperiksa. */
const MASA_BAGI = ['2027-01-01T00:00', '2027-01-08T00:00'];
const masaBagi = (b) => !!b.lp && !b.kc && !b.rk && b.lp.w >= MASA_BAGI[0] && b.lp.w < MASA_BAGI[1];
/** Item satu rekening yang realisasinya sebanding dengan pagu sampai ke sennya. Yang terisi penuh tidak ikut, karena memang sama dengan pagunya. */
function itemTerbagi(H) {
  const rek = {}, o = [];
  H.daun.forEach((x) => { const n = H.nilai[x.r.id]; if (x.r.tingkat !== 'rekening' && n.rs === 'manual' && n.real > 0 && n.real < n.pagu) (rek[x.rek] = rek[x.rek] || []).push({ id: x.r.id, r: n.real, p: n.pagu }); });
  Object.values(rek).forEach((d) => { const kel = []; d.sort((a, b) => b.p - a.p).forEach((x) => { const g = kel.find((q) => Math.abs(x.r - q[0].r / q[0].p * x.p) <= 2); if (g) g.push(x); else kel.push([x]); }); kel.forEach((g) => { if (g.length > 1) g.forEach((x) => o.push(x.id)); }); });
  return o;
}
/** Kosongkan realisasi item, beserta fisiknya bila sama dengan persen keuangan hasil pembagian itu. */
function kosongkanItem(M, ids) { ids.forEach((id) => { const i = isianM(id, M), n = M.h.nilai[id]; if (n.cf === 'persen' && ada(i.f) && Math.abs(i.f - n.real / n.pagu * 100) < 0.006) i.f = null; i.rs = 'spjf'; i.r = null; delete M.salah[id + 'r']; delete M.salah[id + 'f']; }); }
const sahBagi = () => { try { return JSON.parse(localStorage.getItem('erfk_bagi_sah') || '{}'); } catch (e) { return {}; } }, hasilBagi = new WeakMap();
/** Laporan tersimpan yang itemnya terbagi otomatis dan belum dinyatakan sesuai SPM oleh Operator. */
function laporanTerbagi() {
  const sah = sahBagi();
  return S.sub.filter((b) => { const p = S.paket[b.id]; if (!masaBagi(b) || !p || p.tanda !== tandaPaket(b) || S.simpan[b.id] || S.draf[b.id] || sah[b.id] === b.lp.v) return false; if (!hasilBagi.has(p)) hasilBagi.set(p, itemTerbagi(hitungPaket(p)).length); return hasilBagi.get(p) > 0; });
}
function kartuBagi() {
  if (S.saya.peran !== 'OPERATOR' || S.konteks.maintenance) return ''; const n = laporanTerbagi().length;
  return n ? banner('kuning', 'warning', h`<b>${n} laporan berisi item yang terbagi otomatis.</b> Angkanya dari Isi cepat versi lama, bukan dari SPM atau data pencairan.`, tombol('Periksa dan kosongkan', 'bagiBuka')) : '';
}
function bagiSatu(b) {
  const p = S.paket[b.id], M = { b, p, isian: petaIsian(p.isian), alokasi: p.alokasi, salah: {} }, hit = () => { M.h = Hitung.laporan({ rincian: p.rincian, isian: M.isian, alokasi: M.alokasi, kontrak: S.kontrak, rakRek: p.rakRek, rakTotal: p.rakTotal, spjfRek: p.spjfRek }); };
  hit(); M.awal = M.h.total; const id = itemTerbagi(M.h), nama = M.h.daun.filter((x) => id.includes(x.r.id)).map((x) => h`${x.r.uraian} <span class="redup">${rps(M.h.nilai[x.r.id].real)}</span>`); kosongkanItem(M, id); hit(); M.ket = ketBaru(p.lap.ket, M.h.total); return { b, M, nama, pilih: true };
}
AKSI.bagiBuka = () => { CS = { gambar: bagiGambar, baris: laporanTerbagi().map(bagiSatu) }; bagiGambar(); };
function bagiGambar() {
  const C = CS; if (!C) return; const P = C.baris.filter((z) => z.pilih && z.st !== 'ok'), isi0 = $('#lapis .lapis-isi'), gulir = isi0 ? isi0.scrollTop : 0, sib = !!C.sibuk, sudah = C.baris.some((z) => z.st === 'ok');
  lapis(h`<div class="lapis-isi" id="semua-isi"><p>Realisasi item di bawah ini persis sebanding dengan pagunya. Item yang dikosongkan dapat diisi kembali sesuai SPM atau data pencairan. Isian lain, kontrak, dan target tidak berubah.</p>
  ${tabel([{ t: 'Subkegiatan', l: 240, f: (z) => h`<label class="cek"><input type="checkbox" data-ubah="semuaPilih" data-id="${z.b.id}" ${z.pilih ? h`checked` : ''} ${sib || z.st === 'ok' ? h`disabled` : ''}><span><small class="kode">${z.b.k}</small>${z.b.n}</span></label>${z.st === 'ok' ? lencana('Sudah dikosongkan', 'hijau', 'check_circle') : z.st ? lencana(z.st, z.st === 'Menyimpan' ? 'biru' : 'merah', z.st === 'Menyimpan' ? 'sync' : 'error') : ''}` }, { t: 'Item yang dikosongkan', l: 300, f: (z) => h`<div>${z.nama.slice(0, 4).map((n) => h`<small>${n}</small>`)}${z.nama.length > 4 ? h`<small class="redup">dan ${z.nama.length - 4} item lain</small>` : ''}</div>` }, { t: 'Realisasi', k: 'num', f: (z) => h`${rps(z.M.h.total.real)}<small>semula ${rps(z.M.awal.real)}</small>` }, { t: 'Fisik', k: 'num', f: (z) => h`${pr(z.M.h.total.fisik)}<small>semula ${pr(z.M.awal.fisik)}</small>` }, { t: 'Pilihan', l: 130, f: (z) => (z.st === 'ok' ? h`<button type="button" class="tautan" data-klik="ke" data-id="isi/${z.b.id}">Isi sekarang</button>` : sib ? '' : h`<button type="button" class="tautan" data-klik="bagiSah" data-id="${z.b.id}">Sudah sesuai SPM</button>`) }], C.baris, { kartu: 1, nama: 'Item yang terbagi otomatis', kosong: kosong('Tidak ada item yang perlu diperiksa.') })}</div><footer>${tombol(sudah && !P.length ? 'Tutup' : 'Batal', 'tutupLapis', { mati: sib })}${sudah && !P.length ? '' : tombol(sib ? 'Menyimpan' : `Kosongkan ${P.length} laporan`, 'semuaSimpan', { k: 'utama', i: 'save', mati: sib || !P.length })}</footer>`, { judul: 'Item yang terbagi otomatis', drawer: true, lebar: 1080, tutup: () => { CS = null; } }); $('#lapis .lapis-isi').scrollTop = gulir;
}
const catatSah = (b) => { const s = sahBagi(); s[b.id] = b.lp.v; try { localStorage.setItem('erfk_bagi_sah', JSON.stringify(s)); } catch (e) { /* mode privat */ } };
/** Angkanya memang sesuai pencairan: tidak ditandai lagi sampai laporannya berubah. */
AKSI.bagiSah = (e) => { const z = CS.baris.find((q) => q.b.id === e.dataset.id); catatSah(z.b); CS.baris = CS.baris.filter((q) => q !== z); gambarUlang(); if (CS.baris.length) bagiGambar(); else tutupLapis(); };
/** Penanda yang sama di dalam formulir, juga untuk draf yang belum disimpan. */
function bannerBagi() {
  const M = S.M; if (M.baca || !(M.pulih || masaBagi(M.b)) || (M.b.lp && !M.kotor && sahBagi()[M.b.id] === M.b.lp.v)) return ''; const n = itemTerbagi(M.h).length;
  return n ? banner('kuning', 'warning', h`<b>${n} item terbagi otomatis menurut pagu.</b> Kosongkan, lalu isi sesuai SPM atau data pencairan.`, tombol('Kosongkan item ini', 'bagiForm')) : '';
}
AKSI.bagiForm = () => {
  const M = S.M, id = itemTerbagi(M.h), lama = JSON.stringify(M.isian), kotor0 = M.kotor; kosongkanItem(M, id); kotor(); gambarTetap();
  toast(`${id.length} item dikosongkan. Isi sesuai SPM, lalu simpan.`, 'hijau', ['Urungkan', () => { if (S.M !== M) return; M.isian = JSON.parse(lama); M.kotor = kotor0; if (kotor0) simpanDraf(); else hapusDraf(M.b.id); gambarTetap(); }]);
};

/* Pembanding per rekening: target terhadap RAK ('rk') dan realisasi terhadap SPJF ('sj'), dengan aturan yang sama. */
const BANDING = { rk: ['RAK', 'rekT', 'target', 't', 'ts'], sj: ['SPJF', 'rek', 'real', 'r', 'rs'] };
const rekBeda = (x, j) => (S.M.h[BANDING[j][1]] || {})[x.rek] || null;
/** Rupiah di dalam tabel isian: satuannya cukup tertulis di kepala kolom. */
const rpk = (s) => (ada(s) ? n2(s / 100) : KOSONG);
const capBeda = (n, f = rps) => (n ? h`<span class="cap ${n > 0 ? 'kuning' : 'merah'}">${n > 0 ? 'Kurang' : 'Lebih'} ${f(Math.abs(n))}</span>` : h`<span class="cap hijau">Cocok</span>`);
const tautanBaris = (t, a, id, judul) => (S.M.baca ? '' : h`<button type="button" class="tautan" data-klik="${a}" data-id="${id}" ${judul ? h`title="${judul}"` : ''}>${t}</button>`);
const cekRek = (x, j) => {
  const q = x.r.tingkat === 'rekening' && !x.isi ? rekBeda(x, j) : null, nama = BANDING[j][0]; if (!q) return '';
  if (!q.beda) return h`<span class="cek-rek cocok" title="${nama} ${rps(q.sp)}">${ik('check', 'kecil')}Cocok ${nama}</span>`;
  return h`<span class="cek-rek"><span>${nama} ${rpk(q.sp)}</span>${capBeda(q.beda, rpk)}${q.n < 2 ? '' : j === 'rk' ? tautanBaris('Bagi ulang dari RAK', 'bagiRak', x.r.id, 'Target setiap rincian diisi dari RAK rekening ini menurut pagunya') : q.sp === q.pagu && !q.kontrak ? tautanBaris('Isi semua sesuai pagu', 'isiPenuh', x.r.id, 'SPJF rekening ini sama dengan pagunya, jadi setiap rincian sudah terealisasi penuh') : ''}</span>`;
};
const jumlahBeda = (j) => new Set(S.M.h.urut.filter((x) => (rekBeda(x, j) || {}).beda).map((x) => x.rek)).size;
const tombolBeda = () => ['rk', 'sj'].map((j) => {
  if (!Object.keys(S.M.h[BANDING[j][1]] || {}).length) return ''; const n = jumlahBeda(j), nama = BANDING[j][0], aktif = S.M.beda === j;
  return n || aktif ? h`<button type="button" class="chip-btn" data-klik="saringBeda" data-id="${j}" aria-pressed="${aktif}" title="Tampilkan hanya rekening yang belum cocok">Belum cocok ${nama} <b>${n}</b></button>` : '';
});
AKSI.saringBeda = (e) => { S.M.beda = S.M.beda === e.dataset.id ? '' : e.dataset.id; gambar(); };
/** Selisih yang masih bisa ditampung satu baris tanpa melewati pagunya. Realisasi hanya ditambah; target boleh juga dikurangi. */
const sisaBaris = (x, j) => {
  const M = S.M, o = M.h.nilai[x.r.id], total = j === 'rk' && !Object.keys(M.h.rekT).length && ada(M.p.rakTotal), q = total ? { n: M.h.daun.length, beda: Hitung.sen(M.p.rakTotal) - M.h.total.target } : rekBeda(x, j); if (!q || q.n < 2 || !q.beda) return 0;
  const v = o[BANDING[j][2]] + q.beda; return (j === 'rk' || (q.beda > 0 && o.rs !== 'kontrak')) && v >= 0 && v <= o.pagu ? q.beda : 0;
};
const tautanSisa = (x, j) => { const n = S.M.baca ? 0 : sisaBaris(x, j); return n ? tautanBaris(`${n > 0 ? 'Isi sisa' : 'Kurangi'} ${rpk(Math.abs(n))}`, j === 'rk' ? 'sisaT' : 'sisaR', x.r.id) : ''; };
/** Rekening yang seluruhnya satu kontrak: kekurangan SPJF pasti pembayaran kontrak itu. */
const sisaKontrak = (x) => { const M = S.M, al = M.alokasi.filter((a) => a.id_rincian === x.r.id), q = rekBeda(x, 'sj'), o = M.h.nilai[x.r.id]; return !M.baca && q && q.beda > 0 && al.length === 1 && o.kontrak && o.bayar + q.beda <= o.kontrak ? { a: al[0], n: q.beda } : null; };
AKSI.sisaK = (e) => { const x = S.M.h.daun.find((y) => y.r.id === e.dataset.id), s = sisaKontrak(x); if (!s) return; s.a.pembayaran = (Hitung.sen(s.a.pembayaran) + s.n) / 100; delete S.M.salah[s.a.id + 'pembayaran']; delete S.lipatK[x.r.id]; kotor(); gambarTetap(); };
const gambarTetap = () => { const y = ($('.isi-tabel') || {}).scrollTop || 0; gambar(); const g = $('.isi-tabel'); if (g) g.scrollTop = y; };
const daunRek = (id) => { const H = S.M.h, x = H.urut.find((y) => y.r.id === id); return H.daun.filter((y) => y.rek === x.rek); };
/** SPJF sama dengan pagu rekening berarti setiap rincian terealisasi penuh. */
AKSI.isiPenuh = (e) => { daunRek(e.dataset.id).forEach((y) => { const i = isianM(y.r.id); i.rs = 'manual'; i.r = y.r.pagu || 0; delete S.M.salah[y.r.id + 'r']; }); kotor(); gambarTetap(); };
AKSI.bagiRak = async (e) => {
  const d = daunRek(e.dataset.id), n = d.filter((y) => S.M.h.nilai[y.r.id].ts === 'manual').length;
  if (n && !(await tanya('Bagi ulang target dari RAK?', h`<p>${n} target yang sudah diketik pada rekening ini diganti pembagian RAK menurut pagu setiap rincian.</p>`, 'Bagi ulang'))) return;
  d.forEach((y) => { isianM(y.r.id).ts = 'rak'; delete S.M.salah[y.r.id + 't']; }); kotor(); gambarTetap();
};
const isiSisa = (j) => (e) => {
  const id = e.dataset.id, x = S.M.h.daun.find((y) => y.r.id === id), n = sisaBaris(x, j), [, , nilai, kunci, sumber] = BANDING[j]; if (!n) return;
  const i = isianM(id); i[sumber] = 'manual'; i[kunci] = (S.M.h.nilai[id][nilai] + n) / 100; delete S.M.salah[id + kunci]; kotor(); gambarTetap(); fokusSel(kunci, id);
};
AKSI.sisaT = isiSisa('rk'); AKSI.sisaR = isiSisa('sj');
/** Isi sel yang berubah mengikuti hitungan; dipakai saat menggambar dan saat memperbarui tanpa menggambar ulang. */
function selHitung(x) {
  const M = S.M, o = M.h.nilai[x.r.id], tp = o.pagu ? o.target / o.pagu * 100 : null, i = M.isian[x.r.id] || {}, v = (t) => h`<span class="v">${t}</span>`;
  if (!x.isi) return { nk: v(rpk(o.kontrak || null)), t: h`${v(rpk(o.target))}${cekRek(x, 'rk')}`, tp: v(pr(tp)), kp: selKeu(o, true), r: h`${v(rpk(o.real))}${cekRek(x, 'sj')}`, f: v(pr(o.fisik)) };
  const id = x.r.id, sT = tautanSisa(x, 'rk'), sR = tautanSisa(x, 'sj');
  return { nk: v(rpk(o.kontrak || null)), tb: o.ts === 'manual' ? h`<span>Manual</span>${sT || (o.saranT !== null ? tautanBaris('Gunakan RAK', 'pakaiRak', id) : '')}` : o.ts ? h`<span>Otomatis RAK</span>${sT}` : sT, tp: v(pr(tp)), kp: selKeu(o), rb: o.rs === 'kontrak' ? h`<span>Jumlah dari kontrak</span>${((s) => (s ? tautanBaris(`Isi sisa ${rpk(s.n)}`, 'sisaK', id, 'Ditambahkan ke realisasi kontrak ini') : ''))(sisaKontrak(x))}` : o.rs === 'manual' ? h`<span>Manual</span>${o.saranR !== null ? tautanBaris('Gunakan SPJF', 'pakaiSpjf', id) : sR}` : o.rs ? h`<span>Otomatis SPJF</span>` : sR, ft: pr(o.fisik), c: i.c || (M.baca ? KOSONG : ''), rl: rpk(o.real), sp: capSp2d(id, o.real) };
}
/** Persen realisasi keuangan memakai dasar yang sama dengan fisik: nilai kontrak bila ada (termasuk addendum), selain itu pagu. */
const pctKeu = (o) => (o.basis ? o.real / o.basis * 100 : null);
const dasarKeu = (o) => (o.kontrak ? (o.basis === o.kontrak ? 'dari kontrak' : 'kontrak + pagu') : 'dari pagu');
const selKeu = (o, jumlah) => h`<span class="v ${pctKeu(o) > 100.005 ? 'teks-merah' : ''}" title="${pr(pctKeu(o))} ${dasarKeu(o)}">${pr(pctKeu(o))}</span>${jumlah && o.basis === (o.kontrak || o.pagu) ? '' : h`<small>${dasarKeu(o)}</small>`}`;
/** Nilai satu kontrak pada satu rincian sesudah addendum, sama seperti hitungan fisik. */
const nilaiBaris = (a) => { const k = kontrakM()[a.id_kontrak], S0 = Hitung.sen, awal = k ? S0(k.nilai_total) : 0; return !k ? 0 : awal ? Math.round(S0(a.nilai) * (Hitung.nilaiEfektif(k) / awal)) : S0(a.nilai); };
const pctKontrak = (a) => { const n = nilaiBaris(a); return n ? h`<span class="v ${Hitung.sen(a.pembayaran) > n ? 'teks-merah' : ''}">${pr(Hitung.sen(a.pembayaran) / n * 100)}</span><small>dari kontrak</small>` : ''; };
const inp = (n, id, v, a, l, o = {}) => h`<input class="sel-isi ${o.k || ''}" name="${n}" data-id="${id}" data-ubah="${a}" value="${v}" inputmode="${o.teks ? 'text' : 'decimal'}" aria-label="${l}" autocomplete="off" placeholder="Isi" ${o.teks ? '' : h`data-uang`} ${S.M.salah[id + n] ? h`aria-invalid="true" title="${S.M.salah[id + n]}"` : ''}>`;
const CARA = [['persen', 'Input Manual %'], ['volume', 'Progres Volume'], ['kontrak', 'Per Kontrak']];
/** Kolom tabel isian: nama dan satuannya. Kolom pada RINGKAS baru tampil bila "Semua kolom" dipilih. */
const KOLOM = [['Uraian'], ['Pagu', 'Rp'], ['Bobot'], ['Volume target'], ['Satuan'], ['Nilai kontrak', 'Rp'], ['Target keuangan', 'Rp'], ['Target fisik %'], ['Realisasi keuangan', 'Rp'], ['Realisasi keu. %'], ['Cara hitung fisik'], ['Realisasi fisik %'], ['Volume realisasi'], ['Catatan']], RINGKAS = [2, 3, 4, 12], KIRI = [0, 4, 10, 13];
/** Garis tegak hanya di antara kelompok: uraian, anggaran, target, realisasi, catatan. */
const batas = (n) => ([0, 5, 7].includes(n) || n === (ringkas() ? 11 : 12) ? 'bt' : '');
function tabelIsi() {
  const M = S.M, H = M.h, tot = H.total.pagu, q = M.q.toLowerCase(), cocok = {}, B = M.baca, rk = ringkas();
  H.urut.forEach((x, n) => { if (M.beda && !(rekBeda(x, M.beda) || {}).beda) return; if (q && !(x.r.kode + ' ' + x.r.uraian + ' ' + teksKontrak(x.r.id).join(' ')).toLowerCase().includes(q)) return; cocok[x.r.id] = 1; let d = x.d; for (let j = n - 1; j >= 0 && d > 0; j--) if (H.urut[j].d < d) { cocok[H.urut[j].r.id] = 1; d = H.urut[j].d; } });
  let lipat = -1; const punya = (n) => H.urut[n + 1] && H.urut[n + 1].d > H.urut[n].d;
  const sel = (n, isi, c, k) => h`<td class="${KIRI.includes(n) ? '' : 'num'} ${batas(n)} ${k || ''}" data-l="${KOLOM[n][0]}" ${c ? h`data-c="${c}"` : ''}>${isi}</td>`, v = (t) => h`<span class="v">${t}</span>`;
  const baris = H.urut.map((x, n) => {
    if (lipat >= 0 && x.d > lipat) return ''; lipat = M.tutup[x.r.id] ? x.d : -1; if (!cocok[x.r.id]) return '';
    const r = x.r, s = selHitung(x), id = r.id, i = M.isian[id] || {}, o = H.nilai[id], panjang = x.isi && !q && r.uraian.length > 170, uraian = h`${r.tingkat === 'rekening' ? h`<span class="kode">${r.kode}</span> ` : ''}<b ${panjang && !S.luas[id] ? h`class="pendek" title="${r.uraian}"` : ''}>${r.uraian}</b>${panjang ? h`<button type="button" class="tautan" data-klik="uraianBuka" data-id="${id}" aria-expanded="${!!S.luas[id]}">${S.luas[id] ? 'Ringkas' : 'Selengkapnya'}</button>` : ''}`, bobot = v(pr(tot ? o.pagu / tot * 100 : null));
    if (!x.isi) return h`<tr class="induk d${x.d}" style="--d:${x.d}"><th scope="row" class="beku"><div class="pohon">${punya(n) ? h`<button type="button" class="lipat" data-klik="lipat" data-id="${id}" aria-expanded="${!M.tutup[id]}" aria-label="${M.tutup[id] ? 'Buka' : 'Tutup'} rincian ${r.uraian}">${ik('keyboard_arrow_down')}</button>` : ''}<div class="u">${uraian}${pilSp2d(x)}</div></div></th>${sel(1, v(rpk(o.pagu)))}${sel(2, bobot)}${sel(3, '', '', 'kos')}${sel(4, '', '', 'kos')}${sel(5, s.nk, id + ':nk')}${sel(6, s.t, id + ':t')}${sel(7, s.tp, id + ':tp')}${sel(8, s.r, id + ':r')}${sel(9, s.kp, id + ':kp')}${sel(10, '', '', 'kos')}${sel(11, s.f, id + ':f')}${sel(12, '', '', 'kos')}${sel(13, '', '', 'kos')}</tr>`;
    const al = M.alokasi.filter((a) => a.id_rincian === id), buka = al.length && !S.lipatK[id], cf = al.length && i.cf === 'kontrak' ? 'kontrak' : o.cf, vol = cf === 'volume', isi = vol && !B, ringkasK = al.length && !buka ? teksKontrak(id) : [];
    const laci = al.length ? h`<button type="button" class="k-laci" data-klik="kontrakLipat" data-id="${id}" aria-expanded="${!!buka}" title="${buka ? 'Sembunyikan' : 'Tampilkan'} kontrak">${ik('keyboard_arrow_down')}${al.length} kontrak</button>` : B ? '' : h`<button type="button" class="k-laci tambah" data-klik="kontrakTambah" data-id="${id}">${ik('add')}Kontrak</button>`;
    return h`<tr id="b-${id}" class="daun d${x.d}" style="--d:${x.d}"><th scope="row" class="beku"><div class="pohon"><div class="u">${uraian}${ringkasK.slice(0, 3).map((t) => h`<small>${t}</small>`)}${ringkasK.length > 3 ? h`<small>dan ${ringkasK.length - 3} kontrak lain</small>` : ''}</div>${pilSp2d(x)}${laci}</div></th>${sel(1, v(rpk(o.pagu)))}${sel(2, bobot)}
    ${sel(3, isi ? inp('vt', id, n2(o.vt), 'isiVt', 'Volume target ' + r.uraian) : v(n2(o.vt) || KOSONG))}${sel(4, isi ? inp('s', id, i.s || r.satuan || '', 'isiS', 'Satuan ' + r.uraian, { teks: 1 }) : v(i.s || r.satuan || KOSONG))}${sel(5, s.nk, id + ':nk')}
    ${sel(6, h`${B ? v(rpk(o.target)) : inp('t', id, n2(o.target / 100), 'isiT', 'Target keuangan ' + r.uraian)}<span class="bawah" data-c="${id}:tb">${s.tb}</span>`)}${sel(7, s.tp, id + ':tp')}
    ${sel(8, h`${B || o.rs === 'kontrak' ? h`<span class="v" data-c="${id}:rl">${s.rl}</span>` : inp('r', id, n2(o.real / 100), 'isiR', 'Realisasi keuangan ' + r.uraian)}<span class="bawah" data-c="${id}:rb">${s.rb}</span>${al.length ? '' : h`<span class="bawah s-bawah" data-c="${id}:sp">${s.sp}</span>`}`)}${sel(9, s.kp, id + ':kp')}
    ${sel(10, B ? v((CARA.find((z) => z[0] === cf) || [])[1]) : pilihan('cf', CARA.filter((z) => z[0] !== 'kontrak' || al.length), cf, { ubah: 'isiCf', id, label: 'Cara hitung fisik ' + r.uraian }))}${sel(11, cf === 'persen' && !B ? inp('f', id, n2(i.f), 'isiF', 'Realisasi fisik persen ' + r.uraian) : h`<span class="v" data-c="${id}:ft">${s.ft}</span>`)}${sel(12, isi ? inp('v', id, n2(i.v), 'isiV', 'Volume realisasi ' + r.uraian) : v(vol ? n2(i.v) || KOSONG : KOSONG))}
    ${sel(13, h`<span class="potong" data-c="${id}:c">${s.c}</span>${B ? '' : h`<button type="button" class="tautan" data-klik="catatanBuka" data-id="${id}">${i.c ? 'Ubah catatan' : 'Isi catatan'}</button>`}`, '', 'ctt')}</tr>${buka ? barisKontrak(id, al, x.d) : ''}`;
  });
  return h`<div class="kartu rapat"><div class="gulir isi-tabel" tabindex="0" role="region" aria-label="Tabel isian RFK"><table class="tabel isian ${rk ? 'ringkas' : 'lengkap'}"><colgroup>${KOLOM.map((k, n) => (rk && RINGKAS.includes(n) ? '' : h`<col class="c${n}">`))}</colgroup><thead><tr>${KOLOM.map(([t, u], n) => h`<th scope="col" class="${n ? (KIRI.includes(n) ? '' : 'num') : 'beku'} ${batas(n)}">${t}${u ? h` <small>(${u})</small>` : ''}</th>`)}</tr></thead><tbody>${baris}</tbody></table></div></div>`;
}
/** Perbarui hanya angka yang berubah; kursor dan isian tidak tersentuh. */
function hitungUlang() {
  hitungM(); $$('#isi [data-c]').forEach((e) => { const [id, k] = e.dataset.c.split(':'), x = S.M.h.urut.find((y) => y.r.id === id); if (!x) return; const v = selHitung(x)[k], t = sisip(v); if (e._t !== t) { e.innerHTML = t; e._t = t; } }); $$('#isi [data-ck]').forEach((e) => { const a = cariAlokasi(e.dataset.ck); e.innerHTML = a ? sisip(pctKontrak(a)) : ''; }); $$('#isi [data-cs]').forEach((e) => { const a = cariAlokasi(e.dataset.cs); e.innerHTML = a ? sisip(capSp2dK(a)) : ''; });
  $('#strip-angka').innerHTML = sisip(htmlStrip()); const tb = $('#tb-beda'); if (tb) tb.innerHTML = sisip(tombolBeda()); const sk = $('#saran-ket'); if (sk) sk.innerHTML = sisip(isiSaran()); kakiUlang();
}
function kakiUlang() { const k = $('#kaki-isi'); if (k && S.M) k.innerHTML = htmlKaki(); }
function kotor() { S.M.kotor = true; S.M.op = null; simpanDraf(); }
function bacaSel(e, n, min, maks, pesan) { const id = e.dataset.id, v = angka(e.value), k = id + n, buruk = Number.isNaN(v) || (v !== null && (v < min || v > maks)); if (buruk) { S.M.salah[k] = pesan; e.setAttribute('aria-invalid', 'true'); e.title = pesan; } else { delete S.M.salah[k]; e.removeAttribute('aria-invalid'); e.title = ''; } return buruk ? undefined : v; }
const RP_MAX = 9e13;
UBAH.isiT = (e) => { const v = bacaSel(e, 't', 0, RP_MAX, 'Isi angka rupiah nol atau lebih.'); if (v === undefined) return kakiUlang(); const i = isianM(e.dataset.id); if (v === null) i.ts = 'rak'; else { i.ts = 'manual'; i.t = v; } kotor(); hitungUlang(); };
UBAH.isiR = (e) => { const v = bacaSel(e, 'r', 0, RP_MAX, 'Isi angka rupiah nol atau lebih.'); if (v === undefined) return kakiUlang(); const i = isianM(e.dataset.id); if (v === null) i.rs = 'spjf'; else { i.rs = 'manual'; i.r = v; } kotor(); hitungUlang(); };
UBAH.isiF = (e) => { const v = bacaSel(e, 'f', 0, 100, 'Fisik harus antara 0 dan 100.'); if (v === undefined) return kakiUlang(); Object.assign(isianM(e.dataset.id), { f: v, cf: 'persen' }); kotor(); hitungUlang(); };
UBAH.isiV = (e) => { const x = S.M.h.nilai[e.dataset.id], v = bacaSel(e, 'v', 0, x.vt || 0, 'Volume realisasi harus antara 0 dan volume target.'); if (v === undefined) return kakiUlang(); isianM(e.dataset.id).v = v; kotor(); hitungUlang(); };
UBAH.isiVt = (e) => { const v = bacaSel(e, 'vt', 1e-9, 1e12, 'Volume target harus lebih dari nol.'); if (v === undefined) return kakiUlang(); isianM(e.dataset.id).vt = v; kotor(); hitungUlang(); };
UBAH.isiS = (e) => { isianM(e.dataset.id).s = e.value; kotor(); kakiUlang(); };
UBAH.isiCf = (e) => { const id = e.dataset.id; isianM(id).cf = e.value; ['f', 'v', 'vt'].forEach((n) => delete S.M.salah[id + n]); kotor(); gambar(); };
UBAH.ket = (e) => { S.M.ket = e.value; $$('[data-ubah=ket]').forEach((x) => { if (x !== e) x.value = e.value; }); const s = $('#lapis [data-salah=ket]'); if (s) s.textContent = e.value.trim() ? '' : 'Keterangan wajib diisi sebelum menyimpan.'; kotor(); kakiUlang(); };
UBAH.cariBaris = tunda((e) => { S.M.q = e.value; gambar(); }, 120);
AKSI.pakaiRak = (e) => { const id = e.dataset.id; isianM(id).ts = 'rak'; delete S.M.salah[id + 't']; kotor(); gambar(); }; AKSI.pakaiSpjf = (e) => { const id = e.dataset.id; isianM(id).rs = 'spjf'; delete S.M.salah[id + 'r']; kotor(); gambar(); };
AKSI.lipat = (e) => { S.M.tutup[e.dataset.id] = !S.M.tutup[e.dataset.id]; gambar(); }; AKSI.perbesar = () => { S.penuh = !S.penuh; if (S.penuh) tipTutup(); layarPenuh(S.penuh); gambar(); };
AKSI.buangDraf = async () => { if (!(await tanya('Buang isian yang belum disimpan?', h`<p>Formulir kembali ke data terakhir yang tersimpan di server.</p>`, 'Buang', { bahaya: true }))) return; const id = S.M.b.id; hapusDraf(id); S.M = null; gambar(); };

/* ---------- Catatan rincian ---------- */
AKSI.catatanBuka = (e) => {
  const id = e.dataset.id, M = S.M, x = M.h.urut.find((y) => y.r.id === id);
  lapis(h`<div class="lapis-isi"><p class="kode">${x.rek}</p><p><b>${x.r.uraian}</b><br>Pagu ${rp(x.r.pagu)}</p><label class="medan"><span>Catatan</span><textarea name="c" rows="5" maxlength="1000" data-ubah="catatan" data-id="${id}">${(M.isian[id] || {}).c || ''}</textarea></label></div><footer>${tombol('Selesai', 'tutupLapis', { k: 'utama' })}</footer>`, { judul: 'Catatan', drawer: true, lebar: 480 }); $('#lapis textarea').focus();
};
UBAH.catatan = (e) => { isianM(e.dataset.id).c = e.value; kotor(); hitungUlang(); };

/* ---------- Kontrak: diisi langsung pada baris di bawah rincian ---------- */
S.luas = {};                                                 // id rincian yang uraian panjangnya ditampilkan penuh
AKSI.uraianBuka = (e) => { const id = e.dataset.id; S.luas[id] = !S.luas[id]; gambar(); };
S.lipatK = {};                                               // id rincian yang daftar kontraknya disembunyikan
const METODE = ['T', 'PL', 'EP', 'SP', 'Seleksi'], TAHAP = ['PD', 'PP', 'SP', 'K'];   // singkatan pada kolom Metode dan Tahap laporan RFK
const cariAlokasi = (id) => S.M.alokasi.find((a) => a.id === id);
/** Nilai tiap addendum untuk baris ini, selalu sebagai nilai setelah perubahan. Kontrak lama yang dipakai beberapa baris dibagi menurut porsinya. */
function nilaiAddendum(k, a) {
  const S0 = Hitung.sen, awal = S0(k.nilai_total), porsi = awal ? S0(a.nilai) / awal : 1, hasil = []; let n = awal;
  k.addendum.map((d, i) => ({ d, i })).sort((x, y) => String(x.d.tanggal).localeCompare(String(y.d.tanggal)) || x.i - y.i).forEach(({ d, i }) => { n = d.jenis === 'akhir' ? S0(d.nilai) : n + S0(d.nilai); hasil[i] = d.nilai === null ? null : Math.round(n * porsi) / 100; });
  return hasil;
}
/** Data kontrak yang boleh diubah dari baris ini. Satu baris memegang satu kontrak, jadi kontrak bersama dipisah tanpa mengubah nilainya. */
function kontrakBaris(a) {
  const M = S.M, k = kontrakM()[a.id_kontrak], bersama = M.alokasi.some((x) => x !== a && x.id_kontrak === a.id_kontrak) || Object.keys(k.pakai || {}).some((s) => s !== M.b.id);
  if (!bersama && M.kontrakUbah[a.id_kontrak]) return k;
  const nilai = nilaiAddendum(k, a), baru = { ...k, id_unit: M.b.u, nilai_total: a.nilai, addendum: k.addendum.map((d, i) => ({ nomor: d.nomor, tanggal: d.tanggal, jenis: 'akhir', nilai: nilai[i] })) };
  if (bersama) { Object.assign(baru, { id_kontrak: 'K' + uid().replace(/-/g, '').slice(0, 16), versi: 0, pakai: {} }); a.id_kontrak = baru.id_kontrak; }
  return (M.kontrakUbah[baru.id_kontrak] = baru);
}
/** Kontrak tampil sebagai baris di bawah itemnya. Nilai, realisasi, dan fisiknya tepat di bawah kolom yang sama, sehingga jumlahnya langsung terbaca pada baris item. */
function barisKontrak(id, al, d) {
  const M = S.M, B = M.baca, K = kontrakM(), salah = (kunci) => (M.salah[kunci] ? h`<em class="salah">${M.salah[kunci]}</em>` : ''), buruk = (kunci) => (M.salah[kunci] ? h`aria-invalid="true"` : '');
  const teks = (v) => h`<b class="v">${ada(v) && v !== '' ? v : KOSONG}</b>`;
  const isi = (t, n, idk, v, o = {}) => h`<label class="k-m ${o.k || ''}"><span>${t}</span>${B ? teks(o.angka ? n2(v) : o.t === 'date' ? tgl(v) : v) : h`${o.t === 'area' ? h`<textarea name="${n}" rows="1" maxlength="${o.maks}" data-id="${idk}" data-ubah="${o.u}" placeholder="${t}" aria-label="${o.l || t}" ${buruk(idk + n)}>${v}</textarea>` : o.pilih ? h`<select name="${n}" data-id="${idk}" data-ubah="${o.u}" aria-label="${o.l || t}">${o.pilih.map(([z, w]) => h`<option value="${z}" ${z === v ? h`selected` : ''}>${w}</option>`)}</select>` : h`<input name="${n}" type="${o.t || 'text'}" value="${o.angka ? n2(v) : v}" data-id="${idk}" data-ubah="${o.u}" aria-label="${o.l || t}" autocomplete="off" ${o.angka ? h`placeholder="Isi" inputmode="decimal" data-uang` : ''} ${buruk(idk + n)}>`}${salah(idk + n)}`}</label>`;
  const aksi = (t) => h`<td class="k-aksi"><div>${B ? '' : t}</div></td>`, sela = (n) => h`<td class="k-x ${n > 1 ? '' : 'bt'}" colspan="${n}"></td>`, gaya = (k) => h`class="baris-kontrak ${k} d${d}" style="--d:${d}"`, akhir = ringkas() ? 'bt' : '';
  const satu = (a, no) => {
    const k = K[a.id_kontrak]; if (!k) return ''; const hitung = a.ikut && Hitung.kontrakDihitung(k), nilai = nilaiAddendum(k, a), l = ` kontrak ${no + 1}`, u = 'kontrakIsi';
    return h`<tr ${gaya('k-b')} data-kontrak="${a.id}"><th scope="row" class="beku"><div class="k-id"><i class="k-no" title="Kontrak ${no + 1}">${no + 1}</i><div>${isi('Nomor kontrak / SPK', 'nomor_spk', a.id, k.nomor_spk, { t: 'area', maks: 120, u, l: 'Nomor' + l, k: 'k-nomor' })}${isi('Penyedia', 'penyedia', a.id, k.penyedia, { t: 'area', maks: 200, u, l: 'Penyedia' + l, k: 'k-pen' })}${hitung ? '' : h`<p class="k-info">${ik('info', 'kecil')}<span>Nilai kontrak ini tidak dihitung${k.status === 'batal' ? ' karena putus kontrak' : ''}. ${B ? '' : h`<button type="button" class="tautan" data-klik="kontrakHitung" data-id="${a.id}">Hitung kembali</button>`}</span></p>`}</div></div></th>
    <td class="k-tgl">${isi('Tanggal', 'tanggal', a.id, k.tanggal, { t: 'date', u, l: 'Tanggal' + l })}</td>${sela(3)}<td class="num bt k-nilai">${isi('Nilai kontrak (Rp)', 'nilai', a.id, a.nilai, { angka: 1, u, l: 'Nilai' + l })}${k.addendum.length ? h`<small>nilai awal</small>` : ''}</td>
    <td class="bt k-masa" colspan="2"><div class="k-dua">${isi('Mulai', 'mulai', a.id, k.mulai, { t: 'date', u, l: 'Mulai' + l })}${isi('Selesai', 'selesai', a.id, k.selesai, { t: 'date', u, l: 'Selesai' + l })}</div></td>
    <td class="num k-real">${isi('Realisasi (Rp)', 'pembayaran', a.id, a.pembayaran, { angka: 1, u, l: 'Realisasi keuangan' + l, k: 'k-bulan' })}<span class="bawah s-bawah" data-cs="${a.id}">${capSp2dK(a)}</span></td><td class="num k-pct" data-ck="${a.id}">${pctKontrak(a)}</td>
    <td class="k-mt"><div class="k-dua">${isi('Metode', 'metode', a.id, k.metode || '', { pilih: [['', 'Pilih'], ...METODE.concat(k.metode && !METODE.includes(k.metode) ? k.metode : []).map((m) => [m, m])], u, l: 'Metode' + l })}${isi('Tahap', 'tahap', a.id, k.tahap || 'K', { pilih: TAHAP.map((m) => [m, m]), u, l: 'Tahap' + l })}</div></td>
    <td class="num ${akhir} k-fisik">${isi('Fisik %', 'fisik', a.id, a.fisik, { angka: 1, u, l: 'Realisasi fisik' + l, k: 'k-bulan' })}</td>${sela(1)}${aksi(h`<button type="button" class="tautan" data-klik="addendumTambah" data-id="${a.id}">${ik('add', 'kecil')}Addendum</button><button type="button" class="ikon-btn" data-klik="kontrakHapus" data-id="${a.id}" title="Hapus kontrak" aria-label="Hapus kontrak ${no + 1}">${ik('delete')}</button>`)}</tr>
    ${k.addendum.map((z, i) => { const idk = `${a.id}:${i}`, u2 = 'addendumIsi', m = ` addendum ${i + 1}${l}`; return h`<tr ${gaya('k-add')}><th scope="row" class="beku"><div class="k-id"><i class="k-siku"></i><div><span class="k-cap">Addendum ${i + 1}</span>${isi(`Nomor addendum ${i + 1}`, 'nomor', idk, z.nomor, { t: 'area', maks: 120, u: u2, l: 'Nomor' + m, k: 'k-nomor' })}</div></div></th><td class="k-tgl">${isi('Tanggal', 'tanggal', idk, z.tanggal, { t: 'date', u: u2, l: 'Tanggal' + m })}</td>${sela(3)}<td class="num bt k-nilai">${isi('Nilai setelah addendum (Rp)', 'nilai', idk, nilai[i], { angka: 1, u: u2, l: 'Nilai setelah' + m })}</td><td class="k-ket ${akhir}" colspan="6">Nilai kontrak setelah perubahan</td>${sela(1)}${aksi(h`<button type="button" class="ikon-btn" data-klik="addendumHapus" data-id="${idk}" title="Hapus addendum" aria-label="Hapus${m}">${ik('delete')}</button>`)}</tr>`; })}`;
  };
  const dua = (x, y) => h`<div class="k-dua"><span>${x}</span><span>${y}</span></div>`;
  return h`<tr ${gaya('k-kepala')} aria-hidden="true"><th class="beku"><div class="k-id">Nomor kontrak / SPK dan penyedia</div></th><td>Tanggal</td>${sela(3)}<td class="num bt">Nilai kontrak</td><td class="bt" colspan="2">${dua('Mulai', 'Selesai')}</td><td class="num">Realisasi</td><td></td><td class="k-mt">${dua('Metode', 'Tahap')}</td><td class="num ${akhir}">Fisik %</td>${sela(1)}<td></td></tr>${al.map(satu)}<tr ${gaya('k-akhir')}><th class="beku"><div class="k-id">${B ? '' : h`<button type="button" class="k-laci tambah" data-klik="kontrakTambah" data-id="${id}">${ik('add')}Kontrak</button>`}</div></th><td colspan="${ringkas() ? 9 : 13}"></td></tr>`;
}
const fokusSel = (n, id) => { const x = $(`#isi [name="${n}"][data-id="${CSS.escape(id)}"]`); if (x) { x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'nearest' }); } };
const benahi = (e) => { delete S.M.salah[e.dataset.id + e.name]; e.removeAttribute('aria-invalid'); const p = e.parentElement.querySelector('.salah'); if (p) p.remove(); };
AKSI.kontrakLipat = (e) => { const id = e.dataset.id; S.lipatK[id] = !S.lipatK[id]; gambar(); };
AKSI.kontrakLipatSemua = () => { const tutup = S.M.alokasi.some((a) => !S.lipatK[a.id_rincian]); S.M.alokasi.forEach((a) => { S.lipatK[a.id_rincian] = tutup; }); gambar(); };
/** Kontrak baru di bawah rincian. Realisasi dan fisik yang sudah diisi pada rincian dipindahkan ke kontrak pertamanya. */
AKSI.kontrakTambah = (e) => {
  const M = S.M, id = e.dataset.id, o = M.h.nilai[id], i = isianM(id), pertama = !M.alokasi.some((a) => a.id_rincian === id), acak = () => uid().replace(/-/g, '').slice(0, 16), k = { id_kontrak: 'K' + acak(), id_unit: M.b.u, nomor_spk: '', tanggal: '', penyedia: '', nilai_total: null, mulai: '', selesai: '', status: 'aktif', metode: '', tahap: 'K', versi: 0, addendum: [], pakai: {} };
  const a = { id: 'A' + acak(), id_kontrak: k.id_kontrak, id_rincian: id, nilai: null, ikut: true, pembayaran: pertama && o.real ? o.real / 100 : null, fisik: pertama && ada(i.f) ? i.f : null };
  M.kontrakUbah[k.id_kontrak] = k; M.alokasi.push(a); if (pertama) M.pilih.forEach((x) => { if (x.ke === id) x.ke = a.id; }); i.cf = 'kontrak'; delete M.salah[id + 'r']; delete M.salah[id + 'f']; delete S.lipatK[id]; kotor(); gambar(); fokusSel('nomor_spk', a.id);
};
AKSI.kontrakHapus = async (e) => {
  const M = S.M, a = cariAlokasi(e.dataset.id), k = kontrakM()[a.id_kontrak], isi = k.nomor_spk || k.penyedia || a.nilai || a.pembayaran;
  if (isi && !(await tanya('Hapus kontrak ini?', h`<p>${k.nomor_spk || 'Kontrak tanpa nomor'}</p><p>Nilai, realisasi, dan fisiknya ikut hilang dari rincian ini setelah Anda menyimpan RFK.</p>`, 'Hapus', { bahaya: true }))) return;
  M.alokasi = M.alokasi.filter((x) => x !== a); M.pilih = M.pilih.filter((x) => x.ke !== a.id); Object.keys(M.salah).filter((x) => x.startsWith(a.id)).forEach((x) => delete M.salah[x]); const i = isianM(a.id_rincian); if (i.cf === 'kontrak' && !M.alokasi.some((x) => x.id_rincian === a.id_rincian)) i.cf = 'persen'; kotor(); gambar();
};
AKSI.kontrakHitung = (e) => { const a = cariAlokasi(e.dataset.id); kontrakBaris(a).status = 'aktif'; a.ikut = true; isianM(a.id_rincian).cf = 'kontrak'; kotor(); gambar(); };
UBAH.kontrakIsi = (e) => {
  const M = S.M, a = cariAlokasi(e.dataset.id), n = e.name; if (!a) return; benahi(e);
  if (['nilai', 'pembayaran', 'fisik'].includes(n)) { const v = bacaSel(e, n, 0, n === 'fisik' ? 100 : RP_MAX, n === 'fisik' ? 'Isi antara 0 dan 100.' : 'Isi angka nol atau lebih.'); if (v === undefined) return kakiUlang(); if (n === 'nilai') { const k = kontrakBaris(a); a.nilai = v; k.nilai_total = v; } else a[n] = v; kotor(); return hitungUlang(); }
  const k = kontrakBaris(a); k[n] = e.value.replace(/\s*\n\s*/g, ' '); kotor();
  if (n === 'nomor_spk' && kunciTeks(k.nomor_spk).length > 3) {                            // nomor yang sudah pernah diisi: salin data umumnya
    const asal = Object.values(kontrakM()).find((x) => x.id_kontrak !== k.id_kontrak && x.id_unit === k.id_unit && x.penyedia && kunciTeks(x.nomor_spk) === kunciTeks(k.nomor_spk));
    if (asal && !k.penyedia && !k.tanggal) { ['tanggal', 'penyedia', 'mulai', 'selesai', 'metode', 'tahap'].forEach((z) => { k[z] = asal[z] || k[z]; }); gambar(); return toast('Tanggal, penyedia, dan masa kontrak disalin dari nomor yang sama.'); }
  }
  kakiUlang();
};
const pecahAdd = (e) => { const [id, i] = e.dataset.id.split(':'), a = cariAlokasi(id); return { a, i: +i, k: kontrakBaris(a) }; };
AKSI.addendumTambah = (e) => { const a = cariAlokasi(e.dataset.id), k = kontrakBaris(a), kini = Hitung.nilaiEfektif(k) / 100; k.addendum.push({ nomor: '', tanggal: '', jenis: 'akhir', nilai: kini || null }); kotor(); gambar(); fokusSel('nomor', `${a.id}:${k.addendum.length - 1}`); };
AKSI.addendumHapus = (e) => { const { a, i, k } = pecahAdd(e); k.addendum.splice(i, 1); Object.keys(S.M.salah).filter((x) => x.startsWith(a.id + ':')).forEach((x) => delete S.M.salah[x]); kotor(); gambar(); };
UBAH.addendumIsi = (e) => { const { i, k } = pecahAdd(e), n = e.name; benahi(e); if (n === 'nilai') { const v = bacaSel(e, n, 0, RP_MAX, 'Isi angka nol atau lebih.'); if (v === undefined) return kakiUlang(); k.addendum[i].nilai = v; } else k.addendum[i][n] = e.value.replace(/\s*\n\s*/g, ' '); kotor(); hitungUlang(); };
/** Periksa kontrak yang diubah sebelum menyimpan. Baris yang masih kosong dibuang. */
function kontrakLengkap() {
  const M = S.M, K = kontrakM(), n0 = M.alokasi.length, kosongK = (a) => { const k = K[a.id_kontrak]; return M.kontrakUbah[a.id_kontrak] && !k.versi && !k.nomor_spk.trim() && !k.tanggal && !k.penyedia.trim() && !a.nilai && !a.pembayaran && !k.addendum.length; };
  M.alokasi = M.alokasi.filter((a) => !kosongK(a)); if (M.alokasi.length !== n0) Object.values(M.isian).forEach((i) => { if (i.cf === 'kontrak' && !M.alokasi.some((a) => a.id_rincian === i.id)) i.cf = 'persen'; });
  const s = {}; M.alokasi.forEach((a) => {
    const k = M.kontrakUbah[a.id_kontrak]; if (!k) return; if (!k.nomor_spk.trim()) s[a.id + 'nomor_spk'] = 'Wajib diisi.'; if (!k.tanggal) s[a.id + 'tanggal'] = 'Wajib diisi.'; if (!k.penyedia.trim()) s[a.id + 'penyedia'] = 'Wajib diisi.'; if (!(a.nilai > 0)) s[a.id + 'nilai'] = 'Wajib diisi.'; if (k.mulai && k.selesai && k.selesai < k.mulai) s[a.id + 'selesai'] = 'Sebelum tanggal mulai.';
    k.addendum.forEach((d, i) => { const id = `${a.id}:${i}`; if (!d.nomor.trim()) s[id + 'nomor'] = 'Wajib diisi.'; if (!d.tanggal) s[id + 'tanggal'] = 'Wajib diisi.'; if (!ada(d.nilai)) s[id + 'nilai'] = 'Wajib diisi.'; });
  });
  const kunci = Object.keys(s); if (!kunci.length) { if (M.alokasi.length !== n0) hitungM(); return true; }
  Object.assign(M.salah, s); M.q = ''; M.tutup = {}; M.alokasi.forEach((a) => { if (kunci.some((x) => x.startsWith(a.id))) delete S.lipatK[a.id_rincian]; }); tutupLapis(); gambar(); toast('Lengkapi data kontrak yang bertanda merah.', 'galat');
  const x = $('.baris-kontrak [aria-invalid=true]'); if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); } return false;
}

/* ---------- Pemeriksaan ---------- */
function periksa() {
  const M = S.M, H = M.h, t = H.total, d = H.daun, N = (x) => H.nilai[x.r.id], S0 = Hitung.sen, h1 = [];
  let r; const cek = (judul, isi, sumber, nilai, jumlah, R, otomatis) => {
    const beda = ada(nilai) ? S0(nilai) - jumlah : 0, k = Object.keys(R || {}), luar = k.filter((q) => !R[q].n && R[q].sp), ids = beda ? d.filter((x) => !otomatis(N(x)) && (!k.length || R[x.rek].beda)) : [];
    h1.push({ t: judul, n: beda ? 1 : 0, ids, p: !ada(nilai) ? `Data ${sumber} belum tersedia.` : beda ? `${beda > 0 ? 'Kurang' : 'Lebih'} ${rps(Math.abs(beda))} dari ${sumber}.${luar.length ? ` ${sumber} ${rps(luar.reduce((a, q) => a + R[q].sp, 0))} berada pada rekening yang tidak ada di DPA: ${luar.join(', ')}.` : ''}` : `Jumlah ${isi} sama dengan ${sumber}.` });
  };
  cek('Target terhadap Anggaran Kas (RAK)', 'target', 'RAK', M.p.rakTotal, t.target, H.rekT, () => false); cek('Realisasi terhadap SPJF', 'realisasi', 'SPJF', M.p.spjf, t.real, H.rek, (o) => o.rs === 'spjf');
  r = d.filter((x) => N(x).real > N(x).pagu); h1.push({ t: 'Realisasi melebihi pagu', n: r.length, ids: r, p: r.length ? `${r.length} rincian realisasinya lebih besar dari pagu. Periksa jumlah angka nol yang diketik.` : 'Tidak ada realisasi yang melebihi pagu.' });
  r = d.filter((x) => (pctKeu(N(x)) || 0) - (N(x).fisik || 0) > 0.01); h1.push({ t: 'Fisik di bawah keuangan', n: r.length, ids: r, p: r.length ? `${r.length} rincian memiliki fisik lebih rendah dari keuangan.` : 'Fisik tidak di bawah keuangan.' });
  r = d.filter((x) => N(x).cf === 'volume' && (!(N(x).vt > 0) || !ada((M.isian[x.r.id] || {}).v) || !((M.isian[x.r.id] || {}).s || x.r.satuan))); h1.push({ t: 'Volume dan satuan', n: r.length, ids: r, p: r.length ? 'Lengkapi volume target, realisasi, dan satuan.' : 'Volume dan satuan lengkap.' });
  const K = kontrakM(); r = d.filter((x) => M.alokasi.some((a) => a.id_rincian === x.r.id && (!K[a.id_kontrak] || ['nonaktif', 'batal'].includes(K[a.id_kontrak].status))) || (N(x).kontrak && N(x).bayar > N(x).kontrak) || N(x).kontrak > N(x).pagu); h1.push({ t: 'Dasar kontrak', n: r.length, ids: r, p: r.length ? 'Periksa kontrak yang tidak dihitung, realisasi di atas nilai kontrak, atau nilai kontrak di atas pagu.' : 'Nilai kontrak dan realisasinya wajar.' });
  r = d.filter((x) => M.alokasi.some((a) => a.id_rincian === x.r.id && kontrakLewat(a, K))); h1.push({ t: 'Masa kontrak', n: r.length, ids: r, p: r.length ? `${r.length} rincian memiliki kontrak yang masa pelaksanaannya sudah lewat, tetapi fisiknya belum 100%. Perbarui fisiknya, atau tanggal selesainya bila ada perpanjangan.` : 'Tidak ada kontrak yang lewat masa pelaksanaan.' });
  if (sp2dSiap() && M.p.sp2d && M.p.sp2d.length) {
    const s = M.s, beda = {}; let nb = 0; rekSp2d(M).forEach((g) => { nb += beda[g.rek] = usulanKeadaan(M, g).beda.length; }); r = d.filter((x) => (sp2dDari(M, x.rek) || {}).belum || beda[kunciRek(x.rek)]); h1.push({ t: 'Pembayaran SP2D', n: s.belum + s.luar.length + nb ? 1 : 0, ids: r, p: [s.belum ? `${s.belum} pembayaran belum dipilih masuk ke item, pekerjaan, atau kontrak mana.` : '', nb ? `${nb} pilihan berbeda dari usulan sistem. Periksa lewat tombol SP2D pada rekeningnya.` : '', s.luar.length ? `${s.luar.length} pembayaran (${rps(s.luar.reduce((a, x) => a + S0(x.n), 0))}) berada pada rekening yang tidak ada di DPA: ${[...new Set(s.luar.map((x) => x.r))].join(', ')}.` : ''].filter(Boolean).join(' ') || 'Semua pembayaran sudah dipilih.' });
  }
  return h1;
}
AKSI.periksa = () => bukaPeriksa();
function bukaPeriksa(salah) {
  const d = periksa(), M = S.M, sal = Object.keys(M.salah).length;
  lapis(h`<div class="lapis-isi"><p class="redup">Daftar Periksa Validasi · ${d.length} pemeriksaan</p>${sal ? banner('merah', 'error', `${sal} isian tidak valid. Perbaiki sel bertanda merah.`) : ''}<ul class="periksa">${d.map((x, i) => h`<li><div><b>${x.t}</b>${x.n ? lencana('Perlu perhatian', 'kuning', 'warning') : lencana('Sesuai', 'hijau', 'check_circle')}</div><small>${x.p}</small>${x.n && x.ids.length ? h`<button type="button" class="tautan" data-klik="lihatBaris" data-id="${i}">Lihat baris</button>` : ''}</li>`)}</ul><label class="medan"><span>Keterangan fisik dan keuangan <b class="teks-merah">*</b></span><textarea name="ket" rows="5" maxlength="3000" data-ubah="ket">${M.ket}</textarea><em class="salah" data-salah="ket">${salah || (M.ket.trim() ? '' : 'Keterangan wajib diisi sebelum menyimpan.')}</em></label><p class="redup">Peringatan tidak menahan penyimpanan. Yang wajib hanya keterangan dan isian yang valid.</p></div><footer>${tombol('Batal', 'tutupLapis')}${tombol('Simpan RFK', 'simpanRfk', { k: 'utama' })}</footer>`, { judul: 'Pemeriksaan Laporan', drawer: true, lebar: 440 }); $('#lapis textarea').focus();
}
AKSI.lihatBaris = (e) => { const x = periksa()[+e.dataset.id]; tutupLapis(); S.M.q = ''; S.M.tutup = {}; gambar(); x.ids.forEach((y, i) => { const t = $('#b-' + CSS.escape(y.r.id)); if (!t) return; t.classList.add('sorot'); if (!i) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => t.classList.remove('sorot'), 4000); }); };

/* ---------- Simpan optimistik ---------- */
AKSI.simpanRfk = () => {
  const M = S.M, b = M.b; if (S.simpan[b.id]) return false; if (!kontrakLengkap()) return false; if (Object.keys(M.salah).length || !M.ket.trim()) { bukaPeriksa(M.ket.trim() ? '' : 'Keterangan wajib diisi sebelum menyimpan.'); return false; }
  const t = M.h.total, lama = b.lp, op = M.op || (M.op = uid()), muatan = { id_sub: b.id, versi: M.versi, id_dpa: M.id_dpa, keterangan: M.ket, isian: Object.values(M.isian).filter((i) => M.h.daun.some((x) => x.r.id === i.id)).map((i) => ({ ...i, cf: M.h.nilai[i.id].cf })), alokasi: M.alokasi, sp2d: muatanSp2d(M), kontrak: Object.values(M.kontrakUbah).filter((k) => M.alokasi.some((a) => a.id_kontrak === k.id_kontrak)) };
  simpanDraf(true); S.simpan[b.id] = op; M.kotor = false; M.cocok = 0; M.pulih = false; b.lp = { v: M.versi, k: M.ket, w: S.konteks.waktu, o: S.saya.nama, t: t.target / 100, i: t.real / 100, kt: t.kontrak / 100, fb: t.basis / 100, fn: t.fn / 100, s: 'tersimpan' };
  tutupLapis(); gambar(); kirimRfk(b.id, muatan, op, lama); return true;
};
async function kirimRfk(id, muatan, op, lama) {
  const b0 = S.sub.find((x) => x.id === id), p = proses('Menyimpan RFK', `${b0.k} ${b0.n}`);
  try { const r = await api('laporan.simpan', muatan, { op }); delete S.simpan[id]; const M = S.M && S.M.b.id === id ? S.M : null, sambil = M && M.kotor; terimaHasil(r); if (sambil) { M.versi = r.baris.lp.v; M.kontrakUbah = {}; M.b = S.sub.find((b) => b.id === id); M.p = S.paket[id]; M.tanda = M.p.tanda; simpanDraf(true); } else { hapusDraf(id); if (M) S.M = null; } p.selesai(`RFK tersimpan: ${b0.n}`); if (sambil) kakiUlang(); else gambarUlang(); if (sambil) $('#st-isi').innerHTML = sisip(stLencana(M.b)); } catch (e) {
    p.buang(); delete S.simpan[id]; const b = S.sub.find((x) => x.id === id); if (!b) return; b.lp = lama; const M = S.M && S.M.b.id === id ? S.M : null; if (M) { M.kotor = true; if (e.kode === 'JARINGAN' || e.kode === 'SIBUK') M.op = op; } if (e.kode === 'SESI') return; if (M) gambar(); else gambarUlang();
    if (e.kode === 'VERSI') { const y = await tanya('Data berubah sejak formulir dibuka', h`<p>${b.n}</p><p>Orang lain sudah menyimpan versi yang lebih baru. Buka ulang untuk melihat data terbaru. Isian Anda pada versi ini tidak disimpan.</p>`, 'Buka ulang', { tidak: 'Nanti' }); if (y) { hapusDraf(id); S.M = null; delete S.paket[id]; await segarkan({ paksa: true, diam: true }); ke('isi/' + id); } } else toast(`RFK belum tersimpan: ${e.message}`, 'galat', M ? null : ['Buka', () => ke('isi/' + id)]);
  }
}
function terimaHasil(r) { const i = S.sub.findIndex((x) => x.id === r.baris.id); if (i >= 0) S.sub[i] = r.baris; (r.semua || []).forEach(([id, kt, fb, fn]) => { const b = S.sub.find((x) => x.id === id); if (b && b.lp && !S.simpan[id]) Object.assign(b.lp, { kt, fb, fn }); }); if (r.kontrak) terimaKontrak(r.kontrak); if (r.paket) S.paket[r.baris.id] = Object.assign(r.paket, { tanda: tandaPaket(r.baris) }); simpanLokal(); simpanPaket(); }

/* ---------- Rekonsiliasi revisi DPA ---------- */
S.peta = {};
function halRekon(b, p) {
  if (!p.lama) return h`${kepalaIsi(b)}${banner('merah', 'error', 'Rincian DPA lama tidak ditemukan. Hubungi Administrator.')}`;
  const lama = Hitung.susun(p.lama).daun, baru = Hitung.susun(p.rincian).daun, isi = petaIsian(p.isian), kt = kunciTeks, h0 = Hitung.laporan({ rincian: p.lama, isian: isi, alokasi: p.alokasi, kontrak: S.kontrak, rakRek: {}, spjfRek: null }), kunciPeta = b.id + p.dpa.id;
  const P = S.peta[kunciPeta] = S.peta[kunciPeta] || Object.fromEntries(lama.map((x) => { const s = baru.find((y) => y.r.id === x.r.id) || baru.find((y) => y.rek === x.rek && kt(y.r.uraian) === kt(x.r.uraian)); return [x.r.id, s ? s.r.id : '']; })); S.petaKini = P;
  const n = lama.filter((x) => P[x.r.id]).length, bisa = S.saya.peran === 'OPERATOR' && !b.kc && !S.konteks.maintenance;
  return h`${kepalaIsi(b)}${banner(b.kc ? 'kuning' : 'biru', b.kc ? 'lock' : 'info', b.kc ? KUNCI_PESAN[b.kc] : bisa ? 'DPA baru aktif. Cocokkan isian lama ke rincian baru.' : 'Menunggu Operator mencocokkan isian lama ke DPA baru.')}<div class="rekon"><div class="rekon-kepala"><b>Rincian lama dan nilai tersimpan</b><b>Pemetaan ke rincian baru</b></div>${lama.map((x) => { const o = h0.nilai[x.r.id], v = P[x.r.id]; return h`<div class="rekon-baris"><div class="kartu"><small class="kode">${x.rek}</small><b>${x.r.uraian}</b><dl>${kv('Pagu', rp(x.r.pagu))}${kv('Realisasi', rps(o.real))}${kv('Fisik', pr(o.fisik))}</dl></div>${ik('arrow_forward', 'panah')}<div class="kartu ${v ? '' : 'belum'}">${medan('Pilih rincian pengganti', pilihan('peta', [['', 'Belum dipetakan'], ...baru.map((y) => [y.r.id, `${y.rek} — ${y.r.uraian} (${rp(y.r.pagu)})`]), ['MANUAL', 'Alokasi ulang manual (isi ulang di formulir)']], v, { ubah: 'petaUbah', id: x.r.id, mati: !bisa }))}${v ? lencana(v === 'MANUAL' ? 'Diisi ulang manual' : 'Terpetakan', v === 'MANUAL' ? 'kuning' : 'hijau', v === 'MANUAL' ? 'edit_note' : 'check_circle') : lencana('Belum dipetakan', 'netral', 'pending')}</div></div>`; })}</div>${bisa ? h`<div class="kaki-isi"><p>${n} dari ${lama.length} rincian dipetakan</p>${tombol('Terapkan pemetaan', 'petaTerapkan', { id: b.id, k: 'utama', mati: n < lama.length })}</div>` : ''}`;
}
const kunciTeks = (s) => String(s || '').toUpperCase().replace(/&/g, ' DAN ').replace(/[^A-Z0-9]/g, '');
UBAH.petaUbah = (e) => { S.petaKini[e.dataset.id] = e.value; gambar(); };
AKSI.petaTerapkan = async (e) => { const id = e.dataset.id, p = S.paket[id], P = S.petaKini, m = Object.values(P).filter((v) => v === 'MANUAL').length; if (m && !(await tanya('Terapkan pemetaan?', h`<p>${m} rincian dipilih untuk diisi ulang manual. Nilai lamanya tidak dipindahkan ke formulir baru.</p>`, 'Terapkan'))) return; const r = await kerjakan(e, () => api('laporan.petakan', { id_sub: id, versi: p.lap.versi, id_dpa: p.dpa.id, pemetaan: Object.keys(P).map((k) => ({ lama: k, baru: P[k] })) }), 'Pemetaan diterapkan. Periksa isian lalu simpan RFK.'); if (r) { terimaHasil(r); S.M = null; gambar(); } };

/* ---------- Isi dari Excel manual ---------- */
let MN = null;                                               // pratinjau: { nama, posisi, ket, baris: [{ b, hasil, tahan, pilih, st }], luar }
AKSI.manualBuka = () => { MN = null; lapis(h`<div class="lapis-isi"><p>Unggah laporan RFK manual (.xlsx). Target, realisasi, fisik, dan data kontrak dicocokkan ke rincian DPA. Hasilnya ditampilkan dahulu dan baru tersimpan setelah Anda menekan Simpan.</p><br>${zona('manual', '.xlsx', 'Berkas Excel laporan RFK manual')}<div id="manual-hasil"></div></div>`, { judul: 'Isi dari Excel', drawer: true, lebar: 640 }); };
const tahanManual = (b) => (!Hitung.sen(b.p) ? 'Pagu nol, tidak perlu diisi' : b.kc ? { dpa: 'DPA belum aktif', pagu: 'Menunggu DPA baru' }[b.kc] || 'Terkunci' : b.rk ? 'Selesaikan pemetaan DPA dahulu' : '');
async function TERIMA_manual(fs) {
  const t = $('#manual-hasil'); if (!t) return; t.innerHTML = muatBesar('Membaca berkas Excel', 'Mencocokkan baris dengan rincian DPA');
  try {
    await lukis();
    if (fs[0].size > 25 * 1048576) throw new Error('Ukuran berkas melebihi 25 MB.'); const D = await bacaManual(fs[0]), milik = S.sub.filter((b) => S.unit.some((u) => u.id === b.u)), baris = []; let luar = 0;
    D.sub.forEach((x) => { const b = subManual(x, milik.filter((q) => !baris.some((z) => z.b === q))); if (b) baris.push({ x, b, tahan: tahanManual(b) }); else luar++; });
    if (!baris.length) throw new Error('Tidak ada subkegiatan unit Anda di berkas ini. Periksa kode dan nama subkegiatannya.');
    const perlu = baris.filter((z) => !z.tahan && (S.paket[z.b.id] || {}).tanda !== tandaPaket(z.b)).map((z) => z.b.id); for (let i = 0; i < perlu.length; i += 20) await ambilPaket(perlu.slice(i, i + 20));
    baris.forEach((z) => { if (z.tahan) return; z.hasil = isianManual(z.x, z.b, S.paket[z.b.id], S.kontrak); z.ada = !!z.b.lp; z.pilih = !z.ada && z.hasil.cocok > 0; if (!z.hasil.cocok) z.tahan = 'Rincian tidak cocok dengan DPA'; });
    MN = { nama: fs[0].name, posisi: D.posisi, luar, baris, ket: `Diisi dari laporan RFK manual${D.posisi ? `, posisi s/d ${tglLengkap(D.posisi)}` : ''}.` }; manualGambar();
  } catch (e) { if (e.kode !== 'SESI') t.innerHTML = banner('merah', 'error', e.message); console.warn(e); }
}
function manualGambar() {
  if (!MN) return; const semua = MN.baris, d = semua.filter((z) => Hitung.sen(z.b.p)), nol = semua.length - d.length, isi0 = $('#lapis .lapis-isi'), gulir = isi0 ? isi0.scrollTop : 0, P = d.filter((z) => z.pilih && z.st !== 'ok'), jml = (f) => d.filter((z) => z.pilih).reduce((a, z) => a + f(z), 0), sj = (z) => (ada(z.b.sj) ? Hitung.sen(z.b.sj) : 0), rk = (z) => Hitung.sen(Hitung.rak(z.b, S.konteks.bulan)), v = (z, k) => (z.hasil ? rps(z.hasil.h.total[k]) : KOSONG), cat = d.filter((z) => z.hasil && z.hasil.catatan.length), sibuk = MN.sibuk;
  const T = { pagu: jml((z) => z.hasil.h.total.pagu), kontrak: jml((z) => z.hasil.h.total.kontrak), target: jml((z) => z.hasil.h.total.target), real: jml((z) => z.hasil.h.total.real), basis: jml((z) => z.hasil.h.total.basis), fn: jml((z) => z.hasil.h.total.fn), sj: jml(sj), rk: jml(rk) };
  const beda = (s) => h`<span class="${s ? 'teks-merah' : ''}">${rps(s)}</span>`;
  lapis(h`<div class="lapis-isi" id="manual-hasil"><p class="redup">${MN.nama}${MN.posisi ? h`, posisi <b>${tglLengkap(MN.posisi)}</b>` : ''}. ${d.length} subkegiatan milik unit Anda ditemukan.${nol ? ` ${nol} subkegiatan berpagu nol tidak perlu diisi.` : ''}${MN.luar ? ` ${MN.luar} subkegiatan unit lain dilewati.` : ''}</p>
  ${tabel([{ t: 'Subkegiatan', l: 250, f: (z) => h`<label class="cek"><input type="checkbox" data-ubah="manualPilih" data-id="${z.b.id}" ${z.pilih ? h`checked` : ''} ${z.tahan || sibuk || z.st === 'ok' ? h`disabled` : ''}><span><small class="kode">${z.b.k}</small>${z.b.n}</span></label>${z.st === 'ok' ? lencana('Tersimpan', 'hijau', 'check_circle') : z.st ? lencana(z.st, z.st === 'Menyimpan' ? 'biru' : 'merah', z.st === 'Menyimpan' ? 'sync' : 'error') : z.tahan ? lencana(z.tahan, 'netral') : z.ada ? lencana('Sudah ada laporan, akan diganti bila dicentang', 'kuning', 'warning') : ''}`, s: () => 'Jumlah yang dicentang' }, { t: 'Rincian cocok', k: 'num', f: (z) => (z.hasil ? `${z.hasil.cocok} dari ${z.hasil.banyak}` : KOSONG) }, { t: 'Pagu', k: 'num', f: (z) => v(z, 'pagu'), s: () => rps(T.pagu) }, { t: 'Nilai kontrak', k: 'num', f: (z) => v(z, 'kontrak'), s: () => rps(T.kontrak) }, { t: 'Target', k: 'num', f: (z) => v(z, 'target'), s: () => rps(T.target) }, { t: 'RAK', k: 'num', f: (z) => (z.hasil ? rp(Hitung.rak(z.b, S.konteks.bulan)) : KOSONG), s: () => rps(T.rk) }, { t: 'Selisih RAK', k: 'num', f: (z) => (z.hasil && z.b.rb ? beda(rk(z) - z.hasil.h.total.target) : KOSONG), s: () => beda(T.rk - T.target) }, { t: 'Realisasi', k: 'num', f: (z) => v(z, 'real'), s: () => rps(T.real) }, { t: 'SPJF', k: 'num', f: (z) => (z.hasil ? rp(z.b.sj) : KOSONG), s: () => rps(T.sj) }, { t: 'Selisih SPJF', k: 'num', f: (z) => (z.hasil && ada(z.b.sj) ? beda(sj(z) - z.hasil.h.total.real) : KOSONG), s: () => beda(T.sj - T.real) }, { t: 'Fisik %', k: 'num', f: (z) => (z.hasil ? pr(z.hasil.h.total.fisik) : KOSONG), s: () => pr(T.basis ? T.fn / T.basis * 100 : null) }], d, { kaki: T, kartu: 1, nama: 'Pratinjau isian dari Excel' })}
  ${cat.length ? banner('kuning', 'warning', h`<b>Perlu dilihat</b>${cat.map((z) => h`<p><b>${z.b.k}</b></p><ul>${z.hasil.catatan.slice(0, 30).map((c) => h`<li>${c}</li>`)}</ul>`)}`) : ''}${S.konteks.app ? '' : banner('biru', 'info', 'Metode dan tahap pengadaan baru ikut tersimpan setelah Apps Script diperbarui.')}
  ${medan('Keterangan untuk subkegiatan yang belum memiliki keterangan', h`<textarea name="ket" rows="2" maxlength="3000" data-ubah="manualKet" ${sibuk ? h`readonly` : ''}>${MN.ket}</textarea>`, { n: 'ket' })}</div><footer>${tombol('Ganti berkas', 'manualBuka', { i: 'upload_file', mati: sibuk })}${P.length || sibuk || !semua.some((z) => z.st === 'ok') ? tombol(sibuk ? 'Menyimpan' : P.length ? `Simpan ${P.length} subkegiatan` : 'Simpan', 'manualSimpan', { k: 'utama', i: 'save', mati: sibuk || !P.length }) : tombol('Selesai', 'tutupLapis', { k: 'utama' })}</footer>`, { judul: 'Isi dari Excel', drawer: true, lebar: 1560, tutup: () => { MN = null; } }); $('#lapis .lapis-isi').scrollTop = gulir;
}
UBAH.manualPilih = (e) => { const z = MN.baris.find((q) => q.b.id === e.dataset.id); z.pilih = e.checked; manualGambar(); const i = $(`#manual-hasil [data-id="${z.b.id}"]`); if (i) i.focus({ preventScroll: true }); }; UBAH.manualKet = (e) => { MN.ket = e.value; };
AKSI.manualSimpan = async () => {
  const M = MN; if (!M || M.sibuk) return; if (!M.ket.trim()) return toast('Keterangan wajib diisi.', 'galat'); const daftar = M.baris.filter((z) => z.pilih && z.st !== 'ok'); M.sibuk = true; let n = 0; const P = proses('Menyimpan isian dari Excel', '', 0), segar = () => { if (MN === M) manualGambar(); };
  for (const z of daftar) {
    if (S.simpan[z.b.id]) { z.st = 'Sedang disimpan dari formulir, coba lagi'; continue; } const { p, isian, alokasi, kontrak, h: H } = z.hasil, id = z.b.id, op = z.op = z.op || uid(); P.ubah(`${daftar.indexOf(z) + 1} dari ${daftar.length}: ${z.b.n}`, daftar.indexOf(z) / daftar.length * 100); z.st = 'Menyimpan'; S.simpan[id] = op; segar();
    try { const r = await api('laporan.simpan', { id_sub: id, versi: p.lap ? p.lap.versi : 0, id_dpa: p.dpa.id, keterangan: (p.lap && p.lap.ket) || M.ket.trim(), isian: Object.values(isian).map((i) => ({ ...i, cf: H.nilai[i.id].cf })), alokasi, kontrak }, { op }); delete S.simpan[id]; terimaHasil(r); hapusDraf(id); if (S.M && S.M.b.id === id) S.M = null; z.b = r.baris; z.st = 'ok'; n++; } catch (e) { delete S.simpan[id]; if (e.kode === 'SESI') return; z.st = e.kode === 'VERSI' ? 'Data berubah, unggah ulang berkas' : e.message; }
  }
  M.sibuk = false; P.buang(); segar(); gambarUlang(); toast(n === daftar.length ? `${n} subkegiatan tersimpan.` : `${n} dari ${daftar.length} subkegiatan tersimpan. Lihat keterangan pada baris yang gagal.`, n === daftar.length ? 'hijau' : 'galat');
};
