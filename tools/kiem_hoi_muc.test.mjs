// Cau hoi cua hoc vien ung voi muc nao cua bai (js/hoi-bai.js timMuc). Khong can trinh duyet, ~1 giay.
//   node tools/kiem_hoi_muc.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
const w = { document: { body: { dataset: {} } }, performance, setInterval, clearInterval, setTimeout, clearTimeout, console };
w.window = w;
vm.runInNewContext(fs.readFileSync(new URL('../js/hoi-bai.js', import.meta.url), 'utf8'), w);
const H = w.SenseiHoiBai;
function keHoach(lv, so) {   // cung thu tu voi buildLecturePlan (js/app.js)
  const l = JSON.parse(fs.readFileSync(new URL(`../curriculum/${lv}/${so}.json`, import.meta.url), 'utf8')), ds = [];
  const add = (b) => { b.index = ds.length; ds.push(b); };
  (l.vocabList || []).forEach((d) => add({ chapter: 'vocab', kind: 'vocab', targetId: d.id, data: d }));
  (l.kanjiList || []).forEach((d) => add({ chapter: 'kanji', kind: 'kanji', targetId: d.id, data: d }));
  (l.slides || []).forEach((d, i) => { add({ chapter: 'grammar', kind: 'grammar-intro', subIndex: i, targetId: null, data: d }); (d.examples || []).forEach((e) => add({ chapter: 'grammar', kind: 'example', subIndex: i, targetId: e.id, data: e })); });
  if ((l.dialogue || []).length) { add({ chapter: 'kaiwa', kind: 'kaiwa-intro', data: l.dialogue }); add({ chapter: 'kaiwa', kind: 'kaiwa-run', data: l.dialogue }); }
  (l.dialogue || []).forEach((d) => add({ chapter: 'kaiwa', kind: 'kaiwa', targetId: d.id, data: d }));
  (l.exercises || []).forEach((d) => add({ chapter: 'quiz', kind: 'quiz', targetId: 'card-' + d.id, data: d }));
  return ds;
}
const A = keHoach('n5', 14), K = keHoach('kana', 1), C = keHoach('n2', 3);
const cau = (d) => d.tokens.map((t) => t.text || t.kanji).join('');
const vd = A.filter((b) => b.kind === 'example'), th = A.filter((b) => b.kind === 'kaiwa');
// [cau hoi, ds, dang o nhip, muc mong doi (null = khong mo gi), Sensei noi?]
const DS = [
  ['買います nghĩa là gì vậy sensei', A, 5, 'voc-n5-14-1'],
  ['かいます khác gì với 作ります', A, 0, 'voc-n5-14-8|voc-n5-14-1'],
  ['kaimasu là gì', A, 5, 'voc-n5-14-1'],
  ['từ machimasu dùng thế nào', A, 5, 'voc-n5-14-2'],
  ['thể て của 待ちます là gì', A, 0, 'voc-n5-14-2'],
  ['買って là gì ạ', A, 6, 'voc-n5-14-1'],
  ['"giúp đỡ" tiếng Nhật nói sao', A, 0, 'voc-n5-14-16'],
  ['kết hôn nói thế nào', A, 0, 'voc-n5-14-17'],
  ['chữ hán 待 viết thế nào', A, 0, 'kan-n5-14-1'],
  ['chữ ĐÃI có mấy nét', A, 3, 'kan-n5-14-1'],
  ['chữ hán thứ 2 đọc sao', A, 0, A.filter((b) => b.kind === 'kanji')[1].targetId],
  ['từ thứ 3 là gì', A, 0, 'voc-n5-14-3'],
  ['câu 2 bài tập sao lại chọn vậy', A, 0, A.filter((b) => b.kind === 'quiz')[1].targetId],
  ['câu thoại 3 nghĩa là gì', A, 0, th[2].targetId],
  ['mẫu 2 em chưa hiểu', A, 0, 'n5-l14-s2'],
  ['ba nhóm động từ tiếng nhật phân biệt sao', A, 0, 'n5-l14-s1'],
  [`${cau(vd[1].data)} dịch là gì`, A, 0, vd[1].targetId],
  [`${cau(th[0].data)} dịch là gì`, A, 0, th[0].targetId],
  ['chữ あ viết mấy nét', K, 3, 'kana-1-1'],
  ['っこない dùng khi nào', C, 0, C.find((b) => b.kind === 'grammar-intro').data.slideId],
  // khong noi toi muc nao: giu nguyen khung
  ['em chưa hiểu, giảng lại giúp em', A, 5, null],
  ['sao phải làm như vậy ạ', A, 5, null],
  ['chỗ này là sao', A, 5, null],
  ['mai trời có mưa không', A, 5, null],
  ['học bao lâu thì đến được trình độ nói chuyện', A, 5, null],
  ['tiếng Nhật có khó không', A, 5, null],
  ['hôm nay mình học tới đâu rồi', A, 5, null],
  // ban ghi cua Sensei
  ['À, 買います nghĩa là mua nha.', A, 9, 'voc-n5-14-1', true],
  ['Câu hỏi hay đó, để mình giải thích nhé.', A, 9, null, true],
];
let hong = 0;
for (const [q, ds, dau, muon, s] of DS) {
  const r = H.timMuc(q, ds, dau, !!s), id = r && (r.nhip.targetId || r.nhip.data.slideId);
  if (muon ? !muon.split('|').includes(id) : r) { hong++; console.log('HONG', q, '->', id, r && r.diem, 'mong', muon); }
}
const kt = (d, t) => { if (!d) { hong++; console.log('HONG', t); } };
kt(H.theoId('voc-n5-14-3', A).index === 2, 'theoId tu'); kt(H.theoId('st-kan-n5-14-1', A).kind === 'kanji', 'theoId st-'); kt(H.theoId('n5-l14-s2', A).kind === 'grammar-intro', 'theoId slide'); kt(!H.theoId('khong-co', A), 'theoId la');
console.log(hong ? `HONG ${hong}` : `DAT ${DS.length + 4}`); process.exit(hong ? 1 : 0);
