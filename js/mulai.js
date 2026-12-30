/* MULAI — login, ganti sandi, dan siklus hidup aplikasi. */
'use strict';
const kerangkaMasuk = (isi) => h`<div class="masuk"><div class="masuk-kartu"><div class="masuk-merek"><span>${ik('account_balance')}</span><h1>E-RFK Detail</h1><p>Dinas PUPRPKPP Provinsi Riau</p></div>${isi}</div></div>`;
const sandiIsian = (n, label, auto) => medan(label, h`<span class="sandi"><input name="${n}" type="password" required autocomplete="${auto}"><button type="button" class="ikon-btn" data-klik="lihatSandi" aria-label="Tampilkan ${label.toLowerCase()}">${ik('visibility')}</button></span>`, { n });
AKSI.lihatSandi = (e) => { const i = $('input', e.parentNode), t = i.type === 'password'; i.type = t ? 'text' : 'password'; e.innerHTML = ik(t ? 'visibility_off' : 'visibility'); };
function tampilMasuk(pesan) {
  document.body.className = ''; halKini = ''; document.title = 'Masuk · E-RFK Detail';
  $('#app').innerHTML = kerangkaMasuk(h`<div id="pesan-masuk" role="alert">${pesan ? banner('biru', 'info', pesan) : ''}</div><form data-kirim="masuk">${medan('Nama pengguna', isian('username', '', { wajib: 1, auto: 'username' }), { n: 'username' })}${sandiIsian('sandi', 'Kata sandi', 'current-password')}${tombol('Masuk', '', { kirim: 1, k: 'utama penuh' })}</form>${window.DEMO_AKUN ? h`<div class="demo-akun"><p>Mode demo: pilih peran untuk mencoba.</p>${window.DEMO_AKUN.map((a) => tombol(a[1], 'demoMasuk', { id: a[0] }))}</div>` : ''}`);
  if (!window.DEMO_AKUN) $('[name=username]').focus();
}
const perangkat = () => { const u = navigator.userAgent; return (/(Edg|Chrome|Firefox|Safari)/.exec(u) || ['Peramban'])[0].replace('Edg', 'Edge') + ' · ' + (/(Windows|Android|iPhone|iPad|Mac|Linux)/.exec(u) || ['Lainnya'])[0]; };
async function masuk(d) { const r = await api('auth.masuk', { ...d, perangkat: perangkat() }); simpanToken(r.token); S.saya = r.saya; if (r.saya.wajibGanti) return tampilGanti(false, d.sandi); await mulaiSesi(); }
AKSI.masuk = (f) => { const d = formData(f); kerjakanMasuk(f, d); };
AKSI.demoMasuk = (e) => kerjakanMasuk(e, { username: e.dataset.id, sandi: window.DEMO_SANDI, pindah: true });
async function kerjakanMasuk(el, d) {
  const b = el.matches('button') ? el : $('button[type=submit]', el); b.disabled = true; b.classList.add('sibuk'); $('#pesan-masuk').innerHTML = '';
  try { await masuk(d); } catch (e) {
    if (e.kode === 'SESI_LAIN') { if (await tanya('Akun ini aktif di perangkat lain', h`<p>Sesi Anda masih aktif pada perangkat atau peramban lain. Melanjutkan akan mengakhiri sesi sebelumnya.</p>`, 'Pindahkan sesi')) return kerjakanMasuk(el, { ...d, pindah: true }); }
    else $('#pesan-masuk').innerHTML = banner('merah', 'error', e.message);
  } finally { b.disabled = false; b.classList.remove('sibuk'); }
}
let sandiLama = '';
function tampilGanti(sukarela, lama) {
  sandiLama = lama || ''; document.body.className = ''; halKini = '';
  $('#app').innerHTML = kerangkaMasuk(h`<h2 class="ganti-judul">${ik('lock_reset')}${sukarela ? 'Ganti kata sandi' : 'Ganti kata sandi awal'}</h2><form data-kirim="simpanSandi"><input type="hidden" autocomplete="username" value="${S.saya ? S.saya.username : ''}">${lama ? '' : sandiIsian('lama', 'Kata sandi lama', 'current-password')}${sandiIsian('baru', 'Kata sandi baru', 'new-password')}<small class="bantu">Minimal 10 karakter, memuat huruf dan angka.</small>${sandiIsian('ulang', 'Konfirmasi', 'new-password')}${tombol('Simpan kata sandi', '', { kirim: 1, k: 'utama penuh' })}</form>${sukarela ? tombol('Batal', 'batalGanti', { k: 'penuh' }) : tombol('Keluar', 'keluar', { k: 'penuh' })}`); $('form input:not([type=hidden])').focus();
}
AKSI.batalGanti = () => gambar();
AKSI.simpanSandi = async (f) => {
  const d = formData(f), s = {}; if (d.baru.length < 10 || !/\d/.test(d.baru) || !/[a-z]/i.test(d.baru)) s.baru = 'Minimal 10 karakter, memuat huruf dan angka.'; if (d.baru !== d.ulang) s.ulang = 'Konfirmasi tidak sama.'; if (!salahkan(f, s)) return;
  const r = await kerjakan(f, () => api('auth.gantiSandi', { lama: sandiLama || d.lama, baru: d.baru }), 'Kata sandi tersimpan.'); if (r) { sandiLama = ''; S.saya = r.saya; await mulaiSesi(); }
};
async function mulaiSesi() {
  if (!S.versi) $('#app').innerHTML = kerangkaMasuk(h`<div class="memuat">${ik('sync', 'putar')}<p>Menyiapkan data…</p></div>`);
  try { await segarkan({ paksa: !S.versi, lempar: true, diam: true }); } catch (e) { if (!S.versi) { if (e.kode !== 'SESI') $('#app').innerHTML = kerangkaMasuk(h`${banner('merah', 'cloud_off', e.message)}${tombol('Coba lagi', 'cobaLagi', { k: 'utama penuh' })}`); return; } }
  gambar(); jaga(); if (S.saya.peran === 'OPERATOR') pulihkanDraf();
}
AKSI.cobaLagi = mulaiSesi;
function jaga() { clearInterval(S.jam); S.jam = setInterval(() => { if (!document.hidden && navigator.onLine) segarkan({ latar: true }); }, S.saya.peran === 'TV' ? 120000 : 180000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.saya && Date.now() - (S.waktu || 0) > 60000) segarkan({ latar: true }); });
window.addEventListener('hashchange', async () => { if (!S.saya) return; const M = S.M; if (M && M.kotor && S.r && S.r.h === 'isi' && rute().id !== M.b.id) simpanDraf(true); gambar(); });
window.addEventListener('beforeunload', (e) => { if ((S.M && S.M.kotor) || Object.keys(S.simpan).length || (S.f.dpa && S.f.dpa.kemajuan) || (S.f.impor && S.f.impor.proses)) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('offline', () => toast('Koneksi terputus. Data terakhir tetap dapat dibaca.', 'biru')); window.addEventListener('online', () => S.saya && segarkan({ latar: true }));
(async () => {
  S.token = bacaToken(); if (!S.token) { await IDB.hapus('boot'); await IDB.hapus('paket'); return tampilMasuk(); }
  const [b, p] = await Promise.all([IDB.ambil('boot'), IDB.ambil('paket')]);
  if (b && b.saya) { terapkan(b); if (p && p.id === b.id) { S.paket = p.paket; S.kontrak = p.kontrak; } gambar(); jaga(); segarkan({ latar: true }); if (b.saya.peran === 'OPERATOR') pulihkanDraf(); } else mulaiSesi();
})();
