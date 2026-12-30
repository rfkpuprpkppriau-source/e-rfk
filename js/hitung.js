/* Dibuat otomatis dari backend/src/01_Hitung.gs. Ubah di sana, lalu jalankan tools/bangun.mjs. */
/**
 * HITUNG — seluruh rumus RFK. Berkas ini dipakai server DAN browser (disalin oleh tools/bangun.mjs),
 * sehingga angka di formulir, ringkasan, dashboard, rekap, dan ekspor selalu berasal dari rumus yang sama.
 * Semua uang dihitung dalam SEN (bilangan bulat) lalu dikembalikan sebagai rupiah.
 */
var Hitung = (function () {
  function sen(v) { return v === '' || v === null || v === undefined || isNaN(v) ? 0 : Math.round(Number(v) * 100); }
  function rp(s) { return s / 100; }
  function pct(a, b) { return b ? a / b * 100 : null; }
  function ada(v) { return v !== null && v !== undefined && v !== ''; }

  /** Bulan RAK bawaan: tgl 1–15 = bulan sebelumnya, tgl 16+ = bulan berjalan, 1–15 Januari = 0 (target nol). */
  function bulanRak(tanggalIso, tahun, tetapan) {
    if (ada(tetapan)) return Number(tetapan);
    var y = +tanggalIso.slice(0, 4), m = +tanggalIso.slice(5, 7), d = +tanggalIso.slice(8, 10);
    if (y > Number(tahun)) return 12;
    if (y < Number(tahun)) return 0;
    return d <= 15 ? m - 1 : m;
  }

  /** Nilai SPK setelah seluruh addendum (sen). */
  function nilaiEfektif(k) {
    var n = sen(k.nilai_total);
    (k.addendum || []).slice().sort(function (a, b) {
      return String(a.tanggal).localeCompare(String(b.tanggal)) || (a.urut || 0) - (b.urut || 0);
    }).forEach(function (a) { n = a.jenis === 'akhir' ? sen(a.nilai) : n + sen(a.nilai); });
    return n;
  }
  function kontrakDihitung(k) { return !!k && (k.status === 'aktif' || k.status === 'selesai'); }

  /** Rincian yang menjadi baris isian + seluruh induknya (turunan baris isian tidak ditampilkan). */
  function susun(rincian) {
    var peta = {}, anak = {}, akar = [], daun = [];
    rincian.forEach(function (r) { peta[r.id] = r; });
    rincian.forEach(function (r) {
      if (r.induk && peta[r.induk]) (anak[r.induk] = anak[r.induk] || []).push(r); else akar.push(r);
    });
    var urut = [];
    (function jalan(daftar, tingkat, rek) {
      daftar.forEach(function (r) {
        var kodeRek = r.tingkat === 'rekening' ? r.kode : rek;
        var x = { r: r, d: tingkat, rek: kodeRek, isi: !!r.isi };
        urut.push(x);
        if (r.isi) daun.push(x); else jalan(anak[r.id] || [], tingkat + 1, kodeRek);
      });
    })(akar, 0, '');
    return { urut: urut, daun: daun, peta: peta };
  }

  /** Bagi `total` (sen) ke daun menurut pagu tanpa selisih pembulatan. */
  function bagi(total, daun) {
    var P = 0, k = 0, lalu = 0, hasil = {};
    daun.forEach(function (x) { P += sen(x.r.pagu); });
    daun.forEach(function (x) {
      k += sen(x.r.pagu);
      var kini = P ? Math.round(total * (k / P)) : 0;
      hasil[x.r.id] = kini - lalu; lalu = kini;
    });
    return hasil;
  }

  /**
   * Hitung satu laporan subkegiatan.
   * m = { rincian[], isian{id:{ts,t,rs,r,cf,f,v,vt,s,c}}, kontrak{id:{...,addendum[]}}, alokasi[],
   *       rakRek{kode:rupiah}, rakTotal, spjfRek{kode:rupiah}|null }
   */
  function laporan(m) {
    var s = susun(m.rincian), isian = m.isian || {}, hasil = {}, perRek = {}, saran = {};
    s.daun.forEach(function (x) { (perRek[x.rek] = perRek[x.rek] || []).push(x); });
    var adaRek = m.rakRek && Object.keys(m.rakRek).length;
    if (adaRek) Object.keys(perRek).forEach(function (kode) {
      if (!ada(m.rakRek[kode])) return;
      var b = bagi(sen(m.rakRek[kode]), perRek[kode]);
      Object.keys(b).forEach(function (id) { saran[id] = b[id]; });
    }); else if (ada(m.rakTotal)) saran = bagi(sen(m.rakTotal), s.daun);

    var alok = {};
    (m.alokasi || []).forEach(function (a) { (alok[a.id_rincian] = alok[a.id_rincian] || []).push(a); });

    s.daun.forEach(function (x) {
      var i = isian[x.r.id] || {}, pagu = sen(x.r.pagu), daftar = alok[x.r.id] || [];
      var o = { pagu: pagu, kontrak: 0, bayar: 0, saranT: ada(saran[x.r.id]) ? saran[x.r.id] : null, saranR: null };
      var fk = 0;
      daftar.forEach(function (a) {
        var k = (m.kontrak || {})[a.id_kontrak]; if (!k) return;
        o.bayar += sen(a.pembayaran);
        if (!a.ikut || !kontrakDihitung(k)) return;
        var awal = sen(k.nilai_total), n = awal ? Math.round(sen(a.nilai) * (nilaiEfektif(k) / awal)) : sen(a.nilai);
        o.kontrak += n; fk += n * Number(a.fisik || 0);
      });
      // Target keuangan
      if (i.ts === 'manual') { o.target = sen(i.t); o.ts = 'manual'; }
      else { o.target = o.saranT || 0; o.ts = o.saranT === null ? '' : 'rak'; }
      // Realisasi keuangan
      if (x.r.tingkat === 'rekening' && m.spjfRek && ada(m.spjfRek[x.r.kode])) o.saranR = sen(m.spjfRek[x.r.kode]);
      if (daftar.length) { o.real = o.bayar; o.rs = 'kontrak'; }
      else if (i.rs === 'manual') { o.real = sen(i.r); o.rs = 'manual'; }
      else { o.real = o.saranR || 0; o.rs = o.saranR === null ? '' : 'spjf'; }
      // Fisik
      o.cf = i.cf || (o.kontrak ? 'kontrak' : 'persen');
      if (o.cf === 'kontrak' && !o.kontrak) o.cf = 'persen';
      o.vt = ada(i.vt) ? Number(i.vt) : (ada(x.r.volume) ? Number(x.r.volume) : null);
      if (o.cf === 'kontrak') o.fisik = fk / o.kontrak;
      else if (o.cf === 'volume') o.fisik = o.vt > 0 && ada(i.v) ? Number(i.v) / o.vt * 100 : (o.vt > 0 ? null : null);
      else o.fisik = ada(i.f) ? Number(i.f) : null;
      o.basis = o.kontrak || pagu;
      o.fn = o.basis * (o.fisik || 0) / 100;
      hasil[x.r.id] = o;
    });

    // Induk dijumlahkan dari bawah ke atas
    for (var n = s.urut.length - 1; n >= 0; n--) {
      var x = s.urut[n];
      if (x.isi) continue;
      var t = { pagu: sen(x.r.pagu), kontrak: 0, target: 0, real: 0, basis: 0, fn: 0 };
      for (var j = n + 1; j < s.urut.length && s.urut[j].d > x.d; j++) {
        if (s.urut[j].d !== x.d + 1) continue;
        var c = hasil[s.urut[j].r.id];
        t.kontrak += c.kontrak; t.target += c.target; t.real += c.real; t.basis += c.basis; t.fn += c.fn;
      }
      t.fisik = t.basis ? t.fn / t.basis * 100 : null;
      hasil[x.r.id] = t;
    }
    var tot = { pagu: 0, kontrak: 0, target: 0, real: 0, basis: 0, fn: 0 };
    s.daun.forEach(function (x) {
      var o = hasil[x.r.id];
      tot.pagu += o.pagu; tot.kontrak += o.kontrak; tot.target += o.target; tot.real += o.real; tot.basis += o.basis; tot.fn += o.fn;
    });
    tot.fisik = tot.basis ? tot.fn / tot.basis * 100 : null;
    return { urut: s.urut, daun: s.daun, nilai: hasil, total: tot };
  }

  /* ---------- Baris subkegiatan (hasil data.boot) ---------- */
  function rak(b, bulan) { return b.rb ? (bulan ? b.rb[bulan - 1] : 0) : null; }
  function lapor(b) { return b.lp && !b.rk ? b.lp : null; }
  function selisih(b) { var l = lapor(b); return !l || !ada(b.sj) ? null : sen(b.sj) - sen(l.i); }

  function status(b) {
    if (b.kc === 'dpa') return 'dpa';
    if (b.kc) return 'terkunci';
    if (b.rk) return 'rekonsiliasi';
    var s = selisih(b);
    return s === null ? 'menunggu' : s === 0 ? 'sesuai' : s > 0 ? 'kurang' : 'lebih';
  }
  function keuPembanding(b) { return ada(b.sj) ? pct(sen(b.sj) + (b.bm === 'luar' ? sen(b.bl) : 0), sen(b.p)) : null; }
  function fisik(b) { var l = lapor(b); return l && l.fb ? l.fn / l.fb * 100 : null; }
  function penanda(b, bulan) {
    var h = [], s = selisih(b), l = lapor(b), f = fisik(b), k = keuPembanding(b);
    if (s) h.push('tidak_selaras');
    if (l && k !== null && k - (f || 0) > 0.01) h.push('fisik_bawah');
    if (l && !f && k > 0) h.push('fisik_kosong');
    if (!b.lp || !String(b.lp.k || '').trim()) h.push('tanpa_keterangan');
    if (b.rk) h.push('rekonsiliasi');
    if (l && b.rb && sen(l.t) !== sen(rak(b, bulan))) h.push('target_beda');
    return h;
  }

  /** Jumlahkan baris; persentase selalu dihitung ulang dari jumlah rupiahnya. */
  function agregat(baris, bulan) {
    var a = { n: 0, p: 0, rk: 0, sj: 0, bl: 0, kt: 0, i: 0, t: 0, fb: 0, fn: 0, lapor: 0, rekon: 0, selesai: 0, adaRak: 0, adaSj: 0 };
    baris.forEach(function (b) {
      var l = lapor(b);
      if (sen(b.p) || l) a.n++; a.p += sen(b.p);                    // pagu nol tidak wajib lapor
      if (b.rb) { a.adaRak++; a.rk += sen(rak(b, bulan)); }
      if (ada(b.sj)) { a.adaSj++; a.sj += sen(b.sj); }
      if (b.bm === 'luar') a.bl += sen(b.bl);
      if (b.rk) a.rekon++;
      if (l) { a.lapor++; a.kt += sen(l.kt); a.i += sen(l.i); a.t += sen(l.t); a.fb += sen(l.fb); a.fn += sen(l.fn); if (fisik(b) >= 99.995) a.selesai++; }
      else a.fb += sen(b.p);
    });
    return turunan(a);
  }
  /** Gabungkan beberapa agregat (mis. unit → Dinas). */
  function gabung(daftar) {
    var a = {};
    daftar.forEach(function (d) { KUNCI.forEach(function (k) { a[k] = (a[k] || 0) + (d[k] || 0); }); });
    KUNCI.forEach(function (k) { a[k] = a[k] || 0; });
    return turunan(a);
  }
  var KUNCI = ['n', 'p', 'rk', 'sj', 'bl', 'kt', 'i', 't', 'fb', 'fn', 'lapor', 'rekon', 'selesai', 'adaRak', 'adaSj'];
  function turunan(a) {
    a.tPct = a.adaRak ? pct(a.rk, a.p) : null;
    a.kPct = a.adaSj ? pct(a.sj, a.p) : null;
    a.kbPct = a.adaSj ? pct(a.sj + a.bl, a.p) : null;
    a.fPct = a.lapor ? pct(a.fn, a.fb) : null;
    a.devF = a.fPct === null || a.tPct === null ? null : a.fPct - a.tPct;
    a.devK = a.kPct === null || a.tPct === null ? null : a.kPct - a.tPct;
    a.sisa = a.p - a.sj;
    a.selisih = a.adaSj && a.lapor ? a.sj - a.i : null;
    return a;
  }
  function ringkasAgregat(a) { var o = {}; KUNCI.forEach(function (k) { o[k] = a[k]; }); return o; }

  return { sen: sen, rp: rp, pct: pct, ada: ada, bulanRak: bulanRak, nilaiEfektif: nilaiEfektif, kontrakDihitung: kontrakDihitung,
    susun: susun, bagi: bagi, laporan: laporan, rak: rak, lapor: lapor, selisih: selisih, status: status, fisik: fisik,
    keuPembanding: keuPembanding, penanda: penanda, agregat: agregat, gabung: gabung, turunan: turunan, ringkasAgregat: ringkasAgregat };
})();
