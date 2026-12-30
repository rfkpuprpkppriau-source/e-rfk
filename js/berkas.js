/** BERKAS — membaca Excel/PDF dan membuat Excel/PDF langsung di browser. Pustaka dimuat hanya saat dipakai. */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const muatExcel = async () => { if (!window.ExcelJS) await pustaka('exceljs.min.js'); return window.ExcelJS; };
function unduhBlob(b, nama) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nama.replace(/[\\/:*?"<>|]+/g, '-'); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function unduhBuku(wb, nama) { unduhBlob(new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_MIME }), nama + '.xlsx'); }
const ke64 = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('Berkas tidak dapat dibaca.')); r.readAsDataURL(f); });
const dari64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sidikBuf = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
const sidikTeks = (s) => sidikBuf(new TextEncoder().encode(s));
const kolomHuruf = (i) => { let s = ''; for (i++; i > 0; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

/* ===== Membaca Excel ===== */
const isiSel = (v) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v !== 'object' ? v : v.richText ? v.richText.map((t) => t.text).join('') : 'result' in v ? isiSel(v.result) : 'text' in v ? isiSel(v.text) : '');
async function bacaXlsx(file) {
  const X = await muatExcel(), wb = new X.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch (e) { throw new Error('Berkas Excel tidak dapat dibuka. Simpan ulang sebagai .xlsx lalu coba lagi.'); }
  return wb.worksheets.filter((s) => s.state !== 'veryHidden').map((s) => { const baris = [], w = Math.min(s.columnCount, 60); for (let i = 1; i <= s.rowCount; i++) { const r = s.getRow(i), o = []; if (r.hasValues) for (let j = 1; j <= w; j++) o.push(isiSel(r.getCell(j).value)); baris.push(o); } return { nama: s.name, baris }; });
}
/** "Rp1.234.567,89", "(1.234)", atau angka asli → angka; teks lain → null. */
function uangBaca(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100; let t = String(v ?? '').replace(/rp\.?|\s/gi, ''); if (!t || t === '-') return t === '-' ? 0 : null;
  const neg = /^\(.*\)$|^-/.test(t); t = t.replace(/[()\-]/g, ''); if (!/^[\d.,]+$/.test(t)) return null;
  const k = t.lastIndexOf(','), p = t.lastIndexOf('.'); let n;
  if (k > p) n = t.indexOf(',') === k && t.length - k <= 3 ? t.replace(/\./g, '').replace(',', '.') : t.replace(/[.,]/g, ''); else n = p >= 0 && t.indexOf('.') === p && (k >= 0 || t.length - p !== 4) ? t.replace(/,/g, '') : t.replace(/[.,]/g, '');
  n = Number(n); return isFinite(n) ? (neg ? -n : n) : null;
}

/* ===== Mengenali kolom RAK, SPJF, dan katalog ===== */
const SUB_KODE = /^\d\.\d\d\.\d\d\.\d\.\d\d\.\d{4}$/, REK_KODE = /^\d(\.\d){1}(\.\d+)*$/, SKPD_KODE = /^\d\.\d\d\.\d\.\d\d\.\d\.\d\d\.\d\d\.\d{4}$/;
const F_UNIT = ['unit', 'Unit', ['nama bidang/upt', 'bidang/upt', 'bidang/unit', 'bidang_upt', 'nama bidang', 'nama unit', 'unit kerja', 'unit', 'bidang']], F_KODE = ['kode', 'Kode subkegiatan', ['kode sub kegiatan', 'kode subkegiatan', 'kode_subkegiatan', '=kode'], 1];
const FORMAT = {
  RAK: [F_UNIT, F_KODE, ['rek', 'Kode rekening', ['kode rekening', 'kode akun', 'rekening']], ...BULAN.map((b, i) => ['b' + (i + 1), b, [b.toLowerCase(), '=' + BLN[i].toLowerCase()], 1])],
  SPJF: [F_UNIT, F_KODE, ['rek', 'Kode rekening', ['kode rekening', 'kode akun', 'rekening']], ['nilai', 'Realisasi kumulatif', ['jumlah spj', 'realisasi spjf', 'realisasi kumulatif', 'nilai kumulatif', 'spjf', 'realisasi', 'nilai'], 1]],
  KATALOG: [F_UNIT, F_KODE, ['uraian', 'Uraian subkegiatan', ['nama program/kegiatan', 'uraian subkegiatan', 'uraian sub kegiatan', 'nama subkegiatan', 'nama sub kegiatan', 'uraian', '=subkegiatan'], 1], ['pagu', 'Pagu', ['pagu anggaran', 'pagu', 'jumlah anggaran', 'anggaran'], 1], ['kode_program', 'Kode program', ['kode program']], ['uraian_program', 'Uraian program', ['uraian program', '=program', '=nama program']], ['kode_kegiatan', 'Kode kegiatan', ['kode kegiatan']], ['uraian_kegiatan', 'Uraian kegiatan', ['uraian kegiatan', '=kegiatan', '=nama kegiatan']]]
};
const rapi = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
function judulGabung(baris, i) { // judul bertingkat (sel gabungan) dibaca sampai baris angka/kode pertama
  const T = (baris[i] || []).map(rapi); for (let j = i + 1; j <= i + 2 && baris[j]; j++) { const r = baris[j].map(rapi); if (!r.some(Boolean) || r.some((x) => /^\d+([.,]0+)?$/.test(x) || /^\d\.\d/.test(x) || /\d{4,}/.test(x) || uangBaca(x) > 0)) break; r.forEach((x, k) => { if (x && T[k] !== x && !(T[k] || '').endsWith(x)) T[k] = T[k] ? T[k] + ' ' + x : x; }); } return T;
}
function tebakKolom(judul, jenis) {
  const J = judul.map((x) => rapi(x).toLowerCase()), pakai = {}, kol = {};
  FORMAT[jenis].forEach(([k, , sin]) => { let i = -1; for (const s of sin) { const sama = s[0] === '=', t = s.replace('=', ''); i = J.findIndex((x, n) => !pakai[n] && x === t); if (i < 0 && !sama) i = J.findIndex((x, n) => !pakai[n] && x.startsWith(t)); if (i < 0 && !sama) i = J.findIndex((x, n) => !pakai[n] && x.includes(t)); if (i >= 0) break; } if (i >= 0) { kol[k] = i; pakai[i] = 1; } });
  if (!ada(kol.kode)) { const r = ada(kol.rek) ? kol.rek : J.findIndex((x) => x.startsWith('kode')); if (r >= 0) { kol.kode = r; kol.rek = null; } }
  return kol;
}
function petakan(buku, jenis, o = {}) {
  const F = FORMAT[jenis], wajib = F.filter((x) => x[3]).map((x) => x[0]); let lembar = o.lembar, kepala = o.kepala;
  if (!ada(kepala)) { let maks = -1; buku.forEach((b, n) => { if (ada(o.lembar) && n !== o.lembar) return; b.baris.slice(0, 40).forEach((r, i) => { if (r.filter((x) => rapi(x)).length < 3) return; const k = tebakKolom(judulGabung(b.baris, i), jenis), s = F.filter((x) => ada(k[x[0]])).length + (wajib.every((x) => ada(k[x])) ? 50 : 0); if (s > maks) { maks = s; lembar = n; kepala = i; } }); }); }
  lembar = lembar || 0; kepala = kepala || 0; const B = (buku[lembar] || { baris: [] }).baris, judul = judulGabung(B, kepala), kol = { ...(o.kol || tebakKolom(judul, jenis)) }; if (ada(kol.rek) && kol.rek === kol.kode) kol.rek = null; const hasil = { lembar, kepala, judul, kol, baris: [], lewat: 0, total: 0, info: infoBerkas(B.slice(0, kepala)) };
  if (!wajib.every((k) => ada(kol[k]))) return hasil;
  const sel = (r, k) => (ada(kol[k]) ? r[kol[k]] : ''), kd = (v) => rapi(v).replace(/\s/g, '').replace(/\.+$/, ''), nilai = (r) => (jenis === 'RAK' ? BULAN.map((_, i) => uangBaca(sel(r, 'b' + (i + 1))) || 0) : uangBaca(sel(r, 'nilai')));
  const isi = B.slice(kepala + 1), jenjang = !ada(kol.rek) && isi.some((r) => SUB_KODE.test(kd(sel(r, 'kode')))) && isi.some((r) => { const k = kd(sel(r, 'kode')); return k && !SUB_KODE.test(k) && /^\d\.\d/.test(k); });
  let unit = '', sub = null, rek = []; const nama = {}, tutup = () => { rek.forEach((x) => { if (!rek.some((y) => y !== x && y.r.startsWith(x.r + '.'))) hasil.baris.push(x); }); rek = []; };
  for (let i = 0; i < isi.length; i++) {
    const r = isi[i], no = kepala + 2 + i, k = kd(sel(r, 'kode')), u = rapi(sel(r, 'unit')); if (!r.some((x) => rapi(x))) continue;
    if (jenjang && /^(jumlah|total)/i.test(rapi(sel(r, 'kode')) || rapi(r.find((x) => rapi(x))))) break;            // setelah JUMLAH: rekap penerimaan/pengeluaran, bukan rincian
    if (jenjang && SKPD_KODE.test(k)) { tutup(); sub = null; unit = rapi(r.slice(kol.kode + 1).find((x) => typeof x === 'string' && rapi(x))); continue; }
    if (jenjang && k && !/^\d/.test(k) && k.length > 6) { tutup(); sub = null; unit = rapi(sel(r, 'kode')); continue; }   // LPJ SIPD menulis nama unit pada kolom kode
    if (jenis === 'KATALOG') {
      if (k) nama[k] = rapi(sel(r, 'uraian')); if (jenjang ? !SUB_KODE.test(k) : !k) { if (!jenjang) hasil.lewat++; continue; }
      const p = uangBaca(sel(r, 'pagu')), kp = kd(sel(r, 'kode_program')) || (SUB_KODE.test(k) ? k.slice(0, 7) : ''), kg = kd(sel(r, 'kode_kegiatan')) || (SUB_KODE.test(k) ? k.slice(0, 12) : '');
      hasil.baris.push({ no, unit: u || unit, kode: k, uraian: rapi(sel(r, 'uraian')), pagu: p === null ? '' : p, kode_program: kp, uraian_program: rapi(sel(r, 'uraian_program')) || nama[kp] || '', kode_kegiatan: kg, uraian_kegiatan: rapi(sel(r, 'uraian_kegiatan')) || nama[kg] || '' }); hasil.total += p || 0; continue;
    }
    if (jenjang) {
      if (SUB_KODE.test(k)) { tutup(); sub = { b: no, u: u || unit, k, r: '', n: nilai(r) }; hasil.baris.push(sub); }
      else if (sub && REK_KODE.test(k)) rek.push({ b: no, u: sub.u, k: sub.k, r: k, n: nilai(r) }); else if (!/^\d\.\d\d(\.|$)/.test(k)) { if (k) hasil.lewat++; } else { tutup(); sub = null; }
      continue;
    }
    const n = nilai(r); if (!k || !/\d/.test(k) || n === null) { hasil.lewat++; continue; } hasil.baris.push({ b: no, u, k, r: kd(sel(r, 'rek')), n });
  }
  hasil.jenjang = jenjang;
  tutup(); if (jenis !== 'KATALOG') { const g = {}, jml = (n) => (Array.isArray(n) ? n.reduce((a, v) => a + Hitung.sen(v), 0) : Hitung.sen(n)); hasil.baris.forEach((x) => { const y = g[x.u + '|' + x.k] = g[x.u + '|' + x.k] || { r: 0 }; if (x.r) y.r += jml(x.n); else y.t = jml(x.n); }); hasil.total = Object.values(g).reduce((a, y) => a + (ada(y.t) ? y.t : y.r), 0) / 100; }
  return hasil;
}
/** Tahun dan bulan yang tertulis di kepala berkas, untuk memperingatkan bila berbeda dari pilihan pengguna. */
function infoBerkas(baris) { const t = baris.flat().map(rapi).join(' | '), th = t.match(/tahun(?: anggaran)?\s*:?\s*(20\d\d)/i), bl = t.match(/bulan\s*:\s*([a-z]+)/i); return { tahun: th ? th[1] : '', bulan: bl ? BULAN.findIndex((b) => b.toLowerCase() === bl[1].toLowerCase()) + 1 : 0 }; }

/* ===== Contoh format ===== */
async function contohFormat(j) {
  const k = 'Bidang Contoh', c = '1.03.10.1.01.0001', D = {
    RAK: [['Unit', 'Kode Subkegiatan', 'Kode Rekening', ...BULAN], [k, c, '5.2.04.01.001.00001', 0, 0, 0, 50000000, 0, 0, 50000000, 0, 0, 0, 0, 0]],
    SPJF: [['Unit', 'Kode Subkegiatan', 'Kode Rekening', 'Realisasi Kumulatif'], [k, c, '', 40000000], [k, c, '5.2.04.01.001.00001', 40000000]],
    KATALOG: [['Unit', 'Kode Subkegiatan', 'Uraian Subkegiatan', 'Pagu', 'Kode Program', 'Uraian Program', 'Kode Kegiatan', 'Uraian Kegiatan'], [k, c, 'Contoh subkegiatan', 100000000, '1.03.10', 'Contoh program', '1.03.10.1.01', 'Contoh kegiatan']],
    DPA: [['Unit', 'Kode Subkegiatan', 'Kode Rekening', 'Uraian Rekening', 'Pekerjaan', 'Item', 'Volume', 'Satuan', 'Pagu'], [k, c, '5.2.04.01.001.00001', 'Belanja Modal Jalan', 'Ruas A', 'Konstruksi', 1, 'Paket', 95000000], [k, c, '5.2.04.01.001.00001', 'Belanja Modal Jalan', 'Ruas A', 'Pengawasan', 1, 'Paket', 5000000]]
  }[j], X = await muatExcel(), wb = new X.Workbook(), s = wb.addWorksheet('Contoh ' + j); s.addRows(D); s.getRow(1).eachCell((x) => { x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } }; }); s.columns.forEach((x, i) => { x.width = Math.max(14, String(D[0][i]).length + 4); }); await unduhBuku(wb, 'Contoh format ' + j);
}

/* ===== DPA ===== */
async function bacaDpaXlsx(file) {
  const per = {}; for (const L of await bacaXlsx(file)) {
    const i = L.baris.findIndex((r) => r.some((x) => /kode sub ?kegiatan/i.test(x)) && r.some((x) => /kode rekening/i.test(x))); if (i < 0) continue;
    const J = L.baris[i].map((x) => rapi(x).toLowerCase()), c = (...s) => J.findIndex((x) => s.includes(x)), K = { unit: c('unit'), sub: c('kode subkegiatan', 'kode sub kegiatan'), rek: c('kode rekening'), nr: c('uraian rekening', 'rekening', 'uraian'), kj: c('pekerjaan', 'uraian pekerjaan'), it: c('item', 'uraian item'), v: c('volume'), s: c('satuan'), p: c('pagu', 'jumlah') };
    if (K.p < 0) throw new Error('Kolom Pagu tidak ditemukan.');
    L.baris.slice(i + 1).forEach((r, n) => {
      const kode = rapi(r[K.sub]), rk = rapi(r[K.rek]), p = uangBaca(r[K.p]), t = (x) => (x < 0 ? '' : rapi(r[x])); if (!kode || !rk) return; if (p === null) throw new Error(`Pagu pada baris ${i + 2 + n} tidak terbaca.`);
      const u = t(K.unit), d = per[u + '|' + kode] = per[u + '|' + kode] || { kode, tahun: '', unit: u, pagu: 0, rincian: [], _: {} };
      const node = (kunci, o) => { let x = d._[kunci]; if (!x) { x = d._[kunci] = { id: String(d.rincian.length + 1), induk: '', kode: rk, pagu: 0, volume: '', satuan: '', ...o }; d.rincian.push(x); } x.pagu = Math.round((x.pagu + p) * 100) / 100; return x; };
      const a = node(rk, { tingkat: 'rekening', uraian: t(K.nr) || rk }), b = t(K.kj) ? node(rk + '|' + t(K.kj), { tingkat: 'pekerjaan', uraian: t(K.kj), induk: a.id }) : null; if (t(K.it)) node(rk + '|' + t(K.kj) + '|' + t(K.it) + '|' + n, { tingkat: 'item', uraian: t(K.it), induk: (b || a).id, volume: K.v < 0 ? '' : r[K.v], satuan: t(K.s) }); d.pagu = Math.round((d.pagu + p) * 100) / 100;
    });
  }
  const h = Object.values(per); if (!h.length) throw new Error('Kolom Kode Subkegiatan dan Kode Rekening tidak ditemukan. Gunakan contoh format.'); h.forEach((d) => { delete d._; }); return h;
}
async function muatPdf() { if (!window.pdfjsLib) { window.pdfjsLib = window.DEMO_PUSTAKA ? await window.DEMO_PUSTAKA('pdf') : await import(new URL('vendor/pdf.min.mjs', document.baseURI).href); if (!window.DEMO_PUSTAKA) window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href; } return window.pdfjsLib; }
async function bacaDpaPdf(file) {
  const L = await muatPdf(); let d; try { d = await L.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; } catch (e) { throw new Error(e.name === 'PasswordException' ? 'PDF dikunci kata sandi.' : 'PDF tidak dapat dibuka.'); }
  const hal = []; for (let i = 1; i <= d.numPages; i++) { const p = await d.getPage(i); hal.push((await p.getTextContent()).items.filter((t) => t.str.trim()).map((t) => ({ s: t.str.trim(), x: t.transform[4], a: t.transform[4] + t.width, y: t.transform[5] }))); } if (d.destroy) d.destroy();
  return uraiDpa(hal);
}
/**
 * Mengurai DPA/DPPA SIPD. Kolom "Jumlah" yang paling kanan (Setelah) yang dipakai. Uraian satu baris bisa beberapa
 * larik dan nilainya berada di tengah vertikal. Larik dikelompokkan dulu lewat jarak antarbaris (jarak antaruraian
 * selalu lebih lebar), lalu tiap kelompok diberi nilai yang berada di dalamnya. Bila satu kelompok memuat beberapa
 * nilai, larik dibagi lewat titik tengahnya.
 */
function uraiDpa(hal) {
  if (!hal.some((p) => p.length)) throw new Error('PDF ini berupa gambar (hasil pindai). Unduh PDF asli dari SIPD atau pakai format Excel.');
  const larik = (p) => { const h = []; [...p].sort((a, b) => b.y - a.y || a.x - b.x).forEach((t) => { const l = h[h.length - 1]; if (l && Math.abs(l.y - t.y) < 2) l.t.push(t); else h.push({ y: t.y, t: [t] }); }); return h.map((l) => l.t.sort((a, b) => a.x - b.x).map((t) => t.s).join(' ')); };
  const kep = hal.slice(0, 2).flatMap(larik), semua = kep.join('\n'), ambil = (re) => (semua.match(re) || [])[1] || '';
  const kode = ambil(/Sub\s?Kegiatan\s*:?\s*(\d\.\d\d\.\d\d\.\d\.\d\d\.\d{4})/i), tahun = ambil(/TAHUN\s+ANGGARAN\s*:?\s*(20\d\d)/i), pagu = uangBaca(ambil(/Alokasi\s+Tahun\s*:\s*(Rp[\d.,]+)/i)), unit = ambil(/\n\s*Unit(?:\s+(?:Organisasi|SKPD))?\s*:\s*[\d.]+\s*-?\s*([^\n]+)/i);
  if (!kode) throw new Error('Kode subkegiatan tidak ditemukan. Pastikan berkas adalah DPA/DPPA Rincian Belanja dari SIPD.');
  const tgh = (t) => (t.x + t.a) / 2, simpul = [], lembar = []; let K = null, selesai = false;
  hal.forEach((p) => {
    if (selesai) return; const stop = p.find((t) => /^(Rencana Realisasi Belanja|Rencana Penarikan|Tim Anggaran Pemerintah)/i.test(t.s)), bts = stop ? stop.y : -1e9, kr = p.find((t) => /^Kode Rekening$/i.test(t.s)), ur = kr && p.find((t) => /^Uraian$/i.test(t.s) && Math.abs(t.y - kr.y) < 12);
    if (kr && ur) { const j = p.filter((t) => Math.abs(t.y - kr.y) < 30 && /^(Jumlah|Satuan|Harga|PPN|Koefisien.*)$/i.test(t.s)), ak = (re) => j.filter((t) => re.test(t.s)).sort((a, b) => a.x - b.x).pop(); K = { jml: ak(/^Jumlah/i), sat: ak(/^Satuan/i), hrg: ak(/^Harga/i), ppn: ak(/^PPN/i), koef: Math.min(...j.filter((t) => /^Koef/i.test(t.s)).map((t) => t.x)), y: Math.min(kr.y, ...p.filter((t) => Math.abs(t.y - kr.y) < 30 && /^(\/?\s*Volume|\(Rp\)|Jumlah)$/i.test(t.s)).map((t) => t.y)) }; } else if (!K) return;
    if (!K.jml) throw new Error('Kolom Jumlah pada tabel rincian tidak dikenali.');
    const isi = p.filter((t) => (!kr || t.y < K.y - 4) && t.y > bts && !/^(SIPD |Kode dokumen|Halaman \d|Dicetak)/i.test(t.s)), kena = (t, k) => k && t.x <= k.a + 3 && t.a >= k.x - 3;
    const nilai = isi.filter((t) => /^Rp\s?[\d.,]+$/.test(t.s) && kena(t, K.jml)).sort((a, b) => b.y - a.y), kodeR = isi.filter((t) => /^\d(\.\d+)*$/.test(t.s) && t.x < K.koef - 60 && t.a <= tgh(kr || t) + 45); if (!nilai.length) return;
    const kiriTeks = isi.filter((t) => t.x < K.koef && !kodeR.includes(t) && !nilai.includes(t)), xU = Math.min(...kiriTeks.filter((t) => t.x > (kr ? kr.x + 30 : 60)).map((t) => t.x)), baris = [];
    kiriTeks.filter((t) => t.x >= xU - 3).sort((a, b) => b.y - a.y || a.x - b.x).forEach((t) => { const l = baris[baris.length - 1]; if (l && Math.abs(l.y - t.y) < 2) { if (t.x - l.a < 6) { l.s += (t.x - l.a > .6 ? ' ' : '') + t.s; l.a = t.a; } } else if (t.x <= xU + 6) baris.push({ s: t.s, y: t.y, a: t.a }); });
    lembar.push({ isi, nilai, kodeR, baris, K, kena }); if (stop) selesai = true;
  });
  const jarak = lembar.flatMap((p) => p.baris.slice(1).map((b, i) => p.baris[i].y - b.y)).filter((j) => j > 4), batas = jarak.length ? jarak.reduce((a, b) => Math.min(a, b)) * 1.35 : 0; selesai = false;
  lembar.forEach(({ isi, nilai, kodeR, baris, K, kena }) => {
    if (selesai) return; const blok = []; baris.forEach((b, i) => { if (i && baris[i - 1].y - b.y <= batas) blok[blok.length - 1].push(b); else blok.push([b]); });
    // Baris dengan tanda kecil atau huruf tinggi bisa berjarak lebih lebar: kelompok tanpa nilai digabung ke tetangga bila titik tengahnya jadi lebih pas
    const isiNilai = (k) => nilai.filter((v) => v.y <= k[0].y + 4 && v.y >= k[k.length - 1].y - 4), pusat = (k) => (k[0].y + k[k.length - 1].y) / 2;
    nilai.forEach((v) => { if (blok.some((k) => isiNilai(k).includes(v))) return; const i = blok.findIndex((k, n) => n && blok[n - 1][blok[n - 1].length - 1].y > v.y && k[0].y < v.y); if (i > 0 && !isiNilai(blok[i]).length && !isiNilai(blok[i - 1]).length && Math.abs((blok[i - 1][0].y + blok[i][blok[i].length - 1].y) / 2 - v.y) < 4) blok.splice(i - 1, 2, blok[i - 1].concat(blok[i])); });
    for (let i = 0; i < blok.length; i++) {
      if (isiNilai(blok[i]).length) continue; let pilih = null; [i - 1, i + 1].forEach((j) => { const v = blok[j] && isiNilai(blok[j]); if (!v || v.length !== 1) return; const g = j < i ? blok[j].concat(blok[i]) : blok[i].concat(blok[j]), untung = Math.abs(pusat(blok[j]) - v[0].y) - Math.abs(pusat(g) - v[0].y); if (untung > 1 && isiNilai(g).length === 1 && (!pilih || untung > pilih.u)) pilih = { u: untung, j, g }; });
      if (pilih) { blok.splice(Math.min(i, pilih.j), 2, pilih.g); i = -1; }
    }
    const milik = nilai.map((v) => { let t = null, d = 1e9; blok.forEach((k) => { const a = k[0].y, z = k[k.length - 1].y, m = Math.abs((a + z) / 2 - v.y); if (v.y <= a + 4 && v.y >= z - 4 && m < d) { t = k; d = m; } }); return t; });
    // Satuan bisa terdiri atas beberapa larik, misalnya "Orang /" lalu "Kali"
    const satuanDi = (v) => { const k = isi.filter((t) => K.sat && kena(t, K.sat) && tgh(t) > K.sat.x - 12 && tgh(t) < K.sat.a + 12 && !/^(Rp|[\d.,]+$)/.test(t.s)).sort((a, b) => b.y - a.y), h = k.filter((t) => Math.abs(t.y - v.y) < batas / 2 + 1); if (!h.length) return ''; let n = 1; while (n) { n = 0; k.forEach((t) => { if (!h.includes(t) && h.some((x) => Math.abs(x.y - t.y) <= batas && Math.abs(t.y - v.y) > Math.abs(x.y - v.y))) { h.push(t); n = 1; } }); } return rapi(h.sort((a, b) => b.y - a.y || a.x - b.x).map((t) => t.s).join(' ')).slice(0, 40); };
    nilai.forEach((v, iv) => {
      if (selesai || isi.some((t) => /^(jumlah|total)\b/i.test(t.s) && Math.abs(t.y - v.y) < 3)) { selesai = true; return; }
      const kd = kodeR.find((t) => Math.abs(t.y - v.y) < 3), B = milik[iv]; let T = [];
      if (B && milik.filter((x) => x === B).length === 1) T = B.map((b) => b.s);
      else if (B) { let c = B.pakai || 0, n = 0, ter = 99, mulai = c; for (let a = c; a < Math.min(B.length, c + 8) && ter >= 3; a++) { let jy = 0, tb = 99; for (let i = a; i < B.length; i++) { jy += B[i].y; const b = Math.abs(jy / (i - a + 1) - v.y); if (b >= tb) break; tb = b; if (b < ter) { ter = b; n = i - a + 1; mulai = a; } } } if (ter < 4) { T = B.slice(mulai, mulai + n).map((b) => b.s); B.pakai = mulai + n; } }
      const teks = T.join('\n'), dekat = (k) => isi.find((t) => Math.abs(t.y - v.y) < 3 && kena(t, k)), hr = dekat(K.hrg), pp = dekat(K.ppn);
      simpul.push({ kode: kd ? kd.s : '', teks, nilai: uangBaca(v.s.replace(/\s/g, '')), harga: hr && /^Rp/.test(hr.s) ? uangBaca(hr.s) : null, satuan: satuanDi(v), ppn: pp && /%$/.test(pp.s) ? parseFloat(pp.s.replace(',', '.')) : 0 });
    });
  });
  const rincian = []; const dana = {}; let rk = null, pk = null, kl = '', total = null; const tambah = (o) => { const x = { id: String(rincian.length + 1), induk: '', volume: '', satuan: '', ...o }; rincian.push(x); return x; };
  simpul.forEach((s, i) => {
    if (s.kode) { if (s.kode === '5' || total === null) total = s.nilai; const next = simpul.slice(i + 1).find((x) => x.kode); pk = null; kl = ''; if (next && next.kode.startsWith(s.kode + '.')) { rk = null; return; } rk = s.nilai ? tambah({ tingkat: 'rekening', kode: s.kode, uraian: rapi(s.teks) || s.kode, pagu: s.nilai }) : null; return; }
    if (!rk) return; const t = s.teks.replace(/\n?Sumber Dana\s*:[\s\S]*$/i, '');
    if (/^\[\s*#\s*\]/.test(t)) { kl = ''; pk = s.nilai ? tambah({ tingkat: 'pekerjaan', kode: rk.kode, uraian: rapi(t.replace(/^\[\s*#\s*\]/, '')) || rk.uraian, induk: rk.id, pagu: s.nilai }) : false; if (pk) dana[pk.id] = rapi((s.teks.match(/Sumber Dana\s*:([\s\S]*)$/i) || [])[1]); return; }
    if (/^\[\s*-\s*\]/.test(t)) { kl = rapi(t.replace(/^\[\s*-\s*\]/, '')); return; } if (!s.nilai || pk === false) return;
    const [nm, sp] = t.split(/\n?Spesifikasi\s*:/i).map(rapi), dasar = s.harga ? s.harga * (1 + s.ppn / 100) : 0, u = (kl && pk && kl !== pk.uraian && kl !== nm ? kl + ': ' : '') + (nm || 'Rincian') + (sp && sp !== '-' && sp !== nm ? ' (' + sp.replace(/^\((.*)\)$/, '$1') + ')' : '');
    tambah({ tingkat: 'item', kode: rk.kode, uraian: u.slice(0, 480), induk: (pk || rk).id, pagu: s.nilai, volume: dasar ? Math.round(s.nilai / dasar * 1e6) / 1e6 : '', satuan: s.satuan });
  });
  // Pekerjaan bernama sama dalam satu rekening dibedakan dengan sumber dananya
  const kembar = {}; rincian.forEach((r) => { if (r.tingkat === 'pekerjaan') (kembar[r.induk + '|' + r.uraian] = kembar[r.induk + '|' + r.uraian] || []).push(r); });
  Object.values(kembar).filter((k) => k.length > 1).forEach((k) => k.forEach((r) => { if (dana[r.id]) r.uraian = r.uraian.slice(0, 400) + ' (' + dana[r.id].slice(0, 80) + ')'; }));
  // Rincian yang jumlah anaknya tidak pas tidak dipakai, supaya angka yang salah baca tidak pernah tersimpan
  const S = Hitung.sen, jumlah = {}; rincian.forEach((r) => { if (r.induk) jumlah[r.induk] = (jumlah[r.induk] || 0) + S(r.pagu); }); const buang = new Set(); let catatan = 0;
  rincian.forEach((r) => { if (buang.has(r.induk)) { buang.add(r.id); return; } if (ada(jumlah[r.id]) && jumlah[r.id] !== S(r.pagu)) { catatan++; rincian.forEach((x) => { if (x.induk === r.id) buang.add(x.id); }); } });
  if (!simpul.length) throw new Error('Tabel rincian belanja tidak ditemukan pada PDF.');
  const hasil = rincian.filter((r) => !buang.has(r.id) && !buang.has(r.induk)), polos = hasil.filter((r) => r.tingkat === 'rekening' && !hasil.some((x) => x.induk === r.id));
  return { kode, tahun, unit: rapi(unit), pagu: ada(pagu) ? pagu : total, rincian: hasil, kurang: polos.length || catatan, catatan: [catatan ? `${catatan} rincian tidak pas dengan jumlahnya dan hanya dipakai sampai induknya.` : '', polos.length ? `Rincian tidak terbaca pada: ${polos.map((r) => r.kode + ' ' + r.uraian).join('; ')}.` : ''].filter(Boolean).join(' ') };
}

/* ===== Laporan RFK per unit: rekapitulasi dan rincian 25 kolom ===== */
const DINAS_LENGKAP = 'DINAS PEKERJAAN UMUM, PENATAAN RUANG, PERUMAHAN, KAWASAN PERMUKIMAN DAN PERTANAHAN';
/** daftar: [{ b: baris subkegiatan, d: DPA atau undefined, rincian: rincian dengan tanda isi }] → baris siap tampil. Uang dalam sen. */
function susunRfk(unit, daftar) {
  const s = Hitung.sen, bln = S.konteks.bulan, rekap = [], rinci = [], catatan = []; daftar = [...daftar].sort((x, y) => x.b.k.localeCompare(y.b.k));
  const jml = (d) => { const o = { pagu: 0, t: null, r: null }; d.forEach(({ b }) => { const t = Hitung.rak(b, bln); o.pagu += s(b.p); if (ada(t)) o.t = (o.t || 0) + s(t); if (ada(b.sj)) o.r = (o.r || 0) + s(b.sj); }); return o; };
  const kel = (d, k, n) => { const m = new Map(); d.forEach((x) => { const kode = x.b[k] || x.b.k.slice(0, k === 'pr' ? 7 : 12); if (!m.has(kode)) m.set(kode, { kode, nama: String(x.b[n] || '').toUpperCase(), d: [] }); m.get(kode).d.push(x); }); return [...m.values()]; };
  const total = jml(daftar), P = kel(daftar, 'pr', 'np'); let nIsi = 0, nKeg = 0; const T = { g: 'total', kode: '', nama: 'TOTAL ' + unit, ...total }; rinci.push(T);
  P.forEach((p, i) => {
    const a = { g: 'program', kode: p.kode, nama: p.nama, ...jml(p.d) }; rekap.push({ ...a, no: String(i + 1) }); rinci.push(a);
    kel(p.d, 'kg', 'ng').forEach((g, j) => {
      nKeg++; const c = { g: 'kegiatan', kode: g.kode, nama: g.nama, ...jml(g.d) }; rekap.push({ ...c, no: `${i + 1}.${j + 1}` }); rinci.push(c);
      g.d.forEach((x, l) => {
        const e = { g: 'sub', kode: x.b.k, nama: x.b.n, ...jml([x]) }; rekap.push({ ...e, no: `${i + 1}.${j + 1}.${l + 1}` }); rinci.push(e);
        if (!x.d) { if (s(x.b.p)) catatan.push(`${x.b.k} ${x.b.n}: DPA belum diunggah.`); return; }
        if (s(x.d.pagu) !== s(x.b.p)) catatan.push(`${x.b.k} ${x.b.n}: pagu DPA berbeda dari pagu acuan.`);
        const anak = {}; x.rincian.forEach((r) => { (anak[r.induk || ''] = anak[r.induk || ''] || []).push(r); });
        const rek = (anak[''] || []).slice().sort((q, w) => String(q.kode).localeCompare(String(w.kode))), buka = {}, jp = {};
        rek.forEach((r) => { const k = String(r.kode).split('.'); for (let n = 1; n < k.length; n++) { const q = k.slice(0, n).join('.'); jp[q] = (jp[q] || 0) + s(r.pagu); } });
        const turun = (r, d) => { const isi = !!r.isi; if (r.tingkat === 'rekening' && !anak[r.id]) catatan.push(`${x.b.k} rekening ${r.kode}: tanpa rincian.`); rinci.push({ g: isi ? 'isi' : 'induk', no: isi ? ++nIsi : '', kode: r.tingkat === 'rekening' ? r.kode : '', nama: r.uraian, d, pagu: s(r.pagu), t: null, r: null, vol: isi && ada(r.volume) ? r.volume : null, sat: isi ? r.satuan || '' : '' }); if (!isi) (anak[r.id] || []).forEach((q) => turun(q, d + 1)); };
        rek.forEach((r) => { const k = String(r.kode).split('.'); for (let n = 1; n < k.length; n++) { const q = k.slice(0, n).join('.'); if (!buka[q]) { buka[q] = 1; rinci.push({ g: 'induk', kode: q, nama: n < 3 ? (NAMA_REKENING[q] || '').toUpperCase() : NAMA_REKENING[q] || '', d: 0, pagu: jp[q], t: null, r: null }); } } turun(r, 0); });
      });
    });
  });
  rekap.push({ ...T, no: '' }); return { unit, rekap, rinci, total, nIsi, catatan, n: [P.length, nKeg, daftar.length] };
}
const rfkU = (v) => (ada(v) ? v / 100 : null), rfkP = (a, b) => (ada(a) && b ? a / b * 100 : ada(a) ? 0 : null), rfkSisa = (x) => (ada(x.r) ? x.pagu - x.r : null);
/** Kolom: [judul, isi, jenis, lebar mm pada A3, diisi Operator]. */
const rfkKolom = (M, tab) => { const tahap = String(S.konteks.revisi.label).toUpperCase(), B = M.total.pagu; return tab === 'rekap' ? [
  ['NO', (x) => x.no, '', 14], ['KODE', (x) => x.kode, '', 32], ['PROGRAM / KEGIATAN / SUBKEGIATAN', (x) => x.nama, '', 99], [`PAGU\n${tahap}\n(Rp)`, (x) => rfkU(x.pagu), 'n', 39], ['TARGET KEUANGAN\n(Rp)', (x) => rfkU(x.t), 'n', 34], ['TARGET KEUANGAN\n(%)', (x) => rfkP(x.t, x.pagu), 'n', 24], ['REALISASI KEUANGAN\n(Rp)', (x) => rfkU(x.r), 'n', 34], ['REALISASI KEUANGAN\n(%)', (x) => rfkP(x.r, x.pagu), 'n', 24], ['TARGET FISIK\n(%)', (x) => rfkP(x.t, x.pagu), 'n', 22], ['REALISASI FISIK\n(%)', () => null, 'n', 24], ['DEVIASI FISIK\n(%)', () => null, 'n', 22], ['SISA PAGU\n(Rp)', (x) => rfkU(rfkSisa(x)), 'n', 34]
] : [
  ['NO', (x) => x.no, '', 6], ['NOMOR REKENING', (x) => x.kode, '', 22], ['NAMA PROGRAM / KEGIATAN / SUBKEGIATAN DAN PERINCIAN SUBKEGIATAN', (x) => x.nama, '', 42], [`PAGU\n${tahap}\n(Rp)`, (x) => rfkU(x.pagu), 'n', 24], ['BOBOT (%)', (x) => rfkP(x.pagu, B), 'n', 9], ['Volume', (x) => x.vol, 'v', 10], ['Satuan', (x) => x.sat, 't', 10],
  ['METODE\nT / PL / EP', () => '', '', 11, 1], ['TAHAP\nPD/PP/SP/K', () => '', '', 12, 1], ['NILAI KONTRAK / ADDENDUM (Rp)', () => null, 'n', 21, 1], ['NOMOR DAN TANGGAL KONTRAK / ADDENDUM', () => '', '', 23, 1], ['PENYEDIA JASA', () => '', '', 17, 1], ['MASA KONTRAK', () => '', '', 14, 1],
  ['Keuangan (Rp)', (x) => rfkU(x.t), 'n', 23, 1], ['Terhadap pagu (%)', (x) => rfkP(x.t, x.pagu), 'n', 12], ['Keuangan (Rp)', (x) => rfkU(x.r), 'n', 23, 1], ['Terhadap pagu (%)', (x) => rfkP(x.r, x.pagu), 'n', 12], ['Sisa pagu (Rp)', (x) => rfkU(rfkSisa(x)), 'n', 23], ['Target', (x) => rfkP(x.t, x.pagu), 'n', 11], ['Realisasi', () => null, 'n', 11, 1], ['Tertimbang', () => null, 'n', 12], ['Deviasi', () => null, 'n', 11],
  ['Volume', () => null, 'n', 10, 1], ['Satuan', () => '', '', 10, 1], ['JUSTIFIKASI', () => '', '', 25, 1]
]; };
/** Kepala bertingkat tabel rincian: [teks, kolom, baris] per larik; sisanya diambil dari judul kolom. */
const rfkKepala = (K, tab) => { const g = (t, c, r = 1) => ({ t, c, r }), j = (i, r = 1) => g(K[i][0], 1, r); return tab === 'rekap' ? [K.map((_, i) => j(i))] : [
  [j(0, 3), j(1, 3), j(2, 3), j(3, 3), j(4, 3), g('TARGET KINERJA', 2), g('PENGADAAN BARANG / JASA', 2), g('DATA KONTRAK', 4), g('PROGRES KUMULATIF', 9), g('CAPAIAN KINERJA', 2), j(24, 3)],
  [5, 6, 7, 8, 9, 10, 11, 12].map((i) => j(i, 2)).concat(g('TARGET KEUANGAN', 2), g('REALISASI KEUANGAN', 3), g('PERSENTASE FISIK (%)', 4), j(22, 2), j(23, 2)),
  [13, 14, 15, 16, 17, 18, 19, 20, 21].map((i) => j(i)),
  K.map((_, i) => g(String(i + 1), 1))
]; };
const rfkJudul = (tab) => { const k = S.konteks, t = `STATUS S/D ${tgl(k.tanggal).toUpperCase()}`; return tab === 'rekap' ? ['REKAPITULASI REALISASI FISIK DAN KEUANGAN', `${DINAS_LENGKAP} - ${RFK.model.unit}`, `TAHUN ANGGARAN ${k.tahun} - ${t}`] : ['LAPORAN REALISASI FISIK DAN KEUANGAN PELAKSANAAN PROGRAM/KEGIATAN/SUBKEGIATAN', `BELANJA APBD PROVINSI RIAU TAHUN ANGGARAN ${k.tahun}`, `${DINAS_LENGKAP} - ${RFK.model.unit}`, t]; };
const RFK_TANDA = 'PRATINJAU DARI DRAFT DPA, BELUM DIPUBLIKASIKAN', RFK_WARNA = { total: '123B36', program: '3E8E7E', kegiatan: 'A9CDB8', sub: 'E4EEEA', isian: 'FDE9D9' };
const rfkTeks = (c, x) => { const v = c[1](x); return !ada(v) ? '' : c[2] === 'n' ? nf2.format(v) : c[2] === 'v' ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 }).format(v) : String(v); };
function tabelRfk(M, tab) {
  const K = rfkKolom(M, tab), baris = tab === 'rekap' ? M.rekap : M.rinci, L = K.map((c, i) => Math.max(i === 1 ? 150 : c[2] === 'n' && c[3] > 20 ? 140 : 44, Math.round(c[3] * (tab === 'rekap' ? 3.8 : 6))));
  return h`<div class="gulir rfk-gulir" tabindex="0" role="region" aria-label="Pratinjau ${tab === 'rekap' ? 'rekapitulasi' : 'rincian'} RFK"><table class="rfk rfk-${tab}" style="width:${L.reduce((a, b) => a + b, 0)}px"><colgroup>${L.map((w) => h`<col style="width:${w}px">`)}</colgroup><thead>${rfkKepala(K, tab).map((r) => h`<tr>${r.map((c) => h`<th colspan="${c.c}" rowspan="${c.r}">${c.t}</th>`)}</tr>`)}</thead><tbody>${baris.map((x) => h`<tr class="g-${x.g}">${K.map((c, i) => h`<td class="${c[2] === 'n' || c[2] === 'v' ? 'num' : ''} ${x.g === 'isi' && c[4] ? 'krem' : ''}" ${i === 2 && x.d ? h`style="padding-left:${6 + x.d * 12}px"` : ''}>${rfkTeks(c, x)}</td>`)}</tr>`)}</tbody></table></div>`;
}
const rfkNama = (M) => `PRATINJAU DETAIL RFK ${M.unit} - ${S.konteks.tanggal}`;
async function rfkKePdf(M) {
  await pustaka('jspdf.umd.min.js'); await pustaka('jspdf.plugin.autotable.min.js'); const D = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true }), rgb = (h0) => [0, 2, 4].map((i) => parseInt(h0.slice(i, i + 2), 16)), W = 420;
  const bersih = (t) => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\u2022/g, '\u00b7').replace(/\u00a0/g, ' ').replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/[^\n\x20-\x7e\xa1-\xff]/g, ' ');
  ['rekap', 'rinci'].forEach((tab, ke) => {
    if (ke) D.addPage(); const K = rfkKolom(M, tab), baris = tab === 'rekap' ? M.rekap : M.rinci, J = rfkJudul(tab), lebar = K.reduce((a, c) => a + c[3], 0), kiri = (W - lebar) / 2, u = (v) => (ada(v) ? nf2.format(v) : '-'), T = M.total;
    const atas = () => {
      let y = 10; J.forEach((t, i) => { D.setFont('helvetica', 'bold').setFontSize(i ? 7.5 : 10.5).setTextColor(20).text(bersih(t), W / 2, y, { align: 'center' }); y += i ? 4 : 5; });
      D.setFontSize(6.5).text('TAHAP ANGGARAN: ' + bersih(S.konteks.revisi.label).toUpperCase(), kiri, y); D.setTextColor(179, 38, 30).text(RFK_TANDA, W - kiri, y, { align: 'right' }); D.setTextColor(20);
      if (tab === 'rinci') { y += 3; const k = [['PROGRAM', M.n[0]], ['KEGIATAN', M.n[1]], ['SUBKEGIATAN', M.n[2]], ['PAGU BIDANG/UPT (Rp)', u(rfkU(T.pagu))], ['TARGET KEUANGAN (Rp)', u(rfkU(T.t))], ['REALISASI KEUANGAN (Rp)', u(rfkU(T.r))], ['TARGET FISIK (%)', u(rfkP(T.t, T.pagu))], ['REALISASI FISIK (%)', '-']], w = lebar / k.length; D.setFillColor(...rgb(RFK_WARNA.sub)).rect(kiri, y, lebar, 9, 'F'); k.forEach(([a, b], i) => { D.setFont('helvetica', 'normal').setFontSize(5.5).text(a, kiri + w * (i + .5), y + 3.2, { align: 'center' }); D.setFont('helvetica', 'bold').setFontSize(8).text(String(b), kiri + w * (i + .5), y + 7.2, { align: 'center' }); }); }
    };
    D.autoTable({ startY: tab === 'rekap' ? 28 : 41, margin: { top: tab === 'rekap' ? 28 : 41, left: kiri, right: kiri, bottom: 12 }, theme: 'grid', rowPageBreak: 'avoid', tableWidth: lebar,
      head: rfkKepala(K, tab).map((r) => r.map((c) => ({ content: bersih(c.t), colSpan: c.c, rowSpan: c.r }))), body: baris.map((x) => K.map((c) => bersih(rfkTeks(c, x)))),
      styles: { font: 'helvetica', fontSize: tab === 'rekap' ? 7 : 5, cellPadding: tab === 'rekap' ? .9 : { top: .8, bottom: .8, left: .5, right: .5 }, overflow: 'linebreak', lineColor: [130, 150, 146], lineWidth: .1, textColor: 20, valign: 'middle' }, headStyles: { fillColor: rgb(RFK_WARNA.total), textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: tab === 'rekap' ? 7 : 5 },
      columnStyles: Object.fromEntries(K.map((c, i) => [i, { cellWidth: c[3], halign: c[2] === 'n' || c[2] === 'v' ? 'right' : c[2] === 't' ? 'center' : 'left' }])),
      didParseCell: (d) => { if (d.section !== 'body') return; const x = baris[d.row.index], g = x.g; if (RFK_WARNA[g]) d.cell.styles.fillColor = rgb(RFK_WARNA[g]); if (g === 'total') d.cell.styles.textColor = 255; if (g !== 'isi' && !(g === 'sub' && tab === 'rekap')) d.cell.styles.fontStyle = 'bold'; if (g === 'isi' && K[d.column.index][4]) d.cell.styles.fillColor = rgb(RFK_WARNA.isian); if (d.column.index === 2 && x.d) d.cell.styles.cellPadding = { top: .8, bottom: .8, right: .5, left: .5 + x.d * 1.6 }; }, didDrawPage: atas });
  });
  const n = D.getNumberOfPages(); for (let i = 1; i <= n; i++) { D.setPage(i).setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(110).text(`Halaman ${i} dari ${n}`, W - 12, 291, { align: 'right' }); } D.save(rfkNama(M).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf');
}
async function rfkKeExcel(M) {
  const X = await muatExcel(), wb = new X.Workbook(), isi = (h0) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + h0 } }), tepi = { style: 'thin', color: { argb: 'FF82968F' } }, kotak = { top: tepi, left: tepi, bottom: tepi, right: tepi };
  ['rekap', 'rinci'].forEach((tab) => {
    const K = rfkKolom(M, tab), H = rfkKepala(K, tab), J = rfkJudul(tab), n = K.length, baris = tab === 'rekap' ? M.rekap : M.rinci, awal = J.length + 3, s = wb.addWorksheet(tab === 'rekap' ? 'Rekapitulasi' : 'Rincian', { views: [{ state: 'frozen', xSplit: 3, ySplit: awal + H.length - 1 }], pageSetup: { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${awal}:${awal + H.length - 1}`, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } } });
    J.concat(`TAHAP ANGGARAN: ${String(S.konteks.revisi.label).toUpperCase()}   |   ${RFK_TANDA}`).forEach((t, i) => { s.mergeCells(i + 1, 1, i + 1, n); const c = s.getCell(i + 1, 1); c.value = t; c.font = { bold: true, size: i ? 10 : 13, color: { argb: i === J.length ? 'FFB3261E' : 'FF141414' } }; c.alignment = { horizontal: 'center' }; });
    const pakai = {}; H.forEach((r, i) => { let j = 1; r.forEach((c) => { while (pakai[`${i}|${j}`]) j++; const a = awal + i; for (let y = 0; y < c.r; y++) for (let x = 0; x < c.c; x++) pakai[`${i + y}|${j + x}`] = 1; if (c.r > 1 || c.c > 1) s.mergeCells(a, j, a + c.r - 1, j + c.c - 1); s.getCell(a, j).value = c.t; j += c.c; }); });
    for (let i = 0; i < H.length; i++) for (let j = 1; j <= n; j++) { const c = s.getCell(awal + i, j); c.fill = isi(RFK_WARNA.total); c.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = kotak; } if (tab === 'rekap') s.getRow(awal).height = 48;
    K.forEach((c, j) => { s.getColumn(j + 1).width = Math.max(6, c[3] * (tab === 'rekap' ? .55 : .8)); });
    baris.forEach((x, i) => K.forEach((c, j) => { const e = s.getCell(awal + H.length + i, j + 1), v = c[1](x); e.value = ada(v) ? v : null; e.border = kotak; e.font = { size: 9, bold: x.g !== 'isi' && !(x.g === 'sub' && tab === 'rekap'), color: { argb: x.g === 'total' ? 'FFFFFFFF' : 'FF141414' } }; const w = x.g === 'isi' && c[4] ? RFK_WARNA.isian : RFK_WARNA[x.g]; if (w) e.fill = isi(w); if (c[2] === 'n') e.numFmt = '#,##0.00'; e.alignment = { vertical: 'middle', wrapText: !c[2] || c[2] === 't', horizontal: c[2] === 'n' || c[2] === 'v' ? 'right' : c[2] === 't' ? 'center' : 'left', indent: j === 2 && x.d ? x.d : 0 }; }));
  }); await unduhBuku(wb, rfkNama(M));
}

/* ===== Ekspor tabel umum ===== */
const FMT = { rp: '#,##0.00', pct: '0.00%', n2: '0.00' };
async function eksporExcel(nama, lembar, konteks) {
  const X = await muatExcel(), wb = new X.Workbook(), k = konteks || S.konteks;
  lembar.forEach((L) => {
    const s = wb.addWorksheet(L.nama.slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToHeight: 0 } }), n = L.kolom.length, w = L.baris.length;
    s.getCell('A1').value = L.judul; s.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF1B365D' } }; s.getCell('A2').value = `Tahun ${k.tahun} · ${k.revisi ? k.revisi.label : ''} · RAK s.d. ${namaBulan(k.bulan)} · SPJF ${tgl(k.posisiSpjf)}`;
    L.kolom.forEach((c, j) => { const x = s.getCell(4, j + 1); x.value = c[0]; x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B365D' } }; x.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; s.getColumn(j + 1).width = c[2] || 16; });
    const tulis = (r, b, tot) => L.kolom.forEach((c, j) => { const x = s.getCell(r, j + 1); let v; try { v = tot && !j ? L.total[0] : c[1](b); } catch (e) { v = null; } const H = kolomHuruf(j); x.value = tot && c[4] && w && typeof v === 'number' ? { formula: `SUM(${H}5:${H}${4 + w})`, result: v } : v ?? null; if (FMT[c[3]]) x.numFmt = FMT[c[3]]; else x.alignment = { wrapText: true, vertical: 'top' }; x.border = { bottom: { style: 'thin', color: { argb: 'FFD8DEE8' } } }; if (tot) { x.font = { bold: true }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF1F5' } }; } });
    L.baris.forEach((b, i) => tulis(5 + i, b)); if (L.total) tulis(5 + w, L.total[1], true); s.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + w, column: n } };
  }); await unduhBuku(wb, nama);
}
async function eksporPdf(nama, judul, kolom, baris, total) {
  await pustaka('jspdf.umd.min.js'); await pustaka('jspdf.plugin.autotable.min.js'); const D = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }), k = S.konteks;
  const f = (c, b) => { let v; try { v = c[1](b); } catch (e) { v = null; } return !ada(v) ? '-' : c[3] === 'rp' ? nf2.format(v) : c[3] === 'pct' ? nf2.format(v * 100) + '%' : c[3] === 'n2' ? nf2.format(v) : String(v); };
  D.setFont('helvetica', 'bold').setFontSize(13).setTextColor(27, 54, 93).text(judul, 10, 12); D.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90).text(`Tahun ${k.tahun} | ${k.revisi.label} | RAK s.d. ${namaBulan(k.bulan)} | SPJF ${tgl(k.posisiSpjf)}`, 10, 17);
  D.autoTable({ startY: 21, margin: { left: 8, right: 8, bottom: 12 }, head: [kolom.map((c) => c[0])], body: baris.map((b) => kolom.map((c) => f(c, b))), foot: total ? [kolom.map((c, i) => (i ? f(c, total) : 'Total'))] : [], showFoot: 'lastPage', styles: { fontSize: 6, cellPadding: 1.1, overflow: 'linebreak' }, headStyles: { fillColor: [27, 54, 93], halign: 'center' }, footStyles: { fillColor: [238, 241, 245], textColor: 30 }, columnStyles: Object.fromEntries(kolom.map((c, i) => [i, c[3] ? { halign: 'right', ...(c[3] === 'rp' ? { cellWidth: 25 } : {}) } : {}])) });
  const n = D.getNumberOfPages(); for (let i = 1; i <= n; i++) { D.setPage(i).setFontSize(7).setTextColor(120).text(`Halaman ${i} dari ${n}`, 287, 205, { align: 'right' }); } D.save(nama + '.pdf');
}

/* ===== Format Biro ===== */
const URUSAN = { '1.03': 'URUSAN PEMERINTAHAN BIDANG PEKERJAAN UMUM DAN PENATAAN RUANG', '1.04': 'URUSAN PEMERINTAHAN BIDANG PERUMAHAN DAN KAWASAN PERMUKIMAN', '2.10': 'URUSAN PEMERINTAHAN BIDANG PERTANAHAN' };
function dataBiro(sub, k, draft) {
  const U = {}; S.unit.forEach((u, i) => { U[u.id] = { ...u, i }; }); const s = Hitung.sen;
  const baris = sub.map((b) => { const l = Hitung.lapor(b), u = U[b.u] || { n: b.u, i: 999 }, f = Hitung.fisik(b); return { u: b.u, un: u.n, ui: u.i, upt: u.j === 'UPT', kd: u.kd || '', k: b.k, n: b.n, pr: b.pr || b.k.slice(0, 7), np: b.np || '', kg: b.kg || b.k.slice(0, 12), ng: b.ng || '', E: s(b.p), F: l ? s(l.kt) : 0, H: b.rb ? s(Hitung.rak(b, k.bulan)) : 0, J: ada(b.sj) ? s(b.sj) : 0, M: f || 0, R: l && l.fb ? s(l.fb) : s(b.p), Q: l ? s(l.fn) : 0, ket: (b.lp && b.lp.k) || '', blud: b.bm === 'luar', bl: b.bm === 'luar' ? s(b.bl) : 0, bt: b.bt, br: b.br, bk: b.bk }; });
  return { baris, unit: S.unit.filter((u) => baris.some((b) => b.u === u.id)), draft: !!draft, tahun: k.tahun, revisi: k.revisi ? k.revisi.label : '', bulan: k.bulan, spjf: k.posisiSpjf, tanggal: k.tanggal, agregat: Hitung.agregat(sub, k.bulan) };
}
const KOL = ['E', 'F', 'H', 'J', 'Q', 'R'], kosongJml = () => Object.fromEntries(KOL.map((c) => [c, 0]));
function pohonBiro(D) { // Bidang Dinas digabung satu blok menurut kode, lalu satu blok per UPT, seperti laporan yang dipakai Biro
  const akar = [], bandingkan = (a, b) => a.k.localeCompare(b.k, 'id', { numeric: true }) || a.ui - b.ui, blok = (daftar, wadah) => {
    [...daftar].sort(bandingkan).forEach((b) => { let w = wadah; [['urusan', b.k.slice(0, 4), URUSAN[b.k.slice(0, 4)] || 'URUSAN ' + b.k.slice(0, 4)], ['program', b.pr, b.np || 'PROGRAM ' + b.pr], ['kegiatan', b.kg, b.ng || 'KEGIATAN ' + b.kg]].forEach(([j, k, n]) => { let x = w.find((y) => y.j === j && y.k === k); if (!x) w.push(x = { j, k, n, un: [], anak: [] }); if (!x.un.includes(b.un)) x.un.push(b.un); w = x.anak; }); w.push({ j: 'sub', k: b.k, n: b.n, un: [b.un], b, anak: [] }); });
  };
  blok(D.baris.filter((b) => !b.upt), akar); D.unit.filter((u) => u.j === 'UPT').forEach((u) => { const x = { j: 'unit', k: u.kd || '', n: u.n, un: [u.n], anak: [] }; akar.push(x); blok(D.baris.filter((b) => b.u === u.id), x.anak); }); return akar;
}
async function bukuBiro(D) {
  const X = await muatExcel(), wb = new X.Workbook(), tg = (t) => (t ? t.split('-').reverse().join('-') : ''), T = tg(D.tanggal), nm1 = 'RFK ' + T, akar = pohonBiro(D), J2 = D.draft ? 'DRAFT - BUKAN LAPORAN RESMI\n' : '';
  wb.calcProperties.fullCalcOnLoad = true; const s = wb.addWorksheet(nm1, { views: [{ showGridLines: false, zoomScale: 55 }], pageSetup: { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '15:18' }, headerFooter: { oddFooter: `${D.draft ? 'DRAFT  ' : ''}Halaman &P dari &N` } });
  const G = (a) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + a } }), tipis = { style: 'thin' }, KT = { top: tipis, left: tipis, bottom: tipis, right: tipis }, RP = '#,##0.00;[Red]\\(#,##0.00\\);\\-', FN = (o) => ({ name: 'Cambria', size: 12, ...o }), pct = (a, b) => (b ? a / b * 100 : 0), bagi = (a, b) => `${a}/(${b}+(${b}=0))*100`;
  Object.entries({ A: 26, B: 28, C: 2.1, D: 48.7, E: 30, F: 30, G: 12.7, H: 30, I: 14, J: 30, K: 14, L: 13, M: 13, N: 18, O: 47, P: 36, Q: 22, R: 22, S: 22 }).forEach(([c, w]) => { s.getColumn(c).width = w; }); ['Q', 'R', 'S'].forEach((c) => { s.getColumn(c).hidden = true; });
  s.mergeCells('A1:O5'); const j = s.getCell('A1'); j.value = `${J2}REKAPITULASI LAPORAN REALISASI FISIK DAN KEUANGAN PELAKSANAAN KEGIATAN\nAPBD PROVINSI RIAU TAHUN ANGGARAN ${D.tahun}\nDINAS PEKERJAAN UMUM PENATAAN RUANG PERUMAHAN KAWASAN PERMUKIMAN DAN PERTANAHAN\nPOSISI S/D ${T}${D.revisi ? ' (' + D.revisi.toUpperCase() + ')' : ''}`; j.font = { name: 'Cambria', size: 18, bold: true, ...(D.draft ? { color: { argb: 'FFB3261E' } } : {}) }; j.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; s.getRow(5).height = 60;
  let r = 19; const rata = []; const susun = (d, dlm) => d.forEach((x) => { x.r = r++; x.d = dlm; rata.push(x); susun(x.anak, dlm + 1); if (x.j === 'sub') { x.t = Object.fromEntries(KOL.map((c) => [c, x.b[c]])); if (x.b.blud) { rata.push({ j: 'blud', r: r++, b: x.b }); } } else { x.t = kosongJml(); x.anak.forEach((a) => KOL.forEach((c) => { x.t[c] += a.t[c]; })); } }); susun(akar, 0);
  const Z = r, tot = kosongJml(); akar.forEach((a) => KOL.forEach((c) => { tot[c] += a.t[c]; })); const n = { program: new Set(), kegiatan: new Set(), sub: 0 }; D.baris.forEach((b) => { n.program.add(b.pr); n.kegiatan.add(b.kg); n.sub++; });
  const f = (c, formula, result, fmt) => { const x = s.getCell(c); x.value = formula ? { formula, result } : result; if (fmt) x.numFmt = fmt; return x; };
  [['PAGU ANGGARAN', `E${Z}`, tot.E / 100, RP], ['JUMLAH PROGRAM', '', n.program.size], ['JUMLAH KEGIATAN', '', n.kegiatan.size], ['JUMLAH SUB KEGIATAN', '', n.sub], ['TARGET FISIK (%)', `L${Z}`, pct(tot.H, tot.E), '0.00'], ['REALISASI FISIK (%)', `M${Z}`, pct(tot.Q, tot.R), '0.00'], ['TARGET KEUANGAN', `H${Z}`, tot.H / 100, RP, `I${Z}`, pct(tot.H, tot.E)], ['REALISASI KEUANGAN (SPJ)', `J${Z}`, tot.J / 100, RP, `K${Z}`, pct(tot.J, tot.E)], ['REALISASI KEUANGAN (SP2D)', '', 'Tidak diisi oleh portal']].forEach(([a, fm, v, fmt, f2, v2], i) => { const q = 6 + i; s.mergeCells(`A${q}:B${q}`); s.getCell(`A${q}`).value = a; s.getCell(`C${q}`).value = ':'; f(`D${q}`, fm, v, fmt).alignment = { horizontal: 'right' }; if (f2) f(`E${q}`, f2, v2, '0.00"%"').alignment = { horizontal: 'left' }; ['A', 'C', 'D', 'E'].forEach((c) => { s.getCell(c + q).font = { name: 'Cambria', size: 11, bold: true }; }); });
  const kepala = [['A15:A17', 'KODE REKENING'], ['B15:D17', 'NAMA PROGRAM/KEGIATAN'], ['E15:E17', `PAGU ANGGARAN APBD ${D.tahun}\n(Rp.)`], ['F15:F17', 'KONTRAK\n(Rp.)'], ['G15:G17', 'BOBOT\n(%)'], ['H15:K15', 'PROGRES KEUANGAN'], ['H16:I16', 'TARGET / ANGKAS'], ['J16:K16', 'REALISASI SPJF'], ['L15:N15', 'PROGRES FISIK'], ['O15:O17', 'PERMASALAHAN'], ['P15:P17', 'NAMA BIDANG/UPT'], ['Q15:Q17', 'Nilai fisik'], ['R15:R17', 'Dasar fisik'], ['S15:S17', 'Unit (baris subkegiatan)']]; kepala.forEach(([a, t]) => { s.mergeCells(a); s.getCell(a.split(':')[0]).value = t; });
  Object.entries({ H17: '(Rp)', I17: '(%)', J17: '(Rp)', K17: '(%)', L16: 'TARGET', M16: 'REALISASI', N16: 'TERTIMBANG PAGU', L17: '(%)', M17: '(%)', N17: '(%)' }).forEach(([a, t]) => { s.getCell(a).value = t; });
  for (let q = 15; q < 18; q++) { s.getRow(q).height = 27; for (let c = 1; c < 20; c++) { const x = s.getCell(q, c); x.font = { name: 'Cambria', size: 13, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = G('376091'); x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.border = KT; } }
  s.mergeCells('B18:D18'); [['A', '1'], ['B', '2'], ['E', '3'], ['F', '4'], ['G', '5'], ['H', '6'], ['I', '7=6/3*100'], ['J', '8'], ['K', '9=8/3*100'], ['L', '10=7'], ['M', '11'], ['N', '12=11*5/100'], ['O', '13'], ['P', '14']].forEach(([c, t]) => { const x = s.getCell(c + 18); x.value = t; x.font = { name: 'Cambria', size: 9 }; x.alignment = { horizontal: 'center' }; x.border = KT; });
  const WARNA = { unit: 'E46D0A', urusan: '93CDDD', program: 'D7E4BC', kegiatan: 'B8CCE4' }, hias = (q, w, o = {}) => { for (let c = 1; c <= 19; c++) { const x = s.getCell(q, c); x.font = FN(o.f); if (w) x.fill = G(w); x.border = KT; x.alignment = { vertical: 'middle', horizontal: [5, 6, 8, 10, 17, 18].includes(c) ? 'right' : [7, 9, 11, 12, 13, 14].includes(c) ? 'center' : 'left', wrapText: ![5, 6, 8, 10].includes(c) }; } };
  const angkaBaris = (q, t, rumus) => { KOL.forEach((c) => f(c + q, rumus && rumus(c), t[c] / 100, RP)); f('G' + q, bagi(`E${q}`, `$E$${Z}`), pct(t.E, tot.E), '0.00'); f('I' + q, bagi(`H${q}`, `E${q}`), pct(t.H, t.E), '0.00'); f('K' + q, bagi(`J${q}`, `E${q}`), pct(t.J, t.E), '0.00'); f('L' + q, `I${q}`, pct(t.H, t.E), '0.00'); };
  rata.forEach((x) => {
    const q = x.r; s.mergeCells(`B${q}:D${q}`); if (x.j === 'blud') { hias(q, 'E9F7F7', { f: { color: { argb: 'FF0B5361' } } }); s.getCell('A' + q).value = 'BLUD'; s.getCell('B' + q).value = '↳ REALISASI BLUD DI LUAR SPJF'; f('J' + q, '', x.b.bl / 100, RP); f('K' + q, '', pct(x.b.bl, x.b.E), '0.00'); s.getCell('O' + q).value = `Informasi pendamping; tidak menambah Realisasi SPJF resmi.${x.b.br ? '\nReferensi: ' + x.b.br : ''}`; s.getCell('P' + q).value = x.b.un; s.getRow(q).height = 40; return; }
    hias(q, WARNA[x.j], { f: { bold: x.j !== 'sub', ...(x.j === 'unit' ? { color: { argb: 'FFFFFFFF' } } : {}) } }); s.getCell('A' + q).value = x.k; s.getCell('B' + q).value = x.n; s.getCell('P' + q).value = x.un.length > 1 ? 'DINAS' : x.un[0];
    angkaBaris(q, x.t, x.j === 'sub' ? (c) => (c === 'Q' ? `M${q}*R${q}/100` : '') : (c) => x.anak.map((a) => c + a.r).join('+'));
    if (x.j === 'sub') { f('M' + q, '', x.b.M, '0.00'); f('N' + q, `M${q}*G${q}/100`, x.b.M * pct(x.t.E, tot.E) / 100, '0.00'); s.getCell('O' + q).value = x.b.ket || null; s.getCell('S' + q).value = x.b.un; x.w = x.b.M * pct(x.t.E, tot.E) / 100; } s.getRow(q).height = x.j === 'sub' ? Math.min(180, Math.max(34, Math.ceil(x.b.ket.length / 42) * 16, Math.ceil(x.n.length / 70) * 17)) : 40;
  });
  const tertimbang = (x) => { if (x.j === 'sub') return x.w; x.w = x.anak.reduce((a, y) => a + tertimbang(y), 0); f('M' + x.r, bagi('Q' + x.r, 'R' + x.r), pct(x.t.Q, x.t.R), '0.00'); f('N' + x.r, x.anak.map((a) => 'N' + a.r).join('+'), x.w, '0.00'); return x.w; }, wt = akar.reduce((a, x) => a + tertimbang(x), 0);
  s.mergeCells(`A${Z}:D${Z}`); hias(Z, '376091', { f: { bold: true, color: { argb: 'FFFFFFFF' } } }); s.getCell('A' + Z).value = 'TOTAL'; s.getCell('A' + Z).alignment = { horizontal: 'center', vertical: 'middle' }; angkaBaris(Z, tot, (c) => akar.map((a) => c + a.r).join('+') || '0'); f('M' + Z, bagi('Q' + Z, 'R' + Z), pct(tot.Q, tot.R), '0.00'); f('N' + Z, akar.map((a) => 'N' + a.r).join('+') || '0', wt, '0.00'); s.getRow(Z).height = 26;
  const bl = D.baris.filter((b) => b.blud), tb = bl.reduce((a, b) => a + b.bl, 0), rB = rata.filter((x) => x.j === 'blud').map((x) => 'J' + x.r);
  if (bl.length) { const q = Z + 1; s.mergeCells(`A${q}:D${q}`); hias(q, 'FFF8DF', { f: { bold: true, color: { argb: 'FF684900' } } }); s.getCell('A' + q).value = 'TOTAL + BLUD'; f('E' + q, 'E' + Z, tot.E / 100, RP); f('J' + q, `J${Z}+${rB.join('+')}`, (tot.J + tb) / 100, RP); f('K' + q, bagi('J' + q, 'E' + q), pct(tot.J + tb, tot.E), '0.00'); s.getCell('O' + q).value = 'Informasi pendamping. Total SPJF resmi adalah baris di atas.'; s.getRow(q).height = 34; }
  /* --- Rekap Dinas --- */
  const t2 = wb.addWorksheet('REKAP DINAS ' + T, { views: [{ showGridLines: false, state: 'frozen', ySplit: 5, zoomScale: 80 }], pageSetup: { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToHeight: 0 } }), kR = [['A', 'NO', 5.6], ['B', 'NAMA BIDANG / UPT', 44], ['C', `PAGU APBD ${D.tahun}\n(Rp.)`, 24], ['D', 'KONTRAK\n(Rp.)', 24], ['E', 'BOBOT\n(%)', 11], ['F', 'TARGET FISIK\n(%)', 12], ['G', 'REALISASI FISIK\n(%)', 12], ['H', 'DEVIASI\n(%)', 11], ['I', `TARGET KEUANGAN ${D.tahun}\n(Rp.)`, 24], ['J', `TARGET KEUANGAN ${D.tahun}\n(%)`, 13], ['K', `REALISASI KEUANGAN\n(SPJ FUNGSIONAL ${D.tahun})\n(Rp.)`, 26], ['L', 'REALISASI KEUANGAN\n(%)', 13], ['M', 'DEVIASI\n(%)', 12], ['N', 'SISA PAGU\nANGGARAN\n(Rp.)', 24], ['O', 'Dasar fisik', 20], ['P', 'Nilai fisik', 20]];
  [`${J2 ? 'DRAFT - ' : ''}REKAP REALISASI FISIK DAN KEUANGAN PER BIDANG/UPT`, `POSISI S/D ${D.spjf ? tg(D.spjf) : T} · RAK S/D ${namaBulan(D.bulan).toUpperCase()} ${D.tahun}`].forEach((v, i) => { t2.mergeCells(`A${i + 1}:N${i + 1}`); const x = t2.getCell('A' + (i + 1)); x.value = v; x.font = { name: 'Arial', size: i ? 10 : 14, bold: true }; x.alignment = { horizontal: 'center' }; });
  t2.getRow(5).height = 52; kR.forEach(([c, v, w]) => { t2.getColumn(c).width = w; const x = t2.getCell(c + 5); x.value = v; x.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = G('1F4E78'); x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.border = KT; }); ['O', 'P'].forEach((c) => { t2.getColumn(c).hidden = true; });
  const g = (c, formula, result, fmt) => { const x = t2.getCell(c); x.value = { formula, result }; x.numFmt = fmt || '#,##0.00'; return x; }, SUMR = (c, q) => `SUMIF('${nm1}'!$S$19:$S$${Z},$B${q},'${nm1}'!${c}$19:${c}$${Z})`, PASANG = { C: 'E', D: 'F', I: 'H', K: 'J', O: 'R', P: 'Q' }; let q = 6; const barisU = [];
  const hiasR = (z, w, o) => kR.forEach(([c]) => { const x = t2.getCell(c + z); x.font = { name: 'Arial', size: 9, ...o }; x.fill = G(w); x.border = KT; x.alignment = { vertical: 'middle', wrapText: c === 'B', horizontal: c === 'A' ? 'center' : c === 'B' ? 'left' : 'right' }; }), turunR = (z, t, eT) => { g('E' + z, bagi('C' + z, `$C$${eT}`), pct(t.E, tot.E)); g('F' + z, 'J' + z, pct(t.H, t.E)); g('G' + z, bagi('P' + z, 'O' + z), pct(t.Q, t.R)); g('H' + z, `G${z}-F${z}`, pct(t.Q, t.R) - pct(t.H, t.E)); g('J' + z, bagi('I' + z, 'C' + z), pct(t.H, t.E)); g('L' + z, bagi('K' + z, 'C' + z), pct(t.J, t.E)); g('M' + z, `L${z}-J${z}`, pct(t.J, t.E) - pct(t.H, t.E)); g('N' + z, `C${z}-K${z}`, (t.E - t.J) / 100); };
  const ur = D.unit.map((u) => { const t = kosongJml(); let b = 0, a = 0; D.baris.forEach((x) => { if (x.u === u.id) { KOL.forEach((c) => { t[c] += x[c]; }); b += x.bl; a += x.blud ? 1 : 0; } }); return { u, t, b, a }; }), akhir = 6 + ur.length + ur.filter((x) => x.a).length; const tr = kosongJml();
  ur.forEach((x, i) => { const z = q++; barisU.push(z); hiasR(z, 'FFFFFF'); t2.getCell('A' + z).value = i + 1; t2.getCell('B' + z).value = x.u.n; t2.getCell('B' + z).font = { name: 'Arial', size: 9, bold: true }; Object.entries(PASANG).forEach(([c, a]) => g(c + z, SUMR(a, z), x.t[a] / 100)); turunR(z, x.t, akhir); KOL.forEach((c) => { tr[c] += x.t[c]; });
    if (x.a) { const y = q++, rr = rata.filter((v) => v.j === 'blud' && v.b.u === x.u.id).map((v) => `'${nm1}'!J${v.r}`); hiasR(y, 'E9F7F7', { size: 8, color: { argb: 'FF08747B' } }); t2.getCell('B' + y).value = `↳ TERMASUK BLUD (SPJF + BLUD)\nPendamping ${x.u.n}`; ['C', 'D', 'I', 'O', 'P'].forEach((c) => g(c + y, c + z, x.t[PASANG[c]] / 100)); g('K' + y, `K${z}+${rr.join('+')}`, (x.t.J + x.b) / 100); turunR(y, { ...x.t, J: x.t.J + x.b }, akhir); } });
  for (let i = 6; i < q; i++) t2.getRow(i).height = 32; hiasR(q, 'FFC000', { bold: true }); t2.getCell('A' + q).value = 'TOTAL'; t2.getCell('B' + q).value = 'TOTAL DINAS - SPJF (RESMI)'; Object.entries(PASANG).forEach(([c, a]) => g(c + q, barisU.map((z) => c + z).join('+') || '0', tr[a] / 100)); turunR(q, tr, akhir); t2.getRow(q).height = 26;
  if (bl.length) { const y = q + 1; hiasR(y, '0B7C82', { bold: true, color: { argb: 'FFFFFFFF' } }); t2.getCell('B' + y).value = 'TOTAL DINAS - SPJF + BLUD'; ['C', 'D', 'I', 'O', 'P'].forEach((c) => g(c + y, c + q, tr[PASANG[c]] / 100)); g('K' + y, `K${q}+'LAMPIRAN INFORMASI BLUD'!H${8 + bl.length}`, (tr.J + tb) / 100); turunR(y, { ...tr, J: tr.J + tb }, akhir); t2.getRow(y).height = 26; }
  /* --- Lampiran BLUD --- */
  const t3 = wb.addWorksheet('LAMPIRAN INFORMASI BLUD', { views: [{ showGridLines: false }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToHeight: 0 } }); ['LAPORAN PENDAMPING REALISASI KEUANGAN BLUD', 'Laporan pendamping untuk kebutuhan manajerial. Sheet RFK dan Rekap tetap memakai SPJF sebagai angka resmi.', `Posisi ${T}`].forEach((v, i) => { t3.mergeCells(`A${i + 1}:N${i + 1}`); t3.getCell('A' + (i + 1)).value = v; t3.getCell('A' + (i + 1)).font = { name: 'Arial', size: i ? 10 : 14, bold: !i }; });
  const kB = [['No.', 6], ['Bidang/UPT', 34], ['Kode', 20], ['Uraian Sub Kegiatan', 42], ['Pagu BLUD', 20], ['Realisasi SPJF', 20], ['% SPJF', 10], ['Realisasi BLUD', 20], ['% BLUD', 10], ['Keuangan Termasuk BLUD', 22], ['% Termasuk BLUD', 12], ['Sisa Pagu', 20], ['Tanggal Posisi', 15], ['Referensi / Keterangan', 36]]; kB.forEach(([v, w], i) => { t3.getColumn(i + 1).width = w; const x = t3.getCell(6, i + 1); x.value = v; x.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = G('123B63'); x.border = KT; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; }); t3.getRow(6).height = 34;
  const p3 = (z, E, J, B, L) => { const w = (c, fm, v, fmt) => { const x = t3.getCell(c + z); x.value = fm ? { formula: fm, result: v } : v; x.numFmt = fmt || '#,##0.00'; }; const m = L && ((c) => `SUM(${c}7:${c}${z - 1})`); w('E', m && m('E'), E / 100); w('F', m && m('F'), J / 100); w('G', `F${z}/(E${z}+(E${z}=0))`, pct(J, E) / 100, '0.00%'); w('H', m && m('H'), B / 100); w('I', `H${z}/(E${z}+(E${z}=0))`, pct(B, E) / 100, '0.00%'); w('J', `F${z}+H${z}`, (J + B) / 100); w('K', `J${z}/(E${z}+(E${z}=0))`, pct(J + B, E) / 100, '0.00%'); w('L', `E${z}-J${z}`, (E - J - B) / 100); for (let c = 1; c <= 14; c++) { const x = t3.getCell(z, c); x.border = KT; x.font = { name: 'Arial', size: 10, bold: !!L }; x.alignment = { vertical: 'middle', wrapText: c === 4 || c === 2 || c === 14 }; if (L) x.fill = G('EEF4F8'); } };
  bl.forEach((b, i) => { const z = 7 + i; t3.getCell('A' + z).value = i + 1; t3.getCell('B' + z).value = b.un; t3.getCell('C' + z).value = b.k; t3.getCell('D' + z).value = b.n; t3.getCell('M' + z).value = b.bt ? tg(b.bt) : '-'; t3.getCell('N' + z).value = [b.br, b.bk].filter(Boolean).join('\n') || '-'; p3(z, b.E, b.J, b.bl); }); if (bl.length) { const z = 8 + bl.length; p3(z - 1, 0, 0, 0); for (let c = 1; c <= 14; c++) { t3.getCell(z - 1, c).value = null; t3.getCell(z - 1, c).border = {}; } t3.getCell('D' + z).value = 'TOTAL SUB KEGIATAN BLUD'; p3(z, bl.reduce((a, b) => a + b.E, 0), bl.reduce((a, b) => a + b.J, 0), tb, true); } else t3.getCell('A7').value = 'Tidak ada subkegiatan BLUD di luar SPJF pada cakupan ini.';
  const A = D.agregat; if (tot.E !== tr.E || tot.J !== tr.J || tot.H !== tr.H || Math.abs(tot.Q - tr.Q) > 1 || tot.E !== A.p || tot.J !== A.sj || tot.H !== A.rk || tb !== A.bl) throw new Error('Total antarlembar berbeda. Berkas tidak dibuat. Muat ulang data lalu coba lagi.');
  wb.catatan = `${D.baris.length} subkegiatan, total antarlembar sama.`; return wb;
}

/**
 * Mengisi template Excel milik Biro. Baris dicocokkan dengan kode + nama unit; rumus, format, dan gambar tidak disentuh.
 * Ditolak bila ada subkegiatan berpagu yang tidak punya baris di template, supaya total tidak pernah kurang diam-diam.
 */
async function isiTemplate(buf, D) {
  const X = await muatExcel(), wb = new X.Workbook(); try { await wb.xlsx.load(buf); } catch (e) { throw new Error('Template tidak dapat dibuka sebagai .xlsx.'); }
  const ku = (t) => kunciTeks(t).replace(/^DINAS/, '').replace(/^BIDANG/, ''), peta = {}, perKode = {}; D.baris.forEach((b) => { peta[ku(b.un) + '|' + b.k] = b; (perKode[b.k] = perKode[b.k] || []).push(b); });
  let hasil = null; for (const s of wb.worksheets) {
    let kp = 0; for (let i = 1; i <= 40 && !kp; i++) if (/kode rekening/i.test(rapi(isiSel(s.getCell(i, 1).value)))) kp = i; if (!kp) continue;
    const jd = {}; for (let c = 1; c <= Math.min(s.columnCount, 40); c++) jd[c] = [0, 1, 2].map((d) => rapi(isiSel(s.getCell(kp + d, c).value)).toUpperCase()); const cari = (fn) => +Object.keys(jd).find((c) => fn(jd[c])) || 0;
    const C = { E: cari((t) => /^PAGU/.test(t[0])), F: cari((t) => /^KONTRAK|NILAI KONTRAK/.test(t[0])), H: cari((t) => /KEUANGAN/.test(t[0]) && /TARGET|ANGKAS/.test(t[1]) && /RP/.test(t[2])), J: cari((t) => /KEUANGAN/.test(t[0]) && /REALISASI/.test(t[1]) && /RP/.test(t[2])), M: cari((t) => /FISIK/.test(t[0]) && /REALISASI/.test(t[1])), O: cari((t) => t.some((x) => /PERMASALAHAN|KETERANGAN/.test(x))), P: cari((t) => t.some((x) => /BIDANG|UPT/.test(x))) }; if (!C.E || !C.H || !C.J || !C.M) throw new Error(`Kolom pada lembar "${s.name}" tidak lengkap: ${[['E', 'Pagu'], ['H', 'Target keuangan (Rp)'], ['J', 'Realisasi SPJF (Rp)'], ['M', 'Realisasi fisik']].filter((x) => !C[x[0]]).map((x) => x[1]).join(', ')}.`);
    s.eachRow((r) => r.eachCell((x) => { if (x.formula && x.isMerged && x.master !== x) return; if (x.formula) x.value = { formula: x.formula }; }));                // rumus dihitung ulang saat dibuka
    const pakai = new Set(), sisa = []; let unit = '';
    for (let i = kp + 3; i <= s.rowCount; i++) {
      const k = rapi(isiSel(s.getCell(i, 1).value)); if (SKPD_KODE.test(k)) { unit = rapi(isiSel(s.getCell(i, 2).value)); continue; } if (!SUB_KODE.test(k)) continue;
      const u = C.P ? rapi(isiSel(s.getCell(i, C.P).value)) : unit, b = peta[ku(u) + '|' + k] || (!u && (perKode[k] || []).length === 1 ? perKode[k][0] : null); if (b) pakai.add(b); else sisa.push(i);
      const isi = b || { E: 0, F: 0, H: 0, J: 0, M: 0, ket: '' }; ['E', 'F', 'H', 'J'].forEach((c) => { if (C[c]) s.getCell(i, C[c]).value = isi[c] / 100; }); s.getCell(i, C.M).value = Math.round(isi.M * 1e6) / 1e6; if (C.O) s.getCell(i, C.O).value = isi.ket || null;
    }
    if (!pakai.size) throw new Error(`Tidak ada subkegiatan yang cocok pada lembar "${s.name}". Periksa kode dan nama unit.`);
    const luput = D.baris.filter((b) => !pakai.has(b) && (b.E || b.J)); if (luput.length) throw new Error(`${luput.length} subkegiatan berpagu tidak punya baris di template, misalnya ${luput.slice(0, 3).map((b) => `${b.k} (${b.un})`).join(', ')}.`);
    if (D.draft) { const x = s.getCell('A1'); x.value = 'DRAFT - BUKAN LAPORAN RESMI\n' + rapi(isiSel(x.value)); } hasil = `${pakai.size} subkegiatan terisi${sisa.length ? `, ${sisa.length} baris template tanpa data diisi nol` : ''}.`; if (!C.F && D.baris.some((b) => b.F)) hasil += ' Template tidak memiliki kolom Kontrak, sehingga fisik total memakai bobot pagu.'; const nol = D.baris.find((b) => !b.E); let bagi0 = false; if (nol) s.eachRow((r) => r.eachCell((x) => { if (!bagi0 && x.formula && /\/\$?[A-Z]+\$?\d+(?![\d(])/.test(x.formula) && !/IF|=0/.test(x.formula)) bagi0 = true; })); if (bagi0) hasil += ' Rumus persentase template menampilkan #DIV/0! pada subkegiatan berpagu nol.'; break;
  }
  if (!hasil) throw new Error('Judul "KODE REKENING" pada kolom A tidak ditemukan.'); wb.calcProperties.fullCalcOnLoad = true; wb.catatan = hasil; return wb;
}
