// danh-gia-bai.mjs — DANH GIA CHAT LUONG TUNG BAI (110 bai): ket hop (1) kiem tra DU LIEU bai hoc (khong can trinh duyet) va (2) ket qua QUET BO CUC
// cua che do san khau (quet-bai.mjs, JSON) -> bang tung bai + xep hang A/B/C + bao cao Markdown.
//
//   node tools/che-do/danh-gia-bai.mjs [--quet h=E:/.../quet-h-ca.json --quet s=E:/.../quet-s-ca.json] [--ra docs/chat-luong]
//        [--tuan-van-ban 90]   (nguong canh bao do dai nghia / giai thich)
//   Ket qua: <ra>/bao-cao-bai.md  +  <ra>/bai.json (du lieu tho tung bai)
//
// Du lieu (moi bai): id duy nhat, furigana cho tu co chu Han, nghia, anh minh hoa ton tai tren dia, tu vung khong anh, the bai tap (4 dap an,
// correctIndex hop le, dap an khong trung, co giai thich), vi du (token + nghia + id), hoi thoai (nhan vat co giong trong nhan-vat.json,
// anh chan dung ton tai, moi cau co nghia), do dai cuc doan (de canh bao rui ro bo cuc: tu qua dai, nghia qua dai, cau qua nhieu token).
// Xep hang: C = co loi du lieu NGHIEM TRONG hoac FAIL bo cuc; B = co canh bao du lieu / WARN bo cuc; A = sach.
import fs from 'node:fs';
import path from 'node:path';

const DU_AN = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const av = process.argv.slice(2);
const quet = {};
let RA = path.join(DU_AN, 'docs/chat-luong');
let NG_VAN = 90;
for (let i = 0; i < av.length; i++) {
  if (av[i] === '--quet') { const [k, f] = av[++i].split(/=(.*)/s); quet[k] = f; }
  else if (av[i] === '--ra') RA = av[++i];
  else if (av[i] === '--tuan-van-ban') NG_VAN = +av[++i];
}
fs.mkdirSync(RA, { recursive: true });

const CAP = [['kana', 'KANA'], ['n5', 'N5'], ['n4', 'N4'], ['n3', 'N3'], ['n2', 'N2'], ['n1', 'N1']];
const doc = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const co = (rel) => !!rel && fs.existsSync(path.join(DU_AN, rel));
const laHan = (s) => /[\u4e00-\u9fff\u3005]/.test(s || '');
const laKana = (s) => /^[\u3040-\u30ff\u30fc・]+$/.test(s || '');
const nv = doc(path.join(DU_AN, 'curriculum/nhan-vat.json'));
const tenNV = new Set();
nv.nhanVat.forEach((n) => [n.ten, n.ten_ja].concat(n.biDanh || []).forEach((x) => x && tenNV.add(String(x).trim())));
const coGiong = (speaker) => {
  const s = String(speaker || '').trim();
  if (tenNV.has(s)) return true;
  const m = s.match(/^(.*?)\s*[(（](.*)[)）]\s*$/);
  return !!m && (tenNV.has(m[1].trim()) || tenNV.has(m[2].trim()));
};

function danhGiaBai(cap, so, j) {
  const loi = [], canh = [];       // loi: nghiem trong; canh: canh bao
  const them = (ds, ma, mo, vd) => ds.push({ ma, mo, vd: vd || '' });
  const ids = new Map();
  const dem = (id, noi) => { if (!id) return; if (ids.has(id)) them(loi, 'ID-TRUNG', 'id trung: ' + id + ' (' + ids.get(id) + ' / ' + noi + ')'); else ids.set(id, noi); };
  const rc = { tuVung: 0, kanji: 0, mauCau: 0, viDu: 0, thoai: 0, baiTap: 0 };

  // ---- tu vung
  const vl = j.vocabList || [];
  rc.tuVung = vl.length;
  let khongAnh = 0, anhThieuFile = 0, maxTu = 0, maxNghia = 0, maxGhiChu = 0;
  vl.forEach((v) => {
    dem(v.id, 'vocab');
    const hien = v.kanji || v.word || '';
    if (!hien) them(loi, 'TV-RONG', 'tu vung khong co chu: ' + v.id);
    if (!v.meaningVi) them(loi, 'TV-NGHIA', 'tu vung thieu nghia: ' + hien);
    if (laHan(v.kanji) && !v.furigana) them(loi, 'TV-FURI', 'tu co chu Han thieu furigana: ' + v.kanji);
    if (!v.romaji) them(canh, 'TV-ROMAJI', 'tu vung thieu romaji: ' + hien);
    if (!v.imageUrl) khongAnh++; else if (!co(v.imageUrl)) { anhThieuFile++; them(loi, 'TV-ANH-MAT', 'anh khong ton tai: ' + v.imageUrl); }
    maxTu = Math.max(maxTu, Array.from(hien).length);
    maxNghia = Math.max(maxNghia, Array.from(v.meaningVi || '').length);
    maxGhiChu = Math.max(maxGhiChu, Array.from(v.accentNote || '').length);
  });
  const tiLeKhongAnh = vl.length ? khongAnh / vl.length : 0;
  if (tiLeKhongAnh > 0.5) them(canh, 'TV-KHONG-ANH', khongAnh + '/' + vl.length + ' tu vung khong co anh (> 50%: nhieu canh se dung bo cuc khong hinh)');
  if (maxNghia > NG_VAN) them(canh, 'TV-NGHIA-DAI', 'nghia dai nhat ' + maxNghia + ' ky tu (> ' + NG_VAN + ')');

  // ---- kanji
  const kl = j.kanjiList || [];
  rc.kanji = kl.length;
  kl.forEach((k) => {
    dem(k.id, 'kanji');
    if (!k.character) them(loi, 'KJ-RONG', 'kanji khong co ky tu: ' + k.id);
    if (!k.meaningVi) them(loi, 'KJ-NGHIA', 'kanji thieu nghia: ' + k.character);
    if (k.loai !== 'kana') {
      if (!k.hanViet) them(canh, 'KJ-HANVIET', 'kanji thieu Han Viet: ' + k.character);
      if (!(k.strokeCount > 0)) them(canh, 'KJ-NET', 'kanji thieu so net: ' + k.character);
      if (!(k.onyomi || []).length && !(k.kunyomi || []).length) them(canh, 'KJ-AMDOC', 'kanji thieu am doc: ' + k.character);
    }
  });

  // ---- mau cau + vi du
  let maxToken = 0, maxGiai = 0, thieuNghiaVD = 0;
  (j.slides || []).forEach((s) => {
    rc.mauCau++;
    if (!s.grammarFormula) them(loi, 'MC-CONGTHUC', 'mau cau thieu cong thuc: ' + (s.title || s.slideId));
    if (!s.explanation) them(canh, 'MC-GIAI', 'mau cau thieu giai thich: ' + (s.title || s.slideId));
    maxGiai = Math.max(maxGiai, Array.from(s.explanation || '').length);
    (s.examples || []).forEach((e) => {
      rc.viDu++;
      dem(e.id, 'example');
      const tk = e.tokens || [];
      if (!tk.length) them(loi, 'VD-RONG', 'vi du khong co token: ' + e.id);
      maxToken = Math.max(maxToken, tk.length);
      if (!e.meaningVi) thieuNghiaVD++;
      tk.forEach((t) => {
        dem(t.id, 'token');
        if (laHan(t.kanji) && !t.furigana) them(loi, 'VD-FURI', 'token chu Han thieu furigana: ' + t.kanji + ' (' + e.id + ')');
      });
    });
  });
  if (thieuNghiaVD) them(loi, 'VD-NGHIA', thieuNghiaVD + ' vi du thieu nghia tieng Viet');
  if (maxGiai > 420) them(canh, 'MC-GIAI-DAI', 'giai thich mau cau dai nhat ' + maxGiai + ' ky tu (> 420)');

  // ---- hoi thoai
  const dl = j.dialogue || [];
  rc.thoai = dl.length;
  const nvThieu = new Set();
  let maxTokThoai = 0;
  dl.forEach((d) => {
    dem(d.id, 'dialogue');
    if (!(d.tokens || []).length) them(loi, 'HT-RONG', 'cau thoai khong co token: ' + d.id);
    if (!d.meaningVi) them(loi, 'HT-NGHIA', 'cau thoai thieu nghia: ' + d.id);
    if (!coGiong(d.speaker)) nvThieu.add(d.speaker);
    if (d.avatarUrl && !co(d.avatarUrl)) them(canh, 'HT-ANH-MAT', 'chan dung khong ton tai: ' + d.avatarUrl);
    maxTokThoai = Math.max(maxTokThoai, (d.tokens || []).length);
    (d.tokens || []).forEach((t) => {
      dem(t.id, 'token');
      if (laHan(t.kanji) && !t.furigana) them(loi, 'HT-FURI', 'token chu Han thieu furigana: ' + t.kanji + ' (' + d.id + ')');
    });
  });
  nvThieu.forEach((s) => them(loi, 'HT-GIONG', 'nhan vat chua co giong co dinh trong nhan-vat.json: ' + s));

  // ---- bai tap
  const bl = j.exercises || [];
  rc.baiTap = bl.length;
  bl.forEach((q) => {
    dem(q.id, 'quiz');
    const o = q.options || [];
    if (o.length !== 4) them(loi, 'BT-DAPAN', 'bai tap ' + q.id + ' co ' + o.length + ' dap an (can 4)');
    if (!(q.correctIndex >= 0 && q.correctIndex < o.length)) them(loi, 'BT-DUNG', 'correctIndex ngoai pham vi: ' + q.id);
    if (new Set(o.map((x) => String(x).trim())).size !== o.length) them(loi, 'BT-TRUNG', 'dap an trung nhau: ' + q.id);
    if (!q.question) them(loi, 'BT-DE', 'bai tap thieu de: ' + q.id);
    if (!q.explanation) them(canh, 'BT-GIAI', 'bai tap thieu giai thich: ' + q.id);
    if (!q.hint) them(canh, 'BT-GOIY', 'bai tap thieu goi y: ' + q.id);
  });

  return { cap, so, tieuDe: j.title, dem: rc, khongAnhPct: Math.round(tiLeKhongAnh * 100), cucDoan: { tuDai: maxTu, nghiaDai: maxNghia, ghiChuAmDai: maxGhiChu, giaiDai: maxGiai, tokenMax: maxToken, tokenThoaiMax: maxTokThoai }, loi, canh };
}

// ---------------------------------------------------------------- doc du lieu
const bai = [];
for (const [dir, cap] of CAP) {
  const d = path.join(DU_AN, 'curriculum', dir);
  const fs_ = fs.readdirSync(d).filter((f) => /^\d+\.json$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
  for (const f of fs_) bai.push(danhGiaBai(cap, parseInt(f), doc(path.join(d, f))));
}

// ---------------------------------------------------------------- bo cuc (quet-bai JSON)
const khoaBai = (b) => `${b.cap}-${b.so}`;
const daQuet = {};  // che do -> Set('BAI@man') cac bai da quet (bai sach khong co trong vanDe)
const boCuc = {};   // che do -> bai -> man -> {fail, warn, chiTiet: Map ma -> so}
for (const [k, f] of Object.entries(quet)) {
  if (!fs.existsSync(f)) { console.error('khong co file quet:', f); continue; }
  const j = doc(f);
  boCuc[k] = {};
  daQuet[k] = new Set((Array.isArray(j.bai) ? j.bai : Object.values(j.bai || {})).map((r) => r.bai + '@' + r.man));
  for (const x of (j.vanDe || [])) {
    if (x.sev !== 'FAIL' && x.sev !== 'WARN') continue;
    const m = (boCuc[k][x.bai] = boCuc[k][x.bai] || {});
    const s = (m[x.man] = m[x.man] || { fail: 0, warn: 0, ct: {} });
    s[x.sev === 'FAIL' ? 'fail' : 'warn']++;
    const key = x.loai + (x.kind ? '/' + x.kind : '');
    s.ct[key] = (s.ct[key] || 0) + 1;
  }
}

// ---------------------------------------------------------------- xep hang + bao cao
const dsChe = Object.keys(quet);
for (const b of bai) {
  const bc = {};
  let failBC = 0, warnBC = 0;
  for (const k of dsChe) {
    bc[k] = boCuc[k][khoaBai(b)] || {};
    for (const m of Object.values(bc[k])) { failBC += m.fail; warnBC += m.warn; }
  }
  b.boCuc = bc;
  b.hang = (b.loi.length || failBC) ? 'C' : ((b.canh.length || warnBC) ? 'B' : 'A');
}
fs.writeFileSync(path.join(RA, 'bai.json'), JSON.stringify(bai, null, 1));

const dem = { A: 0, B: 0, C: 0 };
bai.forEach((b) => dem[b.hang]++);
const cell = (m, quet_) => (m ? `${m.fail}F/${m.warn}W` : (quet_ ? '0' : '-'));
const L = [];
L.push('# Per-lesson quality report', '');
L.push(`Generated by \`tools/che-do/danh-gia-bai.mjs\`. Lessons: **${bai.length}** · grade A (clean): **${dem.A}** · B (warnings only): **${dem.B}** · C (data errors or layout FAIL): **${dem.C}**.`, '');
L.push('**What is checked.** (1) *Data*: unique IDs, furigana for every kanji token, meanings, illustration files exist, 4 distinct answers per exercise with a valid correct index, every dialogue speaker has a fixed voice, extreme text lengths (layout risk). (2) *Layout*: the automatic stage sweep (`tools/che-do/quet-bai.mjs`) at 1440×900 and 390×844 for each stage style; columns show FAIL/WARN counts (`F` = fail, `W` = warn, `0` = clean, `-` = not swept).', '');
L.push('**Grades.** A = no data issue and no layout finding · B = warnings only · C = at least one data error or layout FAIL.', '');
const hdr = ['Lesson', 'Grade', 'Vocab', 'No-img %', 'Kanji', 'Patterns', 'Examples', 'Dialogue', 'Exercises', 'Data err', 'Data warn']
  .concat(dsChe.flatMap((k) => [`${k.toUpperCase()} 1440`, `${k.toUpperCase()} 390`]));
L.push('| ' + hdr.join(' | ') + ' |', '|' + hdr.map((_, i) => (i < 2 ? ':--' : '--:')).join('|') + '|');
for (const b of bai) {
  const row = [`${b.cap}-${b.so}`, b.hang, b.dem.tuVung, b.khongAnhPct, b.dem.kanji, b.dem.mauCau, b.dem.viDu, b.dem.thoai, b.dem.baiTap, b.loi.length, b.canh.length]
    .concat(dsChe.flatMap((k) => [cell(b.boCuc[k][1440], daQuet[k].has(khoaBai(b) + '@1440')), cell(b.boCuc[k][390], daQuet[k].has(khoaBai(b) + '@390'))]));
  L.push('| ' + row.join(' | ') + ' |');
}
L.push('', '## Findings by lesson', '');
for (const b of bai.filter((x) => x.hang !== 'A')) {
  L.push(`### ${b.cap}-${b.so} — grade ${b.hang}`, '');
  b.loi.slice(0, 12).forEach((x) => L.push(`- **ERROR** \`${x.ma}\` ${x.mo}`));
  b.canh.slice(0, 12).forEach((x) => L.push(`- warning \`${x.ma}\` ${x.mo}`));
  for (const k of dsChe) for (const [man, s] of Object.entries(b.boCuc[k])) {
    const ct = Object.entries(s.ct).map(([a, n]) => `${a}×${n}`).join(', ');
    L.push(`- layout ${k.toUpperCase()} @${man}: ${s.fail} FAIL, ${s.warn} WARN (${ct})`);
  }
  L.push('');
}
fs.writeFileSync(path.join(RA, 'bao-cao-bai.md'), L.join('\n'));
console.log(JSON.stringify({ bai: bai.length, hang: dem, ra: RA }));
