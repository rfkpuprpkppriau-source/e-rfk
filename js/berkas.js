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
const DINAS_LENGKAP = 'DINAS PEKERJAAN UMUM, PENATAAN RUANG, PERUMAHAN, KAWASAN PERMUKIMAN DAN PERTANAHAN', RFK_VERSI = VERSI_TAMPILAN;
const tglLengkap = (t) => (t ? `${+t.slice(8, 10)} ${BULAN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : '');
/** Dokumen kontrak satu rincian: baris pertama = dokumen terbaru (membawa nilai dan pembayaran), di bawahnya addendum lama dan kontrak awal. */
function rfkKontrak(p, idRincian) {
  const s = Hitung.sen, hasil = [];
  (p.alokasi || []).filter((a) => a.id_rincian === idRincian).forEach((a) => {
    const k = S.kontrak[a.id_kontrak]; if (!k) return;
    const hitung = a.ikut && Hitung.kontrakDihitung(k), awal = s(k.nilai_total), nilai = hitung ? (awal ? Math.round(s(a.nilai) * (Hitung.nilaiEfektif(k) / awal)) : s(a.nilai)) : null, teks = (n, t) => `${n}${t ? ' Tanggal ' + tglLengkap(t) : ''}`;
    const dok = [...(k.addendum || [])].sort((x, y) => String(y.tanggal).localeCompare(String(x.tanggal)) || (y.urut || 0) - (x.urut || 0)).map((d) => teks(d.nomor, d.tanggal)).concat(teks(k.nomor_spk, k.tanggal));
    if (!hitung) dok[0] += k.status === 'batal' ? ' (putus kontrak, nilai tidak dihitung)' : ' (nilai tidak dihitung)';
    const masa = [k.mulai ? 'Mulai ' + tglLengkap(k.mulai) : '', k.selesai ? 'Selesai ' + tglLengkap(k.selesai) : ''].filter(Boolean).join(' ');
    dok.forEach((d, i) => hasil.push({ g: 'kontrak', awal: !i, banyak: dok.length, dok: d, metode: k.metode || '', tahap: k.tahap || 'K', penyedia: k.penyedia, masa, nilai: i ? null : nilai, bayar: i ? null : s(a.pembayaran), fisik: i || !hitung ? null : Number(a.fisik || 0) }));
  });
  return hasil;
}
const romawi = (n) => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((a, [v, t]) => { while (n >= v) { a += t; n -= v; } return a; }, '');
/**
 * Susun laporan satu unit, atau satu Dinas bila `kelompok` diisi: [{ nama, singkat, daftar }] per Bidang/UPT. daftar: [{ b: baris subkegiatan, ada: DPA tersedia, pagu: pagu DPA, p: paket { rincian, isian, alokasi, rakRek, rakTotal, spjfRek }, st: status }]
 * Nilai rincian memakai Hitung.laporan (rumus yang sama dengan formulir Operator); setiap induk adalah jumlah anaknya. Uang dalam sen.
 */
function susunRfk(unit, daftar, draft, kelompok) {
  const s = Hitung.sen, rekap = [], rinci = [], catatan = [], U = ['pagu', 'kontrak', 'target', 'real', 'basis', 'fn'], nol = () => ({ pagu: 0, kontrak: 0, target: 0, real: 0, basis: 0, fn: 0, fisik: 0 });
  const urutKode = (d) => [...d].sort((x, y) => x.b.k.localeCompare(y.b.k)); daftar = urutKode(daftar); let nIsi = 0, nKeg = 0, nProg = 0, sebut = (x) => `${x.b.k} ${x.b.n}`;
  const taruh = (x, induk) => { x.anak = []; rinci.push(x); if (induk) induk.anak.push(x); return x; };
  const jumlah = (x) => { if (!x.anak.length) return x.v = x.v || nol(); const v = nol(); x.anak.forEach((a) => { const w = jumlah(a); U.forEach((k) => { v[k] += w[k]; }); }); v.fisik = v.basis ? v.fn / v.basis * 100 : 0; return x.v = v; };
  const kel = (d, k, n) => { const m = new Map(); d.forEach((x) => { const kode = x.b[k] || x.b.k.slice(0, k === 'pr' ? 7 : 12); if (!m.has(kode)) m.set(kode, { kode, nama: String(x.b[n] || '').toUpperCase(), d: [] }); m.get(kode).d.push(x); }); return [...m.values()]; };
  const T = taruh({ g: 'total', kode: '', nama: 'TOTAL ' + unit });
  (kelompok || [{ daftar }]).forEach((grup, ke) => { const U0 = kelompok ? taruh({ g: 'unit', kode: '', nama: grup.nama.toUpperCase(), no2: romawi(ke + 1), banyak: grup.daftar.length }, T) : T; if (kelompok) { rekap.push(U0); sebut = (x) => `${grup.singkat}, ${x.b.k} ${x.b.n}`; } kel(urutKode(grup.daftar), 'pr', 'np').forEach((p, i) => {
    const a = taruh({ g: 'program', kode: p.kode, nama: p.nama, no2: String(i + 1) }, U0); rekap.push(a); nProg++;
    kel(p.d, 'kg', 'ng').forEach((g, j) => {
      nKeg++; const c = taruh({ g: 'kegiatan', kode: g.kode, nama: g.nama, no2: `${i + 1}.${j + 1}` }, a); rekap.push(c);
      g.d.forEach((x, l) => {
        const pagu = s(x.b.p), e = taruh({ g: 'sub', kode: x.b.k, nama: x.b.n, no2: `${i + 1}.${j + 1}.${l + 1}`, b: x.b, st: x.st, just: draft ? '' : (x.b.lp && x.b.lp.k) || '' }, c); rekap.push(e);
        if (!x.p.rincian.length) { if (pagu) { catatan.push(`${sebut(x)}: ${x.ada ? 'rincian DPA kosong' : 'DPA belum diunggah'}.`); e.tetap = true; e.v = { ...nol(), pagu, target: s(x.p.rakTotal), basis: pagu }; } return; }
        if (s(x.pagu) !== pagu) catatan.push(`${sebut(x)}: pagu DPA berbeda dari pagu acuan.`);
        const H = Hitung.laporan({ rincian: x.p.rincian, isian: petaIsian(x.p.isian), alokasi: x.p.alokasi || [], kontrak: S.kontrak, rakRek: x.p.rakRek, rakTotal: x.p.rakTotal, spjfRek: x.p.spjfRek }), isian = petaIsian(x.p.isian), punya = {}, simpul = {};
        x.p.rincian.forEach((r) => { (punya[r.induk || ''] = punya[r.induk || ''] || []).push(r); });
        const turun = (r, d, induk) => {
          if (r.tingkat === 'rekening' && !punya[r.id]) catatan.push(`${kelompok ? sebut(x) : x.b.k} rekening ${r.kode}: tanpa rincian.`);
          const kode = r.tingkat === 'rekening' ? r.kode : ''; if (!r.isi) { const y = taruh({ g: 'induk', kode, nama: r.uraian, d }, induk); (punya[r.id] || []).forEach((q) => turun(q, d + 1, y)); return; }
          const o = H.nilai[r.id], q = isian[r.id] || {}, vt = ada(o.vt) ? o.vt : null, y = taruh({ g: 'isi', no: ++nIsi, kode, nama: r.uraian, d, vol: vt, sat: q.s || r.satuan || '', cf: o.cf, vr: o.cf === 'volume' ? (ada(q.v) ? Number(q.v) : null) : null, just: q.c || '', v: { ...o, fisik: o.fisik || 0 } }, induk);
          y.kontrak = rfkKontrak(x.p, r.id); y.kontrak.forEach((k) => { k.pakaiFisik = o.cf === 'kontrak' && ada(k.nilai); if (!k.pakaiFisik) k.fisik = null; rinci.push(k); });
        };
        (punya[''] || []).slice().sort((q, w) => String(q.kode).localeCompare(String(w.kode))).forEach((r) => {
          const k = String(r.kode).split('.'); let induk = e; for (let n = 1; n < k.length; n++) { const q = k.slice(0, n).join('.'); induk = simpul[q] || (simpul[q] = taruh({ g: 'induk', kode: q, nama: n < 3 ? (NAMA_REKENING[q] || '').toUpperCase() : NAMA_REKENING[q] || '', d: 0 }, induk)); } turun(r, 0, induk);
        });
      });
    });
  }); });
  const unik = (k) => new Set(rekap.filter((x) => x.g === k).map((x) => x.kode)).size;
  jumlah(T); rekap.push(T); const luar = daftar.filter((x) => x.b.bm === 'luar').reduce((a, x) => a + s(x.b.bl), 0); if (luar) catatan.push(`BLUD di luar SPJF ${rps(luar)} tidak termasuk dalam realisasi.`);
  return { unit, dinas: !!kelompok, draft: !!draft, rekap, rinci, total: T.v, T, nIsi, catatan, sub: rekap.filter((x) => x.g === 'sub'), spjf: daftar.some((x) => ada(x.b.sj)) ? daftar.reduce((a, x) => a + s(x.b.sj), 0) : null, rak: daftar.some((x) => x.b.rb) ? daftar.reduce((a, x) => a + s(Hitung.rak(x.b, S.konteks.bulan)), 0) : null, n: kelompok ? [unik('program'), unik('kegiatan'), unik('sub')] : [nProg, nKeg, daftar.length] };
}
const rfkBagi = (a, b) => (b ? a / b * 100 : 0), rfkTahap = () => String(S.konteks.revisi.label).toUpperCase() + (String(S.konteks.revisi.label).includes(S.konteks.tahun) ? '' : ' ' + S.konteks.tahun);
/** Kolom tampilan dan PDF: [judul, isi baris biasa, jenis, lebar mm pada A3, isi baris kontrak]. */
const rfkKolom = (M, tab) => { const tahap = rfkTahap(), B = M.total.pagu, u = (k) => (x) => x.v[k] / 100, tp = (x) => rfkBagi(x.v.target, x.v.pagu), awal = (k) => (x) => (x.awal ? x[k] : ''); return tab !== 'rinci' ? [
  ['NO', (x) => x.no2 || '', '', 14], ...(tab === 'unit' ? [['BIDANG / UPT', (x) => x.nama, '', 99], ['JUMLAH\nSUBKEGIATAN', (x) => (x.g === 'total' ? M.sub.length : x.banyak), 'v', 32]] : [['KODE', (x) => x.kode, '', 32], ['PROGRAM / KEGIATAN / SUBKEGIATAN', (x) => x.nama, '', 99]]), [`PAGU\n${tahap}\n(Rp)`, u('pagu'), 'n', 39], ['TARGET KEUANGAN\n(Rp)', u('target'), 'n', 34], ['TARGET KEUANGAN\n(%)', tp, 'n', 24], ['REALISASI KEUANGAN\n(Rp)', u('real'), 'n', 34], ['REALISASI KEUANGAN\n(%)', (x) => rfkBagi(x.v.real, x.v.pagu), 'n', 24], ['TARGET FISIK\n(%)', tp, 'n', 22], ['REALISASI FISIK\n(%)', (x) => x.v.fisik, 'n', 24], ['DEVIASI FISIK\n(%)', (x) => x.v.fisik - tp(x), 'n', 22], ['SISA PAGU\n(Rp)', (x) => (x.v.pagu - x.v.real) / 100, 'n', 34]
] : [
  ['NO', (x) => x.no, '', 6], ['NOMOR REKENING', (x) => x.kode, '', 22], ['NAMA PROGRAM / KEGIATAN / SUBKEGIATAN DAN PERINCIAN SUBKEGIATAN', (x) => x.nama, '', 42], [`PAGU\n${tahap}\n(Rp)`, u('pagu'), 'n', 24], ['BOBOT (%)', (x) => rfkBagi(x.v.pagu, B), 'n', 9], ['Volume', (x) => x.vol, 'v', 10], ['Satuan', (x) => x.sat, 't', 10],
  ['METODE\nT / PL / EP', () => '', 't', 11, awal('metode')], ['TAHAP\nPD/PP/SP/K', () => '', 't', 12, awal('tahap')], ['NILAI KONTRAK / ADDENDUM (Rp)', (x) => (x.v.kontrak || x.g !== 'isi' ? x.v.kontrak / 100 : null), 'n', 21, (x) => (ada(x.nilai) ? x.nilai / 100 : null)], ['NOMOR DAN TANGGAL KONTRAK / ADDENDUM', () => '', '', 23, (x) => x.dok], ['PENYEDIA JASA', () => '', '', 17, awal('penyedia')], ['MASA KONTRAK', () => '', '', 14, awal('masa')],
  ['Keuangan (Rp)', u('target'), 'n', 23], ['Terhadap pagu (%)', tp, 'n', 12], ['Keuangan (Rp)', u('real'), 'n', 23, (x) => (ada(x.bayar) ? x.bayar / 100 : null)], ['Terhadap pagu (%)', (x) => rfkBagi(x.v.real, x.v.pagu), 'n', 12], ['Sisa pagu (Rp)', (x) => (x.v.pagu - x.v.real) / 100, 'n', 23], ['Target', tp, 'n', 11], ['Realisasi', (x) => x.v.fisik, 'n', 11, (x) => x.fisik], ['Tertimbang', (x) => x.v.fisik * rfkBagi(x.v.pagu, B) / 100, 'n', 12], ['Deviasi', (x) => x.v.fisik - tp(x), 'n', 11],
  ['Volume', (x) => (x.g === 'isi' ? rfkVolReal(x) : null), 'v', 10], ['Satuan', (x) => (x.g === 'isi' && ada(rfkVolReal(x)) ? x.sat : ''), 't', 10], ['JUSTIFIKASI', (x) => x.just || '', '', 25]
]; };
const rfkVolReal = (x) => (x.cf === 'volume' ? x.vr : ada(x.vol) ? x.vol * x.v.fisik / 100 : null);
/** Kolom krem = isian Operator. */
const rfkKrem = (x, i) => (x.g === 'isi' ? [13, 22, 23, 24].includes(i) || (i === 19 && x.cf === 'persen') || (!x.kontrak.length && (i === 15 || (i > 6 && i < 13))) : x.g === 'kontrak' && (i === 10 || (x.awal ? (i > 6 && i < 13) || [15, 22, 23].includes(i) || (i === 19 && x.pakaiFisik) : [7, 8, 11, 12].includes(i))));
const RFK_NOMOR = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15=(14/4)*100', '16', '17=(16/4)*100', '18=(4-16)', '19', '20', '21=(20/100*5)', '22=(20-19)', '23', '24', '25'];
/** Kepala bertingkat tabel rincian: [teks, kolom, baris] per larik; sisanya diambil dari judul kolom. */
const rfkKepala = (K, tab) => { const g = (t, c, r = 1) => ({ t, c, r }), j = (i, r = 1) => g(K[i][0], 1, r); return tab !== 'rinci' ? [K.map((_, i) => j(i))] : [
  [j(0, 3), j(1, 3), j(2, 3), j(3, 3), j(4, 3), g('TARGET KINERJA', 2), g('PENGADAAN BARANG / JASA', 2), g('DATA KONTRAK', 4), g('PROGRES KUMULATIF', 9), g('CAPAIAN KINERJA', 2), j(24, 3)],
  [5, 6, 7, 8, 9, 10, 11, 12].map((i) => j(i, 2)).concat(g('TARGET KEUANGAN', 2), g('REALISASI KEUANGAN', 3), g('PERSENTASE FISIK (%)', 4), j(22, 2), j(23, 2)),
  [13, 14, 15, 16, 17, 18, 19, 20, 21].map((i) => j(i)),
  RFK_NOMOR.map((t) => g(t, 1))
]; };
const rfkJudul = (M, tab) => { const k = S.konteks, t = `STATUS S/D ${tglLengkap(k.tanggal).toUpperCase()}`, nama = M.dinas && M.unit === 'DINAS' ? DINAS_LENGKAP : `${DINAS_LENGKAP} — ${M.unit}`; return tab !== 'rinci' ? ['REKAPITULASI REALISASI FISIK DAN KEUANGAN' + (tab === 'unit' ? ' PER BIDANG/UPT' : ''), nama, `TAHUN ANGGARAN ${k.tahun} • ${t}`] : ['LAPORAN REALISASI FISIK DAN KEUANGAN PELAKSANAAN PROGRAM/KEGIATAN/SUBKEGIATAN', `BELANJA APBD PROVINSI RIAU TAHUN ANGGARAN ${k.tahun}`, nama, t]; };
const RFK_TANDA = 'PRATINJAU DARI DRAFT DPA, BELUM DIPUBLIKASIKAN', RFK_WARNA = { total: '123B36', unit: 'F4D58D', program: '3E8E7E', kegiatan: 'A9CDB8', sub: 'E4EEEA', isian: 'FDE9D9' }, nfV = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 });
const rfkTeks = (c, x) => { const v = x.g === 'kontrak' ? (c[4] ? c[4](x) : null) : c[1](x); return !ada(v) ? '' : c[2] === 'n' ? nf2.format(Math.abs(v) < 5e-7 ? 0 : v) : c[2] === 'v' ? nfV.format(v) : String(v); };
/** Baris satu tabel. Rincian satu Dinas dapat dibatasi ke satu unit (urutan `ke`). */
const rfkBaris = (M, tab, ke) => { if (tab === 'unit') return [...M.T.anak, M.T]; if (tab === 'rekap') return M.rekap; if (!M.dinas || ke === undefined) return M.rinci; const U = M.T.anak, a = M.rinci.indexOf(U[ke]); return M.rinci.slice(a, U[ke + 1] ? M.rinci.indexOf(U[ke + 1]) : undefined); };
function tabelRfk(M, tab, ke) {
  const K = rfkKolom(M, tab), baris = rfkBaris(M, tab, ke), L = K.map((c, i) => Math.max(i === 1 ? 150 : c[2] === 'n' && c[3] > 20 ? 140 : tab === 'rinci' && [14, 16, 20].includes(i) ? 90 : 44, Math.round(c[3] * (tab === 'rinci' ? 6 : 3.8))));
  return h`<div class="gulir rfk-gulir" tabindex="0" role="region" aria-label="${tab === 'rinci' ? 'Rincian' : 'Rekapitulasi'} RFK"><table class="rfk rfk-${tab === 'rinci' ? 'rinci' : 'rekap'}" style="width:${L.reduce((a, b) => a + b, 0)}px"><colgroup>${L.map((w) => h`<col style="width:${w}px">`)}</colgroup><thead>${rfkKepala(K, tab).map((r) => h`<tr>${r.map((c) => h`<th colspan="${c.c}" rowspan="${c.r}">${c.t}</th>`)}</tr>`)}</thead><tbody>${baris.map((x) => h`<tr class="g-${tab === 'unit' && x.g === 'unit' ? 'sub' : x.g}">${K.map((c, i) => h`<td class="${c[2] === 'n' || c[2] === 'v' ? 'num' : ''} ${tab === 'rinci' && rfkKrem(x, i) ? 'krem' : ''}" ${i === 2 && x.d ? h`style="padding-left:${6 + x.d * 12}px"` : ''}>${rfkTeks(c, x)}</td>`)}</tr>`)}</tbody></table></div>`;
}
const rfkNama = (M) => `${M.draft ? 'PRATINJAU ' : ''}DETAIL RFK ${M.unit.replace(/[^A-Za-z0-9.]+/g, '_')} - ${S.konteks.tanggal}`;
async function rfkKePdf(M, P) {
  await pustaka('jspdf.umd.min.js'); await pustaka('jspdf.plugin.autotable.min.js'); const D = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true }), rgb = (h0) => [0, 2, 4].map((i) => parseInt(h0.slice(i, i + 2), 16)), W = 420;
  const bersih = (t) => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\u2022/g, '\u00b7').replace(/\u00a0/g, ' ').replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/[^\n\x20-\x7e\xa1-\xff]/g, ' ');
  // Satu Dinas: rekap per unit di depan, lalu rincian setiap unit mulai di halaman baru dan disusun bertahap supaya layar tidak membeku
  const bagian = M.dinas ? [['unit'], ['rekap'], ...M.T.anak.map((x, i) => ['rinci', i, x])] : [['rekap'], ['rinci']];
  for (const [ke, [tab, urutan, grup]] of bagian.entries()) {
    if (P && M.dinas) { P.ubah(grup ? `Menyusun ${grup.nama}` : 'Menyusun rekapitulasi', ke / bagian.length * 100); await lukis(); }
    if (ke) D.addPage(); const K = rfkKolom(M, tab), baris = rfkBaris(M, tab, urutan), J = rfkJudul(M, tab), lebar = K.reduce((a, c) => a + c[3], 0), kiri = (W - lebar) / 2, u = (v) => nf2.format(v), T = M.total;
    const atas = () => {
      let y = 10; J.forEach((t, i) => { D.setFont('helvetica', 'bold').setFontSize(i ? 7.5 : 10.5).setTextColor(20).text(bersih(t), W / 2, y, { align: 'center' }); y += i ? 4 : 5; });
      D.setFontSize(6.5).text('TAHAP ANGGARAN: ' + bersih(rfkTahap()), kiri, y); if (grup) D.text(bersih(`${grup.no2}. ${grup.nama}`), W - kiri, y, { align: 'right' }); if (M.draft) D.setTextColor(179, 38, 30).text(RFK_TANDA, W - kiri, y, { align: 'right' }); D.setTextColor(20);
      if (tab === 'rinci') { y += 3; const k = [...(M.dinas ? [['BIDANG/UPT', M.T.anak.length]] : []), ['PROGRAM', M.n[0]], ['KEGIATAN', M.n[1]], [M.dinas ? 'SUBKEGIATAN (KODE UNIK)' : 'SUBKEGIATAN', M.n[2]], [M.dinas ? 'PAGU DINAS (Rp)' : 'PAGU BIDANG/UPT (Rp)', u(T.pagu / 100)], ['TARGET KEUANGAN (Rp)', u(T.target / 100)], ['REALISASI KEUANGAN (Rp)', u(T.real / 100)], ['TARGET FISIK (%)', u(rfkBagi(T.target, T.pagu))], ['REALISASI FISIK (%)', u(T.fisik)]], w = lebar / k.length; D.setFillColor(...rgb(RFK_WARNA.sub)).rect(kiri, y, lebar, 9, 'F'); k.forEach(([a, b], i) => { D.setFont('helvetica', 'normal').setFontSize(5.5).text(a, kiri + w * (i + .5), y + 3.2, { align: 'center' }); D.setFont('helvetica', 'bold').setFontSize(8).text(String(b), kiri + w * (i + .5), y + 7.2, { align: 'center' }); }); }
    };
    D.autoTable({ startY: tab === 'rinci' ? 41 : 28, margin: { top: tab === 'rinci' ? 41 : 28, left: kiri, right: kiri, bottom: 12 }, theme: 'grid', rowPageBreak: 'avoid', tableWidth: lebar,
      head: rfkKepala(K, tab).map((r) => r.map((c) => ({ content: bersih(c.t), colSpan: c.c, rowSpan: c.r }))), body: baris.map((x) => K.map((c) => bersih(rfkTeks(c, x)))),
      styles: { font: 'helvetica', fontSize: tab === 'rinci' ? 5 : 7, cellPadding: tab !== 'rinci' ? .9 : { top: .8, bottom: .8, left: .5, right: .5 }, overflow: 'linebreak', lineColor: [130, 150, 146], lineWidth: .1, textColor: 20, valign: 'middle' }, headStyles: { fillColor: rgb(RFK_WARNA.total), textColor: 255, halign: 'center', fontStyle: 'bold', fontSize: tab === 'rinci' ? 5 : 7 },
      columnStyles: Object.fromEntries(K.map((c, i) => [i, { cellWidth: c[3], halign: c[2] === 'n' || c[2] === 'v' ? 'right' : c[2] === 't' ? 'center' : 'left' }])),
      didParseCell: (d) => {
        const i = d.column.index; if (d.section === 'head') { if (tab === 'rinci' && d.row.index === 3) { d.cell.styles.fontSize = 3.8; d.cell.styles.cellPadding = { top: .6, bottom: .6, left: .1, right: .1 }; } return; } if (d.section !== 'body') return; const x = baris[d.row.index], g = tab === 'unit' && x.g === 'unit' ? 'sub' : x.g;
        if (RFK_WARNA[g]) d.cell.styles.fillColor = rgb(RFK_WARNA[g]); if (g === 'total') d.cell.styles.textColor = 255; if (g !== 'isi' && g !== 'kontrak' && !(g === 'sub' && tab !== 'rinci')) d.cell.styles.fontStyle = 'bold'; if (tab === 'rinci' && rfkKrem(x, i)) d.cell.styles.fillColor = rgb(RFK_WARNA.isian); if (i === K.length - (tab === 'rinci' ? 4 : 2) && g !== 'total' && K[i][1] && g !== 'kontrak' && K[i][1](x) < -5e-7) d.cell.styles.textColor = [139, 29, 29]; if (i === 2 && x.d) d.cell.styles.cellPadding = { top: .8, bottom: .8, right: .5, left: .5 + x.d * 1.6 };
      }, didDrawPage: atas });
  }
  const n = D.getNumberOfPages(); for (let i = 1; i <= n; i++) { D.setPage(i).setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(110).text(`Halaman ${i} dari ${n}`, W - 12, 291, { align: 'right' }); } D.save(rfkNama(M) + '.pdf');
}
/**
 * Excel tiga lembar (REKAP RFK, DETAIL RFK, VALIDASI); satu Dinas ditambah REKAP BIDANG UPT di depan. Hanya angka DPA dan isian Operator yang berupa nilai; semua yang lain rumus.
 * Hasil rumus ikut disimpan supaya angka tetap tampil di pratinjau ponsel yang tidak menghitung ulang.
 */
async function bukuRfk(M, P) {
  const X = await muatExcel(), wb = new X.Workbook(), D0 = "'DETAIL RFK'!", tahap = rfkTahap(), JD = rfkJudul(M, 'rinci'), JR = rfkJudul(M, 'rekap'), RP = '#,##0.00', PC = '0.00', HITAM = 'FF111111';
  wb.calcProperties.fullCalcOnLoad = true; wb.creator = 'E-RFK';
  const cetak = (baris) => ({ orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0, ...(baris ? { printTitlesRow: baris } : {}), margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } }), kaki = { oddFooter: `&C${M.draft ? 'PRATINJAU  ' : ''}Halaman &P dari &N` };
  const B0 = M.dinas ? wb.addWorksheet('REKAP BIDANG UPT', { properties: { tabColor: { argb: 'FFF4D58D' } }, views: [{ state: 'frozen', ySplit: 6, showGridLines: false, zoomScale: 75 }], pageSetup: cetak('6:6'), headerFooter: kaki }) : null;
  const R = wb.addWorksheet('REKAP RFK', { properties: { tabColor: { argb: 'FF92CDDC' } }, views: [{ state: 'frozen', ySplit: 6, showGridLines: false, zoomScale: 75 }], pageSetup: cetak('6:6'), headerFooter: kaki }), S1 = wb.addWorksheet('DETAIL RFK', { views: [{ state: 'frozen', ySplit: 17, showGridLines: false, zoomScale: 75 }], pageSetup: cetak('14:17'), headerFooter: kaki }), V = wb.addWorksheet('VALIDASI', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false, zoomScale: 75 }], pageSetup: cetak(), headerFooter: kaki });
  const isi = {}, warna = (w) => isi[w] || (isi[w] = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + w } }), tepi = { style: 'thin', color: { argb: 'FF839095' } }, KT = { top: tepi, left: tepi, bottom: tepi, right: tepi }, bawah = { bottom: tepi }, huruf = {}, F = (size, bold, color = HITAM) => huruf[size + '|' + bold + color] || (huruf[size + '|' + bold + color] = { name: 'Arial Narrow', size, bold: !!bold, color: { argb: color } });
  const rata = {}, AL = (horizontal, wrapText = false, vertical = 'middle') => rata[horizontal + wrapText + vertical] || (rata[horizontal + wrapText + vertical] = { horizontal, vertical, wrapText }), rumus = (formula, result) => ({ formula, result: result || 0 });
  const jml = (kol, daftar) => { if (!daftar.length) return '0'; const b = []; for (let i = 0; i < daftar.length; i += 200) b.push(`SUM(${daftar.slice(i, i + 200).map((r) => kol + r).join(',')})`); return b.join('+'); };
  const tulis = (s, a, v, f, al, w, b, fmt) => { const c = s.getCell(a); c.value = v; c.font = f; c.alignment = al; if (w) c.fill = warna(w); if (b) c.border = b; if (fmt) c.numFmt = fmt; return c; }, gabung = (s, r, ...x) => { s.mergeCells(r); return tulis(s, r.split(':')[0], ...x); };

  /* --- DETAIL RFK --- */
  let r = 18; M.rinci.forEach((x) => { x.r = r++; }); const akhir = r - 1, prog = M.T.anak.map((x) => x.r), t = M.total, lebar = [2.13, 5.13, 23, 35.13, 2.13, 2.13, 2.13, 23.88, 8.88, 10.13, 10.13, 10.75, 12.63, 22.63, 25.13, 18.88, 15.13, 24, 13.88, 24, 13.88, 24, 11.38, 11.38, 13.88, 12.63, 11.38, 11.38, 27.63, 24, 22.63, 14.5, 24, 12.63, 24, 13.88, 24]; lebar.forEach((w, i) => { S1.getColumn(i + 1).width = w; });
  JD.forEach((v, i) => { gabung(S1, `B${i + 1}:AC${i + 1}`, v, F(i ? 12 : 15, 1), AL('center', true)); S1.getRow(i + 1).height = i ? 18.75 : 22.5; });
  gabung(S1, 'B5:F5', 'TAHAP ANGGARAN', F(10, 1), AL('center'), null, bawah); gabung(S1, 'G5:AC5', tahap, F(11, 1), AL('center'), null, bawah); if (M.draft) gabung(S1, 'B6:AC6', RFK_TANDA, F(12, 1, 'FFB3261E'), AL('center'));
  const kotak = (y, daftar, w) => { daftar.forEach(([a, z, n, v, fmt]) => { gabung(S1, `${a}${y}:${z}${y}`, n, F(11, 1), AL('center'), null, { top: tepi }); gabung(S1, `${a}${y + 1}:${z}${y + 1}`, v, F(16, 1), AL('center'), w, bawah, fmt); }); [y, y + 1].forEach((q) => { S1.getRow(q).height = 20.25; }); };
  const noR = `'REKAP RFK'!$A$7:$A$${Math.max(7, 5 + M.rekap.length)}`, tk = (n) => `COUNTIF(${noR},"${Array(n).fill('*').join('.')}")`;   // nomor rekap: 1 = program, 1.1 = kegiatan, 1.1.1 = subkegiatan
  // Satu Dinas: program, kegiatan, dan subkegiatan yang sama di beberapa unit dihitung sekali, seperti pada Format Biro
  const kdR = `'REKAP RFK'!$B$7:$B$${Math.max(7, 5 + M.rekap.length)}`, unik = (k) => `SUMPRODUCT((${[...new Set(M.rekap.filter((x) => x.g === k).map((x) => x.kode.length))].map((l) => `(LEN(${kdR})=${l})`).join('+')})*(MATCH(${kdR}&"",${kdR}&"",0)=ROW(${kdR})-6))`;
  if (M.dinas) kotak(7, [['B', 'H', 'BIDANG/UPT', rumus(`COUNTA(${noR})-COUNTA(${kdR})`, M.T.anak.length)], ['I', 'N', 'PROGRAM', rumus(unik('program'), M.n[0])], ['O', 'R', 'KEGIATAN', rumus(unik('kegiatan'), M.n[1])], ['S', 'AC', 'SUBKEGIATAN (KODE UNIK)', rumus(unik('sub'), M.n[2])]]);
  else kotak(7, [['B', 'I', 'PROGRAM', rumus(`COUNTA(${noR})-${tk(2)}`, M.n[0])], ['J', 'Q', 'KEGIATAN', rumus(`${tk(2)}-${tk(3)}`, M.n[1])], ['R', 'AC', 'SUBKEGIATAN', rumus(tk(3), M.n[2])]]);
  kotak(10, [['B', 'H', M.dinas ? 'PAGU DINAS (Rp)' : 'PAGU BIDANG/UPT (Rp)', rumus(jml('H', prog), t.pagu / 100), RP], ['I', 'N', 'TARGET KEUANGAN (Rp)', rumus(jml('R', prog), t.target / 100), RP], ['O', 'R', 'REALISASI KEUANGAN (Rp)', rumus(jml('T', prog), t.real / 100), RP], ['S', 'W', 'TARGET FISIK (%)', rumus(`IFERROR(${jml('R', prog)}/${jml('H', prog)}*100,0)`, rfkBagi(t.target, t.pagu)), PC], ['X', 'AC', 'REALISASI FISIK (%)', rumus(`IFERROR(${jml('AK', prog)}/${jml('AD', prog)}*100,0)`, t.fisik), PC]], RFK_WARNA.sub);
  const kepala = [['B14:B16', 'NO'], ['C14:C16', 'NOMOR\nREKENING'], ['D14:G16', 'NAMA PROGRAM / KEGIATAN / SUBKEGIATAN\nDAN PERINCIAN SUBKEGIATAN'], ['H14:H16', `PAGU\n${tahap}\n(Rp)`], ['I14:I16', 'BOBOT\n(%)'], ['J14:K14', 'TARGET KINERJA'], ['L14:M14', 'PENGADAAN\nBARANG / JASA'], ['N14:Q14', 'DATA KONTRAK'], ['R14:Z14', 'PROGRES KUMULATIF'], ['AA14:AB14', 'CAPAIAN KINERJA'], ['AC14:AC16', 'JUSTIFIKASI'], ['AD14:AK14', 'DASAR PERHITUNGAN KONTRAK DAN FISIK'],
    ['J15:J16', 'Volume'], ['K15:K16', 'Satuan'], ['L15:L16', 'METODE\nT / PL / EP'], ['M15:M16', 'TAHAP\nPD / PP / SP / K'], ['N15:N16', 'NILAI KONTRAK /\nADDENDUM (Rp)'], ['O15:O16', 'NOMOR DAN TANGGAL\nKONTRAK / ADDENDUM'], ['P15:P16', 'PENYEDIA JASA'], ['Q15:Q16', 'MASA KONTRAK'], ['R15:S15', 'TARGET KEUANGAN'], ['T15:V15', 'REALISASI KEUANGAN'], ['W15:Z15', 'PERSENTASE FISIK (%)'], ['AA15:AA16', 'Volume'], ['AB15:AB16', 'Satuan'], ['AD15:AD16', 'BASIS AKTIF\n(Rp)'], ['AE15:AE16', 'SISA TENDER\n(Rp)'], ['AF15:AG15', 'REALISASI KEUANGAN\nTERHADAP BASIS'], ['AH15:AI15', 'TARGET FISIK /\nKEUANGAN'], ['AJ15:AK15', 'REALISASI FISIK\nTERHADAP BASIS'],
    ...Object.entries({ R: 'Keuangan\n(Rp)', S: 'Terhadap\npagu (%)', T: 'Keuangan\n(Rp)', U: 'Terhadap\npagu (%)', V: 'Sisa pagu\n(Rp)', W: 'Target', X: 'Realisasi', Y: 'Tertimbang', Z: 'Deviasi', AF: '(%)', AG: '(Rp)', AH: '(%)', AI: '(Rp)', AJ: '(%)', AK: '(Rp)' }).map(([k, v]) => [k + 16, v])];
  const dasar = (a) => /^A[D-K]\d/.test(a); kepala.forEach(([a, v]) => { if (a.includes(':')) S1.mergeCells(a); S1.getCell(a.split(':')[0]).value = v; }); S1.mergeCells('D17:G17');
  ['B', 'C', 'D', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AJ', 'AK'].forEach((k, i) => { S1.getCell(k + 17).value = i < 25 ? (/=/.test(RFK_NOMOR[i]) ? RFK_NOMOR[i] : i + 1) : [26, '27=(4-26)', '28=(16/26)*100', '29=16', '30=19', '31=14', 32, '33=(32/100)*26'][i - 25]; });
  for (let q = 14; q < 18; q++) for (let c = 2; c < 38; c++) { const e = S1.getCell(q, c), d = dasar(e.address); e.font = F(q === 17 ? 9 : 11, 1, d ? HITAM : 'FFFFFFFF'); e.fill = warna(d ? 'FFFFFF' : RFK_WARNA.total); e.alignment = AL('center', q < 17); e.border = KT; } [30, 37.5, 33, 20.25].forEach((q, i) => { S1.getRow(14 + i).height = q; });
  const KH = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AJ', 'AK'], UANG = new Set(['H', 'N', 'R', 'T', 'V', 'AD', 'AE', 'AG', 'AI', 'AK']), PERSEN = new Set(['I', 'S', 'U', 'W', 'X', 'Y', 'Z', 'AF', 'AH', 'AJ']), TENGAH = new Set(['K', 'L', 'M', 'AB']), nbsp = '\u00a0\u00a0\u00a0\u00a0';
  const KREM_ISI = new Set(['R', 'X', 'AA', 'AB', 'AC']), KREM_KOSONG = new Set(['L', 'M', 'N', 'O', 'P', 'Q', 'T']), baris = (n, l) => Math.max(1, Math.ceil(String(n || '').length / l));
  for (const [ke, x] of M.rinci.entries()) {
    if (ke % 250 === 249) { if (P) P.ubah(`Menyusun baris ${nf0.format(ke + 1)} dari ${nf0.format(M.rinci.length)}`, ke / M.rinci.length * 80); await lukis(); }
    const q = x.r, g = x.g, K = {}, tebal = g !== 'isi' && g !== 'kontrak', dasarW = RFK_WARNA[g] && g !== 'isi' ? RFK_WARNA[g] : 'FFFFFF'; S1.mergeCells(`D${q}:G${q}`);
    if (g === 'kontrak') { K.O = x.dok; if (x.awal) { K.L = x.metode || null; K.M = x.tahap; K.N = ada(x.nilai) ? x.nilai / 100 : null; K.P = x.penyedia; K.Q = x.masa || null; K.T = x.bayar / 100; if (x.pakaiFisik) K.X = x.fisik; if (x.banyak > 1) ['L', 'M', 'P', 'Q'].forEach((k) => S1.mergeCells(`${k}${q}:${k}${q + x.banyak - 1}`)); } } else {
      const v = x.v, a = x.anak.map((y) => y.r), bobot = rfkBagi(v.pagu, t.pagu), tp = rfkBagi(v.target, v.pagu), tj = (k, f) => rumus(a.length ? jml(k, a) : '0', v[f] / 100), kr = x.kontrak && x.kontrak.length ? [x.kontrak[0].r, x.kontrak[x.kontrak.length - 1].r] : null, pilihKr = kr ? x.kontrak.map((y) => y.r) : [];
      K.C = x.kode || null; K.D = (g === 'isi' && x.d ? nbsp : '') + x.nama; K.I = rumus(`IFERROR(H${q}/$H$18*100,0)`, bobot);
      if (g === 'isi') {
        K.B = x.no; K.H = v.pagu / 100; K.J = x.vol; K.K = x.sat || null; K.N = kr ? rumus(jml('N', pilihKr), v.kontrak / 100) : null; K.R = v.target / 100; K.T = kr ? rumus(jml('T', pilihKr), v.real / 100) : v.real / 100; K.AC = x.just || null;
        K.X = x.cf === 'kontrak' && kr ? rumus(`IFERROR(SUMPRODUCT(N${kr[0]}:N${kr[1]},X${kr[0]}:X${kr[1]})/N${q},0)`, v.fisik) : x.cf === 'volume' ? rumus(`IFERROR(AA${q}/J${q}*100,0)`, v.fisik) : v.fisik;
        if (x.cf === 'volume') K.AA = x.vr; else if (ada(x.vol)) K.AA = rumus(`J${q}*X${q}/100`, x.vol * v.fisik / 100); if (K.AA !== undefined && x.sat) K.AB = x.sat;
        K.AD = rumus(`IF(N${q}>0,N${q},H${q})`, v.basis / 100); K.AJ = rumus('X' + q, v.fisik); K.AK = rumus(`AJ${q}/100*AD${q}`, v.fn / 100);
      } else if (x.tetap) { K.H = v.pagu / 100; K.N = 0; K.R = v.target / 100; K.T = 0; K.AC = 'Belum ada rincian DPA'; K.X = rumus('AJ' + q, 0); K.AD = rumus(`IF(N${q}>0,N${q},H${q})`, v.basis / 100); K.AJ = rumus(`IFERROR(AK${q}/AD${q}*100,0)`, 0); K.AK = 0; } else {
        K.H = tj('H', 'pagu'); K.N = tj('N', 'kontrak'); K.R = tj('R', 'target'); K.T = tj('T', 'real'); K.AD = tj('AD', 'basis'); K.AK = tj('AK', 'fn'); K.X = rumus('AJ' + q, v.fisik); K.AJ = rumus(`IFERROR(AK${q}/AD${q}*100,0)`, v.fisik); if (x.just) K.AC = x.just;
      }
      K.S = rumus(`IFERROR(R${q}/H${q}*100,0)`, tp); K.U = rumus(`IFERROR(T${q}/H${q}*100,0)`, rfkBagi(v.real, v.pagu)); K.V = rumus(`H${q}-T${q}`, (v.pagu - v.real) / 100); K.W = rumus('S' + q, tp); K.Y = rumus(`X${q}/100*I${q}`, v.fisik * bobot / 100); K.Z = rumus(`X${q}-W${q}`, v.fisik - tp);
      K.AE = rumus(`H${q}-AD${q}`, (v.pagu - v.basis) / 100); K.AF = rumus(`IFERROR(AG${q}/AD${q}*100,0)`, rfkBagi(v.real, v.basis)); K.AG = rumus('T' + q, v.real / 100); K.AH = rumus('W' + q, tp); K.AI = rumus('R' + q, v.target / 100);
    }
    const susulan = g === 'kontrak' && !x.awal; KH.forEach((k) => {
      if (susulan && (k === 'L' || k === 'M' || k === 'P' || k === 'Q')) return; if (k === 'E' || k === 'F' || k === 'G') return; const c = S1.getCell(k + q), terang = tebal && (k === 'AF' || k === 'AH' || k === 'AJ'); if (K[k] !== undefined && K[k] !== null) c.value = K[k];
      c.font = F(12, tebal, g === 'total' && !terang ? 'FFFFFFFF' : HITAM); c.border = KT;
      const krem = g === 'isi' ? (KREM_ISI.has(k) && !(k === 'X' && x.cf !== 'persen')) || (!x.kontrak.length && KREM_KOSONG.has(k)) : g === 'kontrak' && (k === 'O' || (x.awal && (KREM_KOSONG.has(k) || k === 'AA' || k === 'AB' || (k === 'X' && x.pakaiFisik))));
      c.fill = warna(krem ? RFK_WARNA.isian : terang ? (k === 'AF' ? 'FFFFFF' : RFK_WARNA.sub) : dasarW);
      if (UANG.has(k)) c.numFmt = RP; else if (PERSEN.has(k)) c.numFmt = PC; else if (k === 'C') c.numFmt = '@'; else if (k === 'J' || k === 'AA') c.numFmt = 'General';
      c.alignment = UANG.has(k) || PERSEN.has(k) || k === 'J' || k === 'AA' ? AL('right') : TENGAH.has(k) ? AL('center', true) : AL('left', k !== 'C');
    });
    const n = g === 'kontrak' ? Math.max(baris(x.dok, 20), x.awal && x.banyak === 1 ? baris(x.penyedia, 14) : 1, x.awal && x.banyak < 3 ? Math.ceil(baris(x.masa, 9) / x.banyak) : 1) : Math.max(baris(x.nama, /[a-z]/.test(x.nama) ? 31 : 25), baris(x.just, 24)); S1.getRow(q).height = Math.min(400, 8.25 + 14.25 * n);
  }
  S1.addConditionalFormatting({ ref: `Z19:Z${akhir}`, rules: [{ type: 'expression', priority: 1, formulae: ['AND(ISNUMBER(Z19),ROUND(Z19,2)<0)'], style: { font: { color: { argb: 'FF8B1D1D' } } } }] }); S1.addConditionalFormatting({ ref: 'Z18', rules: [{ type: 'cellIs', operator: 'lessThan', priority: 2, formulae: [0], style: { font: { color: { argb: 'FFFFC7C7' } } } }] });

  /* --- REKAP RFK --- */
  [8.88, 22, 62.63, 24.5, 24, 15.13, 24, 15.13, 13.88, 15.13, 13.88, 24].forEach((w, i) => { R.getColumn(i + 1).width = w; });
  JR.forEach((v, i) => { gabung(R, `A${i + 1}:L${i + 1}`, v, F(i ? 11 : 15, 1), AL('center', true)); R.getRow(i + 1).height = i ? 18 : 24; }); gabung(R, 'A4:C4', 'TAHAP ANGGARAN', F(11, 1), AL('center')); gabung(R, 'D4:L4', tahap, F(11, 1), AL('center')); R.getRow(4).height = 18; if (M.draft) gabung(R, 'A5:L5', RFK_TANDA, F(11, 1, 'FFB3261E'), AL('center'));
  rfkKolom(M, 'rekap').forEach((c, i) => tulis(R, kolomHuruf(i) + 6, c[0], F(11, 1, 'FFFFFFFF'), AL('center', true), RFK_WARNA.total, KT)); R.getRow(6).height = 58;
  M.rekap.forEach((x, i) => {
    const q = 7 + i, d = x.r, v = x.v, tp = rfkBagi(v.target, v.pagu), tot = x.g === 'total', tebal = x.g !== 'sub', w = RFK_WARNA[x.g], pr = M.T.anak.map((y) => 7 + M.rekap.indexOf(y)), ambil = (k, n) => rumus(tot ? (n === 'D' || n === 'E' || n === 'G' ? jml(n, pr) : k) : D0 + k + d, 0), T0 = (o, res) => ({ ...o, result: res || 0 }), gb = (k) => jml(D0 + k, prog);
    const isi2 = { A: x.no2 || null, B: x.kode || null, C: x.nama, D: T0(ambil('H', 'D'), v.pagu / 100), E: T0(ambil('R', 'E'), v.target / 100), F: rumus(`IFERROR(E${q}/D${q}*100,0)`, tp), G: T0(ambil('T', 'G'), v.real / 100), H: rumus(`IFERROR(G${q}/D${q}*100,0)`, rfkBagi(v.real, v.pagu)), I: tot ? rumus(`IFERROR(E${q}/D${q}*100,0)`, tp) : rumus(D0 + 'W' + d, tp), J: tot ? rumus(`IFERROR(${gb('AK')}/${gb('AD')}*100,0)`, v.fisik) : rumus(D0 + 'X' + d, v.fisik), K: rumus(`J${q}-I${q}`, v.fisik - tp), L: rumus(`D${q}-G${q}`, (v.pagu - v.real) / 100) };
    Object.entries(isi2).forEach(([k, z]) => { const uang = 'DEGL'.includes(k), teks = 'ABC'.includes(k); tulis(R, k + q, z, F(12, tebal, tot ? 'FFFFFFFF' : HITAM), teks ? AL('left', true) : AL('right'), w, tot ? Object.fromEntries(['top', 'left', 'bottom', 'right'].map((e) => [e, { style: 'medium', color: tepi.color }])) : KT, teks ? '@' : uang ? RP : PC); }); R.getRow(q).height = 6 + 16 * baris(x.nama, /[a-z]/.test(x.nama) ? 62 : 50);
  });
  const zR = 6 + M.rekap.length; if (zR > 7) R.addConditionalFormatting({ ref: `K7:K${zR - 1}`, rules: [{ type: 'expression', priority: 1, formulae: ['ROUND(K7,2)<0'], style: { font: { color: { argb: 'FF8B1D1D' } } } }] }); R.addConditionalFormatting({ ref: 'K' + zR, rules: [{ type: 'cellIs', operator: 'lessThan', priority: 2, formulae: [0], style: { font: { color: { argb: 'FFFFC7C7' } } } }] });

  /* --- REKAP BIDANG UPT (satu Dinas) --- */
  if (B0) {
    const U = M.T.anak, J = rfkJudul(M, 'unit'), K = rfkKolom(M, 'unit'), z = 7 + U.length, no = (x) => 7 + M.rekap.indexOf(x); [8.88, 62.63, 18, 24.5, 24, 15.13, 24, 15.13, 13.88, 15.13, 13.88, 24].forEach((w, i) => { B0.getColumn(i + 1).width = w; });
    J.forEach((v, i) => { gabung(B0, `A${i + 1}:L${i + 1}`, v, F(i ? 11 : 15, 1), AL('center', true)); B0.getRow(i + 1).height = i ? 18 : 24; }); gabung(B0, 'A4:B4', 'TAHAP ANGGARAN', F(11, 1), AL('center')); gabung(B0, 'C4:L4', tahap, F(11, 1), AL('center')); B0.getRow(4).height = 18;
    K.forEach((c, i) => tulis(B0, kolomHuruf(i) + 6, c[0], F(11, 1, 'FFFFFFFF'), AL('center', true), RFK_WARNA.total, KT)); B0.getRow(6).height = 58;
    [...U, M.T].forEach((x, i) => {
      const q = 7 + i, d = x.r, v = x.v, tp = rfkBagi(v.target, v.pagu), tot = x === M.T, dari = (k, n, res) => rumus(tot ? `SUM(${n}7:${n}${z - 1})` : D0 + k + d, res), a = no(x), b = U[i + 1] ? no(U[i + 1]) - 1 : 5 + M.rekap.length;
      const isi3 = { A: x.no2 || null, B: x.nama, C: rumus(tot ? `SUM(C7:C${z - 1})` : `COUNTIF('REKAP RFK'!$A$${a}:$A$${b},"*.*.*")`, tot ? M.sub.length : x.banyak), D: dari('H', 'D', v.pagu / 100), E: dari('R', 'E', v.target / 100), F: rumus(`IFERROR(E${q}/D${q}*100,0)`, tp), G: dari('T', 'G', v.real / 100), H: rumus(`IFERROR(G${q}/D${q}*100,0)`, rfkBagi(v.real, v.pagu)), I: rumus(`F${q}`, tp), J: rumus(tot ? `IFERROR(${jml(D0 + 'AK', prog)}/${jml(D0 + 'AD', prog)}*100,0)` : D0 + 'X' + d, v.fisik), K: rumus(`J${q}-I${q}`, v.fisik - tp), L: rumus(`D${q}-G${q}`, (v.pagu - v.real) / 100) };
      Object.entries(isi3).forEach(([k, y]) => { const uang = 'DEGL'.includes(k), teks = 'AB'.includes(k); tulis(B0, k + q, y, F(12, tot, tot ? 'FFFFFFFF' : HITAM), teks ? AL('left', true) : AL('right'), tot ? RFK_WARNA.total : i % 2 ? RFK_WARNA.sub : 'FFFFFF', KT, teks ? '@' : k === 'C' ? '#,##0' : uang ? RP : PC); }); B0.getRow(q).height = 8 + 16 * baris(x.nama, 50);
    });
    B0.addConditionalFormatting({ ref: `K7:K${z - 1}`, rules: [{ type: 'expression', priority: 1, formulae: ['ROUND(K7,2)<0'], style: { font: { color: { argb: 'FF8B1D1D' } } } }] });
  }

  /* --- VALIDASI --- */
  [31.38, 35.13, 18.25, 45.13, 18.25, 18.25, 17, 16, 13.25, 20, 20, 18.25, 17, 20].forEach((w, i) => { V.getColumn(i + 1).width = w; }); if (M.dinas) V.getColumn(15).width = 45; gabung(V, M.dinas ? 'A1:O1' : 'A1:N1', 'VALIDASI DETAIL RFK', F(14, 1), AL('center', true, 'top'), '92CDDC', KT);
  const a0 = 24, z0 = a0 + M.sub.length - 1, k = S.konteks, SJ = M.sub.reduce((a, x) => a + Hitung.sen(x.b.sj), 0), rkSub = (x) => Hitung.sen(Hitung.rak(x.b, k.bulan)), RK = M.sub.reduce((a, x) => a + rkSub(x), 0), gd = (c) => jml(D0 + c, prog);
  [['Status laporan saat ekspor', M.draft ? 'PRATINJAU_DRAFT_DPA' : 'DATA_TERKINI'], ['Catatan pemeriksaan', M.catatan.join('\n').slice(0, 30000) || 'VALID'], ['Tanggal laporan', new Date(k.tanggal + 'T00:00:00Z'), 'yyyy-mm-dd'], ['Bidang/UPT', M.dinas ? `${M.unit === 'DINAS' ? 'SELURUH DINAS' : M.unit} (${M.T.anak.length} Bidang/UPT)` : M.unit], ['Jumlah subkegiatan aktif', rumus(`COUNTA(C${a0}:C${z0})`, M.sub.length)], ['SPJ Fungsional', rumus(`SUM(E${a0}:E${z0})`, SJ / 100), RP], ['Total realisasi detail', rumus(gd('T'), t.real / 100), RP], ['Selisih', rumus('B7-B8', (SJ - t.real) / 100), RP], ['Anggaran Kas (RAK)', rumus(`SUM(K${a0}:K${z0})`, RK / 100), RP], ['Total target detail', rumus(gd('R'), t.target / 100), RP], ['Selisih target', rumus('B10-B11', (RK - t.target) / 100), RP], ['Basis kontrak aktif', rumus(gd('N'), t.kontrak / 100), RP], ['Basis fisik aktif', rumus(gd('AD'), t.basis / 100), RP], ['Target fisik (%)', rumus(`IFERROR(${gd('R')}/${gd('H')}*100,0)`, rfkBagi(t.target, t.pagu)), PC], ['Realisasi fisik (%)', rumus(`IFERROR(${gd('AK')}/${gd('AD')}*100,0)`, t.fisik), PC], ['Sumber data', M.draft ? 'Draft DPA yang belum dipublikasikan' : 'RFK tersimpan terakhir'], ['Sumber keuangan', `Anggaran Kas s.d. ${namaBulan(k.bulan)} dan SPJ Fungsional ${tglLengkap(k.posisiSpjf) || '(belum diimpor)'}`], ['Versi modul', 'E-RFK ' + RFK_VERSI], ['Tahap anggaran', tahap],
    ['Catatan', `Isi manual hanya sel krem pada DETAIL RFK: N nilai kontrak, R target keuangan, T realisasi keuangan, X realisasi fisik, AA volume. Jumlah R harus sama dengan Anggaran Kas (RAK) dan jumlah T harus sama dengan SPJ Fungsional; selisihnya ada di lembar ini. ${M.draft ? 'R berisi pembagian RAK menurut pagu.' : 'Subkegiatan yang belum diisi Operator bernilai nol. Pada laporan yang sudah disimpan, R yang tidak diketik berisi pembagian RAK menurut pagu.'} Kolom lain memakai rumus. Bila item memiliki kontrak, isi N dan T pada baris kontrak di bawah item. Tidak ada kolom tersembunyi. Untuk baris baru, salin baris sejenis lalu masukkan ke rumus SUM induknya. Mengubah Excel tidak mengubah data portal.`]
  ].forEach(([n, v, fmt], i) => { tulis(V, 'A' + (i + 2), n, F(11, 1), AL('left', true, 'top'), null, KT); tulis(V, 'B' + (i + 2), v, F(11, 0), AL('left', true, 'top'), null, KT, fmt); const b = Math.max(baris(n, 34), String(v).split('\n').reduce((a, q) => a + baris(q, 38), 0)); V.getRow(i + 2).height = Math.min(400, 4 + 14 * (typeof v === 'string' ? b : 1)); });
  ['PROGRAM', 'KEGIATAN', 'KODE SUBKEGIATAN', 'NAMA SUBKEGIATAN', 'SPJ FUNGSIONAL', 'ALOKASI PEKERJAAN', 'SELISIH SPJ', 'STATUS', 'VALIDASI', 'KESESUAIAN', 'ANGGARAN KAS (RAK)', 'TARGET DETAIL', 'SELISIH TARGET', 'KESESUAIAN TARGET', ...(M.dinas ? ['BIDANG/UPT'] : [])].forEach((n, i) => tulis(V, kolomHuruf(i) + (a0 - 1), n, F(11, 1), AL('center', true), '92CDDC', KT)); V.getRow(a0 - 1).height = 20;
  M.sub.forEach((x, i) => {
    const q = a0 + i, sj = Hitung.sen(x.b.sj), beda = sj - x.v.real, rk = rkSub(x), bedaT = rk - x.v.target, pr = M.rekap.find((y) => y.g === 'program' && y.anak.some((z) => z.anak.includes(x))), kg = pr.anak.find((z) => z.anak.includes(x)), sah = !beda && !bedaT && (x.st === 'TERSIMPAN' || !x.v.pagu);
    [`${pr.kode} — ${pr.nama}`, `${kg.kode} — ${kg.nama}`, x.kode, x.nama, sj / 100, rumus(D0 + 'T' + x.r, x.v.real / 100), rumus(`E${q}-F${q}`, beda / 100), x.st, { formula: `IF(AND(ABS(G${q})<=0.01,ABS(M${q})<=0.01,OR(H${q}="TERSIMPAN",${D0}H${x.r}=0)),"VALID","PERIKSA")`, result: sah ? 'VALID' : 'PERIKSA' }, { formula: `IF(ABS(G${q})<=0.01,"SESUAI","PERIKSA SELISIH")`, result: beda ? 'PERIKSA SELISIH' : 'SESUAI' }, rk / 100, rumus(D0 + 'R' + x.r, x.v.target / 100), rumus(`K${q}-L${q}`, bedaT / 100), { formula: `IF(ABS(M${q})<=0.01,"SESUAI","PERIKSA SELISIH")`, result: bedaT ? 'PERIKSA SELISIH' : 'SESUAI' }, ...(M.dinas ? [M.T.anak.find((y) => y.anak.includes(pr)).nama] : [])].forEach((v, j) => { const uang = (j > 3 && j < 7) || (j > 9 && j < 13); tulis(V, kolomHuruf(j) + q, v, F(11, 0), AL(uang ? 'right' : 'left', true, 'top'), null, KT, uang ? RP : undefined); }); V.getRow(q).height = 4 + 14 * Math.max(baris(pr.nama, 24), baris(kg.nama, 26), baris(x.nama, 44));
  });
  return wb;
}
async function rfkKeExcel(M, P) { const wb = await bukuRfk(M, P); if (P) { P.ubah('Menulis berkas Excel', 85); await lukis(); } await unduhBuku(wb, rfkNama(M)); }

/* ===== Laporan RFK manual (Excel "MONEV") menjadi isian Operator ===== */
const BLN3 = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'], BLN3_LAIN = { may: 5, agt: 8, ags: 8, aug: 8, oct: 10, nop: 11, dec: 12 }, bulanTeks = (t) => { const k = t.slice(0, 3).toLowerCase(); return BLN3.indexOf(k) + 1 || BLN3_LAIN[k] || 0; };
const isoTgl = (d, m, y) => { const t = new Date(Date.UTC(y, m - 1, d)); return m && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : ''; };
/** Semua tanggal dalam teks: "19 Mei", "31Oktober 2024". Tahun kosong bila tidak ditulis. */
const cariTgl = (s) => [...String(s).matchAll(/(\d{1,2})\s*([A-Za-z]{3,})\.?\s*(\d{4})?/g)].filter((m) => bulanTeks(m[2])).map((m) => ({ d: +m[1], m: bulanTeks(m[2]), y: +m[3] || 0, i: m.index }));
function dokManual(s) { // "645/PUPRPKPP/... Tanggal 09 Juni 2026" → nomor dan tanggal
  const t = rapi(s), g = cariTgl(t).filter((x) => x.y).pop(), n = rapi((g ? t.slice(0, g.i) : t).replace(/[\s,/]*(tanggal|tgl)\.?\s*:?\s*$/i, '')); return { nomor: n.slice(0, 120), tanggal: g ? isoTgl(g.d, g.m, g.y) : '' };
}
function masaManual(s) { const g = cariTgl(s); if (g.length < 2) return { mulai: '', selesai: '' }; const [a, b] = [g[0], g[g.length - 1]], y = b.y || a.y; if (!y) return { mulai: '', selesai: '' }; return { mulai: isoTgl(a.d, a.m, a.y || (a.m > b.m ? y - 1 : y)), selesai: isoTgl(b.d, b.m, b.y || y) }; }
const MANUAL_KOL = { rek: /^nomor rekening/, pagu: /^pagu/, vol: /target kinerja.*volume/, sat: /target kinerja.*satuan/, metode: /metode pengadaan/, tahap: /tahap pengadaan/, nk: /nilai kontrak/, dok: /nomor.*tanggal.*kontrak/, pen: /penyedia/, masa: /masa/, target: /target keuangan.*\(rp/, real: /realisasi keuangan.*\(rp/, fisik: /persentase fisik.*realisasi/, ket: /justifikasi/ };
/** Baca lembar laporan manual. Baris yang pagunya diketik (bukan rumus) adalah rincian; baris tanpa nama di bawahnya adalah dokumen kontrak yang lebih lama. */
async function bacaManual(file) {
  const X = await muatExcel(), wb = new X.Workbook(); try { await wb.xlsx.load(await file.arrayBuffer()); } catch (e) { throw new Error('Berkas Excel tidak dapat dibuka. Simpan ulang sebagai .xlsx lalu coba lagi.'); }
  for (const s of wb.worksheets) {
    if (s.state === 'veryHidden') continue; const sel = (i, j) => isiSel(s.getRow(i).getCell(j).value), W = Math.min(s.columnCount, 60); let k0 = 0;
    for (let i = 1; i <= Math.min(40, s.rowCount) && !k0; i++) for (let j = 1; j <= W; j++) if (/^nomor rekening/i.test(rapi(sel(i, j)))) { k0 = i; break; }
    if (!k0) continue; const J = [], kol = {};
    for (let j = 1; j <= W; j++) J[j] = [...new Set([0, 1, 2].map((n) => rapi(sel(k0 + n, j)).toLowerCase()).filter(Boolean))].join(' ');
    Object.entries(MANUAL_KOL).forEach(([k, r]) => { const j = J.findIndex((t) => t && r.test(t)); if (j > 0) kol[k] = j; }); const nm = J.findIndex((t) => /^nama program/.test(t || ''));
    if (nm < 0 || !['rek', 'pagu', 'real', 'fisik', 'nk', 'dok'].every((k) => kol[k])) continue;
    const kepala = Array.from({ length: k0 - 1 }, (_, i) => { for (let j = 1; j <= W; j++) { const t = rapi(sel(i + 1, j)); if (/status/i.test(t)) return t; } return ''; }).find(Boolean) || '', tk = cariTgl(kepala).filter((x) => x.y).pop();
    const hasil = { lembar: s.name, posisi: tk ? isoTgl(tk.d, tk.m, tk.y) : '', sub: [] }, B = []; let rumus = 0;
    for (let i = k0 + 3; i <= s.rowCount; i++) { const r = s.getRow(i); if (!r.hasValues) continue; const c = r.getCell(kol.pagu), o = { i, ketik: typeof c.value === 'number' }; if (c.formula) rumus++; Object.keys(kol).forEach((k) => { o[k] = isiSel(r.getCell(kol[k]).value); }); for (let j = nm; j < kol.pagu && !o.nama; j++) { const t = String(sel(i, j) || '').trim(); if (t && t !== rapi(o.rek)) { o.nama = t; o.d = j; } } B.push(o); }
    let sub = null, daun = null, atas = [], rek = '';
    B.forEach((o) => {
      const k = rapi(o.rek).replace(/\s/g, '').replace(/\.+$/, ''), nama = rapi(String(o.nama || '').split(/sumber dana|spesifikasi/i)[0]).replace(/^'/, '');
      if (/^\d\.\d\d(\.|$)/.test(k)) { daun = null; atas = []; rek = ''; sub = /^\d\.\d\d\.\d\d\.\d\.\d\d\.\d+$/.test(k) ? { kode: k, nama, pagu: uangBaca(o.pagu) || 0, daun: [] } : null; if (sub) hasil.sub.push(sub); return; }
      if (!sub) return; if (/^\d\.\d(\.|$)/.test(k)) rek = k;
      if (nama && uangBaca(o.pagu) !== null) {
        atas = atas.filter((x) => x.d < o.d); const isi = rumus ? o.ketik : !!rapi(o.sat); daun = null;
        if (isi) { const n = (v) => uangBaca(v) || 0; daun = { baris: o.i, rek, nama, induk: atas.length ? atas[atas.length - 1].nama : '', pagu: n(o.pagu), target: n(o.target), real: n(o.real), fisik: Number(o.fisik) || 0, catatan: rapi(o.ket).slice(0, 1000), metode: rapi(o.metode).replace(/^-$/, ''), tahap: rapi(o.tahap).toUpperCase(), penyedia: rapi(o.pen).slice(0, 200), masa: masaManual(o.masa), dok: [] }; sub.daun.push(daun); }
        atas.push({ d: o.d, nama });
      }
      if (daun && (rapi(o.dok) || uangBaca(o.nk) > 0)) daun.dok.push({ ...dokManual(o.dok), nilai: uangBaca(o.nk) });
    });
    if (hasil.sub.some((x) => x.daun.length)) return hasil;
  }
  throw new Error('Tabel laporan RFK manual tidak ditemukan. Berkas harus memuat kolom Nomor Rekening, Pagu, Nilai Kontrak, dan Realisasi Keuangan.');
}
const miripTeks = (a, b) => { const P = (s) => { const t = kunciTeks(s), m = new Map(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return [m, Math.max(1, t.length - 1)]; }, [x, n] = P(a), [y, w] = P(b); if (!a || !b) return 0; let s = 0; x.forEach((v, k) => { s += Math.min(v, y.get(k) || 0); }); return 2 * s / (n + w); };
/** Subkegiatan portal yang cocok: program dan kegiatan sama, lalu nama, kode, dan pagu paling dekat. */
function subManual(x, daftar) {
  const pot = (k) => k.split('.'), a = pot(x.kode); let pilih = null, maks = 1.1;
  daftar.forEach((b) => { const c = pot(b.k); if (a.slice(0, 5).join('.') !== c.slice(0, 5).join('.')) return; const n = miripTeks(x.nama, b.n), s = n + (+a[5] === +c[5] ? 0.3 : 0) + (Hitung.sen(b.p) === Hitung.sen(x.pagu) ? 0.5 : 0); if (n > 0.6 && s > maks) { maks = s; pilih = b; } }); return pilih;
}
/** Bagi nilai menurut bobot tanpa selisih pembulatan sen. */
const bagiNilai = (n, bobot) => { const P = bobot.reduce((a, x) => a + x, 0), s = Hitung.sen(n); let k = 0, lalu = 0; return bobot.map((x, i) => { k += x; const kini = i === bobot.length - 1 ? s : P ? Math.round(s * k / P) : 0, v = kini - lalu; lalu = kini; return v / 100; }); };
/** Pasangkan rincian manual ke baris isian DPA lalu susun isian, kontrak, dan alokasi untuk satu subkegiatan. */
function isianManual(x, b, p, kontrakAda) {
  const T = Hitung.susun(p.rincian), anak = {}, calon = [], catatan = [], pakai = new Set(), milik = new Map(), id = (h) => h + uid().replace(/-/g, '').slice(0, 16), S0 = Hitung.sen; p.rincian.forEach((r) => { (anak[r.induk || ''] = anak[r.induk || ''] || []).push(r); });
  const daunDi = (r) => (T.daun.some((d) => d.r === r) ? [r] : (anak[r.id] || []).flatMap(daunDi)), naik = (r) => { const q = T.peta[r.induk]; return q && q.tingkat !== 'rekening' ? [q.uraian] : []; };
  T.urut.forEach((d) => { if (!d.isi) return calon.push({ r: d.r, ds: daunDi(d.r), nama: [d.r.uraian], atas: 1 }); (function jalan(r) { calon.push({ r, ds: [d.r], nama: [...naik(r), r.uraian] }); (anak[r.id] || []).forEach(jalan); })(d.r); });
  const isi = x.daun.filter((m) => m.pagu || m.real || m.target || m.dok.length), pasang = [];
  isi.forEach((m, i) => calon.forEach((c, j) => { const n = Math.max(...[m.nama, m.induk].filter(Boolean).map((t) => Math.max(...c.nama.map((u) => miripTeks(t, u.replace(/\s*\([^()]*\)$/, ''))))), 0), sama = S0(c.r.pagu) === S0(m.pagu); if (sama ? n > 0.45 : n > 0.85 && !c.atas) pasang.push({ i, j, s: n + (sama ? 1 : 0) - (c.atas ? 0.02 : 0) }); }));
  pasang.sort((q, w) => w.s - q.s || q.i - w.i).forEach(({ i, j }) => { if (milik.has(i) || pakai.has(calon[j].r.id)) return; const c = calon[j]; milik.set(i, c); for (let r = c.r; r; r = T.peta[r.induk]) pakai.add(r.id); (function turun(q) { (anak[q.id] || []).forEach((w) => { pakai.add(w.id); turun(w); }); })(c.r); });
  const isian = {}, alokasi = [], kontrak = [], per = new Map();
  isi.forEach((m, i) => {
    const c = milik.get(i); if (!c) return catatan.push(`Baris ${m.baris} "${m.nama}" (${rp(m.pagu)}) tidak ditemukan di DPA.`); if (S0(c.r.pagu) !== S0(m.pagu)) catatan.push(`Baris ${m.baris} "${m.nama}": pagu di Excel ${rp(m.pagu)}, di DPA ${rp(c.r.pagu)}.`);
    if (c.ds.length > 1) catatan.push(`Baris ${m.baris} "${m.nama}" dibagi ke ${c.ds.length} rincian DPA menurut pagu.`); const bobot = c.ds.map((r) => S0(r.pagu)), bg = ['target', 'real'].map((k) => bagiNilai(m[k], bobot)), k = spkManual(m);
    c.ds.forEach((r, n) => { if (!per.has(r.id)) per.set(r.id, []); per.get(r.id).push({ m, spk: !!k, target: bg[0][n], real: bg[1][n] }); if (k) alokasi.push({ id: id('A'), id_kontrak: k.id_kontrak, id_rincian: r.id, nilai: bagiNilai(k.bagian, bobot)[n], ikut: true, pembayaran: bg[1][n], fisik: Math.min(100, Math.max(0, m.fisik)) }); });
  });
  /** SPK satu baris manual. Dokumen terbawah = kontrak awal, di atasnya addendum; nomor yang sama pada beberapa baris menjadi satu SPK. */
  function spkManual(m) {
    const dok = m.dok.filter((q) => q.nomor), kini = m.dok.length ? m.dok[0].nilai || 0 : 0; if (!dok.length || !kini) return null; const asal = dok[dok.length - 1], cadangan = [...m.dok].reverse().map((q) => q.tanggal).find(Boolean) || m.masa.mulai;
    if (!cadangan) { catatan.push(`Baris ${m.baris}: kontrak ${asal.nomor} dilewati karena tanpa tanggal.`); return null; } dok.filter((q) => !q.tanggal).forEach((q) => catatan.push(`Baris ${m.baris}: tanggal dokumen ${q.nomor} tidak terbaca, dipakai ${tgl(cadangan)}.`)); if (!m.penyedia) catatan.push(`Baris ${m.baris}: penyedia kosong.`);
    const add = dok.slice(0, -1).reverse().map((q) => ({ nomor: q.nomor, tanggal: q.tanggal || cadangan, jenis: 'akhir', nilai: q.nilai || kini })), nilai = asal.nilai || kini, kn = kunciTeks(asal.nomor), kembar = kontrak.find((k) => kunciTeks(k.nomor_spk) === kn && k.addendum.length === add.length);
    if (kembar) { kembar.nilai_total = (S0(kembar.nilai_total) + S0(nilai)) / 100; add.forEach((a, i) => { kembar.addendum[i].nilai = (S0(kembar.addendum[i].nilai) + S0(a.nilai)) / 100; }); return { id_kontrak: kembar.id_kontrak, bagian: nilai }; }
    const lama = Object.values(kontrakAda).find((k) => k.id_unit === b.u && kunciTeks(k.nomor_spk) === kn && (!Object.keys(k.pakai || {}).length || b.id in k.pakai) && !kontrak.some((z) => z.id_kontrak === k.id_kontrak)), benar = !(m.masa.mulai && m.masa.selesai && m.masa.selesai < m.masa.mulai); if (!benar) catatan.push(`Baris ${m.baris}: masa kontrak tidak terbaca.`);
    const k = { ...(lama || { id_kontrak: id('K'), versi: 0, status: 'aktif', pakai: {} }), id_unit: b.u, nomor_spk: asal.nomor, tanggal: asal.tanggal || cadangan, penyedia: m.penyedia || '(belum diisi)', nilai_total: nilai, mulai: benar ? m.masa.mulai : '', selesai: benar ? m.masa.selesai : '', metode: m.metode.slice(0, 20), tahap: ['PD', 'PP', 'SP', 'K'].includes(m.tahap) ? m.tahap : 'K', addendum: add };
    if (Hitung.nilaiEfektif(k) !== S0(kini)) catatan.push(`Baris ${m.baris}: tanggal addendum ${asal.nomor} tidak runtut, periksa nilai kontraknya.`); kontrak.push(k); return { id_kontrak: k.id_kontrak, bagian: nilai };
  }
  T.daun.forEach(({ r }) => {
    const L = per.get(r.id); if (!L) { const q = (p.isian || []).find((i) => i.id === r.id); if (q) isian[r.id] = { ...q }; (p.alokasi || []).filter((i) => i.id_rincian === r.id).forEach((i) => alokasi.push({ ...i })); if (S0(r.pagu)) catatan.push(`Rincian DPA "${r.uraian}" (${rp(r.pagu)}) tidak ada di Excel${q ? ', isian lamanya dipertahankan' : ''}.`); return; }
    const jml = (k) => L.reduce((a, q) => a + S0(q[k]), 0) / 100, o = isian[r.id] = { id: r.id, ts: 'manual', t: jml('target'), rs: 'manual', r: jml('real'), cf: 'persen', f: null, v: null, vt: null, s: '', c: [...new Set(L.map((q) => q.m.catatan).filter(Boolean))].join('; ').slice(0, 1000) }, A = alokasi.filter((a) => a.id_rincian === r.id);
    if (A.length) { const sisa = S0(o.r) - A.reduce((a, q) => a + S0(q.pembayaran), 0); Object.assign(o, { cf: 'kontrak', rs: 'spjf', r: null }); if (sisa) catatan.push(`"${r.uraian}": realisasi ${rps(sisa)} tanpa kontrak belum ikut terisi.`); if (L.some((q) => q.m.pagu && !q.spk)) catatan.push(`"${r.uraian}" memuat item tanpa kontrak, sehingga fisiknya hanya dihitung dari item yang berkontrak.`); } else { const P = L.reduce((a, q) => a + q.m.pagu, 0); o.f = Math.min(100, Math.max(0, P ? L.reduce((a, q) => a + q.m.pagu * q.m.fisik, 0) / P : L[0].m.fisik)); }
  });
  const peta = { ...kontrakAda }; kontrak.forEach((k) => { peta[k.id_kontrak] = k; });
  return { b, p, isian, alokasi, kontrak, catatan, cocok: milik.size, banyak: isi.length, h: Hitung.laporan({ rincian: p.rincian, isian, alokasi, kontrak: peta, rakRek: p.rakRek, rakTotal: p.rakTotal, spjfRek: p.spjfRek }) };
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
  const Z = r, tot = kosongJml(); akar.forEach((a) => KOL.forEach((c) => { tot[c] += a.t[c]; })); const n = { program: new Set(), kegiatan: new Set(), sub: new Set() }; rata.forEach((x) => { if (n[x.j]) n[x.j].add(x.k); }); const unik = (j) => { const L = [...new Set([...n[j]].map((k) => k.length))], A = `$A$19:$A$${Math.max(19, Z - 1)}`; return L.length ? `SUMPRODUCT((${L.map((l) => `(LEN(${A})=${l})`).join('+')})*(MATCH(${A}&"",${A}&"",0)=ROW(${A})-18))` : ''; };
  const f = (c, formula, result, fmt) => { const x = s.getCell(c); x.value = formula ? { formula, result } : result; if (fmt) x.numFmt = fmt; return x; };
  [['PAGU ANGGARAN', `E${Z}`, tot.E / 100, RP], ['JUMLAH PROGRAM', unik('program'), n.program.size, '0'], ['JUMLAH KEGIATAN', unik('kegiatan'), n.kegiatan.size, '0'], ['JUMLAH SUB KEGIATAN', unik('sub'), n.sub.size, '0'], ['TARGET FISIK (%)', `L${Z}`, pct(tot.H, tot.E), '0.00'], ['REALISASI FISIK (%)', `M${Z}`, pct(tot.Q, tot.R), '0.00'], ['TARGET KEUANGAN', `H${Z}`, tot.H / 100, RP, `I${Z}`, pct(tot.H, tot.E)], ['REALISASI KEUANGAN (SPJ)', `J${Z}`, tot.J / 100, RP, `K${Z}`, pct(tot.J, tot.E)], ['REALISASI KEUANGAN (SP2D)', '', 'Tidak diisi oleh portal']].forEach(([a, fm, v, fmt, f2, v2], i) => { const q = 6 + i; s.mergeCells(`A${q}:B${q}`); s.getCell(`A${q}`).value = a; s.getCell(`C${q}`).value = ':'; f(`D${q}`, fm, v, fmt).alignment = { horizontal: 'right' }; if (f2) f(`E${q}`, f2, v2, '0.00"%"').alignment = { horizontal: 'left' }; ['A', 'C', 'D', 'E'].forEach((c) => { s.getCell(c + q).font = { name: 'Cambria', size: 11, bold: true }; }); });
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
