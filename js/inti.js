/* INTI — keadaan aplikasi, API, simpanan luring, format angka Indonesia, dan komponen dasar. */
'use strict';
const S = { token: '', saya: null, konteks: {}, unit: [], sub: [], arsip: [], paket: {}, kontrak: {}, admin: null, versi: '', f: {}, simpan: {} };
const HAL = {}, AKSI = {}, UBAH = {};                       // halaman, penangan klik, penangan input
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'], BLN = BULAN.map((b) => (b === 'Agustus' ? 'Agu' : b.slice(0, 3)));
const VERSI_TAMPILAN = '2.1.6';                              // versi berkas di GitHub Pages, tampil di Sistem > Status
const PERAN = { ADMIN: 'Administrator', SUBADMIN: 'Subadmin Keuangan', OPERATOR: 'Operator', KEPALA: 'Kepala Bidang/UPT', PIMPINAN: 'Pimpinan', TV: 'TV Mode' };
const $ = (q, a) => (a || document).querySelector(q), $$ = (q, a) => [...(a || document).querySelectorAll(q)];

/* ---------- HTML aman: semua sisipan di-escape kecuali hasil h`` ---------- */
const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const sisip = (v) => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(sisip).join('') : v === false || v === null || v === undefined ? '' : esc(v));
const h = (s, ...v) => new Html(s.reduce((a, x, i) => a + x + (i < v.length ? sisip(v[i]) : ''), ''));
const ik = (n, k) => new Html(`<svg class="ik ${k || ''}" viewBox="0 -960 960 960" aria-hidden="true"><path d="${IKON[n] || ''}"/></svg>`);

/* ---------- Format ---------- */
const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), nf0 = new Intl.NumberFormat('id-ID');
const ada = Hitung.ada, KOSONG = '–';
const rp = (n) => (!ada(n) ? KOSONG : (n < 0 ? '-' : '') + 'Rp\u00a0' + nf2.format(Math.abs(n)));
const rps = (s) => (!ada(s) ? KOSONG : rp(s / 100));       // dari sen
const pr = (n) => (!ada(n) ? KOSONG : nf2.format(n) + '%');
const dv = (n) => (!ada(n) ? KOSONG : (n > 0 ? '+' : '') + nf2.format(Math.round(n * 100) / 100 || 0));
const n2 = (n) => (!ada(n) ? '' : nf2.format(n));
const singkat = (s) => { const n = s / 100, a = Math.abs(n); return 'Rp\u00a0' + (a >= 1e12 ? nf2.format(n / 1e12) + ' T' : a >= 1e9 ? nf2.format(n / 1e9).replace(/,00$/, '') + ' M' : a >= 1e6 ? nf2.format(n / 1e6).replace(/,00$/, '') + ' jt' : nf0.format(n)); };
const tgl = (t) => (t ? `${+t.slice(8, 10)} ${BLN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : KOSONG), tglJam = (t) => (t ? tgl(t) + ' ' + t.slice(11, 16) : KOSONG);
const namaBulan = (n) => (n ? BULAN[n - 1] : 'Belum ada (Rp 0,00)');
/** Baca angka gaya Indonesia: "1.250.000,50", "1250000", atau "37,5". Kosong = null, tidak valid = NaN. */
function angka(t) {
  t = String(t === null || t === undefined ? '' : t).replace(/rp|%|\s|\u00a0/gi, ''); if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^-?\d+(\.\d*)?$|^-?\.\d+$/.test(t) ? Number(t) : NaN;
}
const inisial = (n) => n.replace(/\b(ir|h|hj|dr|drs)\.\s*/gi, '').split(',')[0].split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
/** Benar bila versi a sama dengan atau lebih baru dari b. Dibandingkan per angka: 2.0.10 lebih baru dari 2.0.9. */
const versiMin = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return true; };
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
const tunda = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const unitNama = (id) => (S.unit.find((u) => u.id === id) || { n: id }).n, unitSingkat = (id) => (S.unit.find((u) => u.id === id) || { s: id }).s;

/* ---------- Simpanan luring (IndexedDB, dikunci per pengguna) ---------- */
const IDB = (() => {
  let db; const buka = () => db || (db = new Promise((ok) => { try { const r = indexedDB.open('erfk', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch (e) { ok(null); } }));
  const kerja = async (mode, f) => { const d = await buka(); if (!d) return null; return new Promise((ok) => { try { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
  return { ambil: (k) => kerja('readonly', (s) => s.get(k)), taruh: (k, v) => kerja('readwrite', (s) => s.put(v, k)), hapus: (k) => kerja('readwrite', (s) => s.delete(k)), kosong: () => kerja('readwrite', (s) => s.clear()) };
})();
const simpanToken = (t) => { S.token = t; try { t ? localStorage.setItem('erfk_token', t) : localStorage.removeItem('erfk_token'); } catch (e) { /* mode privat */ } };
const bacaToken = () => { try { return localStorage.getItem('erfk_token') || ''; } catch (e) { return ''; } };

/* ---------- API ---------- */
class Galat extends Error { constructor(k, p, d) { super(p); this.kode = k; this.data = d; } }
async function sekali(q, batas) {
  if (window.DEMO_KIRIM) return window.DEMO_KIRIM(q);
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(KONFIG.API_URL)) throw new Galat('SETUP', 'Alamat API belum diisi di js/config.js.');
  const c = new AbortController(), t = setTimeout(() => c.abort(), batas);
  try { const r = await fetch(KONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(q), signal: c.signal, redirect: 'follow' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
/** Setiap permintaan membawa ID operasi, jadi percobaan ulang tidak pernah menyimpan dua kali. */
async function api(aksi, data, o = {}) {
  const q = { aksi, token: S.token, data: data || {}, op: o.op || uid() }; let r, akhir;
  for (let i = 0; i < 5; i++) {
    try { r = await sekali(q, o.batas || 60000); if (r.ok || r.kode !== 'SIBUK') break; akhir = new Galat('SIBUK', r.pesan); r = null; } catch (e) { if (e instanceof Galat) throw e; akhir = new Galat('JARINGAN', 'Server tidak terjangkau. Periksa koneksi internet.'); if (i >= 2) break; }
    await jeda(600 * 2 ** i + Math.random() * 600);
  }
  if (!r) throw akhir;
  if (r.ok) return r.data;
  if (r.kode === 'SESI' && aksi !== 'auth.masuk') { await akhiriLokal(r.pesan); }
  throw new Galat(r.kode, r.pesan, r.data);
}
async function akhiriLokal(pesan) {
  if (!S.saya && !S.token) return; simpanToken(''); clearInterval(S.jam); const kotor = S.saya ? await IDB.ambil('draf|' + S.saya.id) : null, id = S.saya && S.saya.id;
  await IDB.kosong(); if (kotor && pesan) await IDB.taruh('draf|' + id, kotor);          // isian yang belum tersimpan tetap aman bila sesi terputus
  Object.assign(S, { saya: null, sub: [], unit: [], arsip: [], paket: {}, kontrak: {}, admin: null, versi: '', f: {}, M: null }); tutupLapis(); location.hash = ''; tampilMasuk(pesan);
}

/* ---------- Muat dan segarkan data ---------- */
const tandaPaket = (b) => [b.d, b.lp ? b.lp.v : 0, S.konteks.batchRak, S.konteks.batchSpjf, S.konteks.bulan].join('|');
function terapkan(d) { Object.assign(S, { versi: d.versi, konteks: d.konteks, unit: d.unit, sub: d.sub, arsip: d.arsip, agg: d.agg, rakBulan: d.rakBulan, saya: d.saya, waktu: Date.now() }); }
const simpanLokal = tunda(() => S.saya && IDB.taruh('boot', { id: S.saya.id, versi: S.versi, konteks: S.konteks, unit: S.unit, sub: S.sub, arsip: S.arsip, agg: S.agg, rakBulan: S.rakBulan, saya: S.saya }), 300);
let sedangMuat = null;
function segarkan(o = {}) {
  if (sedangMuat) return sedangMuat;
  document.body.classList.add('menyegarkan');
  return (sedangMuat = (async () => {
    try {
      const d = await api('data.boot', { versi: o.paksa ? '' : S.versi });
      if (!d.sama) { const menunggu = S.sub.filter((b) => S.simpan[b.id]); terapkan(d); menunggu.forEach((l) => { const i = S.sub.findIndex((b) => b.id === l.id); if (i >= 0) S.sub[i].lp = l.lp; }); simpanLokal(); if (!o.diam) gambarUlang(); } S.waktu = Date.now(); prasiap(); cekVersi(); return !d.sama;
    } catch (e) { if (e.kode === 'GANTI_SANDI') tampilGanti(); else if (e.kode !== 'SESI' && !o.latar) toast(e.message, 'galat'); if (o.lempar) throw e; } finally { sedangMuat = null; document.body.classList.remove('menyegarkan'); }
  })());
}
/** Ambil paket formulir di belakang layar supaya membuka subkegiatan tidak menunggu server. */
let sedangSiap = false;
async function prasiap() {
  if (sedangSiap || !S.saya || !['OPERATOR', 'KEPALA'].includes(S.saya.peran)) return; sedangSiap = true;
  try { for (;;) { const ids = S.sub.filter((b) => (S.paket[b.id] || {}).tanda !== tandaPaket(b) && !S.simpan[b.id]).slice(0, 20).map((b) => b.id); if (!ids.length || !S.saya) { if (S.saya && S.r && S.r.h === 'laporan' && !$('.banner [data-klik=bagiBuka]') && kartuBagi()) gambarUlang(); break; } await ambilPaket(ids); await jeda(150); } } catch (e) { /* dicoba lagi saat dibuka */ } finally { sedangSiap = false; }
}
async function ambilPaket(ids) {
  const tanda = {}; ids.forEach((i) => { tanda[i] = tandaPaket(S.sub.find((b) => b.id === i)); });
  const d = await api('data.paket', { ids }); ids.forEach((i) => { S.paket[i] = Object.assign(d.paket[i], { tanda: tanda[i] }); }); terimaKontrak(d.kontrak); simpanPaket(); return d;
}
function terimaKontrak(k) { if (!k) return; k.forEach((x) => { S.kontrak[x.id_kontrak] = x; }); }
const simpanPaket = tunda(() => S.saya && IDB.taruh('paket', { id: S.saya.id, paket: S.paket, kontrak: S.kontrak }), 800);
async function adminMuat(paksa) { if (S.admin && !paksa) { if (Date.now() - S.adminWaktu > 60000) adminAmbil().then(gambarUlang).catch(() => {}); return S.admin; } return adminAmbil(); }
async function adminAmbil() { S.admin = await api('admin.paket'); S.adminWaktu = Date.now(); return S.admin; }

/* ---------- Angka turunan ---------- */
/**
 * Semua dashboard berpusat pada isian Operator: iPct/itPct/sisaI = realisasi, target, dan sisa pagu menurut isian.
 * sPct (SPJF) dan rPct (RAK) hanya pembanding. Laporan yang belum diisi dihitung nol, sama seperti fisik.
 */
const isianAgg = (a) => { const P = (n, ok) => (ok && a.p ? n / a.p * 100 : null), ok = a.lapor > 0; return Object.assign(a, { iPct: P(a.i, ok), itPct: P(a.t, ok), ibPct: P(a.i + a.bl, ok), sisaI: a.p - a.i, sPct: P(a.sj, a.adaSj), rPct: P(a.rk, a.adaRak) }); };
const bulanHidup = () => (S.konteks.posisiSpjf ? +S.konteks.posisiSpjf.slice(5, 7) : S.konteks.bulan || 0);
function aggUnit(id) { const a = S.agg ? (S.agg[id] ? Hitung.turunan({ ...S.agg[id] }) : null) : ((b) => (b.length ? Hitung.agregat(b, S.konteks.bulan) : null))(S.sub.filter((x) => x.u === id)); return a && isianAgg(a); }
function ringkasUnit() { const u = S.unit.map((x) => ({ u: x, a: aggUnit(x.id) })).filter((x) => x.a); return { unit: u, total: isianAgg(Hitung.gabung(u.map((x) => x.a))) }; }
/** Arsip terbaik tiap bulan: resmi mengalahkan migrasi, yang terbaru mengalahkan yang lama. */
function arsipBulan(m) { return S.arsip.filter((a) => a.bulan === m).sort((a, b) => (a.sumber === 'resmi') - (b.sumber === 'resmi') || a.w.localeCompare(b.w)).pop() || null; }
function aggArsip(a, idUnit) { const d = Object.keys(a.u).filter((k) => !idUnit || k === idUnit).map((k) => a.u[k]); return d.length ? Hitung.gabung(d) : null; }
function tren(idUnit) {
  const kini = bulanHidup(), t = ringkasUnit(), live = idUnit ? aggUnit(idUnit) : t.total, o = { tk: [], rk: [], rf: [] }, sub = S.sub.filter((b) => !idUnit || b.u === idUnit);
  for (let m = 1; m <= 12; m++) {
    const a = m < kini ? arsipBulan(m) : null, x = m === kini ? live : a ? aggArsip(a, idUnit) : null; let rak = null;
    if (live && live.adaRak && live.p) { const s = S.rakBulan ? Object.keys(S.rakBulan).filter((k) => !idUnit || k === idUnit).reduce((q, k) => q + S.rakBulan[k][m - 1], 0) : sub.reduce((q, b) => q + (b.rb ? Hitung.sen(b.rb[m - 1]) : 0), 0); rak = s / live.p * 100; }
    o.tk.push(rak); o.rk.push(!x ? null : a && a.sumber !== 'resmi' ? x.kPct : isianAgg(x).iPct); o.rf.push(x ? x.fPct : null);
  }
  return o;
}

/* ---------- Komponen ---------- */
const STATUS = { sesuai: ['Sesuai SPJF', 'hijau', 'check_circle'], kurang: ['Kurang', 'merah', 'arrow_downward'], lebih: ['Lebih', 'merah', 'arrow_upward'], rekonsiliasi: ['Perlu rekonsiliasi', 'kuning', 'warning'], menunggu: ['Menunggu data', 'netral', 'hourglass_empty'], dpa: ['DPA belum aktif', 'netral', 'pause_circle'], terkunci: ['Terkunci', 'netral', 'lock'] };
const PENANDA = { tidak_selaras: ['Tidak selaras', 'merah', 'error'], fisik_bawah: ['Fisik di bawah keuangan', 'kuning', 'warning'], fisik_kosong: ['Fisik kosong keuangan ada', 'kuning', 'warning'], tanpa_keterangan: ['Keterangan belum diisi', 'netral', 'edit_note'], rekonsiliasi: ['Perlu rekonsiliasi', 'kuning', 'warning'], target_beda: ['Target belum sesuai RAK', 'kuning', 'warning'] };
const lencana = (t, w, i) => h`<span class="lencana ${w}">${i ? ik(i) : ''}${t}</span>`;
const stLencana = (b) => (S.simpan[b.id] ? h`<span class="lencana biru">${ik('sync', 'putar')}Menyimpan…</span>` : lencana(...STATUS[Hitung.status(b)]));
const tandaLencana = (b) => { const d = Hitung.penanda(b, S.konteks.bulan); return d.length ? d.map((k) => lencana(...PENANDA[k])) : Hitung.status(b) === 'sesuai' ? lencana(...STATUS.sesuai) : ''; };
const warnaDv = (n) => (ada(n) && n < -0.005 ? 'teks-merah' : '');
const devHtml = (n) => h`<span class="${warnaDv(n)}">${ada(n) && Math.abs(n) >= .005 ? ik(n < 0 ? 'arrow_downward' : 'arrow_upward', 'kecil') : ''}${dv(n)}</span>`;
const tombol = (t, klik, o = {}) => h`<button type="${o.kirim ? 'submit' : 'button'}" class="btn ${o.k || ''}" ${o.judul ? h`title="${o.judul}"` : ''} ${klik ? h`data-klik="${klik}"` : ''} ${ada(o.id) ? h`data-id="${o.id}"` : ''} ${o.mati ? h`disabled` : ''}>${o.i ? ik(o.i) : ''}${t}</button>`;
const kartu = (judul, isi, o = {}) => h`<section class="kartu ${o.k || ''}">${judul ? h`<header class="kartu-kepala"><h2>${judul}</h2>${o.aksi || ''}</header>` : ''}${isi}</section>`;
const banner = (w, i, t, aksi) => h`<div class="banner ${w}" role="${w === 'merah' ? 'alert' : 'note'}">${ik(i)}<div>${t}</div>${aksi || ''}</div>`;
const kosong = (t, k) => h`<div class="kosong">${ik('inbox')}<p>${t}</p>${k ? h`<small>${k}</small>` : ''}</div>`;
const medan = (label, isi, o = {}) => h`<label class="medan ${o.k || ''}"><span>${label}${o.wajib ? h` <b class="teks-merah" aria-hidden="true">*</b>` : ''}</span>${isi}${o.bantu ? h`<small>${o.bantu}</small>` : ''}<em class="salah" data-salah="${o.n || ''}"></em></label>`;
const isian = (n, v, o = {}) => h`<input name="${n}" type="${o.t || 'text'}" value="${v}" ${o.wajib ? h`required` : ''} ${o.p ? h`placeholder="${o.p}"` : ''} ${o.angka ? h`inputmode="decimal" class="kanan" data-uang` : ''} ${o.mati ? h`disabled` : ''} autocomplete="${o.auto || 'off'}">`;
const pilihan = (n, daftar, v, o = {}) => h`<select name="${n}" ${o.ubah ? h`data-ubah="${o.ubah}"` : ''} ${ada(o.id) ? h`data-id="${o.id}"` : ''} ${o.mati ? h`disabled` : ''} ${o.label ? h`aria-label="${o.label}"` : ''}>${daftar.map(([k, t]) => h`<option value="${k}" ${String(k) === String(v) ? h`selected` : ''}>${t}</option>`)}</select>`;
/** Tabel: kolom {t judul, f isi, k kelas, l lebar minimum}; di ponsel berubah menjadi kartu bila o.kartu. */
function tabel(kol, baris, o = {}) {
  if (!baris.length) return o.kosong || kosong('Tidak ada data.');
  return h`<div class="gulir ${o.k || ''}" tabindex="0" role="region" aria-label="${o.nama || 'Tabel'}"><table class="tabel ${o.kartu ? 'jadi-kartu' : ''}"><thead><tr>${kol.map((c) => h`<th scope="col" class="${c.k || ''}" ${c.l ? h`style="min-width:${c.l}px"` : ''}>${c.t}</th>`)}</tr></thead><tbody>${baris.map((b) => h`<tr ${o.klik ? h`data-klik="${o.klik}" data-id="${b.id}" tabindex="0" class="bisa-klik"` : ''}>${kol.map((c, i) => (i ? h`<td class="${c.k || ''}" data-l="${c.t}">${c.f(b)}</td>` : h`<th scope="row" class="${c.k || ''}" data-l="${c.t}">${c.f(b)}</th>`))}</tr>`)}</tbody>${o.kaki ? h`<tfoot>${[].concat(o.kaki).map((z, i) => h`<tr>${kol.map((c) => h`<td class="${c.k || ''}" data-l="${c.t}">${c.s ? c.s(z, i) : ''}</td>`)}</tr>`)}</tfoot>` : ''}</table></div>`;
}
function halaman(n, hal, per, aksi) {
  const J = Math.max(1, Math.ceil(n / per)); if (!n) return '';
  const no = [...new Set([1, hal - 1, hal, hal + 1, J])].filter((x) => x >= 1 && x <= J);
  return h`<nav class="halaman" aria-label="Halaman"><span>Menampilkan ${(hal - 1) * per + 1}–${Math.min(n, hal * per)} dari ${n}</span>${J > 1 ? h`<div>${tombol('Sebelumnya', aksi, { id: hal - 1, mati: hal === 1 })}${no.map((x, i) => h`${i && x - no[i - 1] > 1 ? h`<i>…</i>` : ''}<button type="button" class="btn ${x === hal ? 'utama' : ''}" data-klik="${aksi}" data-id="${x}" ${x === hal ? h`aria-current="page"` : ''}>${x}</button>`)}${tombol('Berikutnya', aksi, { id: hal + 1, mati: hal === J })}</div>` : ''}</nav>`;
}
const tabs = (daftar, aktif, aksi) => h`<div class="tabs" role="tablist">${daftar.map(([k, t]) => h`<button type="button" role="tab" aria-selected="${k === aktif}" data-klik="${aksi}" data-id="${k}">${t}</button>`)}</div>`;
const batang = (p) => h`<div class="batang" role="progressbar" aria-valuenow="${Math.round(p || 0)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, Math.max(0, p || 0))}%"></i></div>`;

/* ---------- Pemberitahuan versi baru ---------- */
/** Halaman yang lama terbuka bisa tertinggal dari berkas di server. Nomor versi pada index.html dibandingkan dengan versi yang sedang berjalan. */
let versiBaru = '', versiCek = 0;
async function cekVersi() {
  if (window.DEMO_KIRIM || versiBaru || Date.now() - versiCek < 600000) return; versiCek = Date.now();
  try { const r = await fetch(location.pathname, { cache: 'no-store' }), v = r.ok && (/inti\.js\?v=([\d.]+)/.exec(await r.text()) || [])[1]; if (v && !versiMin(VERSI_TAMPILAN, v)) { versiBaru = v; barVersi(); } } catch (e) { /* luring */ }
}
function barVersi() {
  if (!versiBaru || $('#versi-baru')) return; const e = document.createElement('div'); e.id = 'versi-baru'; e.setAttribute('role', 'status');
  e.innerHTML = h`${ik('refresh')}<div><b>Versi baru E-RFK tersedia</b><small>Muat ulang untuk memakai versi ${versiBaru}. Isian yang belum disimpan tetap ada.</small></div><div>${tombol('Nanti', 'versiNanti')}${tombol('Muat ulang', 'versiMuat', { k: 'kuning' })}</div>`; document.body.append(e);
}
AKSI.versiNanti = () => { $('#versi-baru').remove(); setTimeout(barVersi, 1800000); };
AKSI.versiMuat = async () => {
  if (Object.keys(S.simpan).length || document.body.classList.contains('berproses')) return toast('Tunggu sampai proses yang berjalan selesai.', 'biru');
  if (S.M && S.M.kotor) { simpanDraf(true); await tulisDraf(); } S.muatUlang = true; try { await fetch(location.pathname, { cache: 'reload' }); } catch (e) { /* tetap dimuat ulang */ } location.reload();
};

/* ---------- Tanda proses ---------- */
/** Penanda besar di dalam halaman selama isinya sedang diambil. */
const muatBesar = (judul, sub, id) => h`<div class="muat-besar" role="status"><i class="cincin" aria-hidden="true"></i><div><b>${judul}</b><small ${id ? h`id="${id}"` : ''}>${sub || 'Mohon tunggu sebentar'}</small><div class="batang jalan"><i></i></div></div></div>`;
/** Beri peramban waktu menggambar sebelum pekerjaan berat dimulai. */
const lukis = () => Promise.race([new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))), jeda(120)]);
const PROSES = new Set(); let prosesJam = null;
/**
 * Kartu di tengah atas untuk setiap pekerjaan yang ditunggu pengguna: menyimpan, membuka, mengunggah, mengunduh.
 * Kembalian: ubah(sub, persen), selesai(teks), buang().
 */
function proses(judul, sub = '') {
  let wadah = $('#proses'); if (!wadah) { wadah = document.createElement('div'); wadah.id = 'proses'; wadah.setAttribute('role', 'status'); wadah.setAttribute('aria-live', 'polite'); document.body.append(wadah); }
  const e = document.createElement('div'); e.className = 'proses'; e.innerHTML = h`<i class="cincin" aria-hidden="true"></i><div><b>${judul}</b><small></small><div class="batang jalan"><i></i></div></div><time></time>`; wadah.append(e);
  const [b, s, g, w] = ['b', 'small', '.batang', 'time'].map((x) => $(x, e)), p = { mulai: Date.now(), detik() { const n = Math.floor((Date.now() - p.mulai) / 1000); w.textContent = n > 2 ? n + ' detik' : ''; if (n > 19 && !e.classList.contains('lama')) { e.classList.add('lama'); if (!s.textContent) p.ubah('Server masih bekerja. Jangan tutup halaman ini.'); } } };
  const henti = () => { PROSES.delete(p); document.body.classList.toggle('berproses', PROSES.size > 0); if (!PROSES.size) { clearInterval(prosesJam); prosesJam = null; } };
  p.ubah = (t, persen) => { s.textContent = t || ''; if (ada(persen)) { g.classList.remove('jalan'); g.firstChild.style.width = Math.min(100, Math.max(2, persen)) + '%'; } };
  p.buang = () => { if (!PROSES.has(p)) return; henti(); e.remove(); };
  p.selesai = (t) => { if (!PROSES.has(p)) return; henti(); e.className = 'proses beres'; e.innerHTML = h`${ik('check_circle')}<div><b>${t || 'Selesai'}</b></div>`; setTimeout(() => e.classList.add('pergi'), 2600); setTimeout(() => e.remove(), 2900); };
  PROSES.add(p); document.body.classList.add('berproses'); if (!prosesJam) prosesJam = setInterval(() => PROSES.forEach((x) => x.detik()), 1000); p.ubah(sub); return p;
}

/* ---------- Toast, dialog, drawer ---------- */
function toast(t, w = 'hijau', aksi) {
  const e = document.createElement('div'); e.className = 'toast ' + w; e.innerHTML = h`${ik(w === 'galat' ? 'error' : w === 'biru' ? 'info' : 'check_circle')}<span>${t}</span>`; if (aksi) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = aksi[0]; b.onclick = () => { e.remove(); aksi[1](); }; e.append(b); }
  $('#toast').append(e); setTimeout(() => e.remove(), w === 'galat' ? 9000 : 4500);
}
let fokusLama = null;
function lapis(isi, o = {}) {
  if (!$('#lapis').firstChild) fokusLama = document.activeElement; const sama = ($('#judul-lapis') || {}).textContent === o.judul;   // digambar ulang: tanpa animasi buka
  $('#lapis').innerHTML = h`<div class="tirai" ${o.kunci ? '' : h`data-klik="tutupLapis"`}></div><div class="${o.drawer ? 'drawer' : 'dialog'}" role="dialog" aria-modal="true" aria-labelledby="judul-lapis" style="${o.lebar ? `--l:${o.lebar}px` : ''}"><header><h2 id="judul-lapis">${o.judul}</h2>${o.kunci ? '' : h`<button type="button" class="ikon-btn" data-klik="tutupLapis" aria-label="Tutup">${ik('close')}</button>`}</header>${isi}</div>`;
  if (sama) $$('#lapis > *').forEach((e) => { e.style.animation = 'none'; });
  $('#lapis').tutup = o.tutup || null; const f = $('#lapis input:not([disabled]):not([type=hidden]),#lapis textarea,#lapis select,#lapis .btn'); if (f) f.focus();
}
function tutupLapis() { const L = $('#lapis'); if (!L.firstChild) return; const f = L.tutup; L.innerHTML = ''; L.tutup = null; if (f) f(); if (fokusLama && document.contains(fokusLama)) fokusLama.focus(); }
AKSI.tutupLapis = tutupLapis;
function tanya(judul, isi, ya = 'Lanjutkan', o = {}) {
  return new Promise((ok) => { let jawab = false; lapis(h`<div class="lapis-isi">${isi}</div><footer>${tombol(o.tidak || 'Batal', 'tutupLapis')}${tombol(ya, 'jawabYa', { k: o.bahaya ? 'bahaya' : 'utama' })}</footer>`, { judul, tutup: () => ok(jawab) }); AKSI.jawabYa = () => { jawab = true; tutupLapis(); }; });
}
/** Kunci tombol, tampilkan kartu proses, lalu hasil atau galat yang jelas. Pekerjaan menerima kartu prosesnya. */
async function kerjakan(el, f, sukses, judul, sub) {
  const b = el && el.closest ? el.closest('button') || $('button[type=submit]', el) : null; if (b) { if (b.dataset.sibuk) return; b.dataset.sibuk = 1; b.disabled = true; b.classList.add('sibuk'); }
  const p = proses(judul || 'Memproses', sub);
  try { await lukis(); const r = await f(p); if (sukses) p.selesai(sukses); return r; } catch (e) { if (e.kode !== 'SESI') toast(e.message || 'Terjadi galat.', 'galat'); console.warn(e); return undefined; } finally { p.buang(); if (b) { delete b.dataset.sibuk; b.disabled = false; b.classList.remove('sibuk'); } }
}
const formData = (f) => { const o = {}; $$('[name]', f).forEach((e) => { if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; } else o[e.name] = e.type === 'checkbox' ? e.checked : e.value.trim(); }); return o; };
/** Tandai medan yang salah di dekat isiannya. Mengembalikan true bila bersih. */
function salahkan(f, s) { $$('.salah', f).forEach((e) => { e.textContent = ''; }); $$('[aria-invalid]', f).forEach((e) => e.removeAttribute('aria-invalid')); const k = Object.keys(s); k.forEach((n) => { const e = $(`[data-salah="${n}"]`, f), i = $(`[name="${n}"]`, f); if (e) e.textContent = s[n]; if (i) i.setAttribute('aria-invalid', 'true'); }); if (k.length) { const i = $(`[name="${k[0]}"]`, f); if (i) i.focus(); } return !k.length; }

/* ---------- Kerangka dan navigasi ---------- */
const MENU = {
  ADMIN: [['ringkasan', 'Ringkasan Dinas', 'dashboard'], ['pimpinan', 'Dashboard Pimpinan', 'monitoring'], ['subkegiatan', 'RFK per Subkegiatan', 'list_alt'], ['tahun', 'Tahun dan Revisi', 'calendar_month'], ['dpa', 'Kelola DPA', 'folder_open'], ['impor', 'Impor Data', 'upload_file'], ['blud', 'BLUD', 'account_balance_wallet'], ['rekap', 'Rekap', 'summarize'], ['ekspor', 'Ekspor', 'download'], ['sistem', 'Sistem', 'settings']],
  SUBADMIN: [['ringkasan', 'Ringkasan Dinas', 'dashboard'], ['pimpinan', 'Dashboard Pimpinan', 'monitoring'], ['subkegiatan', 'RFK per Subkegiatan', 'list_alt'], ['dpa', 'Status DPA', 'folder_open'], ['impor', 'Impor Data', 'upload_file'], ['blud', 'BLUD', 'account_balance_wallet'], ['rekap', 'Rekap', 'summarize'], ['ekspor', 'Ekspor', 'download']],
  OPERATOR: [['laporan', 'Laporan Pekerjaan', 'list_alt'], ['unit', 'Dashboard Unit', 'dashboard'], ['blud', 'BLUD', 'account_balance_wallet'], ['rekap', 'Rekap', 'description']],
  KEPALA: [['unit', 'Dashboard Unit', 'dashboard'], ['rekap', 'Rekap', 'description']],
  PIMPINAN: [['pimpinan', 'Dashboard Pimpinan', 'monitoring'], ['rekap', 'Rekap', 'description'], ['tv', 'TV Mode', 'tv']], TV: [['tv', 'TV Mode', 'tv']]
};
/** Kelompok menu samping. Menu yang tidak dimiliki peran dilewati. */
const MENU_GRUP = [['Menu utama', ['ringkasan', 'pimpinan', 'laporan', 'unit', 'tv']], ['Pelaporan', ['subkegiatan', 'rekap', 'ekspor']], ['Data anggaran', ['tahun', 'dpa', 'impor', 'blud']], ['Pengaturan', ['sistem']]];
const menuSaya = () => MENU[S.saya.peran].filter((m) => (m[0] !== 'blud' || S.saya.peran !== 'OPERATOR' || S.unit.some((u) => u.b)) && (m[0] !== 'impor' || S.saya.hakImpor));
const rute = () => { const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), m = menuSaya(), bebas = { isi: ['OPERATOR', 'KEPALA', 'ADMIN', 'SUBADMIN'], unitrinci: ['PIMPINAN', 'ADMIN', 'SUBADMIN'], tv: ['ADMIN', 'SUBADMIN'] }; return m.some((x) => x[0] === p[0]) || (bebas[p[0]] || []).includes(S.saya.peran) ? { h: p[0], id: p[1] || '' } : { h: m[0][0], id: '' }; };
const ke = (x) => { if (location.hash === '#/' + x) gambar(); else location.hash = '#/' + x; };
AKSI.ke = (e) => ke(e.dataset.id);
function konteksStrip() {
  const k = S.konteks; if (!k.tahun) return h`<div class="konteks"><p>Belum ada tahun anggaran aktif.</p></div>`;
  return h`<div class="konteks"><dl><div><dt>Tahun</dt><dd>${k.tahun}</dd></div><div><dt>Revisi:</dt><dd>${k.revisi.label}</dd></div><div><dt>Bulan RAK:</dt><dd>${k.bulan ? BULAN[k.bulan - 1] : 'Rp 0,00'}</dd></div><div><dt>Posisi SPJF:</dt><dd>${k.posisiSpjf ? tgl(k.posisiSpjf) : 'Belum diimpor'}</dd></div></dl></div>`;
}
AKSI.muatUlang = (e) => kerjakan(e, () => segarkan({ paksa: true, lempar: true }), 'Data terbaru sudah dimuat', 'Memuat data terbaru', 'Pagu, RAK, SPJF, dan laporan');
function kerangka() {
  const m = menuSaya(), s = S.saya, u = s.peran === 'PIMPINAN' || s.semua ? 'Dinas PUPRPKPP Prov. Riau' : s.unit.map(unitSingkat).join(', ');
  $('#app').innerHTML = h`<a class="lompat" href="#isi" data-klik="lompat">Lompat ke isi</a><div class="kerangka"><aside class="samping" id="samping"><div class="merek"><span>${ik('account_balance')}</span><div><b>E-RFK</b><small>Dinas PUPRPKPP Prov. Riau</small></div><button type="button" class="ikon-btn hp" data-klik="menuTutup" aria-label="Tutup menu">${ik('close')}</button></div><nav aria-label="Menu ${PERAN[s.peran]}">${MENU_GRUP.map(([g, d]) => [g, m.filter((x) => d.includes(x[0]))]).filter((g) => g[1].length).map(([g, d]) => h`<div class="menu-grup" role="group" aria-label="${g}"><p aria-hidden="true">${g}</p>${d.map((x) => h`<a href="#/${x[0]}" data-menu="${x[0]}" title="${x[1]}">${ik(x[2])}<span>${x[1]}</span></a>`)}</div>`)}</nav><button type="button" class="keluar" data-klik="keluar" title="Keluar">${ik('logout')}<span>Keluar</span></button></aside><div class="tirai-menu" data-klik="menuTutup"></div>
  <div class="utama-kolom"><header class="atas"><div class="atas-baris"><button type="button" class="ikon-btn hp" data-klik="menuBuka" aria-label="Buka menu">${ik('menu')}</button><h1 id="judul"></h1><div class="atas-kanan">${tombol('Muat ulang', 'muatUlang', { i: 'refresh', k: 'segar' })}<button type="button" class="ikon-btn" data-klik="lonceng" aria-label="Pemberitahuan" id="lonceng">${ik('notifications')}</button><div class="orang"><b>${s.nama}</b><small>${PERAN[s.peran]}${u ? ' · ' + u : ''}</small></div><button type="button" class="avatar" data-klik="akun" aria-label="Akun ${s.nama}">${inisial(s.nama)}</button></div></div><div id="strip"></div></header><main id="isi" tabindex="-1"></main></div></div>`;
}
AKSI.lompat = (e, ev) => { ev.preventDefault(); $('#isi').focus(); };
AKSI.menuBuka = () => document.body.classList.add('menu-buka'); AKSI.menuTutup = () => document.body.classList.remove('menu-buka');
AKSI.akun = () => lapis(h`<div class="lapis-isi"><p><b>${S.saya.nama}</b><br>${S.saya.username} · ${PERAN[S.saya.peran]}</p>${S.saya.semua ? '' : h`<p>Unit: ${S.saya.unit.map(unitNama).join(', ')}</p>`}</div><footer>${tombol('Ganti kata sandi', 'gantiSandi', { i: 'lock_reset' })}${tombol('Keluar', 'keluar', { i: 'logout' })}</footer>`, { judul: 'Akun saya' });
AKSI.gantiSandi = () => { tutupLapis(); tampilGanti(true); };
AKSI.keluar = async () => { if (S.M && S.M.kotor && !(await tanya('Keluar sekarang?', h`<p>Perubahan pada formulir belum disimpan dan akan hilang.</p>`, 'Keluar', { bahaya: true }))) return; if (Object.keys(S.simpan).length) return toast('Tunggu sampai penyimpanan selesai.', 'biru'); tutupLapis(); const e = document.createElement('div'); e.className = 'layar-keluar'; e.innerHTML = muatBesar('Keluar dari aplikasi', 'Mengakhiri sesi Anda'); document.body.append(e);
  try { await Promise.all([Promise.race([api('auth.keluar').catch(() => {}), jeda(2500)]), jeda(900)]); await akhiriLokal(''); tampilMasuk('Anda sudah keluar.'); } finally { e.remove(); } };
function pemberitahuan() {
  const d = [], k = S.konteks, p = S.saya.peran, tuju = p === 'OPERATOR' ? 'laporan' : p === 'KEPALA' ? 'unit' : p === 'PIMPINAN' ? 'pimpinan' : 'subkegiatan', jml = (f) => S.sub.filter(f).length; let n;
  if (k.maintenance) d.push(['warning', 'Portal sedang dalam pemeliharaan. Penyimpanan dihentikan sementara.', '']);
  if (k.bedaBulan) d.push(['warning', `Bulan RAK (${namaBulan(k.bulan)}) berbeda dari bulan SPJF (${tgl(k.posisiSpjf)}).`, '']);
  if ((n = jml((b) => b.rk))) d.push(['warning', n + ' subkegiatan perlu rekonsiliasi DPA.', tuju, 'rekonsiliasi']);
  if ((n = jml((b) => b.kc === 'pagu'))) d.push(['lock', n + ' subkegiatan terkunci karena DPA baru belum terbit.', tuju, 'terkunci']);
  if ((n = jml((b) => Hitung.selisih(b)))) d.push(['error', n + ' subkegiatan memiliki realisasi yang berbeda dari SPJF.', tuju, 'selisih']);
  if ((n = jml((b) => Hitung.selisihTarget(b, k.bulan)))) d.push(['error', n + ' subkegiatan memiliki target yang berbeda dari RAK.', tuju, 'target_beda']);
  if ((n = jml(lewatMasa))) d.push(['warning', n + ' subkegiatan memiliki kontrak yang lewat masa pelaksanaan, tetapi fisiknya belum 100%.', p === 'OPERATOR' ? tuju : '', 'masa']);
  if ((n = jml((b) => !b.lp && !b.kc))) d.push(['edit_note', n + ' subkegiatan belum memiliki laporan.', tuju, 'menunggu']);
  return d;
}
AKSI.lonceng = () => { const d = pemberitahuan(); lapis(h`<div class="lapis-isi">${d.length ? h`<ul class="daftar-pemberitahuan">${d.map((x) => h`<li>${ik(x[0])}<span>${x[1]}</span>${x[2] ? tombol('Lihat', 'lihatPemberitahuan', { id: x[2] + '|' + (x[3] || '') }) : ''}</li>`)}</ul>` : kosong('Tidak ada pemberitahuan.')}</div>`, { judul: 'Pemberitahuan', drawer: true, lebar: 420 }); };
AKSI.lihatPemberitahuan = (e) => { const [t, f] = e.dataset.id.split('|'); const saring = ['selisih', 'target_beda', 'masa'].includes(f); S.f.laporan = { st: saring ? '' : f, tanda: saring ? f : '' }; S.f.sub = { tanda: f === 'selisih' ? 'tidak_selaras' : ['rekonsiliasi', 'target_beda'].includes(f) ? f : f === 'menunggu' ? 'tanpa_keterangan' : '' }; tutupLapis(); ke(t); };
let halKini = '';
function gambar() {
  if (!S.saya) return; const r = rute(), H = HAL[r.h]; S.r = r; document.body.classList.remove('menu-buka');
  if (r.h === 'tv') { halKini = 'tv|'; document.body.className = 'tv'; HAL.tv.gambar(); return; }
  if (document.body.classList.contains('tv') || !$('#isi')) { document.body.className = ''; clearInterval(S.tvJam); kerangka(); }
  const baru = halKini !== r.h + '|' + r.id; halKini = r.h + '|' + r.id;
  document.body.classList.toggle('sempit', !!H.sempit); document.body.classList.toggle('kaki', r.h === 'isi'); /* daftar dan formulir tetap satu layar penuh */ if (baru && (S.penuh || S.panel)) { const p = r.h !== 'isi' && ['laporan', 'unit', 'subkegiatan'].includes(r.h) ? r.h : ''; S.penuh = r.h === 'isi'; S.panel = p; if (!S.penuh && !p) layarPenuh(false); } document.body.classList.toggle('perbesar', !!S.penuh && r.h === 'isi'); document.body.classList.toggle('panel-penuh', !!S.panel); $('#judul').textContent = H.judul(r); document.title = H.judul(r) + ' · E-RFK';
  $$('[data-menu]').forEach((a) => { const x = a.dataset.menu === (H.menu ? H.menu(r) : r.h); a.classList.toggle('aktif', x); x ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('#strip').innerHTML = H.tanpaStrip ? '' : konteksStrip(); $('.segar').hidden = !!H.tanpaStrip; $('#lonceng').classList.toggle('ada', pemberitahuan().length > 0);
  if (baru) tutupLapis(); isiHalaman(H.isi(r)); if (baru) { window.scrollTo(0, 0); const m = $('#isi'); m.classList.remove('muncul'); void m.offsetWidth; m.classList.add('muncul'); } if (H.siap) H.siap(r);
}
/** Ganti isi tanpa kehilangan fokus, posisi kursor, atau posisi gulir tabel. */
function isiHalaman(html) {
  const el = $('#isi'), a = document.activeElement, kunci = a && el.contains(a) && (a.name || a.dataset.klik) ? (a.name ? `[name="${a.name}"]` : `[data-klik="${a.dataset.klik}"]`) + (a.dataset.id !== undefined ? `[data-id="${CSS.escape(a.dataset.id)}"]` : '') : '', pos = kunci && a.selectionStart !== undefined ? a.selectionStart : null, g = $$('.gulir', el).map((x) => [x.scrollLeft, x.scrollTop]);
  el.innerHTML = String(html); $$('.gulir', el).forEach((x, i) => { if (g[i]) { x.scrollLeft = g[i][0]; x.scrollTop = g[i][1]; } });
  if (kunci) { const b = $(kunci, el); if (b) { b.focus({ preventScroll: true }); if (pos !== null) try { b.setSelectionRange(pos, pos); } catch (e) { /* bukan teks */ } } }
}
/** Layar penuh peramban, bila didukung. Tombol Esc mengembalikan tampilan biasa. */
function layarPenuh(ya) { const d = document, e = d.documentElement; try { if (ya && !d.fullscreenElement && e.requestFullscreen) e.requestFullscreen().catch(() => {}); else if (!ya && d.fullscreenElement) d.exitFullscreen().catch(() => {}); } catch (x) { /* tidak didukung */ } }
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement || !(S.penuh || S.panel)) return; S.penuh = false; S.panel = ''; gambar(); });
function gambarUlang() { if (!S.saya) return; const r = rute(); if (HAL[r.h] && HAL[r.h].tahan && HAL[r.h].tahan()) return; gambar(); }

/* ---------- Delegasi peristiwa ---------- */
document.addEventListener('click', (ev) => { const e = ev.target.closest('[data-klik]'); if (!e || e.disabled) return; if (e.tagName === 'TR' && ev.target.closest('a,button,input,select')) return; const f = AKSI[e.dataset.klik]; if (f) f(e, ev); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { if ($('#lapis [data-klik=tutupLapis]')) tutupLapis(); else if (S.penuh || S.panel) { S.penuh = false; S.panel = ''; layarPenuh(false); gambar(); } } if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('tr[data-klik]')) { ev.preventDefault(); ev.target.click(); }
  if (ev.key === 'Tab' && $('#lapis').firstChild) { const f = $$('#lapis button:not([disabled]),#lapis input:not([disabled]),#lapis select,#lapis textarea,#lapis a[href]').filter((x) => x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); } } });
['input', 'change'].forEach((t) => document.addEventListener(t, (ev) => { const e = ev.target.closest('[data-ubah]'); if (!e || (t === 'change') !== (e.matches('select,[type=checkbox],[type=radio],[type=file],[type=date]'))) return; const f = UBAH[e.dataset.ubah]; if (f) f(e, ev); }));
document.addEventListener('submit', (ev) => { ev.preventDefault(); const f = AKSI[ev.target.dataset.kirim]; if (f) f(ev.target, ev); });
document.addEventListener('focusout', (ev) => { const e = ev.target; if (e.matches && e.matches('[data-uang]')) { const n = angka(e.value); if (n !== null && !isNaN(n)) e.value = n2(n); } });
document.addEventListener('focusin', (ev) => { if (ev.target.matches && ev.target.matches('[data-uang]')) ev.target.select(); });

/* ---------- Pemuat pustaka saat dibutuhkan ---------- */
const PUSTAKA = {}; function pustaka(src) { return PUSTAKA[src] || (PUSTAKA[src] = window.DEMO_PUSTAKA ? window.DEMO_PUSTAKA(src) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/' + src; s.onload = ok; s.onerror = () => { delete PUSTAKA[src]; no(new Error('Komponen ' + src + ' gagal dimuat.')); }; document.head.append(s); })); }
