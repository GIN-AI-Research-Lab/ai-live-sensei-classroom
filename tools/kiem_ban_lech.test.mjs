// Tab mo tu truoc luc deploy: js/dao-dien.js ban cu + js/che-do/ai.js ban moi. Che do phai tu nap lai cho khop, khong de canh mo bai nam duoi chu,
// khong roi ve giao dien mac dinh. Kem: chuyen canh loi giua chung van dung canh sach; dong moi tai lai hien khi tep tren may chu doi.
//   node tools/kiem_ban_lech.test.mjs [lech|loi|bao]      (moi phan ~40 giay, chay song song duoc)
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const phan = process.argv[2] || 'lech';
let hong = 0, dat = 0;
const kt = (d, ten, them) => { if (d) dat++; else { hong++; console.log('HONG ' + ten, them || ''); } };
try {
  const goc = await moServer(process.env.GOC || undefined), c = await moChrome({ w: 393, h: 700 }), t = new Trang(c.cdp, goc);
  await t.batDau(393, 700);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&banMoi' + (phan === 'loi' ? '&phongCach=ai&kieuAI=dem' : '&kieuAI=dem') });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  if (phan === 'bao') {
    await t.cho(`!!(window.SenseiBanMoi&&SenseiBanMoi.goc)`, 12000);
    kt(!(await t.ev(`SenseiBanMoi.hoi()`)) && !(await t.ev(`!!document.querySelector('.ban-moi')`)), 'khong doi thi khong bao');
    await t.ev(`(()=>{SenseiBanMoi.goc[2]='cu';document.body.classList.add('dang-giang');return SenseiBanMoi.hoi()})()`);
    kt(!(await t.ev(`!!document.querySelector('.ban-moi')`)), 'dang giang thi khong chen');
    await t.ev(`(document.body.classList.remove('dang-giang'),1)`); await sleep(200);
    const o = await t.ev(`(()=>{const e=document.querySelector('.ban-moi');if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.right,innerWidth,e.scrollWidth-e.clientWidth]})()`);
    kt(o && o[0] >= 0 && o[1] <= o[2] && o[3] <= 0, 'dong bao hien, vua man', JSON.stringify(o));
    if (process.argv[3]) { const { data } = await t.c.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); (await import('node:fs')).writeFileSync(process.argv[3], Buffer.from(data, 'base64')); }
  } else {
    if (phan === 'lech') {
      await t.ev(`(()=>{const D=SenseiDaoDien;delete D.BAN;D.KIEU.forEach(k=>{delete k.boCuc;delete k.chuyen});D.cu=1;D.baiSau=()=>'bai sau';return SenseiCheDo.chon('ai')})()`);
      await t.cho(`SenseiDaoDien.BAN>0&&!SenseiDaoDien.cu`, 5000);
      kt(await t.ev(`SenseiDaoDien.BAN>0&&SenseiDaoDien.baiSau()==='bai sau'`), 'nap lai dao-dien.js cho khop, giu ten bai sau');
    }
    await t.ev(`jumpToLesson('N5',14),1`); await t.cho(`__lecture.plan().length>0`, 20000); await sleep(300);
    if (phan === 'loi') await t.ev(`(()=>{const k=SenseiDaoDien.KIEU.find(x=>x.id==='dem');Object.defineProperty(k,'chuyen',{get(){throw new Error('thu loi')}});return 1})()`);
    await t.ev(`(__lecture.startFrom(0),1)`);
    let de = 0, macDinh = 0, i = 0, mau = 0, laiCanh = 0; const luc = [];
    for (const t0 = Date.now(); Date.now() - t0 < 36000 && i < 2;) {
      await sleep(300);
      const x = await t.ev(`(()=>{const L=document.querySelector('.cd-lop[data-che-do="ai"]');return {dg:document.body.classList.contains('dang-giang'),i:__lecture.index(),phu:(document.querySelector('[data-cd-phu]')||{dataset:{}}).dataset.cdPhu,canh:L?L.querySelectorAll('.ai-canh:not(.is-roi)').length:0,khoi:L?L.querySelectorAll('.ai-khoi:not(.is-roi)').length:0}})()`);
      mau++; i = x.i; if (x.dg && x.i >= 0 && x.phu !== '1') { macDinh++; luc.push([mau, x.i, x.phu, x.khoi, x.canh, x.dg]); } if (x.canh && x.khoi) de++; if (x.khoi) laiCanh++;
    }
    kt(i >= 2 && laiCanh > 20, 'giang qua hai tu', JSON.stringify({ i, mau, laiCanh }));
    kt(!de, 'canh mo bai khong nam duoi chu', de); kt(!macDinh, 'khong roi ve giao dien mac dinh', JSON.stringify(luc));
  }
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 600)); } finally { await donDep(); }
console.log(`${phan}: ${hong ? 'HONG ' + hong : 'DAT ' + dat}`); process.exit(hong ? 1 : 0);
