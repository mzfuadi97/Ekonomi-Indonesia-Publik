// Diorama PDRB isometrik: Beranda (peta 5 provinsi Kalimantan) <-> Diorama provinsi (17 adegan sektor).
// Data: eco_id (lihat ../buat_data_diorama.py). Aplikasi asal: dashboard_pdrb-main.
// Satu scene Three.js, satu kamera ortografik; transisi = kamera + pulau provinsi yang sama diinterpolasi.
import * as THREE from 'three';
import { buatAdegan, warnai, tintKat, Kepulan, buatIkon } from './adegan.js';

const W = 1440, H = 900;
// Triwulan yang dipilih (filter). KEY = nilai utama, LALU = pembanding tahun lalu (triwulan yang sama).
// Default = triwulan terakhir, sama dengan tab PDRB. Diubah lewat setTriwulan().
let KEY = null, LALU = null;
function twLalu(t) { return (parseInt(t.slice(0, 4), 10) - 1) + t.slice(4); }
function setTriwulan(t) { KEY = t; LALU = twLalu(t); }
const $ = (s) => document.querySelector(s);
const mq = matchMedia('(prefers-reduced-motion: reduce)');
const diam = () => mq.matches;

// ---------- format angka (sama dengan artboard) ----------
const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const rp = (v) => 'Rp ' + nf1.format(v / 1000) + ' T';
const rpR = (v) => (v == null ? '—' : 'Rp ' + nf0.format(v));
const pct = (v) => nf1.format(v) + '%';
const sgn = (g) => (g >= 0 ? '+' : '−') + pct(Math.abs(g));
const sgn2 = (g) => (g >= 0 ? '+' : '−') + nf2.format(Math.abs(g)) + '%';
const pp = (x) => (x >= 0 ? '+' : '−') + nf2.format(Math.abs(x)) + ' poin';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // ~ cubic-bezier(.65,0,.35,1)
const keluarBalik = (t) => { const c1 = 1.70158 * 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

// ---------- kamera & tata letak (dari Beranda 7c dan Diorama H) ----------
const CAM_PETA = { a: -6, sq: 0.8, s: 1.2, ax: 96, ay: 330, Tx: 0, Ty: 0, Tz: 0 };
// Tinggi batang provinsi dengan akar kuadrat (bukan linear) dan batas maks lebih rendah,
// agar provinsi bernilai besar tidak menutupi daerah di belakangnya.
const HMAX = 70, BASE = 4; // px layar
const V = { a: -8, sq: 0.66, lebar: 800, tinggi: 330, cx: 490, cy: 478, tebal: 26 };
const Y_DIO = 60;            // tinggi permukaan pulau diorama (dunia)
const RMIN = 12, RMAX = 100;
const SKALA = [-5, 10];
const posisi = (g) => ((clamp(g, SKALA[0], SKALA[1]) - SKALA[0]) / (SKALA[1] - SKALA[0]) * 100).toFixed(1) + '%';
const ce = (sq) => Math.sqrt(1 - sq * sq);
const pxKeY = (px, k) => px / (k.s * ce(k.sq)); // tinggi layar -> tinggi dunia

const WARNA_PETA = {
  t: ['#EDF3FA', '#DCE6F2', '#C3D3E6', '#8FA8C4', '#4C6377'],
  k: ['#DCE6F2', '#CBD9EA', '#AFC3DB', '#8399B4', '#455B70'],
};
const BATA = '#3A8BCB', BATA2 = '#1E4F8A', PULAU_ATAS = '#F5F9FD', PULAU_SISI = '#DCE6F2';
const ABU = ['#E3EBF4', '#B7CBDF', '#7D95B0', '#3E5568'];

// ---------- panggung: 1440x900 diskalakan pas layar ----------
const panggung = $('#panggung');
let skalaPanggung = 1;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#kanvas'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  $('#pesan').textContent = 'Browser ini tidak dapat menjalankan WebGL, jadi peta 3D tidak bisa ditampilkan. Coba aktifkan akselerasi grafis atau gunakan browser lain.';
  throw e;
}
renderer.setClearColor(0xE4EDF6, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const MULAI_GULIR = matchMedia('(max-width: 1180px), (max-height: 700px)');
function aturAdegan() {
  const adegan = $('#adegan');
  if (!adegan) return;
  if (MULAI_GULIR.matches) {
    let fase = 'peta';
    try { if (typeof S !== 'undefined' && S.fase) fase = S.fase; } catch (e) { }
    const peta = $('#peta');
    const dio = $('#dio');
    if (fase === 'peta' || fase === 'memuat' || fase === 'masuk') {
      const top5 = peta.querySelector('.top5');
      if (top5 && adegan.parentElement !== peta) peta.insertBefore(adegan, top5);
    } else if (fase === 'dio' || fase === 'kembali') {
      const daftar = dio.querySelector('.daftar');
      if (daftar && adegan.parentElement !== dio) dio.insertBefore(adegan, daftar);
    }
  } else if (adegan.parentElement !== panggung) {
    panggung.insertBefore(adegan, panggung.firstChild);
  }
}
function ukurUlang() {
  aturAdegan();
  if (MULAI_GULIR.matches) {
    skalaPanggung = ($('#kanvas').clientWidth || panggung.clientWidth || innerWidth) / W;
    panggung.style.transform = 'none';
    panggung.style.setProperty('--dio-s', skalaPanggung);
  } else {
    skalaPanggung = Math.min(innerWidth / W, innerHeight / H);
    panggung.style.transform = `translate(${-W * skalaPanggung / 2}px,${-H * skalaPanggung / 2}px) scale(${skalaPanggung})`;
    panggung.style.removeProperty('--dio-s');
  }
  renderer.setPixelRatio(Math.min(2, (devicePixelRatio || 1) * skalaPanggung));
  renderer.setSize(W, H, true);
}
addEventListener('resize', ukurUlang);
if (MULAI_GULIR.addEventListener) MULAI_GULIR.addEventListener('change', ukurUlang);
ukurUlang();

const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
const hemi = new THREE.HemisphereLight(0xffffff, 0xd9d6d0, 1.55);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -760, right: 760, top: 760, bottom: -760, near: 10, far: 4000 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.6;
sun.shadow.radius = 3;
const SUN_OFF = new THREE.Vector3(-380, 820, 330);
scene.add(hemi, sun, sun.target);
const lantai = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.09 }));
lantai.receiveShadow = true;
scene.add(lantai);
const kepulan = new Kepulan(320);
scene.add(kepulan.mesh);

const kamNow = { ...CAM_PETA };
function aturKamera(k) {
  const r = k.a * Math.PI / 180, ca = Math.cos(r), sa = Math.sin(r), c = ce(k.sq);
  const T = new THREE.Vector3(k.Tx, k.Ty, k.Tz);
  cam.up.set(-k.sq * sa, c, -k.sq * ca);
  cam.position.set(k.Tx + sa * c * 3000, k.Ty + k.sq * 3000, k.Tz + ca * c * 3000);
  cam.lookAt(T);
  cam.left = -k.ax / k.s; cam.right = (W - k.ax) / k.s; cam.top = k.ay / k.s; cam.bottom = -(H - k.ay) / k.s;
  cam.updateProjectionMatrix();
  Object.assign(kamNow, k);
}
const campurKam = (A, B, t) => Object.fromEntries(Object.keys(A).map((k) => [k, lerp(A[k], B[k], t)]));
function aturMatahari(x, z) {
  sun.target.position.set(x, 0, z);
  sun.position.set(x + SUN_OFF.x, SUN_OFF.y, z + SUN_OFF.z);
}
const _v = new THREE.Vector3();
function keLayar(x, y, z) { _v.set(x, y, z).project(cam); return [(_v.x + 1) / 2 * W, (1 - _v.y) / 2 * H]; }

// ---------- status ----------
const S = { data: null, fase: 'memuat', hover: null, pilih: 'Kalimantan Timur', lensa: 'porsi', sektor: null, t0: 0, kategori: 'pdrb', katPilih: null, panganJenis: 'tradisional' };
const PANGAN_LABEL = { tradisional: 'Pasar Tradisional', modern: 'Pasar Modern' };
let PROV = [], nasG = 0, totPDRB = 0, urut = [];
let CAT = null; // dashboard_data.json: inflasi_kelompok + pangan
let dio = null; // diorama aktif

// ================= BERANDA =================
function bangunPeta(d) {
  // lepas grup provinsi lama (saat triwulan berubah, peta dibangun ulang)
  PROV.forEach((pr) => { if (pr.grup) scene.remove(pr.grup); });
  const vmax = Math.max(...d.provinsi.map((p) => p.pdrb[KEY]));
  const gr = (p) => (p.pdrb[KEY] / p.pdrb[LALU] - 1) * 100;
  urut = d.provinsi.slice().sort((a, b) => b.pdrb[KEY] - a.pdrb[KEY]).map((p) => p.nama);
  const urutG = d.provinsi.slice().sort((a, b) => gr(b) - gr(a)).map((p) => p.nama);
  totPDRB = d.provinsi.reduce((a, p) => a + p.pdrb[KEY], 0);
  const pdb = d.nasional.pdb;
  nasG = d.nasional.tumbuh_riil_2026 ?? (pdb[KEY] / pdb[LALU] - 1) * 100;
  PROV = d.provinsi.map((p) => {
    const rank = urut.indexOf(p.nama), kl = 4 - Math.floor(rank * 5 / urut.length);
    const rings = p.rings.map((rs) => rs.split(' ').map((t) => t.split(',').map(Number)));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    rings.forEach((r) => r.forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }));
    const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2;
    const shapes = rings.map((r) => new THREE.Shape(r.map(([x, z]) => new THREE.Vector2(x - bx, -(z - bz)))));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const mAtas = new THREE.MeshLambertMaterial({ color: WARNA_PETA.t[kl], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const mSisi = new THREE.MeshLambertMaterial({ color: WARNA_PETA.k[kl] });
    const mesh = new THREE.Mesh(geo, [mAtas, mSisi]);
    mesh.castShadow = mesh.receiveShadow = true;
    const seg = [];
    rings.forEach((r) => r.forEach(([x, z], i) => { const [x2, z2] = r[(i + 1) % r.length]; seg.push(x - bx, 1, z - bz, x2 - bx, 1, z2 - bz); }));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    const mGaris = new THREE.LineBasicMaterial({ color: 0xE4EDF6 });
    const garis = new THREE.LineSegments(lg, mGaris);
    mesh.add(garis);
    const grup = new THREE.Group();
    grup.position.set(bx, 0, bz);
    grup.add(mesh);
    scene.add(grup);
    const pr = { p, nama: p.nama, rank, kl, g: gr(p), rankG: urutG.indexOf(p.nama), rings, bx, bz,
      Hp: BASE + Math.sqrt(p.pdrb[KEY] / vmax) * HMAX, grup, mesh, garis, mAtas, mSisi, mGaris, lift: 0, tumbuh: 0, layarY: 0 };
    pr.H = pxKeY(pr.Hp, CAM_PETA);
    mesh.userData.prov = pr;
    // urutan muncul = posisi layar dari atas (sama dengan artboard)
    pr.layarY = CAM_PETA.s * CAM_PETA.sq * (p.cx * Math.sin(CAM_PETA.a * Math.PI / 180) + p.cy * Math.cos(CAM_PETA.a * Math.PI / 180));
    return pr;
  });
  PROV.slice().sort((a, b) => a.layarY - b.layarY).forEach((pr, i) => { pr.delay = i * 35; });
  $('#nas-teks').textContent = sgn(nasG);
}
const provBy = (nama) => PROV.find((x) => x.nama === nama);

function warnaProv(pr, on) {
  pr.mAtas.color.set(on ? BATA : WARNA_PETA.t[pr.kl]);
  pr.mSisi.color.set(on ? BATA2 : WARNA_PETA.k[pr.kl]);
  pr.mGaris.color.set(on ? 0xFFFFFF : 0xE4EDF6);
}

function renderTop5() {
  const vTop = provBy(urut[0]).p.pdrb[KEY];
  $('#top5').innerHTML = urut.slice(0, 5).map((nama, i) => {
    const x = provBy(nama), val = x.p.pdrb[KEY];
    return `<button class="baris${nama === S.pilih ? ' on' : ''}" data-prov="${esc(nama)}" type="button">
      <span class="bulat">${i + 1}</span><span>${esc(nama)}</span><span style="font-weight:900;font-size:14px">${rp(val)}</span>
      <span class="tumbuh${x.g < 0 ? ' turun' : ''}">${x.g >= 0 ? '▲ ' : '▼ '}${pct(Math.abs(x.g))}</span>
      <span class="batang"><i style="width:${(val / vTop * 100).toFixed(1)}%"></i></span></button>`;
  }).join('');
}
function renderKartu() {
  const fp = provBy(S.hover || S.pilih), v = fp.p.pdrb[KEY], g = fp.g;
  const sek = fp.p.sektor[KEY], si = sek.indexOf(Math.max(...sek));
  const luar = g < SKALA[0] || g > SKALA[1];
  const banding = g < 0 ? 'Ekonominya menyusut riil.' : g >= nasG ? 'Lebih cepat dari pertumbuhan Kalimantan.' : 'Lebih lambat dari pertumbuhan Kalimantan.';
  const sel = provBy(S.pilih);
  $('#terpilih').innerHTML = `<div><span class="kecil">${S.hover && S.hover !== S.pilih ? 'Di bawah kursor' : 'Provinsi terpilih'}</span>
    <h2>${esc(fp.nama)}</h2>
    <p class="nilai"><b>${rp(v)}</b> · #${fp.rank + 1} dari ${urut.length} · porsi ${pct(v / totPDRB * 100)}</p></div>
    <div class="kotak-putih"><div class="atas"><span class="kecil">Pertumbuhan riil ${periodeKini()} thd ${periodeLalu()} (y-on-y)</span><b class="${g < 0 ? 'turun' : ''}">${sgn(g)}</b></div>
    <div class="skala"><span class="nol" style="left:33.3%"></span><span class="nas" style="left:${posisi(nasG)}"></span><span class="titik" style="left:${posisi(g)};background:${g < 0 ? '#A83238' : '#1E4F8A'}"></span></div>
    <div class="kecil skala-teks"><span style="left:0">−5%</span><span style="left:33.3%;transform:translateX(-50%)">0</span><span style="left:${posisi(nasG)};transform:translateX(-50%);color:#1E4F8A">Kalimantan ${sgn(nasG)}</span><span style="right:0">+10%</span></div>
    <p class="gteks">Laju #${fp.rankG + 1} dari ${urut.length}. ${banding}${luar ? ' Nilainya di luar skala −5 sampai +10%.' : ''}</p></div>
    <p class="terbesar">Sektor terbesar: <b>${esc(S.data.sektor[si].nama)}</b> (${pct(sek[si] / v * 100)})</p>
    <button class="tombol" id="tbl-masuk" type="button">Masuk ke diorama ${esc(sel.nama)}
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>`;
}
function pilihProv(nama) {
  if (S.pilih === nama) return;
  warnaProv(provBy(S.pilih), false);
  S.pilih = nama;
  warnaProv(provBy(nama), true);
  renderTop5(); renderKartu();
}

// label (nomor top-5 + pin) diproyeksikan dari 3D tiap frame
const labelEl = $('#label');
let labelNodes = null;
function siapLabel() {
  labelEl.innerHTML = urut.slice(0, 5).map((n, i) => `<div class="nomor" data-n="${esc(n)}">${i + 1}</div>`).join('') + '<div class="pin"></div>';
  labelNodes = { nomor: [...labelEl.querySelectorAll('.nomor')], pin: labelEl.querySelector('.pin') };
}
function updateLabel(tampil) {
  labelEl.style.opacity = tampil;
  labelEl.style.display = tampil > 0 ? '' : 'none';
  if (!tampil) return;
  const fokus = S.hover || S.pilih;
  labelNodes.nomor.forEach((el) => {
    const pr = provBy(el.dataset.n);
    if (pr.nama === fokus) { el.style.display = 'none'; return; }
    el.style.display = '';
    const [x, y] = keLayar(pr.p.cx, pr.grup.position.y, pr.p.cy);
    el.style.left = x.toFixed(1) + 'px'; el.style.top = (y - 4).toFixed(1) + 'px';
  });
  const pr = provBy(fokus);
  const [x, y] = keLayar(pr.p.cx, pr.grup.position.y, pr.p.cy);
  labelNodes.pin.textContent = pr.nama + ' · ' + sgn(pr.g);
  labelNodes.pin.style.left = x.toFixed(1) + 'px';
  labelNodes.pin.style.top = (y - 12 + Math.sin(performance.now() / 3000 * Math.PI * 2) * 3).toFixed(1) + 'px';
}

// ================= DIORAMA =================
function ukur(d, p) { // semua ukuran per sektor, dari eco_id (PDRB provinsi + agregat Kalimantan)
  const t25 = p.pdrb[KEY], t24 = p.pdrb[LALU];
  const nas = d.nasional.sektor[KEY], ntb = nas.reduce((a, b) => a + b, 0);
  return { prov: { t25, t24, g: (t25 / t24 - 1) * 100, vol: p.stabil_prov ?? 0, nasG },
    sek: d.sektor.map((s, i) => {
      const v = p.sektor[KEY][i], v0 = p.sektor[LALU][i];
      return { ...s, i, v, v0, porsi: v / t25 * 100, g: v0 ? (v / v0 - 1) * 100 : 0, sumb: (v - v0) / t24 * 100,
        lq: (v / t25) / (nas[i] / ntb), vol: (p.stabil || [])[i], g5: (p.g5 || [])[i] };
    }) };
}
const LENSA = {
  porsi: { label: 'Porsi', kolom: 'nilai · porsi PDRB', m: (s) => s.porsi, teks: (s) => nf1.format(s.v / 1000) + ' T · ' + pct(s.porsi),
    jelas: 'Luas petak = porsi PDRB. Tiap sektor punya adegan kecil yang terus bekerja.',
    kelas: () => '', legenda: () => [['#B5B5B4', 'adegan sektor'], [BATA, 'sektor terpilih']] },
  tumbuh: { label: 'Tumbuh', get kolom() { return 'tumbuh riil ' + periodeKini() + ' (y-on-y)'; }, m: (s) => s.g, teks: (s) => sgn(s.g), skala: [-10, 15],
    jelas: 'Laju riil tiap sektor (ADHK 2022=100), triwulan terakhir dibanding triwulan yang sama tahun lalu. Sektor negatif: adegannya melambat.',
    kelas: (s) => (s.g < 0 ? 'cn' : s.g < 3 ? 'c0' : s.g < 6 ? 'c1' : s.g < 10 ? 'c2' : 'c3'),
    legenda: () => [[BATA, 'menyusut'], [ABU[0], '0–3%'], [ABU[1], '3–6%'], [ABU[2], '6–10%'], [ABU[3], '≥ 10%']] },
  sumber: { label: 'Sumber tumbuh', kolom: 'sumbangan ke pertumbuhan', m: (s) => s.sumb, teks: (s) => pp(s.sumb),
    jelas: 'Sumbangan tiap sektor terhadap pertumbuhan provinsi (poin persen); jumlahnya = laju provinsi. Sektor negatif: adegannya melambat.',
    kelas: (s) => (s.sumb < 0 ? 'cn' : s.sumb < 0.1 ? 'c0' : s.sumb < 0.5 ? 'c1' : s.sumb < 1 ? 'c2' : 'c3'),
    legenda: () => [[BATA, 'menekan'], [ABU[0], '< 0,1'], [ABU[1], '0,1–0,5'], [ABU[2], '0,5–1'], [ABU[3], '≥ 1 poin']] },
  spesial: { label: 'Spesialisasi', kolom: 'LQ vs Kalimantan', m: (s) => s.lq, teks: (s) => 'LQ ' + nf2.format(s.lq), ref: 1,
    jelas: 'Location quotient: porsi sektor di provinsi dibanding porsinya di PDRB Kalimantan. LQ > 1 = lebih menonjol dari rata-rata Kalimantan.',
    kelas: (s) => (s.lq < 0.5 ? 'c0' : s.lq < 1 ? 'c1' : s.lq < 2 ? 'c2' : 'c3'),
    legenda: () => [[ABU[0], '< 0,5'], [ABU[1], '0,5–1'], [ABU[2], '1–2'], [ABU[3], '≥ 2']] },
  stabil: { label: 'Stabil', kolom: 'volatilitas 5 tahun (std pertumbuhan yoy)', m: (s) => s.vol ?? 0,
    teks: (s) => nf1.format(s.vol ?? 0) + '%',
    jelas: 'Simpangan baku pertumbuhan tahunan (yoy) 20 triwulan terakhir. Makin kecil, makin stabil; sektor bergejolak adegannya berayun lebih kuat.',
    kelas: (s) => ((s.vol ?? 0) < 2 ? 'c0' : (s.vol ?? 0) < 5 ? 'c1' : (s.vol ?? 0) < 10 ? 'c2' : 'c3'),
    legenda: () => [[ABU[0], '< 2%'], [ABU[1], '2–5%'], [ABU[2], '5–10%'], [ABU[3], '≥ 10%']] },
};
const LESU_LENSA = new Set(['tumbuh', 'sumber']);

function diDalam(x, y, ring) {
  let ok = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
// Pulau diorama: skala & pusat agar pas kotak 800x330 px; kandidat titik petak di darat/dekat pantai (koordinat dunia lokal).
function tataPulau(pr) {
  const r = V.a * Math.PI / 180, ca = Math.cos(r), sa = Math.sin(r);
  let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9;
  pr.rings.forEach((rg) => rg.forEach(([x, z]) => {
    const X = x - pr.bx, Z = z - pr.bz, u = X * ca - Z * sa, w = X * sa + Z * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
  }));
  const k = Math.min(V.lebar / (u1 - u0), V.tinggi / ((w1 - w0) * V.sq));
  const uc = (u0 + u1) / 2 * k, wc = (w0 + w1) / 2 * k;
  const off = [uc * ca + wc * sa, -uc * sa + wc * ca];
  const rings = pr.rings.map((rg) => rg.map(([x, z]) => [(x - pr.bx) * k - off[0], (z - pr.bz) * k - off[1]]));
  let luas = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  rings.forEach((rg) => {
    let A = 0;
    rg.forEach((q, i) => { const o = rg[(i + 1) % rg.length]; A += q[0] * o[1] - o[0] * q[1]; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
    luas += Math.abs(A) / 2;
  });
  const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); };
  const kotak = (x1 - x0) * (z1 - z0), jarang = luas < 0.2 * kotak;
  const cand = [], pantai = [], g = 26, sabuk = jarang ? 64 : 34;
  for (let z = z0 + g / 3; z < z1; z += g) for (let x = x0 + g / 3; x < x1; x += g) {
    const di = rings.some((rg) => diDalam(x, z, rg));
    let jr = 1e9;
    rings.forEach((rg) => rg.forEach((a, i) => { jr = Math.min(jr, seg(x, z, a, rg[(i + 1) % rg.length])); }));
    if (di) { cand.push([x, z]); pantai.push(jr); } // hanya titik daratan: jarak ke tepi positif
  }
  // Pastikan ada minimal satu kandidat daratan (provinsi sangat kecil di grid kasar)
  if (!cand.length) { cand.push([(x0 + x1) / 2, (z0 + z1) / 2]); pantai.push(0); }
  return { k, off, cand, pantai, luas: Math.max(luas, 0.3 * kotak), T: [pr.bx + off[0], pr.bz + off[1]] };
}
// Petak: terbesar dulu, di titik paling lega, sedikit tertarik ke tengah; kecilkan semua bila bertumpuk. Luas ∝ porsi.
// Jarak minimum antar petak (satuan dunia), dipakai sama untuk PDRB dan kategori Inflasi/Pangan.
const GAP_PETAK = 18;
function susunPetak(pl, sek, opt) {
  // opt: { gap?: number, pusatBobot?: number, urutMetrik?: (s)=>number, skalaAwal?: number }
  const gap = (opt && typeof opt.gap === 'number') ? opt.gap : GAP_PETAK;
  const pusatBobot = (opt && typeof opt.pusatBobot === 'number') ? opt.pusatBobot : 0.2;
  const C = pl.cand, mx = C.reduce((a, q) => a + q[0], 0) / C.length, my = C.reduce((a, q) => a + q[1], 0) / C.length;
  // Metrik urut: eksplisit > lensa aktif (hanya untuk PDRB) > porsi
  const metrik = (opt && opt.urutMetrik) || (S.kategori === 'pdrb' ? LENSA[S.lensa]?.m : null) || ((s) => s.porsi);
  const ur = sek.slice().sort((a, b) => metrik(b) - metrik(a));
  let skala = (opt && typeof opt.skalaAwal === 'number') ? opt.skalaAwal : Math.sqrt(0.5 * pl.luas / Math.PI);
  // Petak HARUS sepenuhnya di daratan provinsi: pusat berjarak >= r dari tepi.
  // Skala diperkecil sampai semua petak muat tanpa tumpang tindih dan tanpa keluar tepi.
  let terbaik = null;
  for (let it = 0; it < 80; it++) {
    const put = [];
    let ok = true;
    for (const s of ur) {
      const rAsli = skala * Math.sqrt(Math.max(0, s.porsi) / 100), r = Math.min(RMAX, Math.max(RMIN, rAsli));
      let bi = -1, bs = -1e9;
      C.forEach(([x, y], i) => {
        if (pl.pantai[i] < r) return; // lingkaran petak harus masuk daratan
        let cl = 1e6;
        put.forEach((q) => { cl = Math.min(cl, Math.hypot(x - q.x, y - q.z) - q.r - r - gap); });
        if (cl < 0) return; // tidak boleh bertumpuk / terlalu dekat
        const sc = Math.min(cl, 0.5 * (pl.pantai[i] - 0.6 * r)) - pusatBobot * Math.hypot(x - mx, y - my);
        if (sc > bs) { bs = sc; bi = i; }
      });
      if (bi < 0) { ok = false; break; }
      put.push({ s, x: C[bi][0], z: C[bi][1], r, laut: false, kecil: rAsli < RMIN });
    }
    if (ok) return put;
    skala *= 0.93;
  }
  // Tidak ada tata letak valid (hampir tidak mungkin): sisakan petak terbesar saja, tanpa fallback keluar provinsi.
  return [];
}

function bangunDiorama(pr) {
  const u = ukur(S.data, pr.p);
  const pl = tataPulau(pr);
  const petak = susunPetak(pl, u.sek);
  const grup = new THREE.Group();
  grup.position.set(pl.T[0], Y_DIO, pl.T[1]);
  scene.add(grup);
  const adegan = petak.map((q) => {
    const sc = buatAdegan(q.s.ikon, { laut: q.laut });
    sc.kode = q.s.kode; sc.s = q.s; sc.r = q.r; sc.kecil = q.kecil;
    sc.root.position.set(q.x, 5 * q.r / 60, q.z);
    sc.root.scale.setScalar(q.r / 60);
    sc.root.traverse((o) => { o.userData.kode = q.s.kode; });
    sc.isi.visible = false;
    sc.laju = 1; sc.waktu = Math.random() * 20;
    grup.add(sc.root);
    return sc;
  });
  const cam = { a: V.a, sq: V.sq, s: 1, ax: V.cx, ay: V.cy, Tx: pl.T[0], Ty: Y_DIO, Tz: pl.T[1] };
  return { pr, u, pl, grup, adegan, cam, tebal: pxKeY(V.tebal, cam), mulai: 0 };
}
function buangDiorama() {
  if (!dio) return;
  scene.remove(dio.grup);
  dio.adegan.forEach((sc) => sc.buang());
  if (dio.katGrup) {
    scene.remove(dio.katGrup);
    dio.katGrup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  dio = null;
}

// ================= KATEGORI: INFLASI & HARGA PANGAN =================
const KEL_SHORT = {
  'Makanan, Minuman, dan Tembakau': 'Makanan & Minuman',
  'Pakaian dan Alas Kaki': 'Pakaian',
  'Perumahan, Air, Listrik, dan Bahan Bakar': 'Perumahan & Listrik',
  'Perlengkapan Rumah Tangga': 'Rumah Tangga',
  'Kesehatan': 'Kesehatan',
  'Transportasi': 'Transportasi',
  'Informasi, Komunikasi, dan Jasa Keuangan': 'Info & Keuangan',
  'Rekreasi & Budaya': 'Rekreasi',
  'Pendidikan': 'Pendidikan',
  'Restoran': 'Restoran',
  'Perawatan Pribadi': 'Perawatan Pribadi',
};

const IKON_KATEGORI = {
  inflasi: {
    '__umum': 'pemda',
    'Makanan, Minuman, dan Tembakau': 'makanan',
    'Pakaian dan Alas Kaki': 'pakaian',
    'Perumahan, Air, Listrik, dan Bahan Bakar': 'rumah',
    'Perlengkapan Rumah Tangga': 'rumtang',
    'Kesehatan': 'kesehatan',
    'Transportasi': 'crane',
    'Informasi, Komunikasi, dan Jasa Keuangan': 'keuangan',
    'Rekreasi & Budaya': 'rekreasi',
    'Pendidikan': 'pendidikan',
    'Restoran': 'restoran',
    'Perawatan Pribadi': 'perawatan'
  },
  pangan: {
    'Beras': 'beras',
    'Bawang Merah': 'bawangMerah',
    'Bawang Putih': 'bawangPutih',
    'Cabai Merah': 'cabaiMerah',
    'Cabai Rawit': 'cabaiRawit',
    'Daging Ayam': 'ayam',
    'Daging Sapi': 'sapi',
    'Gula Pasir': 'gula',
    'Minyak Goreng': 'minyak',
    'Telur Ayam': 'telur'
  }
};
function ikonUntuk(kat, key) {
  return (IKON_KATEGORI[kat] && IKON_KATEGORI[kat][key]) || 'toko';
}

function kelompokInflasi() {
  return (CAT && CAT.inflasi_kelompok && CAT.inflasi_kelompok.kelompok) || [];
}
function panganTradisional() { return panganJenis('tradisional'); }
function panganJenis(j) {
  return (CAT && CAT.pangan && CAT.pangan.jenis && CAT.pangan.jenis[j]) || null;
}

function itemKategori() {
  const prov = dio.pr.nama;
  if (S.kategori === 'inflasi') {
    const kel = kelompokInflasi();
    const ipu = CAT && CAT.inflasi && CAT.inflasi.provinces && CAT.inflasi.provinces[prov];
    const umum = ipu ? [{
      key: '__umum', label: 'Inflasi Umum', nama: 'Inflasi Umum',
      value: ipu.inflasi_mtm ?? 0, up: (ipu.inflasi_mtm ?? 0) > 0,
      text: sgn2(ipu.inflasi_mtm ?? 0), color: '#1E4F8A',
      mom: ipu.inflasi_mtm, rataRata: null,
    }] : [];
    return umum.concat(kel.map((k) => {
      const v = (k.provinces || {})[prov];
      return {
        key: k.nama, label: KEL_SHORT[k.nama] || k.nama, nama: k.nama,
        value: v == null ? 0 : v, up: v != null && v > 0,
        text: v == null ? '-' : sgn2(v), color: k.color || '#1E4F8A',
        mom: v, rataRata: k.rata_rata,
      };
    }));
  }
  const jenis = panganJenis(S.panganJenis || 'tradisional');
  const kp = jenis && jenis.provinces && jenis.provinces[prov];
  const kom = (jenis && jenis.komoditas_urut) || [];
  const data = (kp && kp.data) || {};
  return kom.map((c) => {
    const d = data[c] || {};
    return {
      key: c, label: c, nama: c,
      value: d.harga || 0, up: d.mom != null && d.mom > 0,
      text: rpR(d.harga), color: '#3A8BCB',
      harga: d.harga, mom: d.mom, yoy: d.yoy,
      momText: d.mom == null ? '-' : sgn2(d.mom),
      yoyText: d.yoy == null ? '-' : sgn2(d.yoy),
    };
  });
}
function bangunKatGrup() {
  if (dio.katGrup) return;
  const items = itemKategori();
  if (!items.length) return;
  const pl = tataPulau(dio.pr);
  // Luas petak proporsional ke |value| (minimum merata) agar yang terbesar paling lega.
  const absV = items.map((i) => Math.abs(i.value) || 0);
  const sumV = absV.reduce((a, b) => a + b, 0) || 1;
  const nMin = items.length;
  // Campur 60% proporsional + 40% merata, agar petak kecil tidak hilang
  const fake = items.map((it, i) => ({
    ...it,
    porsi: 0.6 * (absV[i] / sumV) * 100 + 0.4 * (100 / nMin),
    kode: it.key,
  }));
  // Jarak antar kelompok lebih lega di tab Inflasi/Pangan + tarik yang terbesar ke tengah
  const petak = susunPetak(pl, fake, {
    gap: GAP_PETAK,
    pusatBobot: 0.35,
    urutMetrik: (s) => Math.abs(s.value) || 0,
    skalaAwal: 0.8 * Math.sqrt(0.5 * pl.luas / Math.PI), // mulai lebih kecil agar muat di dalam provinsi
  });
  const grup = new THREE.Group();
  grup.position.set(pl.T[0], Y_DIO, pl.T[1]);
  const bars = petak.map((q, idx) => {
    const it = q.s;
    const ikon = ikonUntuk(S.kategori, it.key);
    const sc = buatAdegan(ikon, { laut: q.laut });
    sc.kode = it.key; sc.s = it; sc.r = q.r;
    sc.root.position.set(q.x, 5 * q.r / 60, q.z);
    // Skala visual = jari-jari penempatan (q.r / 60), sehingga ukuran tampil sama dengan ruang yang dihitung.
    // Nilai besar/kecil sudah tercermin dari q.r (porsi), jadi tidak perlu scale kedua.
    const s = q.r / 60;
    sc.root.scale.setScalar(s);
    sc.root.traverse((o) => { o.userData.katKey = it.key; });
    sc.laju = 1; sc.waktu = Math.random() * 20;
    grup.add(sc.root);
    return { it, sc, baseScale: s, t0: performance.now() + idx * 90 };
  });
  scene.add(grup);
  dio.katGrup = grup; dio.katItems = items; dio.katBars = bars;
}
function hapusKatGrup() {
  if (!dio || !dio.katGrup) return;
  scene.remove(dio.katGrup);
  dio.katGrup.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  dio.katGrup = null; dio.katItems = null; dio.katBars = null;
}

function updateKategori(now) {
  if (!dio.katBars) return;
  const ada = !!S.katPilih;
  dio.katBars.forEach((b) => {
    const p = clamp((now - b.t0) / 750);
    const s = p <= 0 ? 0 : 0.1 + 0.9 * keluarBalik(p);
    // Saat ada pilihan, item terpilih sedikit lebih besar (pulse) agar highlight terlihat.
    const bump = (ada && b.it.key === S.katPilih) ? 1.12 : 1;
    b.sc.root.scale.setScalar(b.baseScale * Math.max(0.001, s) * bump);
    b.sc.waktu += 0.016; b.sc.update(b.sc.waktu);
    const on = b.it.key === S.katPilih;
    b.sc.root.traverse(o => {
      if (!o.material || !o.material.emissive) return;
      // Emissive lebih kuat agar highlight terlihat jelas; warna selaras naik/turun.
      if (on) {
        const warnaHi = (b.it.up) ? 0x8a2a1a : 0x184b85;
        o.material.emissive.setHex(warnaHi);
      } else {
        o.material.emissive.setHex(0x000000);
      }
      o.material.needsUpdate = true;
    });
  });
}
function gantiKategori(kat) {
  console.log('[diorama] gantiKategori called:', { dari: S.kategori, ke: kat, adaDio: !!dio });
  if (!dio) { console.warn('[diorama] gantiKategori: dio belum siap'); return; }
  if (S.kategori === kat) { console.log('[diorama] gantiKategori: kategori sama, skip'); return; }
  // reset balon agar tidak nyangkut dari tab sebelumnya
  $('#balon').hidden = true;
  dio.balonSc = null;
  dio.balonMulai = performance.now() + 300;
  S.kategori = kat;
  S.katPilih = null;
  S.sektor = null;
  if (kat === 'pdrb') {
    hapusKatGrup();
    dio.grup.visible = true;
    // kembalikan warna sektor PDRB
    warnaiDiorama();
  } else {
    hapusKatGrup();
    dio.grup.visible = false;
    bangunKatGrup();
    console.log('[diorama] bangunKatGrup done. katItems:', (dio.katItems || []).length, 'katBars:', (dio.katBars || []).length);
    // beri warna awal kategori (naik=merah / turun=biru) + reset highlight
    warnaiKat();
  }
  renderDioUI();
  console.log('[diorama] renderDioUI done. S.kategori:', S.kategori);
}

function pilihKat(key) {
  $('#balon').hidden = true;
  S.katPilih = S.katPilih === key ? null : key;
  warnaiKat();
  renderDioUI();
}

function renderKatUI() {
  try { _renderKatUI(); } catch (e) {
    console.error('[diorama] renderKatUI ERROR:', e, e && e.stack);
    $('#daftar').innerHTML = `<p class="kecil" style="color:#A83238">Error merender UI: ${esc(e.message || String(e))}</p>`;
  }
}
function _renderKatUI() {
  console.log('[diorama] renderKatUI start. kategori:', S.kategori, 'katItems:', (dio.katItems || []).length);
  const items = dio.katItems || [];
  const isInf = S.kategori === 'inflasi';
  const prov = dio.pr.nama;
  const sorted = items.slice().sort((a, b) => b.value - a.value);

  // Reset UI pendamping lebih dulu (chips, lensa, jelas, legenda, judul, kolom),
  // SELALU dijalankan, meskipun data kosong, agar UI tidak tertinggal dari tab PDRB.
  const ip = (CAT && CAT.inflasi && CAT.inflasi.provinces && CAT.inflasi.provinces[prov]) || null;
  const extra = isInf
    ? (ip ? `<span class="chip">IHK ${ip.ihk_umum != null ? nf1.format(ip.ihk_umum) : '-'}</span><span class="chip">MtM ${sgn2(ip.inflasi_mtm)}</span><span class="chip">YoY ${sgn2(ip.inflasi_yoy)}</span>` : '')
    : `<span class="chip">${PANGAN_LABEL[S.panganJenis] || 'Pasar Tradisional'}</span>`;
  $('#dio-chips').innerHTML = `<span class="chip" style="color:var(--maroon)">${isInf ? 'Inflasi' : 'Harga Pangan'}</span>${extra}`;
  document.querySelectorAll('#dio-kat [data-kat]').forEach((b) => b.classList.toggle('on', b.dataset.kat === S.kategori));
  const lensa = $('#lensa');
  // kosongkan tombol lensa tapi JANGAN ubah tinggi baris: cegah tombol kategori bergeser
  lensa.style.visibility = 'hidden'; lensa.innerHTML = '';
  // pilihan jenis pasar hanya untuk kategori Harga Pangan
  const pj = $('#pangan-jenis');
  pj.style.display = isInf ? 'none' : '';
  pj.querySelectorAll('[data-jenis]').forEach((b) => b.classList.toggle('on', b.dataset.jenis === S.panganJenis));
  $('#jelas').textContent = isInf
    ? 'Luas petak = besar laju inflasi MtM tiap kelompok pengeluaran. Merah = naik, biru = deflasi/turun.'
    : 'Luas petak = besar harga komoditas di pasar ' + (PANGAN_LABEL[S.panganJenis] || 'tradisional').toLowerCase() + '. Merah = harga naik (MtM), biru = turun.';
  $('#legenda').innerHTML = isInf
    ? '<span><i style="background:#A83238"></i>inflasi / naik</span><span><i style="background:#3A8BCB"></i>deflasi / turun</span>'
    : '<span><i style="background:#A83238"></i>harga naik (MtM)</span><span><i style="background:#3A8BCB"></i>harga turun</span>';
  const jd = $('#daftar-judul');
  if (jd) jd.textContent = isInf ? 'Kelompok Inflasi' : 'Komoditas Pangan';
  $('#kolom').textContent = isInf ? 'inflasi MtM' : 'harga · MtM';

  if (!sorted.length) {
    $('#daftar').innerHTML = '<p class="kecil">Data tidak tersedia untuk provinsi ini.</p>';
    $('#sektor-kartu').innerHTML = '';
    $('#catatan').textContent = '';
    $('#balon').hidden = true; dio.balonSc = null;
    return;
  }
  const max = Math.max(...items.map((i) => Math.abs(i.value) || 0), 1e-9);

  $('#daftar').innerHTML = sorted.map((it) => {
    const m = Math.abs(it.value) || 0;
    const ikKey = ikonUntuk(S.kategori, it.key);
    const ik = ikonURL && ikonURL[ikKey] ? `<img src="${ikonURL[ikKey]}" alt="">` : '<span class="ik"></span>';
    return `<button type="button" class="brs${it.key === S.katPilih ? ' on' : ''}" data-katkey="${esc(it.key)}">
      ${ik}
      <span>${esc(it.label)}</span><span class="v">${esc(it.text)}</span>
      <span class="trek"><i style="left:0;width:${(m / max * 100).toFixed(1)}%;background:${it.up ? '#A83238' : '#3A8BCB'}"></i></span>
    </button>`;
  }).join('');

  const periode = isInf
    ? (((CAT && CAT.inflasi_kelompok && CAT.inflasi_kelompok.periode_by_prov) || {})[prov] || '')
    : ((panganTradisional() && panganTradisional().provinces && panganTradisional().provinces[prov] || {}).periode || '');
  $('#catatan').textContent = (isInf ? 'Inflasi bulanan (MtM) per kelompok pengeluaran' : 'Harga eceran pasar tradisional') + (periode ? ' · periode ' + periode : '') + '. Sumber: dashboard_data.json.';

  const pilih = items.find((i) => i.key === S.katPilih) || sorted[0];
  if (!pilih) return;
  const ipr = CAT && CAT.inflasi && CAT.inflasi.provinces && CAT.inflasi.provinces[prov];
  const rows = isInf
    ? [
        ['Inflasi MtM', pilih.text, pilih.up ? '' : 'turun'],
        ['Arah', pilih.up ? 'Inflasi (naik)' : (pilih.mom < 0 ? 'Deflasi (turun)' : 'Stabil'), ''],
        ['Rata-rata 5 Prov.', pilih.rataRata == null ? '-' : sgn2(pilih.rataRata), ''],
        ['Prov. vs rata-rata', (pilih.rataRata == null ? '-' : sgn2((pilih.value - pilih.rataRata))) + ' poin', ''],
        ['Indeks harga (IHK)', ipr && ipr.ihk_umum != null ? nf1.format(ipr.ihk_umum) + ' · ' + (ipr.ihk_tahun_dasar || '2022=100') : '-', ''],
        ['Periode IHK', ipr && ipr.ihk_periode ? ipr.ihk_periode : '-', ''],
        ['Inflasi Umum Prov.', ipr ? sgn2(ipr.inflasi_mtm) + ' MtM' : '-', ''],
      ]
    : [
        ['Harga', pilih.text, ''],
        ['Perubahan MtM', pilih.momText, pilih.mom < 0 ? 'turun' : ''],
        ['Perubahan YoY', pilih.yoyText, pilih.yoy < 0 ? 'turun' : ''],
        ['Arah bulanan', pilih.mom == null ? '-' : (pilih.mom > 0 ? 'Naik' : pilih.mom < 0 ? 'Turun' : 'Tetap'), ''],
        ['Arah tahunan', pilih.yoy == null ? '-' : (pilih.yoy > 0 ? 'Naik' : pilih.yoy < 0 ? 'Turun' : 'Tetap'), ''],
      ];
  $('#sektor-kartu').innerHTML = `<div class="kepala"><b>${esc(pilih.nama)}</b><span class="kecil">${isInf ? 'kelompok inflasi' : 'komoditas pangan'} · ${esc(periode || '-')}</span></div>
    <div class="mini-grid">${rows.map(([l, n, c], i) => `<div class="mini${i === 0 ? ' aktif' : ''}"><span>${l}</span><b class="${c || ''}">${esc(n)}</b></div>`).join('')}</div>`;
  // balon tooltip di atas adegan terpilih.
  // Perhatikan: dio.katBars berisi WRAPPER { it, sc, baseScale, t0 }, bukan `sc` langsung.
  const bar = (dio.katBars || []).find((q) => (q.it && q.it.key) === pilih.key);
  const scSel = bar && bar.sc;
  if (scSel) {
    const detail = isInf
      ? `inflasi MtM ${pilih.text}`
      : `MtM ${pilih.momText} \u00b7 YoY ${pilih.yoyText}`;
    $('#balon').innerHTML = `<p>${esc(pilih.label)}</p><p class="besar">${esc(pilih.text)}</p><p>${detail}</p>`;
    dio.balonSc = scSel;
    // Jangan reset `balonMulai` di sini: gantiKategori memberi grace period 300 ms
    // agar balon lama tidak sempat berkedip di posisi lama. Biarkan render loop
    // yang membukanya setelah grace lewat.
    // $('#balon').hidden akan di-handle oleh posBalon(); set false di sini bisa
    // menyebabkan 1-frame flash sebelum posBalon memvalidasi.
  } else {
    dio.balonSc = null;
    $('#balon').hidden = true;
  }
}

// status turunan diorama
function effKode() { return S.sektor || dio.u.sek.slice().sort((a, b) => b.v - a.v)[0].kode; }
function kelasSektor(x) {
  const Ld = LENSA[S.lensa];
  return S.lensa === 'porsi' ? (x.kode === effKode() ? 'sorot' : '') : Ld.kelas(x);
}
function warnaiDiorama() {
  const Ld = LENSA[S.lensa];
  dio.adegan.forEach((sc) => {
    warnai(sc, kelasSektor(sc.s), S.sektor && sc.kode !== S.sektor);
    sc.lajuTarget = LESU_LENSA.has(S.lensa) && Ld.m(sc.s) < 0 ? 1 / 2.6 : 1;
  });
}
function warnaiKat() {
  if (!dio || !dio.katBars) return;
  // dio.katBars berisi wrapper { it, sc, baseScale, t0 }; tintKat butuh objek adegan `sc`.
  dio.katBars.forEach((b) => {
    const hex = b.it && b.it.up ? '#E4572E' : '#3A8BCB';
    tintKat(b.sc, hex, !!S.katPilih && b.it.key !== S.katPilih);
  });
}

function peringkatLensa() {
  const Ld = LENSA[S.lensa];
  return dio.u.sek.slice().sort((a, b) => Ld.m(b) - Ld.m(a)).map((x) => x.kode);
}

let ikonURL = null;
function renderDioUI() {
  const p = dio.pr.p;
  const h1 = $('#dio-nama');
  h1.textContent = p.nama; h1.className = p.nama.length > 14 ? 'panjang' : '';
  document.querySelectorAll('#dio-kat [data-kat]').forEach((b) => b.classList.toggle('on', b.dataset.kat === S.kategori));
  if (S.kategori !== 'pdrb') { renderKatUI(); return; }
  const u = dio.u, sek = u.sek, Lid = S.lensa, Ld = LENSA[Lid];
  const rank = S.data.provinsi.filter((q) => q.pdrb[KEY] > u.prov.t25).length + 1;
  $('#lensa').style.display = '';
  $('#lensa').style.visibility = '';
  $('#pangan-jenis').style.display = 'none';
  $('#dio-chips').innerHTML = `<span class="chip" style="color:var(--maroon)">${rp(u.prov.t25)} · ${periodeKini()}</span><span class="chip">#${rank} dari ${urut.length}</span>
    <span class="chip"><span class="${u.prov.g < 0 ? 'turun' : ''}">${u.prov.g >= 0 ? '▲ ' : '▼ '}${pct(Math.abs(u.prov.g))}</span> <span class="kecil">· Kalimantan ${sgn(u.prov.nasG)}</span></span>`;
  const jd = $('#daftar-judul');
  if (jd) jd.textContent = 'Sektor PDRB';
  $('#lensa').innerHTML = Object.keys(LENSA).map((id) => `<button type="button" role="tab" aria-selected="${id === Lid}" class="${id === Lid ? 'on' : ''}" data-lensa="${id}">${LENSA[id].label}</button>`).join('');
  $('#jelas').textContent = Ld.jelas;
  $('#legenda').innerHTML = Ld.legenda().map(([w, l]) => `<span><i style="background:${w}"></i>${l}</span>`).join('');
  $('#kolom').textContent = Ld.kolom;
  // daftar 17 sektor
  const vals = sek.map(Ld.m), ref = Ld.ref || 0;
  let lo = Math.min(ref, ...vals), hi = Math.max(ref, ...vals);
  if (Ld.skala) { lo = Ld.skala[0]; hi = Ld.skala[1]; }
  const ref2 = Lid === 'stabil' ? u.prov.vol : ref, asal = Lid === 'stabil' ? 0 : ref;
  lo = Math.min(lo, ref2, asal); hi = Math.max(hi, ref2);
  const neg = LESU_LENSA.has(Lid);
  const pos = (v) => (clamp(v, lo, hi) - lo) / (hi - lo) * 100;
  const eff = effKode();
  $('#daftar').innerHTML = sek.slice().sort((a, b) => Ld.m(b) - Ld.m(a)).map((x) => {
    const m = Ld.m(x), a = pos(Math.min(m, asal)), b = pos(Math.max(m, asal));
    const ik = ikonURL && ikonURL[x.ikon] ? `<img src="${ikonURL[x.ikon]}" alt="">` : '<span class="ik"></span>';
    return `<button type="button" class="brs${x.kode === eff ? ' on' : ''}" data-kode="${x.kode}">${ik}<span>${esc(x.nama)}</span>
      <span class="v${neg && m < 0 ? ' turun' : ''}">${Ld.teks(x)}</span>
      <span class="trek"><i class="${neg && m < 0 ? 'neg' : ''}" style="left:${a.toFixed(1)}%;width:${Math.max(0.8, b - a).toFixed(1)}%"></i><b style="left:${pos(ref2).toFixed(1)}%"></b></span></button>`;
  }).join('');
  const nKecil = dio.adegan.filter((q) => q.kecil).length;
  $('#catatan').textContent = {
    porsi: 'Total PDRB ' + periodeKini() + ' ' + rp(u.prov.t25) + ' (ADHK 2022=100).' + (nKecil ? ' ' + nKecil + ' petak terkecil dibesarkan ke ukuran minimum agar terlihat.' : ''),
    tumbuh: 'Batang dipotong pada −10% dan +15%. Provinsi ' + sgn(u.prov.g) + ', Kalimantan ' + sgn(u.prov.nasG) + '.',
    sumber: 'Jumlah semua sumbangan = ' + sgn(u.prov.g) + ' (laju provinsi).',
    spesial: 'Garis tegak = LQ 1 (sama dengan rata-rata Kalimantan). Pembanding: nilai tambah 17 sektor agregat Kalimantan.',
    stabil: 'Garis tegak = volatilitas seluruh ekonomi provinsi ' + nf1.format(u.prov.vol) + '%.',
  }[Lid];
  // kartu sektor terpilih
  const se = sek.find((x) => x.kode === eff);
  const mini = [
    ['porsi', 'Nilai · porsi', nf1.format(se.v / 1000) + ' T · ' + pct(se.porsi), ''],
    ['tumbuh', 'Tumbuh riil', sgn(se.g), se.g < 0 ? 'turun' : ''],
    ['sumber', 'Sumbangan', pp(se.sumb), se.sumb < 0 ? 'turun' : ''],
    ['spesial', 'LQ vs Kalimantan', nf2.format(se.lq), ''],
    ['stabil', 'Volatilitas 5 thn', nf1.format(se.vol ?? 0) + '%', ''],
    ['', 'Tumbuh 5 tahun', sgn(se.g5 ?? 0), (se.g5 ?? 0) < 0 ? 'turun' : ''],
  ];
  $('#sektor-kartu').innerHTML = `<div class="kepala"><b>${esc(se.nama)}</b><span class="kecil">sektor terpilih · semua ukuran</span></div>
    <div class="mini-grid">${mini.map(([id, l, n, c]) => `<div class="mini${id === Lid ? ' aktif' : ''}"><span>${l}</span><b class="${c}">${n}</b></div>`).join('')}</div>`;
  // balon
  const sc = dio.adegan.find((q) => q.kode === eff);
  if (sc) {
    const n100 = Math.round(se.porsi);
    const lesu = sc.lajuTarget < 1;
    $('#balon').innerHTML = `<p>${esc(se.nama)}</p><p class="besar">${Ld.teks(se)}</p><p>petak ${n100 < 1 ? '< 1' : n100}% luas diorama${lesu ? ' · adegan melambat' : ''}</p>`;
    dio.balonSc = sc;
    // Visibilitas balon dikendalikan oleh posBalon() di render loop,
    // yang memvalidasi kategori aktif dan grace period `balonMulai`.
  } else {
    dio.balonSc = null;
    $('#balon').hidden = true;
  }
}
function gantiLensa(id) {
  $('#balon').hidden = true;
  if (id === S.lensa || !dio) return;
  S.lensa = id;
  warnaiDiorama();
  const rk = peringkatLensa(), now = performance.now();
  dio.adegan.forEach((sc) => { sc.lompat = now + rk.indexOf(sc.kode) * 90; });
  renderDioUI();
}
function pilihSektor(kode) {
  $('#balon').hidden = true;
  S.sektor = S.sektor === kode ? null : kode;
  warnaiDiorama();
  renderDioUI();
}

// ================= TRANSISI =================
const DUR = { masuk: 1400, kembali: 1250, terbang: 900, jeda: 1000 };
function masuk(nama) {
  if (S.fase !== 'peta') return;
  pilihProv(nama);
  S.hover = null;
  buangDiorama();
  dio = bangunDiorama(provBy(nama));
  S.sektor = null;
  S.kategori = 'pdrb'; S.katPilih = null;
  dio.grup.visible = true;
  warnaiDiorama();
  renderDioUI();
  const now = performance.now(), rk = peringkatLensa(), jeda = diam() ? 0 : DUR.jeda;
  dio.adegan.forEach((sc) => { sc.lahir = now + jeda + (diam() ? 0 : rk.indexOf(sc.kode) * 90); sc.lompat = 0; });
  dio.balonMulai = now + jeda + (diam() ? 0 : 17 * 90);
  dio.dari = { top: provBy(nama).grup.position.y, tebal: provBy(nama).mesh.scale.y };
  PROV.forEach((pr) => { if (pr.nama !== nama) { pr.mAtas.transparent = pr.mSisi.transparent = pr.mGaris.transparent = true; pr.mAtas.needsUpdate = pr.mSisi.needsUpdate = true; } });
  S.fase = 'masuk'; S.t0 = now;
  if (MULAI_GULIR.matches) aturAdegan();
  $('#peta').classList.add('redup-ui');
  const d = $('#dio'); d.hidden = false; d.classList.add('redup-ui');
  panggung.style.cursor = '';
  if (MULAI_GULIR.matches) scrollTo(0, 0);
  try { history.replaceState(null, '', '#' + encodeURIComponent(nama)); } catch (e) { /* file:// */ }
}
function kembali() {
  if (S.fase !== 'dio') return;
  S.fase = 'kembali'; S.t0 = performance.now();
  if (MULAI_GULIR.matches) { scrollTo(0, 0); aturAdegan(); }
  $('#dio').classList.add('redup-ui', 'keluar');
  $('#balon').hidden = true;
  dio.adegan.forEach((sc) => { sc.susut = S.t0; });
  PROV.forEach((pr) => { pr.grup.visible = true; });
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
}

function petaPosisi(pr, now, dt) { // tinggi & angkat provinsi di Beranda
  const p = diam() ? 1 : clamp((now - S.mulaiPeta - pr.delay) / 700);
  pr.tumbuh = p <= 0 ? 0 : keluarBalik(p);
  const on = pr.nama === S.pilih, hov = pr.nama === S.hover;
  const target = on ? 12 + 3 * (1 - Math.cos(now / 3000 * Math.PI * 2)) : hov ? 7 : 0;
  pr.lift = diam() ? target : lerp(pr.lift, target, 1 - Math.exp(-dt * 12));
  const h = Math.max(0.001, pr.H * pr.tumbuh);
  pr.mesh.position.y = -h; pr.mesh.scale.y = h;
  pr.grup.position.y = h + pxKeY(pr.lift, CAM_PETA);
  pr.grup.scale.set(1, 1, 1);
}

const warnaA = new THREE.Color(), warnaB = new THREE.Color();
function warnaPulau(pr, t) { // t: 0 = bata (terpilih di peta), 1 = warna pulau diorama
  pr.mAtas.color.copy(warnaA.set(BATA)).lerp(warnaB.set(PULAU_ATAS), t);
  pr.mSisi.color.copy(warnaA.set(BATA2)).lerp(warnaB.set(PULAU_SISI), t);
  pr.mGaris.color.copy(warnaA.set(0xFFFFFF)).lerp(warnaB.set(0xE4EDF6), t);
}
function pulauDiorama(pr, e, bob) { // e: 0 = posisi peta (dio.dari), 1 = posisi diorama
  const sc = lerp(1, dio.pl.k, e);
  const top = lerp(dio.dari.top, Y_DIO, e) + bob;
  const teb = lerp(dio.dari.tebal, dio.tebal, e);
  pr.grup.scale.set(sc, 1, sc);
  pr.grup.position.y = top;
  pr.mesh.position.y = -teb; pr.mesh.scale.y = teb;
}
function lainPudar(nama, o) {
  PROV.forEach((pr) => {
    if (pr.nama === nama) return;
    pr.mAtas.opacity = pr.mSisi.opacity = pr.mGaris.opacity = o;
    pr.grup.visible = o > 0.01;
    const h = Math.max(0.001, pr.H * pr.tumbuh * (0.2 + 0.8 * o)); // tenggelam sambil memudar
    pr.mesh.position.y = -h; pr.mesh.scale.y = h; pr.grup.position.y = h;
    pr.mesh.castShadow = o > 0.5;
  });
}

// ================= LOOP =================
let tPrev = performance.now();
const pusatPeta = [500, 190];
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - tPrev) / 1000); tPrev = now;
  if (!S.data) return;
  sinkronFilterTw();
  const el = now - S.t0;
  let tampilLabel = 0;

  if (S.fase === 'peta') {
    aturKamera(CAM_PETA); aturMatahari(...pusatPeta);
    PROV.forEach((pr) => petaPosisi(pr, now, dt));
    tampilLabel = 1;
  } else if (S.fase === 'masuk' || S.fase === 'dio' || S.fase === 'kembali') {
    const pr = dio.pr, rm = diam();
    let e, ePudar, eWarna, bob = 0;
    if (S.fase === 'masuk') {
      e = rm ? 1 : inOut(clamp(el / DUR.terbang));
      ePudar = rm ? 1 : clamp((el - 100) / 500);
      eWarna = rm ? 1 : clamp((el - 750) / 450);
      if (rm || el > 850) $('#dio').classList.remove('redup-ui');
      if (rm || el >= DUR.masuk) { S.fase = 'dio'; S.t0 = now; if (MULAI_GULIR.matches) aturAdegan(); }
    } else if (S.fase === 'dio') {
      e = 1; ePudar = 1; eWarna = 1;
      bob = rm ? 0 : pxKeY(5, dio.cam) * 0.5 * (1 - Math.cos(el / 6000 * Math.PI * 2));
    } else {
      e = rm ? 0 : 1 - inOut(clamp((el - 200) / 750));
      ePudar = rm ? 0 : 1 - clamp((el - 900) / 300);
      eWarna = rm ? 0 : 1 - clamp((el - 550) / 350);
      PROV.forEach((q) => { if (q !== pr) petaPosisi(q, now, dt); });
      if (rm || el >= DUR.kembali) selesaiKembali();
    }
    if (dio) {
      const k = campurKam(CAM_PETA, dio.cam, e);
      aturKamera(k);
      aturMatahari(lerp(pusatPeta[0], dio.cam.Tx, e), lerp(pusatPeta[1], dio.cam.Tz, e));
      lainPudar(pr.nama, 1 - ePudar);
      warnaPulau(pr, eWarna);
      pulauDiorama(pr, e, bob);
      dio.grup.position.y = Y_DIO + bob;
      if (S.kategori === 'pdrb') updateAdegan(now, dt);
      else { if (dio.katGrup) dio.katGrup.position.y = Y_DIO + bob; updateKategori(now); }
    }
  }
  if (labelNodes) updateLabel(tampilLabel);
  kepulan.mulai();
  if (dio) { scene.updateMatrixWorld(); dio.adegan.forEach((sc) => sc.isi.visible && sc.kepul(kepulan)); }
  kepulan.selesai();
  renderer.render(scene, cam);
  if (dio && S.fase === 'dio') posBalon(now);
}
function selesaiKembali() {
  const pr = dio.pr;
  buangDiorama();
  PROV.forEach((q) => {
    q.mAtas.opacity = q.mSisi.opacity = q.mGaris.opacity = 1;
    q.mAtas.transparent = q.mSisi.transparent = q.mGaris.transparent = false;
    q.mAtas.needsUpdate = q.mSisi.needsUpdate = true;
    q.grup.visible = true; q.mesh.castShadow = true;
  });
  warnaProv(pr, true);
  pr.mesh.position.y = 0;
  S.fase = 'peta';
  $('#dio').hidden = true;
  $('#dio').classList.remove('keluar');
  $('#peta').classList.remove('redup-ui');
  renderTop5(); renderKartu();
}

function updateAdegan(now, dt) {
  const rm = diam();
  dio.adegan.forEach((sc) => {
    // lahir dari tanah (easeOutBack), susut saat pulang, lompat saat ganti lensa
    let s = 1, y = 0;
    if (sc.susut) { const p = rm ? 1 : clamp((now - sc.susut) / 250); s = 1 - p * p; }
    else {
      const p = rm ? 1 : clamp((now - sc.lahir) / 750);
      s = p <= 0 ? 0 : 0.1 + 0.9 * keluarBalik(p);
      y = -18 * (1 - Math.min(1, s));
      if (sc.lompat && !rm) { const q = clamp((now - sc.lompat) / 500); if (q > 0 && q < 1) y += 10 * Math.sin(Math.PI * q); }
    }
    sc.isi.visible = s > 0.002;
    sc.isi.scale.set(Math.max(0.002, s), Math.max(0.002, s), Math.max(0.002, s));
    sc.isi.position.y = y;
    if (!rm) {
      sc.laju = lerp(sc.laju, sc.lajuTarget, 1 - Math.exp(-dt * 3));
      sc.waktu += dt * sc.laju;
    }
    sc.update(sc.waktu, rm ? 0 : dt * sc.laju);
  });
}

const balon = $('#balon');
function posBalon(now) {
  const sc = dio.balonSc;
  if (!sc || now < dio.balonMulai) { balon.hidden = true; return; }
  // dio.adegan = array `sc` sektor PDRB.
  // dio.katBars = array WRAPPER { it, sc, baseScale, t0 } kelompok Inflasi/Pangan.
  const dariPdrb = (dio.adegan || []).includes(sc);
  const dariKat = (dio.katBars || []).some((q) => q && q.sc === sc);
  const cocok = (S.kategori === 'pdrb' && dariPdrb) || (S.kategori !== 'pdrb' && dariKat);
  if (!cocok) { balon.hidden = true; return; }
  // Jangan tampilkan jika obyek sudah dilepas dari scene, tidak visible, atau skalanya ~0.
  if (!sc.root || !sc.root.parent || !sc.root.visible || sc.root.scale.x < 0.01) {
    balon.hidden = true; return;
  }
  // Pastikan juga grup induk (PDRB) visible saat kategori PDRB.
  if (S.kategori === 'pdrb' && dio.grup && !dio.grup.visible) {
    balon.hidden = true; return;
  }
  const p = new THREE.Vector3(0, sc.tinggi + 3, 0); // jauhkan hanya 3 unit dari puncak adegan
  sc.root.localToWorld(p);
  const [x, y] = keLayar(p.x, p.y, p.z);
  balon.hidden = false;
  balon.style.left = clamp(x, 180, 850).toFixed(1) + 'px';
  // minimum top hanya jika benar-benar dekat judul kiri-atas (y < 120), biarkan natural jika di bawah
  balon.style.top = (y < 120 ? 120 : y).toFixed(1) + 'px';
}

// ================= INTERAKSI =================
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function titikPanggung(ev) {
  const r = $('#kanvas').getBoundingClientRect();
  return [(ev.clientX - r.left) / skalaPanggung, (ev.clientY - r.top) / skalaPanggung];
}
function kena(ev) {
  const [x, y] = titikPanggung(ev);
  ndc.set(x / W * 2 - 1, -(y / H) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  if (S.fase === 'peta') {
    const h = ray.intersectObjects(PROV.map((p) => p.mesh), false)[0];
    return h ? h.object.userData.prov : null;
  }
  if (S.fase === 'dio') {
    if (S.kategori !== 'pdrb' && dio.katGrup) {
      const h = ray.intersectObjects(dio.katGrup.children, true).find((i) => i.object.userData.katKey);
      return h ? { kat: h.object.userData.katKey } : null;
    }
    const h = ray.intersectObjects(dio.grup.children, true).find((i) => i.object.userData.kode);
    return h ? h.object.userData.kode : null;
  }
  return null;
}
const kanvas = $('#kanvas');
kanvas.addEventListener('pointermove', (ev) => {
  if (!S.data) return;
  const k = kena(ev);
  kanvas.style.cursor = k ? 'pointer' : '';
  if (S.fase === 'peta') {
    const n = k ? k.nama : null;
    if (n !== S.hover) { S.hover = n; renderKartu(); }
  }
});
kanvas.addEventListener('pointerleave', () => { if (S.fase === 'peta' && S.hover) { S.hover = null; renderKartu(); } });
kanvas.addEventListener('click', (ev) => {
  if (!S.data) return;
  const k = kena(ev);
  if (S.fase === 'peta' && k) masuk(k.nama);
  else if (S.fase === 'dio' && k) { if (k.kat) pilihKat(k.kat); else pilihSektor(k); }
});
$('#top5').addEventListener('click', (ev) => { const b = ev.target.closest('[data-prov]'); if (b) pilihProv(b.dataset.prov); });
$('#terpilih').addEventListener('click', (ev) => { if (ev.target.closest('#tbl-masuk')) masuk(S.pilih); });
$('#tbl-peta').addEventListener('click', kembali);
$('#lensa').addEventListener('click', (ev) => {
  if (S.kategori !== 'pdrb') return; // lensa hanya berlaku untuk kategori PDRB
  const b = ev.target.closest('[data-lensa]');
  if (b) gantiLensa(b.dataset.lensa);
});
$('#pangan-jenis').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-jenis]');
  if (!b || b.dataset.jenis === S.panganJenis) return;
  S.panganJenis = b.dataset.jenis;
  S.katPilih = null;
  // bangun ulang grup pangan dengan data jenis yang dipilih
  hapusKatGrup(); bangunKatGrup(); warnaiKat(); renderDioUI();
});
$('#dio-kat').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-kat]');
  console.log('[diorama] #dio-kat click:', { target: ev.target.tagName, hasData: !!b, data: b && b.dataset.kat, fase: S.fase });
  if (b) gantiKategori(b.dataset.kat);
});
$('#daftar').addEventListener('click', (ev) => {
  const bk = ev.target.closest('[data-katkey]');
  if (bk) { pilihKat(bk.dataset.katkey); return; }
  const b = ev.target.closest('[data-kode]');
  if (b) pilihSektor(b.dataset.kode);
});
addEventListener('keydown', (ev) => { if (ev.key === 'Escape') kembali(); });

// ================= MULAI =================
const ambilData = fetch('data.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
// Filter triwulan: tombol per triwulan yang tersedia (mis. Tw-I 2026, Tw-II 2026).
// Pilihan mengubah KEY/LALU lalu menampilkan ulang seluruh diorama dan panel.
// Filter triwulan hanya tampil di beranda (fase 'peta'), tidak di tampilan per provinsi.
function sinkronFilterTw() {
  const w = document.getElementById('tw-filter');
  if (!w) return;
  // tampil di beranda (peta) dan saat pemuatan; sembunyi hanya saat masuk/di dalam provinsi
  const tampil = S.fase === 'peta' || S.fase === 'memuat';
  w.style.display = tampil ? 'flex' : 'none';
}
function labelTw(t) { return 'Tw-' + (Math.floor((parseInt(t.slice(5, 7), 10) - 1) / 3) + 1) + ' ' + t.slice(0, 4); }
// Label periode triwulan yang sedang dipilih (mis. "2026 Q1"), diturunkan dari KEY agar selalu sesuai filter.
function periodeKini() { return KEY ? KEY.slice(0, 4) + ' Q' + (Math.floor((parseInt(KEY.slice(5, 7), 10) - 1) / 3) + 1) : ''; }
function periodeLalu() { return LALU ? LALU.slice(0, 4) + ' Q' + (Math.floor((parseInt(LALU.slice(5, 7), 10) - 1) / 3) + 1) : ''; }
function pasangFilterTriwulan(d) {
  // hanya triwulan tahun 2026
  const daftar = (d.provinsi[0] && d.provinsi[0].sektor && Object.keys(d.provinsi[0].sektor).filter((k) => /^2026-\d{2}-\d{2}$/.test(k)).sort()) || [];
  console.log('[diorama] filter triwulan 2026:', daftar);
  if (!daftar.length) return;
  setTriwulan(daftar[daftar.length - 1]); // default: triwulan terakhir (sama dengan tab PDRB)
  const wadah = $('#tw-filter');
  wadah.innerHTML = daftar.map((t) => `<button type="button" role="tab" data-tw="${t}" class="${t === KEY ? 'on' : ''}">${labelTw(t)}</button>`).join('');
  sinkronFilterTw();
  wadah.onclick = (ev) => {
    const b = ev.target.closest('[data-tw]');
    if (!b || b.dataset.tw === KEY) return;
    setTriwulan(b.dataset.tw);
    wadah.querySelectorAll('[data-tw]').forEach((x) => x.classList.toggle('on', x.dataset.tw === KEY));
    if (S.fase === 'memuat') return;
    // bentuk peta (tinggi, peringkat, warna) dihitung ulang untuk triwulan baru
    try {
      bangunPeta(S.data);
      warnaProv(provBy(S.pilih), true);
      renderTop5(); renderKartu();
      if (dio) renderDioUI();
    } catch (e) { console.warn('segarkan gagal', e); }
  };
}
const ambilCat = fetch('diorama_data.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
Promise.all([ambilData, ambilCat]).then(([d, cat]) => {
  S.data = d;
  pasangFilterTriwulan(d);
  CAT = cat; window.__CATDBG = () => CAT; window.__ITEMKAT = () => { try { return itemKategori(); } catch(e){ return 'THROW:'+e.message; } }; console.log('[diorama] CAT loaded:', CAT ? Object.keys(CAT).join(',') : 'NULL');
  bangunPeta(d);
  warnaProv(provBy(S.pilih), true);
  siapLabel(); renderTop5(); renderKartu();
  panggung.classList.remove('memuat');
  S.fase = 'peta'; S.mulaiPeta = performance.now();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h && provBy(h)) { S.mulaiPeta -= 5000; requestAnimationFrame(() => masuk(h)); }
  setTimeout(() => { // ikon daftar sektor: render kecil tiap adegan sekali
    try {
      // ikon kategori Inflasi & Harga Pangan: satu adegan per kelompok/komoditas, dirender seperti ikon PDRB
      const kunciKat = [...new Set([...Object.values(IKON_KATEGORI.inflasi), ...Object.values(IKON_KATEGORI.pangan)])];
      ikonURL = { ...buatIkon([...d.sektor.map((s) => s.ikon), ...kunciKat]) };
      if (dio) renderDioUI();
    } catch (e) { console.warn('ikon gagal', e); }
  }, 400);
}).catch((e) => { $('#pesan').textContent = 'Data gagal dimuat (' + e.message + '). Jalankan lewat server statis, mis. python3 -m http.server.'; });
requestAnimationFrame(frame);
window.__pdrb = { S, PROV: () => PROV, cam, THREE, kepulan, dio: () => dio, masuk, kembali, gantiLensa, pilihSektor, gantiKategori, pilihKat, renderer }; // untuk uji otomatis
