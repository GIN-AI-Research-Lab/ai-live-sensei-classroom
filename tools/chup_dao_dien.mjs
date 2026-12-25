// Chup bang anh bo cuc che do "AI dao dien" de xem bang mat: moi nhip x 8 bo cuc (moi o mot phong cach + mot kieu nhan).
//   node tools/chup_dao_dien.mjs <desktop|phone> <N5/1> <nhip,nhip,...> <thu muc anh>
// Anh: <co>-<cap><so>-<nhip>-<bo cuc>.jpg. Nhip = so thu tu, hoac ten loai (vocab, kanji, grammar-intro, example, kaiwa, quiz): lay nhip dau loai do.
import fs from 'node:fs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'desktop', bai = 'N5/1', nhip = 'vocab', ra = '.'] = process.argv.slice(2), [cap, so] = bai.split('/'), [W, H] = co === 'phone' ? [390, 844] : [1440, 900];
fs.mkdirSync(ra, { recursive: true });
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=ap-phich' });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  await t.ev(`jumpToLesson('${cap}',${so}),1`);
  await t.cho(`__lecture.plan().length>0`, 20000); await sleep(400);
  for (const n of nhip.split(',')) {
    const i = await t.ev(`(()=>{__lecture.firstBeat();const B=__lecture.beats();return /^\\d+$/.test('${n}')?+'${n}':B.findIndex((b,i)=>b.kind==='${n}'&&!b.isChapterStart&&i>0)})()`);
    await t.ev(`__cdAI.giuNguyen(true),__lecture.startFrom(${i}).then(()=>1)`);
    await t.cho(`SenseiCheDo.hienTai()==='ai'&&__lecture.index()===${i}&&!!__cdAI.st`, 12000);
    await sleep(200);
    const chiBC = (process.env.BC || '').split(',').filter(Boolean), CAP = (await t.ev(`Object.keys(SenseiDaoDien.BO_CUC).map((b,j)=>{const k=SenseiDaoDien.KIEU.filter(x=>x.boCuc.includes(b)).map(x=>x.id);return ${process.env.HET ? 'k.map(x=>[b,x])' : '[[b,k[j%k.length]]]'}}).flat()`)).filter(([b]) => !chiBC.length || chiBC.includes(b)), bc = CAP.map((x) => x[0]);   // BC=chu_doc,... chi cac bo cuc nay; HET=1: moi phong cach co bo cuc do
    for (let j = 0; j < bc.length; j++) {
      // moi o: phong cach khac nhau, nhan khoi thu 1..n khac nhau, kieu nhan luan phien
      await t.ev(`(()=>{const L=document.querySelector('.cd-lop[data-che-do="ai"]'),K=0;L.dataset.kieu='${CAP[j][1]}';L.dataset.nen=['chinh','diu','dao'][${j}%3];__cdAI.dung('${bc[j]}')})()`);
      await t.ev(`document.fonts.ready.then(()=>1)`); await sleep(120);
      await t.ev(`(()=>{__cdAI.dung('${bc[j]}');const h=__cdAI.st.hien,N=['khoanh','to_mau','khoanh','gach_chan'];__cdAI.nhan(h[${j}%h.length].id,N[${j}%4])})()`);
      await sleep(750);
      const { data } = await t.c.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      fs.writeFileSync(`${ra}/${co}-${cap}${so}-${n}-${String(j).padStart(2,'0')}${bc[j]}.jpg`, Buffer.from(data, 'base64'));
      if (!(await t.ev(`!!__cdAI.st&&__lecture.index()===${i}`))) break;
    }
  }
} catch (e) { console.log('HONG', String(e.stack || e).slice(0, 500)); process.exitCode = 1; } finally { await donDep(); }
process.exit();
