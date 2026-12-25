// Che do "AI dao dien": mo bai (3 hinh), noi phan (4 phan sau), ket bai (3 hinh + loi) — tu chay theo tieng, khong tran, khong de meo, chu doc duoc.
//   node tools/kiem_dao_dien_dan.test.mjs [desktop|phone] [N5/1] [bocuc|mo|noi|ket] [thu muc anh]   (mo / noi / ket: chay that theo tieng; chay song song duoc)
import fs from 'node:fs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'desktop', bai = 'N5/1', phan = 'bocuc', ra] = process.argv.slice(2), [cap, so] = bai.split('/');
const [W, H] = co === 'phone' ? [390, 844] : [1440, 900];
let hong = 0, dat = 0;
const kt = (ok, ten, them = '') => { if (ok) dat++; else { hong++; console.log('HONG', ten, them); } };
if (ra) fs.mkdirSync(ra, { recursive: true });
const DO = (ten) => `(async()=>{const A=__cdAI,L=document.querySelector('.cd-lop[data-che-do="ai"]'),goc=L.dataset.kieu,lop=L.getBoundingClientRect(),ra=[];let nho=99,co=99;
  await Promise.all([...L.querySelectorAll('.ai-canh:not(.is-roi) img')].map(i=>i.decode().catch(()=>ra.push('anh hong '+i.src))));
  for(const k of SenseiDaoDien.KIEU){L.dataset.kieu=k.id;await document.fonts.ready;A.vuaDan();
    gsap.globalTimeline.getChildren(true,true,false).forEach(q=>{const e=q.targets()[0];if(e&&e.closest&&e.closest('.ai-canh'))q.progress(1)});
    const m=A.meo(),t=L.querySelector('.ai-canh:not(.is-roi) .cc'),r=t.getBoundingClientRect(),tag='${ten} '+k.id;co=Math.min(co,parseFloat(t.style.fontSize));
    if(r.left<lop.left-1||r.top<lop.top+30||r.right>lop.right+1||r.bottom>lop.bottom+1)ra.push('tran khung '+tag);
    if(t.scrollWidth>t.clientWidth+2)ra.push('chu tran '+tag);
    [...t.querySelectorAll('h2,h3,p,small,span,img,.cc-the,.cc-lo i')].forEach(e=>{const q=e.getBoundingClientRect();if(!q.width)return;
      if(m&&q.right-lop.left>m.x+1&&q.bottom-lop.top>m.y+1)ra.push('de meo '+tag+' '+e.className);
      if(q.left<r.left-3||q.right>r.right+3)ra.push('ra ngoai '+tag+' '+e.tagName);
      if(e.matches('h2,h3,p,small,span'))nho=Math.min(nho,parseFloat(getComputedStyle(e).fontSize))});}
  L.dataset.kieu=goc;A.vuaDan();return {ra:[...new Set(ra)],nho,co}})()`;
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=' + (process.env.KIEU || 'ap-phich') });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  await t.ev(`jumpToLesson('${cap}',${so})`); await sleep(1200);
  await t.ev(`__lecture.startFrom(0).then(()=>1)`);
  await t.cho(`window.__cdAI&&__cdAI.dan&&__cdAI.dan.el`, 20000);
  const doChup = async (ten) => {
    const r = await t.ev(DO(ten));
    r.ra.forEach((x) => kt(false, x)); kt(r.nho >= (co === 'phone' ? 12.9 : 13.9), 'chu nho ' + ten, r.nho.toFixed(1)); kt(!r.ra.length, 'bo cuc ' + ten);
    console.log(`  ${ten}: chu nho nhat ${r.nho.toFixed(1)}, co nen ${r.co}`);
    if (ra) { await sleep(150); await t.chup(`${ra}/${co}-${cap}-${so}-${ten.replace(/\W+/g, '-')}.jpg`); }
  };
  const beats = await t.ev(`__lecture.beats().map(b=>[b.kind,b.chapter,!!b.isChapterStart])`), N = beats.length;
  if (phan !== 'bocuc')     await t.ev(`(()=>{window.__sh=[];setInterval(()=>{const d=__cdAI.dan,x=d?d.loai+d.i:'-';if(__sh[__sh.length-1]!==x)__sh.push(x)},100)})()`);
  if (phan === 'mo') {                               // het loi chao thi sang muc dau
    await t.cho(`__cdAI.st&&__cdAI.st.vaoMuc`, 45000).catch(() => 0);
    const s = await t.ev(`__sh.join(' ')`); console.log('  mo bai:', s);
    kt(/mo0/.test(s) && /mo1/.test(s) && /-$/.test(s), 'mo bai doi hinh roi vao muc', s);
    kt(await t.ev(`!!__cdAI.st.hien.length&&!document.querySelector('.ai-canh:not(.is-roi)')`), 'vao muc: con khoi, het canh dan');
  }
  if (phan === 'noi') {                              // tu cuoi phan truoc
    const j = beats.findIndex((b, i) => i && b[2]);
    await t.ev(`__sh.length=0;__lecture.startFrom(${j - 1}).then(()=>1)`);
    await t.cho(`__lecture.index()===${j}&&__cdAI.st&&__cdAI.st.vaoMuc`, 60000).catch(() => 0);
    const s2 = await t.ev(`__sh.join(' ')`); console.log('  noi phan:', s2); kt(/noi0 -$/.test(s2), 'the phan o lai toi khi vao muc', s2);
  }
  if (phan === 'ket') {                              // nhip cuoi (bai tap) -> bo qua
    await t.ev(`__sh.length=0;__lecture.startFrom(${N - 1}).then(()=>1)`);
    await t.cho(`!!document.querySelector('.sk-the-chan button')`, 40000).catch(() => 0); await sleep(500);
    await t.ev(`window.__gui=__moPhong.nhatKyGui().filter(x=>x.loai==='luot').length`);
    await t.ev(`(()=>{const b=[...document.querySelectorAll('.sk-the-chan button')].find(x=>/Bỏ qua|Tiếp tục/.test(x.textContent));if(b)b.click();return !!b})()`);
    await t.cho(`__cdAI.dan&&__cdAI.dan.loai==='ket'`, 15000).catch(() => 0);
    if (ra) for (let i = 0; i < 3; i++) { await sleep(i ? 4000 : 1500); await t.chup(`${ra}/${co}-that-ket-${i}.jpg`); }
    const t0 = Date.now(); await t.cho(`__lecture.state().lectureState==='IDLE'`, 45000).catch(() => 0);
    const s3 = await t.ev(`__sh.join(' ')`); console.log('  ket bai:', s3, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    kt(/ket0 ket1.* ?ket2/.test(s3) || /ket0 ket2/.test(s3), 'ket bai du hinh', s3); kt(await t.ev(`__lecture.state().lectureState`) === 'IDLE', 'ket bai xong thi dung bai');
    kt(await t.ev(`__moPhong.nhatKyGui().filter(x=>x.loai==='luot').length-__gui===1`), 'gui dung mot loi ket');
  }
  if (phan === 'bocuc') {
    const dung = async (i) => { await t.ev(`__cdAI.thuXoa()`); await t.ev(`__lecture.startFrom(${i}).then(()=>1)`); await t.cho(`__cdAI.dan&&__cdAI.dan.el&&__lecture.index()===${i}&&(__cdAI.thuGiu(),true)`, 12000); };
    await dung(0);
    const n = await t.ev(`__cdAI.dan.shots.length`); kt(n >= 2, 'mo bai co nhieu hinh', n);
    for (let i = 0; i < n; i++) { if (i) await dung(0); await t.ev(`__cdAI.chieu(${i})`); await doChup('mo ' + i); }
    for (let i = 1; i < N; i++) if (beats[i][2]) { await dung(i); await doChup('noi ' + beats[i][1]); }
    await dung(0);
    await t.ev(`(()=>{const nh=__lecture.beats();__cdAI.thuKet({bai:${so},hang:[{nhan:'Từ vựng',so:nh.filter(b=>b.kind==='vocab').length+' từ'},{nhan:'Chữ',so:nh.filter(b=>b.kind==='kanji').length+' chữ'},{nhan:'Ngữ pháp',so:nh.filter(b=>b.kind==='grammar-intro').length+' mẫu câu'}],quiz:nh.filter(b=>b.kind==='quiz').map((b,i)=>({id:b.data.id,ketQua:i%4!==3}))})})()`);
    for (let i = 0; i < 3; i++) { await t.ev(`__cdAI.chieu(${i})`); await doChup('ket ' + i); }
  }
  const loi = (c.loi || t.loi || []); if (loi.length) kt(false, 'loi console', JSON.stringify(loi).slice(0, 300));
} catch (e) { hong++; console.log('HONG', e.message); } finally { await donDep(); }
console.log(`${co} ${bai} ${phan}: ${hong ? 'HONG ' + hong + ', ' : ''}DAT ${dat}`);
process.exit(hong ? 1 : 0);
