// Kiem chuyen canh che do "AI dao dien": sau moi kieu chuyen, moi khoi phai nam dung o da tinh (khong ket transform / opacity),
// khong khoi nao de nhau, man che da go. Co ca nhan manh va xep lai chen giua chung. In kem thoi gian xep canh khi CPU cham 4 lan.
//   node tools/kiem_dao_dien_chuyen.test.mjs <desktop|phone> [nhip,nhip] [phong cach] [phan/tong]
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'phone', ds = '5', kieu = 'tap-chi', phan = '1/1'] = process.argv.slice(2), [pa, tg] = phan.split('/').map(Number), [W, H] = co === 'phone' ? [390, 844] : [1440, 900];
let hong = 0, dat = 0, boQua = 0;
const kt = (d, ten, them) => { if (d) dat++; else { hong++; console.log('HONG ' + ten, them || ''); } };
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=' + kieu });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  await t.ev(`jumpToLesson('N5',1),1`); await t.cho(`__lecture.plan().length>0`, 20000); await sleep(500);
  const soi = `(()=>{const L=document.querySelector('.cd-lop[data-che-do="ai"]').getBoundingClientRect(),h=__cdAI.st.hien,ra=[],R=h.map(x=>x.el.getBoundingClientRect());
    h.forEach((x,i)=>{const r=R[i],cs=getComputedStyle(x.el);if(Math.abs(r.left-L.left-x.o.x)>4||Math.abs(r.top-L.top-x.o.y)>4||Math.abs(r.width-x.o.w)>6)ra.push('lech cho '+x.id+' '+[r.left-L.left-x.o.x,r.top-L.top-x.o.y,r.width-x.o.w].map(Math.round));
      if(+cs.opacity<.95)ra.push('mo '+x.id+' '+cs.opacity);[...x.el.querySelectorAll('.ai-kt,.ai-w,.ai-tok')].some(e=>+getComputedStyle(e).opacity<.95)&&ra.push('chu an '+x.id);
      R.forEach((q,j)=>{if(j>i&&r.left<q.right-2&&q.left<r.right-2&&r.top<q.bottom-2&&q.top<r.bottom-2)ra.push('de nhau '+x.id+'+'+h[j].id)})});
    if(document.querySelector('.ai-man'))ra.push('con man che');return ra})()`;
  const vao = async (n) => { await t.ev(`__lecture.firstBeat(),__lecture.startFrom(${n}).then(()=>1)`); await t.cho(`!!window.__cdAI&&!!__cdAI.st&&__lecture.index()===${n}`, 15000); await t.ev(`__cdAI.giuNguyen(true),1`); await sleep(500); };
  for (const n of ds.split(',').map(Number)) {
    await vao(n);
    const ten = await t.ev(`[...__cdAI.MAN,...__cdAI.DAY]`), bc = await t.ev(`Object.keys(SenseiDaoDien.BO_CUC)`);
    for (const [i, m] of ten.entries()) if (i % tg === pa - 1) for (const chen of i % 4 ? [''] : ['', 'nhan', 'xep']) {
      const con = await t.ev(`!!__cdAI.st&&__lecture.index()===${n}`); if (!con) { boQua++; await vao(n); }
      await t.ev(`__cdAI.dung('${bc[i % bc.length]}'),__cdAI.chuyen('${m}','${bc[(i + 5) % bc.length]}'),1`);
      if (i % 5 === 2) await sleep(60);
      if (chen === 'nhan') { await sleep(200); await t.ev(`__cdAI.nhan(__cdAI.st.hien[0].id,'khoanh'),1`); }
      if (chen === 'xep') { await sleep(200); await t.ev(`window.dispatchEvent(new Event('resize')),document.fonts.dispatchEvent(new Event('loadingdone')),1`); }
      await sleep(1700); await t.cho(`!document.querySelector('.ai-man')`, 3000).catch(() => 0); await sleep(350);
      let r = await t.ev(soi); for (let k = 0; k < 6 && r.length; k++) { await sleep(300); r = await t.ev(soi); }   // khoi dang vao thi cho; ket that thi van ket
      if (await t.ev(`!__cdAI.st||__lecture.index()!==${n}`)) { boQua++; await vao(n); continue; }
      kt(!r.length, `nhip ${n} ${m} ${chen}`, r.slice(0, 3).join(' ; '));
    }
  }
  await t.c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  console.log('  xep canh, CPU cham 4 lan (ms): ' + await t.ev(`(async()=>{const r=[];for(const b of Object.keys(SenseiDaoDien.BO_CUC)){const a=performance.now();__cdAI.dung(b);r.push(Math.round(performance.now()-a));await new Promise(r=>setTimeout(r,60))}return r.join(' ')})()`));
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 500)); } finally { await donDep(); }
console.log(`${co} chuyen canh: ${hong ? 'HONG ' + hong + ', ' : ''}DAT ${dat}${boQua ? ', vao lai ' + boQua + ' lan' : ''}`);
process.exit(hong ? 1 : 0);
