/* SP2D — pembayaran per rekening: Operator memilih item, pekerjaan, atau kontraknya; Admin mengunggah laporan dari SIPD. */
'use strict';
/** Fitur ini membutuhkan Apps Script 2.2.0. Sebelum terpasang, seluruh tampilannya tidak muncul. */
const SP2D_APP = '2.2.0', sp2dSiap = () => versiMin(S.konteks.app, SP2D_APP);
const kunciRek = (r) => String(r || '').replace(/\s+/g, '').replace(/\.+$/, '').toUpperCase();

/* ---------- Hitungan ---------- */
/**
 * Kelompokkan pembayaran menurut rekening. Setiap rekening: { bayar, tujuan, perlu, belum, total, pilih }.
 * tujuan = baris isian pada rekening itu; item yang berkontrak diwakili kontraknya. perlu = ada lebih dari satu tujuan, jadi harus dipilih Operator.
 * Tujuan tidak pernah ditetapkan sendiri: aplikasi hanya mengusulkan (lihat usulSp2d), Operator yang menerapkan, memeriksa, lalu menyimpan.
 */
function susunSp2d(p, urut, alokasi, kontrak, pilih) {
  const R = {}, jumlah = {}; if (!p.sp2d) return { R, jumlah, belum: 0, luar: [] };
  const al = {}, induk = {}; alokasi.forEach((a) => (al[a.id_rincian] = al[a.id_rincian] || []).push(a)); urut.forEach((x) => { induk[x.r.id] = x; });
  const T = {}; urut.filter((x) => x.isi).forEach((x) => {
    const k = kunciRek(x.rek), g = T[k] = T[k] || [], atas = induk[x.r.induk];
    if (al[x.r.id]) al[x.r.id].forEach((a, i) => { const q = kontrak[a.id_kontrak] || {}; g.push({ ke: a.id, id: x.r.id, a, i: x.r.uraian, p: atas && atas.r.tingkat === 'pekerjaan' ? atas.r.uraian : '', pagu: x.r.pagu, t: q.nomor_spk ? `${q.nomor_spk}${q.penyedia ? ' · ' + q.penyedia : ''}` : `Kontrak ${i + 1} (nomor belum diisi)`, g: x.r.uraian }); });
    else { const p = atas && atas.r.tingkat === 'pekerjaan' ? atas.r.uraian : ''; g.push({ ke: x.r.id, id: x.r.id, i: x.r.uraian, p, pagu: x.r.pagu, t: x.r.uraian, g: p }); }
  });
  const P = {}; pilih.forEach((x) => (P[x.b] = P[x.b] || []).push(x)); let belum = 0; const luar = [];
  p.sp2d.forEach((b) => {
    const k = kunciRek(b.r); if (!T[k]) { luar.push(b); return; }
    const g = R[k] = R[k] || { rek: k, bayar: [], tujuan: T[k], sah: new Set(T[k].map((t) => t.ke)), perlu: T[k].length > 1, belum: 0, total: 0, pilih: 0 }, n = Hitung.sen(b.n); let isi = 0;
    if (g.perlu) (P[b.id] || []).forEach((x) => { if (!g.sah.has(x.ke) || !x.n) return; const v = Hitung.sen(x.n); isi += v; jumlah[x.ke] = (jumlah[x.ke] || 0) + v; });
    g.total += n; g.pilih += isi; const sisa = n - isi; if (g.perlu && sisa) { g.belum++; belum++; } g.bayar.push({ ...b, sisa });
  });
  return { R, jumlah, belum, luar };
}
const hitungSp2d = (M) => (M.s = susunSp2d(M.p, M.h.urut, M.alokasi, kontrakM(), M.pilih || []));
const sp2dDari = (M, rek) => (M.s && M.s.R[kunciRek(rek)]) || null;
/** Jumlah pembayaran yang belum dipilih pada laporan tersimpan, untuk panel Pemberitahuan. */
const hasilSp2d = new WeakMap();
function belumSp2d(b) {
  const p = S.paket[b.id]; if (!p || !p.sp2d || !p.sp2d.length) return 0;
  if (!hasilSp2d.has(p)) hasilSp2d.set(p, susunSp2d(p, Hitung.susun(p.rincian).urut, p.alokasi, S.kontrak, p.pilih || []).belum); return hasilSp2d.get(p);
}
/** Yang dikirim ke server: hanya pilihan yang tujuannya masih ada. undefined = server mempertahankan yang tersimpan. */
const muatanSp2d = (M) => { if (!sp2dSiap() || !M.p.sp2d) return undefined; const rek = {}; M.p.sp2d.forEach((b) => { rek[b.id] = sp2dDari(M, b.r); }); return M.pilih.filter((x) => x.n && rek[x.b] && rek[x.b].perlu && rek[x.b].sah.has(x.ke)); };

/**
 * Ubah pilihan, lalu sesuaikan realisasi baris tujuannya. Hanya realisasi yang masih kosong atau sama dengan jumlah SP2D sebelumnya yang ikut berubah;
 * angka lain yang diketik Operator tidak ditimpa dan ditawarkan lewat "Gunakan".
 */
function ubahPilihan(M, f) {
  const lama = M.s.jumlah; f(); const baru = hitungSp2d(M).jumlah;
  new Set([...Object.keys(lama), ...Object.keys(baru)]).forEach((ke) => {
    const a = lama[ke] || 0, z = baru[ke] || 0; if (a === z) return; const al = M.alokasi.find((x) => x.id === ke), i = al ? null : isianM(ke, M), kini = al ? Hitung.sen(al.pembayaran) : i.rs === 'manual' ? Hitung.sen(i.r) : 0;
    if (kini === a) isiDariSp2d(M, ke, z);
  });
  kotor(); hitungM();
}
function isiDariSp2d(M, ke, n) {
  const a = M.alokasi.find((x) => x.id === ke); if (a) { a.pembayaran = n ? n / 100 : null; delete M.salah[ke + 'pembayaran']; return; }
  const i = isianM(ke, M); if (n) { i.rs = 'manual'; i.r = n / 100; } else { i.rs = 'spjf'; i.r = null; } delete M.salah[ke + 'r'];
}
AKSI.pakaiSp2d = (e) => { const M = S.M, ke = e.dataset.id; isiDariSp2d(M, ke, M.s.jumlah[ke] || 0); kotor(); gambarTetap(); };

/* ---------- Usulan pencocokan ---------- */
const UMUM_SP2D = new Set('pembayaran bayar termyn termin sebesar dari pada atas untuk dan yang pekerjaan kegiatan belanja biaya nilai retensi uang muka sisa terakhir pertama kedua ketiga bap no nomor tgl tanggal ta tahun anggaran bidang bid dinas prov provinsi kab kabupaten kota riau puprpkpp pupr cipta karya tunda paket pihak tahap kontrak kontraktual di ke dgn dengan serta'.split(' '));
/** Kata jenis pekerjaan: "Pengawasan Rehabilitasi X" dan "Rehabilitasi X" adalah dua pekerjaan yang berbeda. */
const JENIS_SP2D = new Set('perencanaan pengawasan manajemen supervisi review reviu appraisal ded studi'.split(' '));
/** Kata pembeda dari satu keterangan. Bagian umum seperti "Termyn I", "Jaminan Pemeliharaan 5%", dan nomor BAP dibuang lebih dahulu. */
const kataSp2d = (t) => [...new Set(String(t || '').toLowerCase().replace(/\bbap\b.*$/, ' ').replace(/\b(termyn|termin|tahap)\s+(ke\s*)?[ivx\d]+\b/g, ' ').replace(/jaminan\s+pemeliharaan(\s+konsultansi)?/g, ' ').replace(/[\d.,]+\s*%/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x && !UMUM_SP2D.has(x)))];
/** Sama, atau salah ketik kecil pada kata yang panjang, misalnya "Bengunan" dan "Bangunanan". */
function miripKata(a, b) {
  if (a === b) return true; const p = Math.min(a.length, b.length), s = Math.abs(a.length - b.length); if (p < 6 || s > 2 || /\d/.test(a + b)) return false; if (a.startsWith(b) || b.startsWith(a)) return true; if (s > 1) return false;
  let i = 0, j = 0; while (i < p && a[i] === b[i]) i++; while (j < p - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return Math.max(a.length, b.length) - i - j <= 1;
}
const padatSp2d = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), padatPt = (t) => padatSp2d(String(t || '').toUpperCase().replace(/^\s*(CV|PT|UD|FA|KOPERASI)\b\.?/, ''));
/**
 * Usulan tujuan tiap pembayaran pada satu rekening: { [id pembayaran]: { ke, kuat, s: [alasan] } }. Tidak mengubah apa pun.
 * Yang dibandingkan: kata pembeda pada nama pekerjaan dan item, nomor kontrak, penyedia, lalu nilai. Dua tujuan yang sama kuatnya tidak diusulkan.
 * kuat = boleh diterapkan sekaligus; selain itu hanya ditampilkan sebagai kemungkinan. Usulan yang jumlahnya melampaui nilai tujuannya tidak pernah kuat.
 * bayar: { id, c: keterangan, s: sen }, tujuan: { ke, i: item, g: pekerjaan, no: [nomor kontrak], p: penyedia, n: [nilai pembanding, sen], maks: sen }
 */
function usulSp2d(bayar, tujuan) {
  const T = tujuan.map((t) => ({ t, k: [kataSp2d(t.i), kataSp2d(t.g), kataSp2d(t.g + ' ' + t.i)].filter((x) => x.length), no: t.no.map(padatSp2d).filter((x) => x.length > 7), p: padatPt(t.p) })), H = {}, jml = {};
  const kosa = [...new Set(T.flatMap((x) => x.k.flat()))], bobot = Object.fromEntries(kosa.map((w) => [w, Math.log((T.length + .6) / T.filter((x) => x.k.some((k) => k.includes(w))).length) + (JENIS_SP2D.has(w) ? 1 : 0)])), berat = (d) => d.reduce((n, x) => n + bobot[x], 0);
  bayar.forEach((b) => {
    const kata = kataSp2d(b.c), ada = new Set(kosa.filter((x) => kata.some((y) => miripKata(x, y)))), A = berat([...ada]), teks = padatSp2d(b.c), nilai = T.map((x) => {
      const d = x.k.map((k) => { const B = berat(k); return A + B ? 2 * berat(k.filter((y) => ada.has(y))) / (A + B) : 0; }), nama = d.length ? Math.max(...d) * .8 + d[d.length - 1] * .2 : 0, no = x.no.some((n) => teks.includes(n)), pt = x.p.length > 5 && teks.includes(x.p);
      return { x, nama, no, pt, n: x.t.n.some((n) => n && Math.abs(n - b.s) < 100), kata: no || pt || x.k.some((k) => k.some((y) => ada.has(y) && /[a-z]{4}/.test(y))), v: nama + (no ? .6 : 0) + (pt ? .3 : 0) };
    }).filter((z) => z.kata).sort((a, c) => c.v - a.v); if (!nilai.length) return;
    const a = nilai[0], dekat = nilai.filter((z) => a.v - z.v < .12), sama = dekat.filter((z) => z.n), u = a.v >= .55 && dekat.length === 1 ? a : a.v >= .3 && sama.length === 1 ? sama[0] : null; if (!u) return;
    H[b.id] = { ke: u.x.t.ke, kuat: u.no || u.nama >= (u.n || u.pt ? .5 : .7), s: [u.no && 'nomor kontrak', u.nama >= .5 && 'nama pekerjaan', u.pt && 'penyedia', u.n && 'nilai'].filter(Boolean) }; jml[u.x.t.ke] = (jml[u.x.t.ke] || 0) + b.s;
  });
  tujuan.forEach((t) => { if (t.maks && jml[t.ke] > t.maks + 100) Object.values(H).forEach((u) => { if (u.ke === t.ke) u.kuat = false; }); }); return H;
}
/** Usulan satu rekening pada laporan yang sedang dibuka. Dihitung ulang hanya bila nama, nomor, penyedia, atau nilai kontraknya berubah. */
function usulanRek(M, g) {
  if (!g || !g.perlu || M.baca || g.rek.startsWith('5.1.02.04')) return {};   // satu perjalanan dinas biasanya terbagi ke uang harian, transport, dan penginapan
  const K = kontrakM(), T = g.tujuan.map((t) => { const k = t.a ? K[t.a.id_kontrak] || {} : {}, n = t.a ? nilaiBaris(t.a) : Hitung.sen(t.pagu); return { ke: t.ke, i: t.i, g: t.p, no: [k.nomor_spk, ...(k.addendum || []).map((d) => d.nomor)].filter(Boolean), p: k.penyedia || '', n: [n, t.a ? Hitung.sen(t.a.nilai) : 0], maks: n }; });
  const kunci = JSON.stringify(T), C = M.usul = M.usul || {}; if (!C[g.rek] || C[g.rek].kunci !== kunci) C[g.rek] = { kunci, H: usulSp2d(g.bayar.map((b) => ({ id: b.id, c: b.c, s: Hitung.sen(b.n) })), T) }; return C[g.rek].H;
}
/** baru = belum dipilih dan punya usulan kuat; beda = sudah dipilih ke satu tujuan, tetapi usulan kuatnya ke tujuan lain. */
function usulanKeadaan(M, g) {
  const H = usulanRek(M, g), o = { H, baru: [], beda: [] }; if (!Object.keys(H).length) return o; const P = {}; M.pilih.forEach((x) => { if (x.ke) (P[x.b] = P[x.b] || []).push(x); });
  g.bayar.forEach((b) => { const u = H[b.id], p = (P[b.id] || []).filter((x) => g.sah.has(x.ke)); if (!u || !u.kuat) return; if (!p.length) { if (!SD || !SD.bagi.has(b.id)) o.baru.push(b); } else if (p.length === 1 && p[0].ke !== u.ke) o.beda.push(b); }); return o;
}
const rekSp2d = (M) => Object.values((M.s && M.s.R) || {}).filter((g) => g.perlu);
/** Jalankan perubahan pilihan dengan tombol Urungkan. */
function denganUrung(M, teks, f) {
  const lama = JSON.stringify([M.pilih, M.isian, M.alokasi, M.cocok || 0]); ubahPilihan(M, f); if (SD) gambarSp2d(); else gambarTetap();
  toast(teks, 'hijau', ['Urungkan', () => { if (S.M !== M) return; [M.pilih, M.isian, M.alokasi, M.cocok] = JSON.parse(lama); kotor(); hitungM(); if (SD) gambarSp2d(); else gambarTetap(); }]);
}
function terapkanUsulan(M, daftar) {
  const n = daftar.reduce((a, [, u]) => a + u.baru.length, 0); if (!n) return;
  denganUrung(M, `${n} pembayaran dicocokkan. Periksa dulu, lalu Simpan RFK.`, () => { M.cocok = (M.cocok || 0) + n; daftar.forEach(([, u]) => { const ids = new Set(u.baru.map((b) => b.id)); M.pilih = M.pilih.filter((x) => !ids.has(x.b)); u.baru.forEach((b) => M.pilih.push({ b: b.id, ke: u.H[b.id].ke, n: b.n })); }); });
}
AKSI.sp2dCocokSemua = () => { const M = S.M; terapkanUsulan(M, rekSp2d(M).map((g) => [g, usulanKeadaan(M, g)])); };
AKSI.sp2dCocok = () => { const M = S.M, g = sp2dDari(M, SD.rek); SD.belum = false; SD.beda = false; SD.cek.clear(); terapkanUsulan(M, [[g, usulanKeadaan(M, g)]]); };
AKSI.sp2dUsul = (e) => { const b = sp2dB(e.dataset.id), u = usulanRek(S.M, sp2dDari(S.M, SD.rek))[b.id]; if (!u) return; SD.tetap = b.id; SD.cek.delete(b.id); terapkanSp2d(() => pasangSp2d(b, u.ke)); };
AKSI.sp2dBeda = () => { SD.beda = !SD.beda; SD.belum = false; SD.tetap = ''; SD.cek.clear(); gambarSp2d(); };
/** Baris yang realisasinya berbeda dari jumlah SP2D, pada rekening yang seluruh pembayarannya sudah dipilih dan tidak ada yang perlu diperiksa. */
const siapPakai = (M) => rekSp2d(M).filter((g) => !g.belum && !usulanKeadaan(M, g).beda.length).flatMap((g) => bedaSp2d(M, g));
AKSI.sp2dPakaiLaporan = () => { const M = S.M, d = siapPakai(M); if (!d.length) return; denganUrung(M, `Realisasi ${d.length} baris diisi jumlah SP2D.`, () => d.forEach((t) => isiDariSp2d(M, t.ke, M.s.jumlah[t.ke]))); };
/** Ajakan di atas tabel isian: mencocokkan seluruh rekening sekaligus. */
function bannerSp2d() {
  const M = S.M; if (!sp2dSiap() || M.baca || !M.s || !rekSp2d(M).length) return ''; const d = rekSp2d(M).map((g) => usulanKeadaan(M, g)), n = d.reduce((a, u) => a + u.baru.length, 0);
  if (n) return banner('biru', 'payments', h`<b>${M.s.belum} pembayaran SP2D belum dipilih.</b> Sistem menemukan pasangan untuk ${n} di antaranya.`, tombol('Cocokkan otomatis', 'sp2dCocokSemua', { k: 'utama' }));
  const s = siapPakai(M), t = s.length ? ` Realisasi pada ${s.length} baris masih berbeda dari jumlah SP2D.` : '', a = s.length ? tombol('Gunakan jumlah SP2D', 'sp2dPakaiLaporan') : '';
  return M.cocok && M.kotor ? banner('hijau', 'check_circle', h`<b>${M.cocok} pembayaran SP2D sudah dicocokkan, belum disimpan.</b> Periksa lewat tombol SP2D pada tiap rekening${M.s.belum ? `, pilih sendiri ${M.s.belum} yang tersisa` : ''}, lalu Simpan RFK.${t}`, a) : s.length ? banner('biru', 'payments', h`<b>Semua SP2D pada rekening terkait sudah dipilih.</b>${t}`, a) : '';
}
/** Keterangan usulan di bawah pilihan satu pembayaran. */
function notaUsul(g, b, p) {
  const u = usulanRek(S.M, g)[b.id], t = u && g.tujuan.find((x) => x.ke === u.ke); if (!t) return ''; const sama = p.length && p[0].ke === u.ke, nama = t.a ? (p.length && p[0].ke === u.ke ? t.i : `${t.i} · ${t.t.split(' · ')[0]}`) : t.p && t.p !== t.i ? `${t.p} · ${t.i}` : t.i, karena = u.s.join(', '); if (p.length && !sama && !u.kuat) return '';
  return sama ? h`<p class="s-usul sama">${ik('check', 'kecil')}<span>Cocok dari ${karena}: ${nama}</span></p>` : h`<p class="s-usul ${p.length ? 'beda' : ''}"><span><b>${p.length ? 'Periksa, usulan sistem' : u.kuat ? 'Usulan' : 'Mungkin'}:</b> ${nama} <em>(${karena})</em></span><button type="button" class="tautan" data-klik="sp2dUsul" data-id="${b.id}">${p.length ? 'Ganti' : 'Pakai'}</button></p>`;
}

/* ---------- Di dalam tabel isian ---------- */
const pilSp2d = (x) => {
  const g = x.r.tingkat === 'rekening' ? sp2dDari(S.M, x.rek) : null; if (!g) return ''; const beda = usulanKeadaan(S.M, g).beda.length;
  return h`<button type="button" class="k-laci s-laci ${g.belum || beda ? 'perlu' : ''}" data-klik="sp2dBuka" data-id="${g.rek}" title="Lihat pembayaran SP2D pada rekening ini">${ik('payments')}<span>${g.bayar.length} SP2D${g.belum ? h`, ${g.belum} belum dipilih` : ''}${beda ? h`, ${beda} perlu diperiksa` : ''}</span>${g.belum || beda ? '' : g.perlu ? ik('check') : ''}</button>`;
};
/** Perbandingan realisasi satu baris dengan jumlah SP2D yang dipilih untuknya. */
const capSp2d = (ke, real) => { const n = ((S.M.s || {}).jumlah || {})[ke]; if (!n) return ''; return n === real ? h`<span class="s-cocok" title="SP2D ${rps(n)}">${ik('check', 'kecil')}Sesuai SP2D</span>` : h`<span>SP2D ${rpk(n)}</span>${tautanBaris('Gunakan', 'pakaiSp2d', ke, 'Realisasi diisi dengan jumlah SP2D yang dipilih untuk baris ini')}`; };
const capSp2dK = (a) => capSp2d(a.id, Hitung.sen(a.pembayaran));

/* ---------- Daftar pembayaran satu rekening ---------- */
let SD = null;                                               // { rek, q, belum, beda, cek: Set, bagi: Set, ke, batas }
AKSI.sp2dBuka = (e) => {
  const rek = e.dataset.id, g = sp2dDari(S.M, rek); if (!g) return; SD = { rek, q: '', belum: g.belum > 0 && !S.M.baca, cek: new Set(), bagi: new Set(), ke: '', batas: 60 };
  lapis(h`<div class="lapis-isi s-isi"><div id="sp2d-kepala"></div>${g.bayar.length > 5 || g.perlu ? h`<div class="saring s-saring"><label class="cari">${ik('search')}<input name="sp2dCari" data-ubah="sp2dCari" placeholder="Cari keterangan, nomor, atau nilai" aria-label="Cari pembayaran"></label><span id="sp2d-saring"></span></div>` : ''}<div id="sp2d-daftar"></div></div><footer class="s-kaki" id="sp2d-kaki"></footer>`, { judul: 'Pembayaran SP2D', drawer: true, lebar: 1040, tutup: () => { SD = null; if (S.M && S.r.h === 'isi') gambarTetap(); } });
  if (matchMedia('(hover:none)').matches && document.activeElement) document.activeElement.blur(); gambarSp2d();
};
const pilihanB = (id) => S.M.pilih.filter((x) => x.b === id);
const sedangBagi = (b) => { const p = pilihanB(b.id); return SD.bagi.has(b.id) || p.length > 1 || (p.length === 1 && Hitung.sen(p[0].n) !== Hitung.sen(b.n)); };
function saringSp2d(g) {
  const q = SD.q.trim().toLowerCase(), angkaQ = q.replace(/[^\d]/g, ''), beda = SD.beda ? new Set(usulanKeadaan(S.M, g).beda.map((b) => b.id)) : null;
  return g.bayar.filter((b) => (!SD.belum || b.sisa || SD.tetap === b.id) && (!beda || beda.has(b.id) || SD.tetap === b.id) && (!q || `${b.c} ${b.no} ${b.d}`.toLowerCase().includes(q) || (angkaQ.length > 2 && /^[\d.,\srp]+$/.test(q) && String(Math.round(b.n)).includes(angkaQ))));
}
function opsiTujuan(g, v, lain) {
  const kel = []; g.tujuan.forEach((t) => { let k = kel.find((x) => x.g === t.g); if (!k) kel.push(k = { g: t.g, d: [] }); k.d.push(t); }); const o = (t) => h`<option value="${t.ke}" ${t.ke === v ? h`selected` : ''}>${t.t.length > 110 ? t.t.slice(0, 108) + '…' : t.t}</option>`;
  return h`<option value="">${lain || 'Belum dipilih'}</option>${kel.map((k) => (k.g ? h`<optgroup label="${k.g.slice(0, 110)}">${k.d.map(o)}</optgroup>` : k.d.map(o)))}`;
}
const namaTujuan = (g, ke) => { const t = g.tujuan.find((x) => x.ke === ke); return t ? h`${t.g ? h`<small>${t.g}</small>` : ''}${t.t}` : 'Belum dipilih'; };
const jenisSp2d = (b) => (b.j === 'LS' ? 'LS' : 'UP/GU');
function selTujuan(g, b) {
  const B = S.M.baca, p = pilihanB(b.id).filter((x) => !x.ke || g.sah.has(x.ke));
  if (B) return p.length ? p.map((x) => h`<div>${namaTujuan(g, x.ke)}${p.length > 1 || b.sisa ? h` <b>${rp(x.n)}</b>` : ''}</div>`) : h`<span class="redup">Belum dipilih</span>`;
  if (!sedangBagi(b)) return h`<div class="s-satu"><select name="sp2dKe" data-ubah="sp2dKe" data-id="${b.id}" class="${p.length ? '' : 'perlu'}" aria-label="Masuk ke, ${b.c.slice(0, 80)}">${opsiTujuan(g, p.length ? p[0].ke : '')}</select><button type="button" class="tautan" data-klik="sp2dBagi" data-id="${b.id}" title="Satu pembayaran untuk beberapa baris, nilainya Anda ketik">Bagi</button></div>${notaUsul(g, b, p)}`;
  return h`<div class="s-bagi">${p.map((x, i) => h`<div><select name="sp2dKeB" data-ubah="sp2dKeB" data-id="${b.id}:${i}" class="${x.ke ? '' : 'perlu'}" aria-label="Bagian ${i + 1}, masuk ke">${opsiTujuan(g, x.ke, 'Pilih baris')}</select><input name="sp2dN" data-ubah="sp2dN" data-id="${b.id}:${i}" data-uang inputmode="decimal" value="${x.n ? n2(x.n) : ''}" placeholder="Nilai" aria-label="Nilai bagian ${i + 1}"><button type="button" class="ikon-btn" data-klik="sp2dHapusB" data-id="${b.id}:${i}" aria-label="Hapus bagian ${i + 1}">${ik('delete')}</button></div>`)}<p>${b.sisa ? h`<b class="teks-merah">Sisa ${rp(b.sisa / 100)}</b>` : h`<span class="teks-hijau">Terbagi habis</span>`}<button type="button" class="tautan" data-klik="sp2dTambahB" data-id="${b.id}">Tambah bagian</button><button type="button" class="tautan" data-klik="sp2dSatu" data-id="${b.id}">Batal bagi</button></p></div>`;
}
/** Baris tujuan yang realisasinya berbeda dari jumlah SP2D yang dipilih untuknya. */
const bedaSp2d = (M, g) => g.tujuan.filter((t) => { const n = M.s.jumlah[t.ke], a = M.alokasi.find((x) => x.id === t.ke); return n && n !== (a ? Hitung.sen(a.pembayaran) : M.h.nilai[t.ke].real); });
AKSI.sp2dPakaiSemua = () => { const M = S.M; bedaSp2d(M, sp2dDari(M, SD.rek)).forEach((t) => isiDariSp2d(M, t.ke, M.s.jumlah[t.ke])); kotor(); hitungM(); gambarSp2d(); };
function gambarSp2d() {
  if (!SD || !S.M) return; const M = S.M, g = sp2dDari(M, SD.rek); if (!g) return tutupLapis(); const lain = bedaSp2d(M, g), U = usulanKeadaan(M, g); if (!U.beda.length && SD.beda && !SD.tetap) SD.beda = false;
  const x = M.h.urut.find((y) => y.r.tingkat === 'rekening' && kunciRek(y.rek) === SD.rek), q = (M.h.rek || {})[x.rek], d = saringSp2d(g), pilihBisa = g.perlu && !M.baca, tampil = d.slice(0, SD.batas), cek = d.filter((b) => SD.cek.has(b.id));
  const a = document.activeElement, fokus = a && a.closest('#sp2d-daftar,#sp2d-kaki,#sp2d-saring') ? `[name="${a.name}"][data-id="${CSS.escape(a.dataset.id || '')}"]` : '';
  $('#sp2d-kepala').innerHTML = h`<p class="s-rek"><span class="kode">${x.rek}</span> <b>${x.r.uraian}</b></p><dl class="s-angka">${[['Jumlah SP2D', rps(g.total)], ['SPJF', q ? rps(q.sp) : KOSONG], ...(g.perlu ? [['Sudah dipilih', rps(g.pilih)], ['Belum dipilih', rps(g.total - g.pilih), g.total - g.pilih ? 'teks-merah' : 'teks-hijau']] : [])].map(([t, v, k]) => h`<div><dt>${t}</dt><dd class="${k || ''}">${v}</dd></div>`)}</dl>${q && q.sp !== g.total ? banner('kuning', 'warning', `Jumlah SP2D berbeda ${rps(Math.abs(q.sp - g.total))} dari SPJF. Posisi kedua datanya mungkin tidak sama: SP2D ${tgl(S.konteks.posisiSp2d)}, SPJF ${tgl(S.konteks.posisiSpjf)}.`) : ''}${g.perlu ? '' : banner('biru', 'info', 'Rekening ini hanya memiliki satu baris isian, jadi pembayarannya tidak perlu dipilih.')}${U.beda.length ? banner('kuning', 'warning', h`<b>${U.beda.length} pilihan berbeda dari usulan sistem.</b> Nama pekerjaan pada keterangannya lebih cocok dengan baris lain. Periksa sebelum menyimpan.`, SD.beda ? '' : tombol('Lihat', 'sp2dBeda')) : ''}${U.baru.length ? banner('biru', 'payments', h`<b>Sistem menemukan pasangan untuk ${U.baru.length} dari ${g.belum} pembayaran yang belum dipilih.</b> Hasilnya dapat Anda periksa dan ubah sebelum disimpan.`, tombol('Cocokkan otomatis', 'sp2dCocok', { k: 'utama' })) : ''}${g.perlu && !M.baca && lain.length ? banner('biru', 'info', `Realisasi yang sudah terisi pada ${lain.length} baris tidak ikut berubah.${g.belum ? ' Setelah semua pembayaran dipilih, Anda dapat menggantinya dengan jumlah SP2D.' : ' Jumlah SP2D yang Anda pilih berbeda.'}`, g.belum ? '' : tombol('Gunakan jumlah SP2D', 'sp2dPakaiSemua')) : ''}`;
  const sr = $('#sp2d-saring'); if (sr) sr.innerHTML = g.perlu ? h`<button type="button" class="chip-btn" data-klik="sp2dBelum" aria-pressed="${SD.belum}">Belum dipilih <b>${g.belum}</b></button>${U.beda.length || SD.beda ? h`<button type="button" class="chip-btn" data-klik="sp2dBeda" aria-pressed="${!!SD.beda}">Perlu diperiksa <b>${U.beda.length}</b></button>` : ''}${pilihBisa && d.length > 1 ? h`<label class="cek"><input type="checkbox" name="sp2dSemua" data-id="semua" data-ubah="sp2dSemua" ${cek.length && cek.length === d.length ? h`checked` : ''}><span>Tandai semua (${d.length})</span></label>` : ''}` : '';
  $('#sp2d-daftar').innerHTML = h`${tabel([
    { t: 'Tanggal', l: 118, f: (b) => (pilihBisa ? h`<label class="cek"><input type="checkbox" name="sp2dCek" data-ubah="sp2dCek" data-id="${b.id}" ${SD.cek.has(b.id) ? h`checked` : ''} aria-label="Tandai pembayaran ${tgl(b.t)} ${rp(b.n)}"><span>${tgl(b.t)}<small>${jenisSp2d(b)}</small></span></label>` : h`${tgl(b.t)}<small>${jenisSp2d(b)}</small>`) },
    { t: 'Keterangan', l: 220, k: 's-ket', f: (b) => h`${b.c.replace(/\s+/g, ' ')}<small class="kode">${b.no ? 'SP2D ' + b.no : b.d}</small>` }, { t: 'Nilai', k: 'num', f: (b) => h`<b>${rp(b.n)}</b>` }, ...(g.perlu ? [{ t: 'Masuk ke', l: 390, k: 's-ke', f: (b) => selTujuan(g, b) }] : [])
  ], tampil, { kartu: 1, nama: 'Pembayaran SP2D', kosong: SD.belum && !SD.q ? kosong('Semua pembayaran pada rekening ini sudah dipilih.') : kosong('Tidak ada pembayaran yang cocok dengan pencarian.') })}${d.length > SD.batas ? h`<p class="s-lagi">${tombol(`Tampilkan ${Math.min(60, d.length - SD.batas)} lagi dari ${d.length}`, 'sp2dLagi')}</p>` : ''}`;
  $('#sp2d-kaki').innerHTML = h`${pilihBisa && cek.length ? h`<div class="s-banyak"><b>${cek.length} ditandai, ${rp(cek.reduce((n, b) => n + Hitung.sen(b.n), 0) / 100)}</b><select name="sp2dKeS" data-id="" data-ubah="sp2dKeS" aria-label="Masukkan yang ditandai ke">${opsiTujuan(g, SD.ke, 'Pilih item, pekerjaan, atau kontrak')}</select>${tombol('Masukkan', 'sp2dMasuk', { k: 'utama', mati: !SD.ke })}</div>` : h`<p>${M.baca ? '' : g.perlu ? 'Pilihan tersimpan setelah Anda menekan Simpan RFK.' : ''}</p>`}${tombol('Selesai', 'tutupLapis', { k: pilihBisa && cek.length ? '' : 'utama' })}`;
  if (fokus) { const f = $('#lapis ' + fokus); if (f) f.focus({ preventScroll: true }); }
}
const sp2dB = (id) => sp2dDari(S.M, SD.rek).bayar.find((b) => b.id === id), bagianKe = (e) => { const i = e.dataset.id.lastIndexOf(':'), b = e.dataset.id.slice(0, i), g = sp2dDari(S.M, SD.rek), d = pilihanB(b).filter((x) => !x.ke || g.sah.has(x.ke)); return { b: sp2dB(b), x: d[+e.dataset.id.slice(i + 1)] }; };
const terapkanSp2d = (f) => { ubahPilihan(S.M, f); gambarSp2d(); };
const pasangSp2d = (b, ke) => { S.M.pilih = S.M.pilih.filter((x) => x.b !== b.id); if (ke) S.M.pilih.push({ b: b.id, ke, n: b.n }); SD.bagi.delete(b.id); };
UBAH.sp2dCari = tunda((e) => { if (!SD) return; SD.q = e.value; SD.batas = 60; SD.tetap = ''; gambarSp2d(); }, 150);
AKSI.sp2dBelum = () => { SD.belum = !SD.belum; SD.beda = false; SD.tetap = ''; SD.cek.clear(); gambarSp2d(); };
AKSI.sp2dLagi = () => { SD.batas += 60; gambarSp2d(); };
UBAH.sp2dCek = (e) => { SD.cek[e.checked ? 'add' : 'delete'](e.dataset.id); gambarSp2d(); };
UBAH.sp2dSemua = (e) => { saringSp2d(sp2dDari(S.M, SD.rek)).forEach((b) => SD.cek[e.checked ? 'add' : 'delete'](b.id)); gambarSp2d(); };
UBAH.sp2dKe = (e) => { const b = sp2dB(e.dataset.id); SD.tetap = b.id; SD.cek.delete(b.id); terapkanSp2d(() => pasangSp2d(b, e.value)); };
UBAH.sp2dKeS = (e) => { SD.ke = e.value; gambarSp2d(); };
AKSI.sp2dMasuk = () => {
  const g = sp2dDari(S.M, SD.rek), d = saringSp2d(g).filter((b) => SD.cek.has(b.id)), ke = SD.ke; if (!d.length || !ke) return; SD.cek.clear(); SD.ke = ''; SD.tetap = ''; const M = S.M, ids = new Set(d.map((b) => b.id));
  denganUrung(M, `${d.length} pembayaran dimasukkan.`, () => { M.pilih = M.pilih.filter((x) => !ids.has(x.b)); d.forEach((b) => { M.pilih.push({ b: b.id, ke, n: b.n }); SD.bagi.delete(b.id); }); });
};
/* Satu pembayaran untuk beberapa baris: nilainya selalu diketik Operator. */
AKSI.sp2dBagi = (e) => { const b = sp2dB(e.dataset.id), p = pilihanB(b.id); SD.tetap = b.id; SD.bagi.add(b.id); if (!p.length) S.M.pilih.push({ b: b.id, ke: '', n: null }); S.M.pilih.push({ b: b.id, ke: '', n: null }); gambarSp2d(); const i = $(`#lapis [name=sp2dN][data-id="${CSS.escape(b.id + ':0')}"]`); if (i) i.focus({ preventScroll: true }); };
AKSI.sp2dTambahB = (e) => { S.M.pilih.push({ b: e.dataset.id, ke: '', n: null }); gambarSp2d(); };
AKSI.sp2dHapusB = (e) => { const { x } = bagianKe(e); terapkanSp2d(() => { S.M.pilih = S.M.pilih.filter((y) => y !== x); }); };
AKSI.sp2dSatu = (e) => { const b = sp2dB(e.dataset.id); terapkanSp2d(() => pasangSp2d(b, '')); };
UBAH.sp2dKeB = (e) => { const { b, x } = bagianKe(e); SD.tetap = b.id; terapkanSp2d(() => { x.ke = e.value; }); };
UBAH.sp2dN = (e) => {
  const { b, x } = bagianKe(e), v = angka(e.value), lain = pilihanB(b.id).filter((y) => y !== x).reduce((n, y) => n + Hitung.sen(y.n), 0), s = Hitung.sen(v), buruk = Number.isNaN(v) || (v && (v * b.n <= 0 || Math.abs(s + lain) > Math.abs(Hitung.sen(b.n)))); SD.tetap = b.id;
  e.toggleAttribute('aria-invalid', !!buruk); if (buruk) { e.setAttribute('aria-invalid', 'true'); e.title = `Jumlah bagian melebihi nilai pembayaran ${rp(b.n)}.`; return; } e.title = '';
  clearTimeout(SD.jam); const D = SD; ubahPilihan(S.M, () => { x.n = v || null; }); SD.jam = setTimeout(() => { if (SD === D && !(document.activeElement && document.activeElement.name === 'sp2dN')) gambarSp2d(); }, 300);
};
document.addEventListener('focusout', (e) => { if (SD && e.target.name === 'sp2dN') setTimeout(() => { if (!SD) return; const a = document.activeElement; if (e.target.getAttribute('aria-invalid') !== 'true' || (a && a.closest && a.closest('#lapis'))) gambarSp2d(); }, 120); });

/* ---------- Unggah laporan SIPD (Admin) ---------- */
const SP2D_KOLOM = { u: 'nama sub skpd', k: 'kode sub kegiatan', r: 'kode rekening', d: 'nomor dokumen', j: 'jenis transaksi', c: 'keterangan dokumen', n: 'nilai realisasi', td: 'tanggal dokumen', no: 'nomor sp2d', ts: 'tanggal sp2d', tt: 'tanggal transfer' };
/** Sidik pendek (106 bit) dari isi dokumen. Dipakai sebagai ID pembayaran, bukan untuk keamanan. */
function sidikPendek(t) { const f = (s) => { let a = 0xdeadbeef ^ s, b = 0x41c6ce57 ^ s; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }; return (f(1).padStart(11, '0') + f(2)).slice(0, 20); }
const tglSipd = (v) => { const s = rapi(v); if (/^\d{4}-\d\d-\d\d/.test(s)) return s.slice(0, 10); const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s); if (m) return isoTgl(+m[1], +m[2], +m[3]); const t = cariTgl(s)[0]; return t && t.y ? isoTgl(t.d, t.m, t.y) : ''; };
async function bacaSp2d(file) {
  const buku = await bacaXlsx(file), salah = (t) => new Error(`${file.name}: ${t}`); let B = null, no = -1, K = null;
  for (const l of buku) { no = l.baris.slice(0, 30).findIndex((r) => { const j = r.map((x) => rapi(x).toLowerCase()); return j.includes(SP2D_KOLOM.k) && j.includes(SP2D_KOLOM.n); }); if (no >= 0) { B = l.baris; K = B[no].map((x) => rapi(x).toLowerCase()); break; } }
  if (!B) throw salah('bukan "Laporan Realisasi Per Dokumen" dari SIPD. Kolom Kode Sub Kegiatan dan Nilai Realisasi tidak ditemukan.');
  const kol = Object.fromEntries(Object.entries(SP2D_KOLOM).map(([k, t]) => [k, K.indexOf(t)])), kurang = Object.keys(kol).filter((k) => kol[k] < 0); if (kurang.length) throw salah(`kolom ${kurang.map((k) => SP2D_KOLOM[k]).join(', ')} tidak ditemukan.`);
  const o = { nama: file.name, tahun: infoBerkas(B.slice(0, no)).tahun, baris: [], lewat: 0, total: 0, tertulis: null }, ulang = {}; let jml = 0;
  for (const r of B.slice(no + 1)) {
    if (!r.some((x) => rapi(x))) continue; const s = (k) => rapi(String(r[kol[k]] ?? '').replace(/_x000d_/gi, ' ')); if (/^(total|jumlah)$/i.test(rapi(r.find((x) => rapi(x))))) { o.tertulis = uangBaca(r[kol.n]) ?? uangBaca(r[kol.n + 1]); break; }   // pada berkas bulanan SIPD menulis Total satu kolom di sebelah kanan
    const n = uangBaca(r[kol.n]); if (!s('r') && !n) { o.lewat++; continue; } jml += Hitung.sen(n);   // pengembalian sisa UP tanpa rekening
    const ls = s('j').toUpperCase() === 'LS', x = { u: s('u'), k: s('k'), r: s('r'), t: tglSipd(ls ? s('tt') || s('ts') || s('td') : s('td')), no: s('no'), d: s('d'), j: s('j').toUpperCase(), c: s('c').slice(0, 1000), n };   // LS diakui saat ditransfer, UP/GU pada tanggal buktinya
    const kunci = [x.d, x.u, x.k, x.r, n].join('|').toUpperCase();   // sama untuk berkas bulanan dan berkas setahun
     ulang[kunci] = (ulang[kunci] || 0) + 1; x.i = sidikPendek(kunci + '#' + ulang[kunci]); o.baris.push(x);
  }
  o.total = jml / 100; if (!o.baris.length) throw salah('tidak ada baris pembayaran.');
  if (o.tertulis === null) throw salah('baris Total tidak ditemukan, berkasnya mungkin terpotong. Unduh ulang dari SIPD.');
  if (Hitung.sen(o.tertulis) !== jml) throw salah(`jumlah barisnya ${rp(o.total)}, sedangkan Total tertulis ${rp(o.tertulis)}. Unduh ulang dari SIPD.`);
  if (o.tahun && o.tahun !== S.konteks.tahun) throw salah(`berisi data tahun ${o.tahun}, sedangkan tahun aktif ${S.konteks.tahun}.`);
  o.bulan = [...new Set(o.baris.map((x) => +x.t.slice(5, 7)))].sort((a, b) => a - b); return o;
}
async function terimaSp2d(fs) {
  const f = FI(), lama = f.d ? f.d.berkas : [], P = proses('Membaca laporan SP2D', '', 0), gagal = [], berkas = [...lama];
  for (const x of fs) {
    P.ubah(`${fs.indexOf(x) + 1} dari ${fs.length}: ${x.name}`, fs.indexOf(x) / fs.length * 100); await lukis();
    try { if (x.size > 20 * 1048576) throw new Error(`${x.name}: ukuran berkas melebihi 20 MB.`); const sidik = await sidikBuf(await x.arrayBuffer()); if (berkas.some((y) => y.sidik === sidik)) { gagal.push(`${x.name}: isinya sama dengan berkas lain, jadi cukup dihitung sekali.`); continue; } berkas.push(Object.assign(await bacaSp2d(x), { sidik })); } catch (e) { gagal.push(e.message); }
  }
  const peta = new Map(); berkas.forEach((b) => b.baris.forEach((x) => peta.set(x.i, x))); berkas.sort((a, b) => a.bulan[0] - b.bulan[0]);
  f.d = berkas.length ? { berkas, baris: [...peta.values()] } : null; f.catat = gagal; gambar(); if (berkas.length > lama.length) P.selesai(`${berkas.length - lama.length} berkas dibaca`); else P.buang();
}
const jumlahN = (d) => d.reduce((a, x) => a + Hitung.sen(x.n), 0) / 100, rentangBln = (b) => (b.length > 2 && b[b.length - 1] - b[0] === b.length - 1 ? `${BLN[b[0] - 1]} sampai ${BLN[b[b.length - 1] - 1]}` : b.map((m) => BLN[m - 1]).join(', '));
function halSp2d(f) {
  if (!sp2dSiap()) return banner('kuning', 'warning', `Menu ini membutuhkan Apps Script ${SP2D_APP}. Yang terpasang sekarang ${S.konteks.app || 'versi lama'}. Pasang pembaruannya lebih dahulu, lalu muat ulang halaman ini.`);
  if (!S.saya.semua) return banner('biru', 'info', 'SP2D diimpor untuk seluruh Dinas, jadi hanya tersedia bagi Administrator dan Subadmin seluruh Dinas.'); const d = f.d;
  return h`${kartu('', h`${f.p || f.proses ? '' : zona('impor', '.xlsx', 'Laporan Realisasi Per Dokumen dari SIPD (.xlsx), satu berkas setahun atau beberapa berkas bulanan', true)}<p class="pad redup">${S.konteks.batchSp2d ? h`SP2D yang aktif sampai <b>${tgl(S.konteks.posisiSp2d)}</b>. ` : ''}Bulan yang ada di berkas diganti seluruhnya, bulan lain tetap. Pilihan item dan pekerjaan dari Operator tidak hilang.</p>`)}
  ${f.catat && f.catat.length ? banner('kuning', 'warning', h`<b>${f.catat.length} berkas tidak dipakai</b><ul>${f.catat.map((t) => h`<li>${t}</li>`)}</ul>`) : ''}
  ${d && !f.p ? kartu('Berkas yang dibaca', h`${tabel([{ t: 'Berkas', f: (x) => h`${x.nama}${x.lewat ? h`<small>${x.lewat} baris tanpa rekening dilewati, nilai realisasinya Rp 0,00</small>` : ''}`, s: () => 'Jumlah' }, { t: 'Bulan', f: (x) => rentangBln(x.bulan) }, { t: 'Pembayaran', k: 'num', f: (x) => nf0.format(x.baris.length), s: () => nf0.format(d.baris.length) }, { t: 'Nilai', k: 'num', f: (x) => rp(x.total), s: () => rp(jumlahN(d.baris)) }], d.berkas, { kaki: {}, kartu: 1, nama: 'Berkas SP2D' })}${f.proses ? h`<div class="cakupan pad"><p>${ik('sync', 'putar')}<span>${f.proses[0]}</span></p>${batang(f.proses[1])}</div>` : h`<div class="aksi-kanan">${tombol('Batal', 'impBuang')}${tombol('Cocokkan dan lihat pratinjau', 'sp2dMulai', { k: 'utama' })}</div>`}`, { k: 'rapat' }) : ''}${f.p ? pratinjauSp2d(f) : ''}`;
}
AKSI.sp2dMulai = async () => {
  const f = FI(), d = f.d; if (!d || f.proses) return; const P = proses('Mengirim data SP2D', '', 2), maju = (t, n) => { f.proses = [t, n]; P.ubah(t, n); gambarUlang(); }, bagian = []; let id = '', isi = [], pj = 0;
  d.baris.forEach((x) => { const n = JSON.stringify(x).length + 1; if (pj + n > 40000) { bagian.push({ no: bagian.length, baris: isi }); isi = []; pj = 0; } isi.push(x); pj += n; }); if (isi.length) bagian.push({ no: bagian.length, baris: isi });   // satu sel Sheets menampung 50.000 karakter
  try {
    maju('Menyiapkan', 2); const nama = d.berkas.length === 1 ? d.berkas[0].nama : `${d.berkas.length} berkas, bulan ${rentangBln([...new Set(d.berkas.flatMap((b) => b.bulan))].sort((a, b) => a - b))}`, akhir = d.baris.reduce((m, x) => (x.t > m ? x.t : m), '');
    id = f.id = (await api('impor.mulai', { jenis: 'SP2D', periode: akhir, nama, sidik: await sidikTeks(d.berkas.map((b) => b.sidik).sort().join()), baris: d.baris.length, cakupan: 'dinas' })).id_batch;
    for (let i = 0; i < bagian.length; i += 5) { maju(`Mengirim bagian ${Math.min(i + 5, bagian.length)} dari ${bagian.length}`, 5 + i / bagian.length * 70); await api('impor.kirim', { id_batch: id, bagian: bagian.slice(i, i + 5) }, { batas: 120000 }); }
    maju('Mencocokkan unit, subkegiatan, dan SPJF', 80); f.p = await api('impor.pratinjau', { id_batch: id }, { batas: 180000 }); f.proses = null; gambar(); P.selesai('Pratinjau siap diperiksa');
  } catch (e) { P.buang(); f.proses = null; toast(e.message, 'galat'); if (id) api('impor.batal', { id_batch: id, gagal: true, pesan: e.message }).catch(() => {}); gambarUlang(); }
};
function pratinjauSp2d(f) {
  const p = f.p, q = p.banding, kotak = (t, n, w) => h`<div class="kotak ${w || ''}"><span>${t}</span><b>${n}</b></div>`;
  return kartu('Pratinjau SP2D', h`<div class="grid enam pad">${kotak('Pembayaran baru', nf0.format(p.hitung.baru), 'biru')}${kotak('Sudah ada', nf0.format(p.hitung.tetap), 'hijau')}${kotak('Dihapus', nf0.format(p.hitung.hilang), p.hitung.hilang ? 'kuning' : '')}${kotak('Tidak cocok', nf0.format(p.hitung.salah), p.hitung.salah ? 'merah' : '')}${kotak('Total sebelum', rp(p.sebelum))}${kotak('Total sesudah', rp(p.sesudah))}</div>
  ${p.hitung.hilang ? banner('kuning', 'warning', `${p.hitung.hilang} pembayaran lama tidak ada lagi di berkas bulan yang sama, jadi dihapus.${p.terpilih ? ` ${p.terpilih} di antaranya sudah dipilih Operator.` : ''}`) : ''}
  ${q.sama + q.beda ? banner(q.beda ? 'kuning' : 'hijau', q.beda ? 'warning' : 'check_circle', h`<b>${q.beda ? `${q.beda} rekening berbeda dari SPJF, ${q.sama} rekening sama` : `Seluruh ${q.sama} rekening sama persis dengan SPJF`}</b> (posisi ${tgl(S.konteks.posisiSpjf)}).${q.beda ? h` Wajar bila posisi kedua datanya berbeda.<details><summary>Lihat rekening yang berbeda</summary>${tabel([{ t: 'Unit', f: (x) => unitSingkat(x.u) }, { t: 'Subkegiatan', f: (x) => h`<span class="kode">${x.k}</span>` }, { t: 'Rekening', f: (x) => h`<span class="kode">${x.r}</span>` }, { t: 'SP2D', k: 'num', f: (x) => rp(x.sp) }, { t: 'SPJF', k: 'num', f: (x) => rp(x.sj) }], q.daftar, { kartu: 1, nama: 'Rekening berbeda' })}</details>` : ''}`) : ''}
  ${p.salah.length ? h`${banner('merah', 'error', `${p.hitung.salah} pembayaran tidak cocok dan tidak ikut disimpan. Nama unit yang tidak dikenal dapat ditambahkan sebagai alias di Sistem, tab Unit.`)}${tabel([{ t: 'Unit pada berkas', f: (x) => x.u }, { t: 'Kode', f: (x) => h`<span class="kode">${x.k}</span>` }, { t: 'Sebab', f: (x) => x.p }, { t: 'Pembayaran', k: 'num', f: (x) => x.n }, { t: 'Nilai', k: 'num', f: (x) => rp(x.v) }], p.salah, { kartu: 1, nama: 'Tidak cocok' })}` : ''}
  ${tabel([{ t: 'Bulan', f: (x) => BULAN[x.b - 1], s: () => 'Jumlah' }, { t: 'Pembayaran', k: 'num', f: (x) => nf0.format(x.n), s: () => nf0.format(p.n) }, { t: 'Nilai', k: 'num', f: (x) => rp(x.v), s: () => rp(p.sesudah) }, { t: 'Sumber', f: (x) => (x.baru ? lencana('Dari berkas ini', 'biru') : x.n ? lencana('Tetap', 'netral') : lencana('Belum ada', 'netral')) }], p.bulan, { kaki: {}, kartu: 1, nama: 'SP2D per bulan' })}
  <div class="aksi-kanan">${tombol('Batalkan', 'impBatal')}${tombol('Aktifkan SP2D', 'sp2dAktif', { k: 'utama', mati: !(p.hitung.baru + p.hitung.tetap) })}</div>`, { k: 'rapat' });
}
AKSI.sp2dAktif = async (e) => {
  const f = FI(), p = f.p; if (!(await tanya('Aktifkan SP2D?', h`<p>${nf0.format(p.n)} pembayaran, seluruhnya <b>${rp(p.sesudah)}</b>, akan tampil di bawah rekeningnya pada laporan Operator.</p><p>Angka laporan tidak berubah sampai Operator memilih item, pekerjaan, atau kontraknya lalu menyimpan.</p>`, 'Aktifkan'))) return;
  const r = await lakukan(e, 'impor.aktifkan', { id_batch: f.id, sesudah: p.sesudah }, 'SP2D aktif untuk seluruh Operator.'); if (r) { f.p = null; f.d = null; f.catat = null; gambar(); }
};
