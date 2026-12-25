// Quet bo cuc che do "AI dao dien" tren MOI bai: moi bai, moi loai nhip lay nhip nhieu chu nhat + nhip nhieu khoi nhat,
// bo cuc cua 4 phong cach (phu du 14 bo cuc) x 2 thu tu; hoi thoai do moi dong.
//   node tools/kiem_dao_dien_moi_bai.mjs [desktop|phone] [phan/so phan] [N5/3,N1/15 — chi cac bai nay] [quiz — chi loai nhip nay]
import { doKhoi, doThoai } from './che-do/khung/do-dao-dien.mjs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'desktop', phan = '1/1', chi, chiLoai] = process.argv.slice(2), [PH, SP] = phan.split('/').map(Number);
const [W, H] = co === 'phone' ? [390, 844] : [1440, 900], KIEU = ['ap-phich', 'ban-ve', 'vuon-tra', 'dem'];
let hong = 0, canh = 0, nho = 99;
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=ap-phich' });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  let BAI = [['KANA', 10], ['N5', 25], ['N4', 25], ['N3', 20], ['N2', 15], ['N1', 15]].flatMap(([c2, n]) => Array.from({ length: n }, (_, i) => [c2, i + (c2 === 'N4' ? 26 : 1)])).filter((_, i) => i % SP === PH - 1);
  if (chi) BAI = chi.split(',').map((x) => x.split('/'));
  await t.ev(`(()=>{const s=document.createElement('style');s.textContent='.cd-lop *{animation:none!important;transition:none!important}';document.head.append(s)})()`);
  for (const [cap, so] of BAI) {
    await t.ev(`__lecture.state().lectureState!=='IDLE'&&document.dispatchEvent(new Event('x')),jumpToLesson('${cap}',${so}),1`);
    // bai tai rieng tung file: cho dung bai moi, neu khong se do nham bai truoc
    await t.cho(`__lecture.plan().length>0`, 20000);
    await sleep(500);
    const chon = await t.ev(`(()=>{__lecture.firstBeat();const B=__lecture.beats(),bai={vocabList:[]},r={};B.forEach((b,i)=>{
      if(b.kind==='kaiwa-intro'${chiLoai ? `||b.kind!=='${chiLoai}'` : ''})return;if(b.kind==='kaiwa-run'){r.run=[i,i];return}
      let k;try{k=SenseiDaoDien.khoi(b,bai,false)}catch(e){return}if(!k.length)return;const chu=k.reduce((a,x)=>a+(x.chu||'').length,0),q=r[b.kind]=r[b.kind]||{c:-1,n:-1};
      if(chu>q.c){q.c=chu;q[0]=i}if(k.length>q.n){q.n=k.length;q[1]=i}});return {ten:B[0]&&B.length,ds:[...new Set(Object.values(r).flatMap(x=>[x[0],x[1]]))]}})()`);
    if (!chon.ds.length) { hong++; console.log(`HONG ${cap}/${so} khong co nhip`); continue; }
    const gom = {}; let n = 0;
    for (const i of chon.ds) {
      await t.ev(`__lecture.startFrom(${i}).then(()=>1)`);
      await t.cho(`SenseiCheDo.hienTai()==='ai'&&__lecture.index()===${i}&&!!(__cdAI.st||__cdAI.thoai)`, 12000).catch(() => 0);
      await sleep(250);
      const r = (await t.ev(`!!__cdAI.thoai`)) ? { kind: 'kaiwa-run', ...(await t.ev(doThoai(co, KIEU))) } : await t.ev(doKhoi(co, KIEU));
      if (!r || !r.n) { (gom['khong do duoc'] = gom['khong do duoc'] || []).push(i); continue; }
      n += r.n; nho = Math.min(nho, r.nho);
      if (r.kind === 'kaiwa-run' && r.nho < 18) (gom['thoai chu nho'] = gom['thoai chu nho'] || []).push(r.nho);
      r.ra.forEach((x) => { const [loai] = x.split(/ (?=\S+\/)/), k = r.kind + ' ' + loai; (gom[k] = gom[k] || []).push(i + ':' + x); });
    }
    canh += n;
    const ds = Object.entries(gom); if (ds.length) hong++;
    console.log(`${ds.length ? 'HONG' : 'DAT '} ${cap}/${so} ${chon.ds.length} nhip ${n} canh` + ds.map(([k, v]) => `\n     ${k} x${v.length}: ${v.slice(0, 2).join(' ; ')}`).join(''));
  }
  const loi = t.loi().map((x) => x.text).filter((x) => !/favicon|api\/|net::ERR|404|501|AudioContext/.test(x));
  if (loi.length) { hong++; console.log('HONG loi console', loi.slice(0, 3).join(' | ').slice(0, 400)); }
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 600)); } finally { await donDep(); }
console.log(`${co} ${phan}: ${canh} canh, chu nho nhat ${nho}px, ${hong ? hong + ' bai HONG' : 'DAT het'}`);
process.exit(hong ? 1 : 0);
