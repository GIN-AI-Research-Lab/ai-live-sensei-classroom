// Kiem thu cach noi cua Sensei (js/tinh-cach.js) tren Chrome that, KHONG mo Gemini:
// bat goi setup + moi loi nhac cua app, soat xung ho; menu; vao phien moi khi doi; nhan nut + meo tren dien thoai.
//   node tools/kiem_tinh_cach.test.mjs [--anh DIR]
import { moServer, moChrome, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
import path from 'node:path';

const ANH = process.argv.includes('--anh') ? process.argv[process.argv.indexOf('--anh') + 1] : null;
let dat = 0, hong = 0;
const kt = (ten, ok, them) => { ok ? dat++ : hong++; console.log((ok ? 'DAT   ' : 'HONG  ') + ten + (ok ? '' : '  -> ' + JSON.stringify(them)?.slice(0, 600))); };
const THO = String.raw`(?<![\p{L}])(mày|tao|đm|vl|vãi|óc chó)(?![\p{L}])`;
const goc = await moServer();

async function mo(w, h) {
  const ch = await moChrome({ w, h }), t = new Trang(ch.cdp, goc);
  await t.batDau(w, h);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=mac-dinh' });
  await t.cho(`window.jumpToLesson && document.querySelectorAll('.lesson-card').length > 100 && __phien().daBatTay`, 20000);
  // ghi moi goi app gui toi "Gemini" (client mo phong)
  await t.ev(`(() => { window.__goi = []; const g = GeminiLiveClient.prototype._nhan; GeminiLiveClient.prototype._nhan = function (s) { __goi.push(String(s)); return g.call(this, s); }; return 1; })()`);
  t.setup = () => t.ev(`(() => { let g = ''; const c = Object.create(Object.getPrototypeOf(GeminiLiveClient.prototype)); Object.assign(c, { model: 'models/gemini-4-live', voiceName: 'x', thinkingBudget: 0, dungQuanLyPhien: true, onLog() {} }); c.sendSetup({ readyState: 1, send: (s) => { g = s; } }); return g; })()`);
  return t;
}
const chup = async (t, ten) => { if (ANH) { await sleep(400); await t.chup(path.join(ANH, ten + '.png')); } };

try {
  const [a, b] = await Promise.all([mo(1440, 900), mo(390, 844)]);
  const nhac = (g) => JSON.parse(g).setup.systemInstruction.parts[0].text;

  const s1 = await a.setup(), n1 = nhac(s1);
  const the = n1.replace('TUYỆT ĐỐI KHÔNG xưng hô "tao/mày"', '');
  kt('mac dinh: nhe nhang', await a.ev(`SenseiTinhCach.dang() === 'nhe-nhang'`));
  kt('setup mac dinh: khong may/tao, khong tuc', !new RegExp(THO, 'iu').test(the) && /xưng "mình"|Xưng "mình"/.test(n1), the.match(new RegExp('.{40}' + THO + '.{20}', 'iu'))?.[0]);
  kt('setup mac dinh: khong o trong chua dien, giu phan day hoc', !/undefined|\$\{/.test(n1) && /Pitch Accent/.test(n1) && /QUY TẮC BẮT BUỘC VỀ NHỊP GIẢNG/.test(n1) && /GIƠ TAY/.test(n1));

  // moi nhip cua ba bai (nhap mon, N5, N3): loi nhac app gui di
  await a.ev(`jumpToLesson('N5', 1)`); await a.cho(`__lecture.state().total > 0`, 10000);
  await a.ev(`__lecture.startFrom(0).then(() => 1)`);
  await a.cho(`__goi.some((g) => /MỞ BÀI — /.test(g))`, 10000);
  const loi = await a.ev(`__goi.filter((g) => new RegExp(${JSON.stringify(THO)}, 'iu').test(g)).map((g) => g.slice(0, 200))`);
  kt('loi nhac luc giang: khong may/tao', !loi.length, loi);

  // ---- menu + doi giua buoi
  await a.bam('#cheDoBtn');
  await chup(a, '1-menu');
  kt('menu: dang chon Nhe nhang', await a.ev(`document.querySelector('[data-noi="nhe-nhang"]').getAttribute('aria-checked') === 'true'`));
  await a.ev(`(() => { const p = GeminiLiveClient.prototype; window.__lm = 0; const h = p.handover; p.handover = function () { __lm++; return h.call(this); }; return 1; })()`);
  await a.bam('[data-noi="ca-khia"]');
  kt('chon Ca khia: danh dau + nho lai', await a.ev(`document.querySelector('[data-noi="ca-khia"]').getAttribute('aria-checked') === 'true' && localStorage.sensei_tinh_cach === 'ca-khia'`));
  await chup(a, '1b-menu-ca-khia');
  kt('doi giua buoi: vao phien moi sau luot dang noi, bai giang van chay', await a.cho(`__lm === 1 && __lecture.state().lectureState === 'PLAYING'`, 60000), await a.ev(`[__lm, __lecture.state().lectureState]`));
  const i0 = await a.ev('__lecture.index()');
  kt('sau khi doi: giang tiep sang muc sau', await a.cho(`__lecture.index() > ${i0}`, 60000));
  const n2 = nhac(await a.setup());
  kt('setup ca khia: giu nguyen giong cu', /GenZ bố láo/.test(n2) && /Mặc định xưng "tao"/.test(n2) && /ĐƯỢC PHÉP CHỬI/.test(n2) && !/undefined|\$\{/.test(n2));

  const doMeo = () => b.ev(`(async () => { const ra = []; const h = [...document.querySelectorAll('body > div[aria-hidden="true"]')].find((e) => e.querySelector('canvas') && e.style.position === 'fixed' && e.style.zIndex === '3'); if (!h) return ['khong thay meo']; for (let i = 0; i < 25; i++) { ra.push(h.style.opacity || '1'); await new Promise((r) => setTimeout(r, 100)); } return ra; })()`);
  // ---- cham bai tap: loi soan san va giao dien theo cach noi
  const lamSai = async (n) => {
    await b.ev(`(() => { const e = __slideEngine.loader.getExercises('N5', 1)[${n}]; handleSelectOption(e.id, (e.correctIndex + 1) % e.options.length, e.correctIndex); return 1; })()`);
    await b.cho(`document.querySelectorAll('.qz-fb-loi').length > ${n}`, 8000);
    return b.ev(`[...document.querySelectorAll('.qz-fb')].at(-1).innerText`);
  };
  await b.ev(`jumpToLesson('N5', 1)`); await b.cho(`__lecture.state().total > 0`, 10000);
  await chup(b, '2-dien-thoai-tu-vung');
  const nhan = await b.ev(`['raiseHandBtn', 'boardToggleBtn', 'chatToggleBtn'].map((i) => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return [getComputedStyle(e, '::after').content, r.width >= 40 && r.height >= 40 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1]; })`);
  kt('dien thoai: ba nut co nhan chu, du to, khong tran', nhan.map((x) => x[0]).join() === '"Hỏi","Bảng","Nhắn"' && nhan.every((x) => x[1]), nhan);
  const day = await b.ev(`['raiseHandBtn', 'boardToggleBtn', 'chatToggleBtn'].map((i) => Math.round(document.querySelector('#' + i + ' > i').getBoundingClientRect().top))`);
  kt('dien thoai: bieu tuong ba nut thang hang', new Set(day).size === 1, day);
  await b.ev(`document.getElementById('tabQuizBtn').click()`);
  await b.cho(`document.querySelectorAll('.qz-opt').length > 8`, 8000);
  const nx = [await lamSai(0), await lamSai(1), await lamSai(2)];
  kt('cham sai 3 cau: nhe nhang', nx.every((x) => !new RegExp(THO, 'iu').test(x) && !/cà khịa|bốc hỏa/i.test(x)) && /Chậm lại một chút/.test(nx[2]), nx);
  await sleep(900);
  await chup(b, '3-dien-thoai-cham-sai');
  const cheChu = await doMeo();
  kt('dien thoai: meo bieu cam sau khi cham khong che loi giai thich', cheChu.at(-1) === '0', cheChu);
  await b.ev(`SenseiTinhCach.dat('ca-khia')`);
  const nx4 = await lamSai(3);
  kt('cham sai khi bat ca khia: nhu cu', /bốc hỏa/.test(nx4), nx4);

  // ---- meo tren dien thoai: nghi ma de len noi dung thi an han
  await b.ev(`SenseiTinhCach.dat('nhe-nhang')`);
  const oQuiz = await doMeo();
  await b.ev(`document.getElementById('tabVocabBtn').click()`); await sleep(1200);
  const oTu = await doMeo();
  kt('dien thoai: meo nghi khong mo .35 de len chu (bai tap, tu vung)', [...oQuiz, ...oTu].every((x) => x === '0' || x === '1') && [...oQuiz, ...oTu].includes('0'), [oQuiz, oTu]);
  const lc = [...a.loi(), ...b.loi()].filter((x) => !/favicon|env\.js|40[01]|fonts\.g/.test(x.text));
  kt('khong co loi console', !lc.length, lc.slice(0, 4));
} catch (e) { kt('khong co ngoai le', false, String(e.stack || e).slice(0, 600)); }
finally { await donDep(); }
console.log(`\n${dat}/${dat + hong} dat`);
process.exit(hong ? 1 : 0);
