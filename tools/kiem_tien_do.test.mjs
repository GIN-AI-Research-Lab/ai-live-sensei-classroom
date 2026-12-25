// Kiem thu tai khoan + tien do tren Chrome that, voi server.py that (DB tam, KHONG doc .env, khong mo Gemini).
//   node tools/kiem_tien_do.test.mjs [--anh DIR]
import { moChrome, Trang, donDep, giet, sleep, congTrong } from './che-do/khung/cdp-lib.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const GOC = path.resolve(import.meta.dirname, '..');
const ANH = process.argv.includes('--anh') ? process.argv[process.argv.indexOf('--anh') + 1] : null;
const DB = fs.mkdtempSync('E:/sensei-tam/tmp/kiem-td-');
const cong = await congTrong(9760, 9799);
const PY = `import sys, socketserver
sys.path.insert(0, '.')
import server
server.read_env = lambda: {}
socketserver.ThreadingTCPServer.daemon_threads = True
socketserver.ThreadingTCPServer.request_queue_size = 128
socketserver.ThreadingTCPServer(('127.0.0.1', ${cong}), server.CORSAndMimeHandler).serve_forever()`;
const may = spawn('python', ['-c', PY], { cwd: GOC, stdio: 'ignore', windowsHide: true, env: { ...process.env, SENSEI_DB: path.join(DB, 'thu.db') } });
const goc = `http://127.0.0.1:${cong}`;
for (let i = 0; i < 50; i++) { try { if ((await fetch(goc + '/api/toi')).ok) break; } catch {} await sleep(200); }

let dat = 0, hong = 0;
const kt = (ten, ok, them) => { ok ? dat++ : hong++; console.log((ok ? 'DAT   ' : 'HONG  ') + ten + (ok ? '' : '  -> ' + JSON.stringify(them))); };
const chup = async (t, ten) => { if (ANH) { await sleep(350); await t.chup(path.join(ANH, ten + '.png')); } };
const chu = (t, sel) => t.ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ''`);
async function mo(w, h) {
  const ch = await moChrome({ w, h }), t = new Trang(ch.cdp, goc);
  await t.batDau(w, h);
  t.vao = async () => {
    await t.ev('window.__trangCu = 1');
    await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&taiKhoan&phongCach=mac-dinh' });
    await sleep(300);
    await t.cho(`!window.__trangCu && window.jumpToLesson && document.querySelectorAll('.lesson-card').length > 100 && !document.getElementById('taiKhoanBtn').classList.contains('hidden') && __phien().daBatTay`);
  };
  t.go = async (ten, v) => { await t.ev(`document.querySelector('.tk-hop [name=${ten}]').select()`); await t.c.send('Input.insertText', { text: v }); };
  await t.vao();
  return t;
}
const kho = (t) => t.ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('sensei_tien_do') || k === 'sensei_nguoi')))`).then(JSON.parse);

try {
  const [a, b] = await Promise.all([mo(1440, 900), mo(390, 844)]);

  // ---- khach hoc do
  kt('khach moi: chi cho bat dau (bang chu cai / N5 bai 1), co nut Dang nhap', /bảng chữ cái[^]*N5 bài 1/.test(await chu(a, '.hoc-tiep')) && /Đăng nhập/.test(await chu(a, '#taiKhoanBtn')));
  await a.ev(`jumpToLesson('N5', 2)`);
  await a.cho(`__lecture.state().total > 0`);
  const nhip = await a.ev(`__lecture.beats().findIndex(x => x.chapter === 'kanji') + 1`);
  await a.ev(`__lecture.startFrom(${nhip}).then(() => 1)`);
  kt('dang giang tu nhip chu Han', await a.cho(`__lecture.state().lectureState === 'PLAYING' && __lecture.index() >= ${nhip}`, 8000));
  const luu = JSON.parse((await kho(a)).sensei_tien_do || '{}')['N5-2'];
  kt('nho nhip vao may (khach)', luu && luu.nhip >= nhip && luu.tong > nhip, luu);
  await a.vao();
  kt('tai lai trang: dai Hoc tiep dung bai', /N5 · .*Bài 2|N5 · Bài 2/.test(await chu(a, '.hoc-tiep')), await chu(a, '.hoc-tiep'));
  await chup(a, '1-danh-sach-khach');
  await a.bam('[data-hoc-tiep]');
  kt('bam Hoc tiep: mo dung chuong Chu Han, nut "Học tiếp"', await a.cho(`document.body.dataset.tab === 'kanji' && /Học tiếp/.test(document.getElementById('autoLectureText').textContent)`, 8000), await chu(a, '#autoLectureBtn'));
  await chup(a, '2-mo-lai-bai');
  await a.bam('#autoLectureBtn');
  kt('giang tiep dung nhip cu, khong tu dau', await a.cho(`__lecture.state().lectureState === 'PLAYING' && __lecture.index() >= ${luu.nhip}`, 8000), await a.ev(`[__lecture.state().lectureState, __lecture.index(), __phien(), document.getElementById('autoLectureText').textContent, document.getElementById('toastHost').innerText, document.elementFromPoint(1200, 866).id]`));
  await a.bam('#autoLectureBtn');
  await a.bam('#tabVocabBtn');
  await a.ev(`jumpToLesson('N5', 2)`); await a.cho(`/Học tiếp/.test(document.getElementById('autoLectureText').textContent)`, 5000);
  await a.bam('#tabVocabBtn');
  kt('tu chon chuong khac: ve "Bắt đầu giảng bài"', await a.cho(`/Bắt đầu/.test(document.getElementById('autoLectureText').textContent)`, 3000));

  // ---- bai tap
  await a.ev(`document.getElementById('tabQuizBtn').click()`);
  await a.cho(`document.querySelectorAll('.qz-opt').length > 8`);
  await a.ev(`(() => { const e = __slideEngine.loader.getExercises('N5', 2); handleSelectOption(e[0].id, e[0].correctIndex, e[0].correctIndex); handleSelectOption(e[1].id, (e[1].correctIndex + 1) % 3, e[1].correctIndex); return 1; })()`);
  const cau = Object.values(JSON.parse((await kho(a)).sensei_tien_do)['N5-2'].cau).map((c) => c[0]).join('');
  kt('nho cau dung / sai', cau === '10', cau);

  // ---- dang ky, gop tien do khach
  await a.vao();
  kt('the bai: "đúng 1/10 câu"', /đúng 1\/10 câu/.test(await chu(a, '.lesson-card[data-level=N5][data-lesson="2"]')), await chu(a, '.lesson-card[data-level=N5][data-lesson="2"]'));
  // ---- on cau sai
  kt('dai "Ôn câu sai": dem 1 cau', /1 câu/.test(await chu(a, '[aria-label="Ôn câu sai"]')), await chu(a, '[aria-label="Ôn câu sai"]'));
  await chup(a, '2b-dai-on-cau-sai');
  const lucCu = JSON.parse((await kho(a)).sensei_tien_do)['N5-2'].luc;
  const [idSai, kDung] = await a.ev(`(async () => { const c = SenseiTienDo.cauSai()[0]; await __slideEngine.loader.ensureLessonLoaded(c.cap, c.so); return [c.id, __slideEngine.loader.getExercises(c.cap, c.so).find((e) => e.id === c.id).correctIndex]; })()`);
  await a.bam('[data-on-tap]');
  await a.cho(`document.querySelectorAll('.ot-hop .qz-opt').length > 1`, 8000);
  await a.bam(`[data-ot-chon="${(kDung + 1) % 2}"]`);
  kt('on: chon sai -> bao chua dung + giai thich, van con trong danh sach', await a.ev(`/Chưa đúng/.test(document.querySelector('.ot-kq').textContent) && SenseiTienDo.cauSai().length === 1`), idSai);
  await chup(a, '2c-on-chua-dung');
  await a.bam('[data-ot="tiep"]');
  await a.bam('[data-ot="lai"]');
  await a.cho(`document.querySelectorAll('.ot-hop .qz-opt:not(:disabled)').length > 1`, 8000);
  await a.bam(`[data-ot-chon="${kDung}"]`);
  await a.bam('[data-ot="tiep"]');
  kt('on: chon dung -> het cau sai', await a.ev(`/sửa hết/.test(document.querySelector('.ot-hop').textContent) && SenseiTienDo.cauSai().length === 0`), await chu(a, '.ot-hop'));
  await a.bam('.ot-hop .tk-hang [data-ot="dong"]');
  kt('on xong: dai bien mat, thu tu "Học tiếp" giu nguyen', await a.cho(`!document.querySelector('[data-on-tap]') && !document.querySelector('.ot-hop').open`, 3000) && JSON.parse((await kho(a)).sensei_tien_do)['N5-2'].luc === lucCu);

  await a.bam('#taiKhoanBtn');
  await a.bam('[data-tk="dang-ky"]');
  await chup(a, '3-tao-tai-khoan');
  await a.go('ten', 'hoc_vien'); await a.go('moi', 'ngan');
  await a.bam('.tk-gui');
  kt('mat khau ngan: bao loi ngay trong hop', await a.cho(`/8 ký tự/.test((document.querySelector('.tk-loi') || {}).textContent)`, 5000));
  await a.go('moi', 'dai-hon-tam');
  await a.bam('.tk-gui');
  kt('dang ky xong: nut hien ten', await a.cho(`!document.querySelector('.tk-hop').open && /hoc_vien/.test(document.getElementById('taiKhoanBtn').textContent)`, 8000), await chu(a, '.tk-loi'));
  await a.cho(`SenseiTienDo._t.ban === 0`, 5000);
  const k1 = await kho(a);
  kt('tien do khach da chuyen vao tai khoan', !k1.sensei_tien_do && Object.keys(k1).some((k) => /^sensei_tien_do:\d+$/.test(k)), Object.keys(k1));

  // ---- may thu hai (dien thoai)
  await b.bam('#taiKhoanBtn');
  await b.go('ten', 'hoc_vien'); await b.go('mk', 'sai-mat-khau');
  await chup(b, '4-dang-nhap-dien-thoai');
  await b.bam('.tk-gui');
  kt('sai mat khau: bao loi', await b.cho(`/không đúng/.test((document.querySelector('.tk-loi') || {}).textContent)`, 8000));
  await b.go('mk', 'dai-hon-tam');
  await b.bam('.tk-gui');
  kt('dien thoai dang nhap: thay bai hoc do cua may kia', await b.cho(`/Bài 2/.test((document.querySelector('.hoc-tiep') || {}).textContent)`, 8000));
  await chup(b, '5-danh-sach-dien-thoai');
  const tran = await b.ev(`document.documentElement.scrollWidth > innerWidth || document.getElementById('pickerBody').scrollWidth > document.getElementById('pickerBody').clientWidth`);
  kt('dien thoai: khong tran ngang', !tran);

  // ---- hoc xong tren dien thoai -> may kia thay
  await b.ev(`SenseiTienDo.ghiXong('N5', 2); SenseiTienDo._t.gui()`);
  await b.cho(`SenseiTienDo._t.ban === 0`, 5000);
  await a.vao();
  kt('may kia thay "Đã học xong", goi y bai ke tiep', await a.cho(`/Đã học xong/.test(document.querySelector('.lesson-card[data-level=N5][data-lesson="2"]').textContent) && document.querySelector('.hoc-tiep [data-hoc-tiep]').dataset.hocTiep === 'N5-3'`, 5000));

  // ---- Esc chi dong hop; dang xuat
  await a.bam('#taiKhoanBtn');
  await chup(a, '6-tai-khoan');
  await a.c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await a.c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  kt('Esc dong hop tai khoan, danh sach bai con mo', await a.ev(`!document.querySelector('.tk-hop').open && !document.getElementById('lessonPicker').classList.contains('hidden')`));
  await a.bam('#taiKhoanBtn');
  await a.bam('[data-tk="ra"]');
  await a.cho(`/Đăng nhập/.test(document.getElementById('taiKhoanBtn').textContent)`, 5000);
  kt('dang xuat: may khong con tien do cua nguoi truoc', !Object.keys(await kho(a)).length, await kho(a));

  // ---- phien bi huy tu xa
  await b.ev(`fetch('/api/dang-xuat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(() => SenseiTienDo.ghiNhip('N5', 3, 4, 80)).then(() => SenseiTienDo._t.gui())`);
  kt('phien het han giua chung: bao va ve trang thai khach', await b.cho(`!SenseiTienDo._t.nguoi && /hết hạn/.test(document.getElementById('toastHost').textContent)`, 5000));

  const loi = [...a.loi(), ...b.loi()].filter((x) => !/favicon|env\.js|40[01]|fonts\.g/.test(x.text));
  kt('khong co loi console', !loi.length, loi.slice(0, 4));
} catch (e) { kt('khong co ngoai le', false, String(e.stack || e).slice(0, 600)); }
finally { await donDep(); await giet(may.pid); await sleep(300); fs.rmSync(DB, { recursive: true, force: true }); }
console.log(`\n${dat}/${dat + hong} dat`);
process.exit(hong ? 1 : 0);
