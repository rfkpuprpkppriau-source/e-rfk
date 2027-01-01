/* MULAI — login, ganti sandi, dan siklus hidup aplikasi. */
'use strict';
/**
 * Gambar halaman masuk: garis arsitektur Jembatan Siak IV dalam perspektif, dihitung dari ukuran umumnya
 * (satu pilon 75 m, bentang utama 155 m, 14 kabel di tiap sisi).
 */
const gambarRiau = () => {
  const C = [-146, 6, 92], T = [12, 42, 0], F = 960, B = 13, P = 95, kurang = (a, b) => a.map((v, i) => v - b[i]), kali = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const silang = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], satuan = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };
  const w = satuan(kurang(T, C)), u = satuan(silang(w, [0, 1, 0])), v = silang(u, w), kam = (p) => { const q = kurang(p, C); return [kali(q, u), kali(q, v), kali(q, w)]; }, xy = (q) => `${(545 + F * q[0] / q[2]).toFixed(1)} ${(388 - F * q[1] / q[2]).toFixed(1)}`;
  const garis = (L) => L.map(([a, b]) => { let p = kam(a), q = kam(b); if (p[2] < 2 && q[2] < 2) return ''; if (p[2] < 2 || q[2] < 2) { const t = (2 - p[2]) / (q[2] - p[2]), r = p.map((x, i) => x + t * (q[i] - x)); if (p[2] < 2) p = r; else q = r; } return `M${xy(p)}L${xy(q)}`; }).join('');
  const bidang = (L) => `M${L.map((p) => xy(kam(p))).join('L')}Z`, dek = (x) => 20 + 5 * (1 - (x / 420) ** 2), X = Array.from({ length: 170 }, (_, i) => i * 5 - 425).filter((x) => kam([x, dek(x), B])[2] > 3 && kam([x, dek(x), -B])[2] > 3), balik = [...X].reverse(), j = (d, x) => `<path d="${d}" ${x}/>`;
  const kabel = (z) => garis([-1, 1].flatMap((s) => Array.from({ length: 14 }, (_, i) => [[0, P - 5 - (13 - i) * 2.7, 0], [s * (18 + i * 10), dek(18 + i * 10), z * B]])));
  const tiang = (z0, z1, x0, x1) => bidang([[x0 * 4.4, -12, z0 * 4.4], [x1 * 4.4, -12, z1 * 4.4], [x1 * 1.7, P, z1 * 1.7], [x0 * 1.7, P, z0 * 1.7]]);
  const penyangga = garis([155, 195, 235, 275, 315, 355, 395].flatMap((x) => [-8, 8].flatMap((z) => [[[x - 1.4, -9, z], [x - 1.4, dek(x) - 2.6, z]], [[x + 1.4, -9, z], [x + 1.4, dek(x) - 2.6, z]]])));
  return new Html(`<svg viewBox="0 0 910 820" preserveAspectRatio="xMidYMid slice" fill="none" role="img" aria-label="Gambar garis Jembatan Siak IV"><defs><linearGradient id="g-lt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#091729"/><stop offset=".6" stop-color="#153156"/><stop offset="1" stop-color="#0a1a31"/></linearGradient><radialGradient id="g-cy" cx=".62" cy=".62" r=".62"><stop offset="0" stop-color="#4577a8" stop-opacity=".55"/><stop offset="1" stop-color="#4577a8" stop-opacity="0"/></radialGradient><linearGradient id="g-em" gradientUnits="userSpaceOnUse" x1="0" y1="110" x2="0" y2="640"><stop offset="0" stop-color="#fff0c6"/><stop offset="1" stop-color="#c79a35" stop-opacity=".6"/></linearGradient><linearGradient id="g-tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1a31" stop-opacity="0"/><stop offset=".32" stop-color="#0a1a31" stop-opacity=".62"/><stop offset=".52" stop-color="#0a1a31" stop-opacity=".97"/><stop offset="1" stop-color="#0a1a31"/></linearGradient></defs><path d="M-900 -900H1810V1720H-900Z" fill="#0a1a31"/><path d="M0 0H910V820H0Z" fill="url(#g-lt)"/><path d="M0 0H910V820H0Z" fill="url(#g-cy)"/>${j(kabel(-1), 'stroke="url(#g-em)" stroke-width=".8" opacity=".45"')}${j(penyangga, 'stroke="#d8b768" stroke-width=".8" opacity=".5"')}${j(bidang([...X.map((x) => [x, dek(x) - 2.6, B]), ...balik.map((x) => [x, dek(x) - 2.6, -B])]), 'fill="#081528"')}${j(garis(X.filter((x) => x < 160).map((x) => [[x, dek(x) - 2.6, B], [x, dek(x) - 2.6, -B]])), 'stroke="#d8b768" stroke-width=".6" opacity=".3"')}${j(tiang(1, 1, -1, 1), 'fill="#17365e" stroke="#ecd08a" stroke-width="1"')}${j(tiang(-1, 1, -1, -1), 'fill="#2a5482" stroke="#ecd08a" stroke-width="1"')}${j(bidang([...X.map((x) => [x, dek(x), B]), ...balik.map((x) => [x, dek(x) - 2.6, B])]), 'fill="#24497a" stroke="#ecd08a" stroke-width="1.1"')}${j(kabel(1), 'stroke="url(#g-em)" stroke-width="1.1"')}<path d="M0 520H910V821H0Z" fill="url(#g-tb)"/></svg>`);
};
/** Pita pucuk rebung, ragam hias tenun Melayu Riau, dalam garis tipis. */
const pitaRebung = new Html('<svg class="pita-rebung" aria-hidden="true"><defs><pattern id="g-pr" width="22" height="26" patternUnits="userSpaceOnUse"><path d="M0 25.5L11 4L22 25.5M4.5 25.5L11 12.5L17.5 25.5M11 25.5V18.5M0 3L2.5 6L0 9M22 3L19.5 6L22 9" fill="none" stroke="#d8b768" stroke-width=".9"/></pattern></defs><rect width="100%" height="26" fill="url(#g-pr)"/></svg>');
let gambarMasuk = null;
const kerangkaMasuk = (isi) => h`<div class="masuk"><div class="masuk-gambar">${gambarMasuk = gambarMasuk || gambarRiau()}<div class="masuk-judul"><span>Dinas PUPRPKPP Provinsi Riau</span><b>Realisasi Fisik dan Keuangan</b></div>${pitaRebung}</div><div class="masuk-sisi"><div class="masuk-kartu"><div class="masuk-merek"><span>${ik('account_balance')}</span><div><h1>E-RFK</h1><p>Dinas PUPRPKPP Provinsi Riau</p></div></div>${isi}</div></div></div>`;
const sandiIsian = (n, label, auto) => medan(label, h`<span class="sandi"><input name="${n}" type="password" required autocomplete="${auto}"><button type="button" class="ikon-btn" data-klik="lihatSandi" aria-label="Tampilkan ${label.toLowerCase()}">${ik('visibility')}</button></span>`, { n });
AKSI.lihatSandi = (e) => { const i = $('input', e.parentNode), t = i.type === 'password'; i.type = t ? 'text' : 'password'; e.innerHTML = ik(t ? 'visibility_off' : 'visibility'); };
function tampilMasuk(pesan) {
  document.body.className = ''; halKini = ''; document.title = 'Masuk · E-RFK';
  $('#app').innerHTML = kerangkaMasuk(h`<div id="pesan-masuk" role="alert">${pesan ? banner('biru', 'info', pesan) : ''}</div><form data-kirim="masuk">${medan('Nama pengguna', isian('username', '', { wajib: 1, auto: 'username' }), { n: 'username' })}${sandiIsian('sandi', 'Kata sandi', 'current-password')}${tombol('Masuk', '', { kirim: 1, k: 'utama penuh' })}</form>${window.DEMO_AKUN ? h`<div class="demo-akun"><p>Mode demo: pilih peran untuk mencoba.</p>${window.DEMO_AKUN.map((a) => tombol(a[1], 'demoMasuk', { id: a[0] }))}</div>` : ''}`);
  if (!window.DEMO_AKUN) $('[name=username]').focus();
}
/** Nama peramban dan perangkat. Edge, Opera, dan Samsung juga menulis "Chrome", jadi yang khusus diperiksa lebih dahulu. */
const perangkat = () => { const u = navigator.userAgent, cari = (d) => (d.find((x) => x[0].test(u)) || [])[1]; return (cari([[/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]) || 'Peramban') + ' · ' + (cari([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux']]) || 'Lainnya'); };
async function masuk(d) { const r = await api('auth.masuk', { ...d, perangkat: perangkat() }); simpanToken(r.token); S.saya = r.saya; if (r.saya.wajibGanti) return tampilGanti(false, d.sandi); await mulaiSesi(); }
AKSI.masuk = (f) => { const d = formData(f); kerjakanMasuk(f, d); };
AKSI.demoMasuk = (e) => kerjakanMasuk(e, { username: e.dataset.id, sandi: window.DEMO_SANDI, pindah: true });
async function kerjakanMasuk(el, d) {
  const b = el.matches('button') ? el : $('button[type=submit]', el); b.disabled = true; b.classList.add('sibuk'); $('#pesan-masuk').innerHTML = ''; const p = proses('Memeriksa akun');
  try { await masuk(d); } catch (e) {
    p.buang();
    if (e.kode === 'SESI_LAIN') { if (await tanya('Akun ini aktif di perangkat lain', h`<p>Sesi Anda masih aktif pada perangkat atau peramban lain. Melanjutkan akan mengakhiri sesi sebelumnya.</p>`, 'Pindahkan sesi')) return kerjakanMasuk(el, { ...d, pindah: true }); }
    else $('#pesan-masuk').innerHTML = banner('merah', 'error', e.message);
  } finally { p.buang(); b.disabled = false; b.classList.remove('sibuk'); }
}
let sandiLama = '';
function tampilGanti(sukarela, lama) {
  sandiLama = lama || ''; document.body.className = ''; halKini = '';
  $('#app').innerHTML = kerangkaMasuk(h`<h2 class="ganti-judul">${ik('lock_reset')}${sukarela ? 'Ganti kata sandi' : 'Ganti kata sandi awal'}</h2><form data-kirim="simpanSandi"><input type="hidden" autocomplete="username" value="${S.saya ? S.saya.username : ''}">${lama ? '' : sandiIsian('lama', 'Kata sandi lama', 'current-password')}${sandiIsian('baru', 'Kata sandi baru', 'new-password')}<small class="bantu">Minimal 10 karakter, memuat huruf dan angka.</small>${sandiIsian('ulang', 'Konfirmasi', 'new-password')}${tombol('Simpan kata sandi', '', { kirim: 1, k: 'utama penuh' })}</form>${sukarela ? tombol('Batal', 'batalGanti', { k: 'penuh' }) : tombol('Keluar', 'keluar', { k: 'penuh' })}`); $('form input:not([type=hidden])').focus();
}
AKSI.batalGanti = () => gambar();
AKSI.simpanSandi = async (f) => {
  const d = formData(f), s = {}; if (d.baru.length < 10 || !/\d/.test(d.baru) || !/[a-z]/i.test(d.baru)) s.baru = 'Minimal 10 karakter, memuat huruf dan angka.'; if (d.baru !== d.ulang) s.ulang = 'Konfirmasi tidak sama.'; if (!salahkan(f, s)) return;
  const r = await kerjakan(f, () => api('auth.gantiSandi', { lama: sandiLama || d.lama, baru: d.baru }), 'Kata sandi tersimpan', 'Menyimpan kata sandi'); if (r) { sandiLama = ''; S.saya = r.saya; await mulaiSesi(); }
};
async function mulaiSesi() {
  if (!S.versi) $('#app').innerHTML = kerangkaMasuk(muatBesar('Menyiapkan data', 'Mengambil pagu, RAK, SPJF, dan laporan terakhir'));
  try { await segarkan({ paksa: !S.versi, lempar: true, diam: true }); } catch (e) { if (!S.versi) { if (e.kode !== 'SESI') $('#app').innerHTML = kerangkaMasuk(h`${banner('merah', 'cloud_off', e.message)}${tombol('Coba lagi', 'cobaLagi', { k: 'utama penuh' })}`); return; } }
  gambar(); jaga(); if (S.saya.peran === 'OPERATOR') pulihkanDraf();
}
AKSI.cobaLagi = mulaiSesi;
function jaga() { clearInterval(S.jam); S.jam = setInterval(() => { if (!document.hidden && navigator.onLine) segarkan({ latar: true }); }, S.saya.peran === 'TV' ? 120000 : 180000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.saya && Date.now() - (S.waktu || 0) > 60000) segarkan({ latar: true }); });
window.addEventListener('hashchange', async () => { if (!S.saya) return; const M = S.M; if (M && M.kotor && S.r && S.r.h === 'isi' && rute().id !== M.b.id) simpanDraf(true); gambar(); });
window.addEventListener('beforeunload', (e) => { if (S.muatUlang) return; if ((S.M && S.M.kotor) || Object.keys(S.simpan).length || (S.f.dpa && S.f.dpa.kemajuan) || (S.f.impor && S.f.impor.proses)) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('offline', () => toast('Koneksi terputus. Data terakhir tetap dapat dibaca.', 'biru')); window.addEventListener('online', () => S.saya && segarkan({ latar: true }));
(async () => {
  S.token = bacaToken(); if (!S.token) { await IDB.hapus('boot'); await IDB.hapus('paket'); return tampilMasuk(); }
  const [b, p] = await Promise.all([IDB.ambil('boot'), IDB.ambil('paket')]);
  if (b && b.saya) { terapkan(b); if (p && p.id === b.id) { S.paket = p.paket; S.kontrak = p.kontrak; } gambar(); jaga(); segarkan({ latar: true }); if (b.saya.peran === 'OPERATOR') pulihkanDraf(); } else mulaiSesi();
})();
