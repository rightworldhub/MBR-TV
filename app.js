'use strict';
const $ = s => document.querySelector(s);
const NAMA = ['Imsak','Subuh','Terbit','Zuhur','Asar','Magrib','Isya'];
const FARDU = [1,3,4,5,6];
const KOL = ['subuh','zuhur','asar','magrib','isya'];
const HARI = ['Ahad','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const BULAN = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
const HIJ = ['Muharam','Safar','Rabiulawal','Rabiulakhir','Jumadilawal','Jumadilakhir','Rajab','Syakban','Ramadan','Syawal','Zulkaidah','Zulhijah'];
const AWAL = {csv:'',teks:'Jaga Akhlaq, Jaga Aqidah  Kuatkan Ukuwah, Kokohkan Jamaah',lat:-7.7956,lng:110.3695,tz:7,hijri:0,
  imsak:true,bunyi:true,jumat:30,pin:'1234',iht:[0,2,0,2,2,2,2],kor:[0,0,0,0,0,0,0],iq:[0,7,0,7,7,7,7],jadwal:{},sinkronPada:0,salat:{}};
const KUNCI = 'baiturrahman';
let S = structuredClone(AWAL), gagal = false, uji = 0, faseLalu = '', ac;

/* Penyimpanan: localStorage, dicadangkan ke IndexedDB */
const idb = () => new Promise((ok, no) => {
  const r = indexedDB.open(KUNCI, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function simpan() {
  try { localStorage.setItem(KUNCI, JSON.stringify(S)); } catch {}
  try { (await idb()).transaction('kv','readwrite').objectStore('kv').put(S,'s'); } catch {}
}
async function muat() {
  let d;
  try { d = JSON.parse(localStorage.getItem(KUNCI)); } catch {}
  if (!d) try {
    const db = await idb();
    d = await new Promise(ok => { const r = db.transaction('kv').objectStore('kv').get('s'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(); });
  } catch {}
  if (d) S = {...S, ...d};
}

/* Hisab posisi matahari */
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI, mod = (a,n) => ((a % n) + n) % n;
function matahari(jd) {
  const d = jd - 2451545, g = rad(357.529 + 0.98560028*d), q = mod(280.459 + 0.98564736*d, 360);
  const L = rad(q + 1.915*Math.sin(g) + 0.020*Math.sin(2*g)), e = rad(23.439 - 0.00000036*d);
  const ra = mod(deg(Math.atan2(Math.cos(e)*Math.sin(L), Math.cos(L)))/15, 24);
  return {dek: Math.asin(Math.sin(e)*Math.sin(L)), eqt: mod(q/15 - ra + 12, 24) - 12};
}
// tanggal: Date yang komponen UTC-nya = tanggal lokal
function hisab(tanggal) {
  const y = tanggal.getUTCFullYear(), m = tanggal.getUTCMonth(), h = tanggal.getUTCDate();
  const nol = Date.UTC(y,m,h), jd0 = nol/864e5 + 2440587.5, lat = rad(S.lat);
  const hitung = (arah, sudut, kira) => {
    let t = kira;
    for (let i = 0; i < 3; i++) {
      const {dek, eqt} = matahari(jd0 + (t - S.tz)/24);
      const zuhur = 12 + S.tz - S.lng/15 - eqt;
      if (!arah) { t = zuhur; continue; }
      const a = sudut ?? Math.atan(1/(1 + Math.tan(Math.abs(lat - dek))));
      const c = (Math.sin(a) - Math.sin(lat)*Math.sin(dek)) / (Math.cos(lat)*Math.cos(dek));
      t = zuhur + arah * deg(Math.acos(Math.max(-1, Math.min(1, c))))/15;
    }
    return t * 60;
  };
  const ufuk = rad(-50/60), fajar = rad(-18);
  const mnt = [0, hitung(-1,fajar,4), hitung(-1,ufuk,6), hitung(0,0,12), hitung(1,null,15), hitung(1,ufuk,18), hitung(1,fajar,19)];
  const hasil = mnt.map((v,i) => (i === 2 ? Math.floor(v) : Math.ceil(v)) + S.iht[i] + S.kor[i]);
  hasil[0] = hasil[1] - 10 + S.kor[0];
  return hasil.map(v => nol + (v - S.tz*60)*60000);
}

/* Data imam */
const iso = d => d.toISOString().slice(0,10);
function imamUntuk(d) {
  if (Object.keys(S.jadwal).length) return S.jadwal[iso(d)] || {};
  const n = ['Ust. Ahmad','Bpk. Hadi','Ust. Fauzan','Bpk. Slamet','Ust. Ridwan'], k = Math.floor(d/864e5);
  const o = {catatan:'Data contoh. Hubungkan Google Sheets di Pengaturan.', khatib_jumat:'Ust. H. Nur Hidayat'};
  KOL.forEach((c,i) => o[c] = n[(k+i) % n.length]);
  return o;
}
function bacaCSV(teks) {
  const baris = [[]]; let sel = '', kutip = false;
  teks = teks.replace(/^\uFEFF/,'').replace(/\r/g,'');
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) { if (c !== '"') sel += c; else if (teks[i+1] === '"') { sel += c; i++; } else kutip = false; }
    else if (c === '"') kutip = true;
    else if (c === ',' || c === '\n') { baris.at(-1).push(sel.trim()); sel = ''; if (c === '\n') baris.push([]); }
    else sel += c;
  }
  baris.at(-1).push(sel.trim());
  const kepala = baris.shift().map(x => x.toLowerCase());
  if (!kepala.includes('tanggal') || !kepala.includes('subuh')) throw Error('Kolom CSV tidak sesuai');
  const hasil = {};
  for (const b of baris) {
    const o = Object.fromEntries(kepala.map((k,i) => [k, b[i] || '']));
    if (/^\d{4}-\d{2}-\d{2}$/.test(o.tanggal)) hasil[o.tanggal] = o;
  }
  if (!Object.keys(hasil).length) throw Error('Tidak ada baris bertanggal YYYY-MM-DD');
  return hasil;
}
async function sinkron() {
  if (!S.csv) return 'Tautan CSV belum diisi.';
  if (!navigator.onLine) return 'Sedang offline. Data tersimpan tetap dipakai.';
  try {
    const u = new URL(S.csv); u.searchParams.set('_', Date.now());
    const r = await fetch(u, {cache:'no-store', signal: AbortSignal.timeout(15000)});
    if (!r.ok) throw Error('HTTP ' + r.status);
    S.jadwal = bacaCSV(await r.text()); S.sinkronPada = Date.now(); gagal = false;
    await simpan();
    return 'Jadwal imam diperbarui.';
  } catch (e) { gagal = true; return 'Gagal sinkron (' + e.message + '). Data lama tetap dipakai.'; }
}

/* Bunyi */
function beep(kali = 1) {
  if (!S.bunyi || !ac || ac.state !== 'running') return;
  for (let i = 0; i < kali; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i*0.6;
    o.frequency.value = 880; o.connect(g).connect(ac.destination);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.3, t+0.05); g.gain.exponentialRampToValueAtTime(0.001, t+0.45);
    o.start(t); o.stop(t+0.5);
  }
}
async function bukaSuara() {
  try { ac ||= new AudioContext(); await ac.resume(); } catch {}
  $('#suara').hidden = !S.bunyi || ac?.state === 'running';
}

/* Tampilan */
const dua = n => String(n).padStart(2,'0');
const lokal = ms => new Date(ms + S.tz*36e5);
const jamMenit = ms => { const d = lokal(ms); return dua(d.getUTCHours()) + ':' + dua(d.getUTCMinutes()); };
const durasi = dtk => (dtk >= 3600 ? dua(Math.floor(dtk/3600)) + ':' : '') + dua(Math.floor(dtk/60)%60) + ':' + dua(dtk%60);
const isi = (s, t) => { const e = $(s); if (e.textContent !== t) e.textContent = t; };
const el = (tag, teks, kelas) => Object.assign(document.createElement(tag), {textContent: teks, className: kelas || ''});

function hijriah(d) {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {timeZone:'UTC',day:'numeric',month:'numeric',year:'numeric'})
      .formatToParts(new Date(+d + S.hijri*864e5));
    const v = t => parseInt(p.find(x => x.type === t).value, 10);
    return `${v('day')} ${HIJ[v('month')-1]} ${v('year')} H`;
  } catch { return ''; }
}

let kunciGambar = '';
function gambar() {
  const kini = Date.now(), d = lokal(kini), hariIni = hisab(d);
  const zona = {7:'WIB',8:'WITA',9:'WIT'}[S.tz];
  let tgl = d, waktu = hariIni, next = FARDU.find(i => waktu[i] > kini);
  if (next === undefined) { tgl = new Date(+d + 864e5); waktu = hisab(tgl); next = 1; }
  const sebutan = (i, t) => i === 3 && t.getUTCDay() === 5 ? 'Jumat' : NAMA[i];

  const jam = `${dua(d.getUTCHours())}:${dua(d.getUTCMinutes())}:${dua(d.getUTCSeconds())}`;
  $('#jam').replaceChildren(jam, el('i', zona));
  isi('#masehi', `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`);
  isi('#hijri', hijriah(d));
  isi('#status', !navigator.onLine ? 'Mode Offline - Data Tersimpan'
    : gagal ? 'Online - Data Tersimpan' : S.sinkronPada ? 'Online - Tersinkron' : 'Online - Data Contoh');
  isi('#menuju', `Menuju ${sebutan(next,tgl)} pukul ${jamMenit(waktu[next])}`);
  isi('#sisa', durasi(Math.ceil((waktu[next]-kini)/1000)));

  const data = imamUntuk(tgl), jumat = tgl.getUTCDay() === 5;
  const kunci = JSON.stringify([waktu, next, data, S.imsak, iso(tgl)]);
  if (kunci !== kunciGambar) {
    kunciGambar = kunci;
    isi('#judulImam', iso(tgl) === iso(d) ? 'Imam Hari Ini' : 'Imam Besok');
    isi('#sorotLabel', 'Imam ' + sebutan(next,tgl));
    isi('#sorotNama', data[KOL[FARDU.indexOf(next)]] || 'Belum diisi');
    const baris = FARDU.map((i,n) => [sebutan(i,tgl), data[KOL[n]], i === next]);
    if (jumat) baris.push(['Khatib Jumat', data.khatib_jumat, next === 3]);
    $('#imam').replaceChildren(...baris.map(([a,b,x]) => {
      const r = el('div', '', x ? 'aktif' : ''); r.append(el('dt',a), el('dd', b || '—')); return r;
    }));
    isi('#catatan', data.catatan || '');
    $('#kartu').replaceChildren(...NAMA.map((n,i) => {
      if (i === 0 && !S.imsak) return '';
      const li = el('li', '', i === next ? 'aktif' : '');
      li.append(el('span', sebutan(i,tgl)), el('b', jamMenit(waktu[i])));
      return li;
    }));
  }
  alur(kini, d, hariIni);
}

function alur(kini, d, waktu) {
  let f = null;
  const daftar = FARDU.map(i => ({i, t: waktu[i]}));
  if (uji) daftar.unshift({i: 1, t: uji, iq: 70000});
  for (const {i, t, iq} of daftar) {
    const lewat = kini - t;
    if (lewat < 0) continue;
    const jumat = !iq && i === 3 && d.getUTCDay() === 5;
    const jeda = jumat ? S.jumat*60000 : iq || S.iq[i]*60000;
    if (lewat >= jeda + (jumat ? 0 : 30000)) continue;
    const sisa = Math.max(0, Math.ceil((jeda - lewat)/1000));
    const tahap = jumat ? 'jumat' : !sisa ? 'saf' : sisa <= 60 ? 'akhir' : 'iqomah';
    f = {i, t, tahap, sisa, nama: jumat ? 'Jumat' : NAMA[i]};
    break;
  }
  $('#layar').hidden = !f;
  if (!f) { faseLalu = ''; return; }
  isi('#lJudul', f.tahap === 'saf' ? 'Iqomah' : `Waktu Salat ${f.nama} Telah Tiba`);
  isi('#lAngka', f.tahap === 'jumat' ? jamMenit(kini) : durasi(f.sisa));
  isi('#lPesan', {jumat:'Mohon tenang dan simak khutbah', saf:'Luruskan dan Rapatkan Saf', akhir:'Bersiap iqomah', iqomah:'Menuju iqomah'}[f.tahap]);
  $('#layar').className = f.tahap === 'saf' || f.tahap === 'akhir' ? 'tegas' : '';
  const k = f.t + f.tahap;
  if (k !== faseLalu) { faseLalu = k; beep(f.tahap === 'saf' ? 3 : f.tahap === 'akhir' ? 2 : 1); }
}

function teksJalan() {
  document.querySelectorAll('#jalan span').forEach(s => s.textContent = S.teks);
  $('#jalan').style.animationDuration = Math.max(25, S.teks.length*0.35) + 's';
}

/* Pengaturan */
const F = $('#form').elements;
function isiForm() {
  for (const k of ['csv','teks','lat','lng','tz','hijri','jumat']) F[k].value = S[k];
  F.imsak.checked = S.imsak; F.bunyi.checked = S.bunyi; F.pinBaru.value = '';
  $('#tabel').replaceChildren(...NAMA.map((n,i) => {
    const tr = el('tr',''); tr.append(el('td',n));
    for (const [k,min,max] of [['iht',0,10],['kor',-30,30],['iq',1,30]]) {
      const td = el('td','');
      const boleh = k === 'kor' || (FARDU.includes(i));
      if (boleh) td.append(Object.assign(document.createElement('input'), {type:'number', name:k+i, min, max, value:S[k][i], required:true}));
      tr.append(td);
    }
    return tr;
  }));
}
function bukaPin() {
  if ($('dialog[open]')) return;
  $('#pin').value = ''; $('#pinSalah').textContent = ''; $('#dPin').showModal();
}
$('#gir').onclick = bukaPin;
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'p' && !$('dialog[open]')) { e.preventDefault(); bukaPin(); } });
$('#masuk').onclick = e => {
  e.preventDefault();
  if ($('#pin').value !== S.pin) { $('#pinSalah').textContent = 'PIN salah.'; return; }
  $('#dPin').close(); isiForm(); $('#pesan').textContent = ''; $('#dSet').showModal();
};
$('#form').onsubmit = async e => {
  e.preventDefault();
  if (S.csv !== F.csv.value.trim()) { S.sinkronPada = 0; gagal = false; if (!F.csv.value.trim()) S.jadwal = {}; }
  S.csv = F.csv.value.trim(); S.teks = F.teks.value.trim();
  for (const k of ['lat','lng','tz','hijri','jumat']) S[k] = Number(F[k].value);
  S.imsak = F.imsak.checked; S.bunyi = F.bunyi.checked;
  if (F.pinBaru.value) S.pin = F.pinBaru.value;
  for (const k of ['iht','kor','iq']) NAMA.forEach((n,i) => { if (F[k+i]) S[k][i] = Number(F[k+i].value); });
  cacheSalat(); await simpan(); teksJalan(); bukaSuara(); gambar();
  $('#pesan').textContent = 'Tersimpan. ' + await sinkron();
};
$('#sinkron').onclick = async () => { $('#pesan').textContent = 'Menyinkronkan…'; $('#pesan').textContent = await sinkron() + ' (Simpan dulu bila tautan baru diubah.)'; };
$('#tutup').onclick = () => $('#dSet').close();
$('#uji').onclick = () => { $('#dSet').close(); uji = Date.now(); };
$('#penuh').onclick = () => document.documentElement.requestFullscreen?.();
$('#ekspor').onclick = () => {
  const {pin, ...data} = S;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
  a.download = `cadangan-baiturrahman-${iso(lokal(Date.now()))}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#impor').onclick = () => $('#berkas').click();
$('#berkas').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!d.jadwal || !['iht','kor','iq'].every(k => d[k]?.length === 7) || typeof d.teks !== 'string') throw Error();
    for (const k in AWAL) if (k !== 'pin' && k in d) S[k] = d[k];
    await simpan(); teksJalan(); isiForm(); gambar();
    $('#pesan').textContent = 'Cadangan berhasil diimpor.';
  } catch { $('#pesan').textContent = 'File cadangan tidak valid.'; }
  e.target.value = '';
};

function cacheSalat() {
  const d = lokal(Date.now());
  S.salat = {};
  for (let n = 0; n < 7; n++) { const t = new Date(+d + n*864e5); S.salat[iso(t)] = hisab(t).map(jamMenit); }
}
async function jagaLayar() { try { await navigator.wakeLock?.request('screen'); } catch {} }

(async () => {
  await muat(); cacheSalat(); simpan(); teksJalan(); gambar();
  setInterval(gambar, 250);
  sinkron(); setInterval(sinkron, 30*60000);
  addEventListener('online', sinkron);
  addEventListener('pointerdown', bukaSuara);
  addEventListener('keydown', bukaSuara);
  bukaSuara(); jagaLayar();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { jagaLayar(); sinkron(); } });
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
