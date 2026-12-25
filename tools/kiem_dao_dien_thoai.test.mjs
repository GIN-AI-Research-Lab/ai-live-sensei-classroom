// Che do "AI dao dien", phan hoi thoai: dung nhan vat dang noi nhep mieng (ca doan + mo xe tung cau),
// va bo cuc (chan dung, bong thoai, meo) o 6 phong cach.
//   node tools/kiem_dao_dien_thoai.test.mjs [desktop|phone] [N5/1] [mieng|bocuc|ca] [thu muc anh]
import fs from 'node:fs';
import { doThoai } from './che-do/khung/do-dao-dien.mjs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'desktop', bai = 'N5/1', phan = 'ca', ra] = process.argv.slice(2), [cap, so] = bai.split('/');
const [W, H] = co === 'phone' ? [390, 844] : [1440, 900];
let hong = 0, dat = 0;
const kt = (ok, ten, them = '') => { if (ok) dat++; else { hong++; console.log('HONG', ten, them); } };
if (ra) fs.mkdirSync(ra, { recursive: true });
const chup = (t, ten) => (ra ? t.chup(`${ra}/${co}-${cap}-${so}-${ten}.jpg`) : 0);
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=truyen-tranh' });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  await t.ev(`jumpToLesson('${cap}',${so})`); await sleep(1200);
  const nhip = (k) => t.ev(`(__lecture.firstBeat(),__lecture.beats()).findIndex(x=>x.kind==='${k}')`);
  const den = async (k) => { await t.ev(`__lecture.startFrom(${await nhip(k)}).then(()=>1)`); await t.cho(`SenseiCheDo.hienTai()==='ai'`, 15000); };

  if (phan !== 'bocuc') {
    // ghi lien tuc: avatar nao trong san dang noi, co canvas, mieng mo bao nhieu
    await t.ev(`(()=>{window.__g={};setInterval(()=>{const L=document.querySelector('.cd-lop[data-che-do="ai"]');if(!L)return;const p=SenseiAvatarNoi.dangPhat();if(!p)return;
      const g=__g[p.lineId]=__g[p.lineId]||{n:0,noi:0,mo:[],w:0,anh:'',hienDang:0,lech:0};g.n++;
      const a=SenseiAvatarNoi._ds().filter(a=>a.hoat&&L.contains(a.img));if(a.length!==1)return;g.noi++;const r=a[0].canvas.getBoundingClientRect(),i=a[0].img.getBoundingClientRect();
      g.w=Math.max(g.w,Math.round(r.width));g.lech=Math.abs(r.left-i.left)+Math.abs(r.top-i.top)+Math.abs(r.width-i.width);g.anh=a[0].img.getAttribute('src');if(a[0].P)g.mo.push(+a[0].P.h.toFixed(3));
      const n=a[0].img.closest('.ai-nv');if(!n||n.classList.contains('is-dang'))g.hienDang++},50);return 1})()`);
    const DS = await t.ev(`(__lecture.firstBeat(),__lecture.beats()).find(x=>x.kind==='kaiwa-run').data.map(l=>({id:l.id,anh:l.avatarUrl||''}))`);
    const xet = (ten, ds, g) => ds.forEach((l) => {
      const x = g[l.id]; if (!l.anh) return;
      const mo = x ? x.mo : [], bien = mo.length ? Math.max(...mo) - Math.min(...mo) : 0;
      kt(x && x.noi >= x.n * .8 && x.anh === l.anh && x.hienDang === x.noi && bien > 0.01 && x.lech < 3 && x.w >= (co === 'phone' ? 140 : 220), `${ten} ${l.id} nhep mieng`, JSON.stringify(x && { ...x, mo: mo.length, bien, can: l.anh }));
      if (x) console.log(`  ${ten} ${l.id}: ${x.noi}/${x.n} mau, canvas ${x.w}px, do mo mieng ${bien.toFixed(2)}`);
    });
    await den('kaiwa-run');
    const SO = Math.min(4, DS.length);
    for (let i = 0; i < SO; i++) { await t.cho(`(__g['${DS[i].id}']||{n:0}).n>12`, 30000).catch(() => 0); await chup(t, 'run' + i); }
    await t.cho(`Object.keys(__g).length>${SO}`, 15000).catch(() => 0);
    xet('ca doan', DS.slice(0, SO), await t.ev(`__g`));
    await t.ev(`(__g={},1)`); await den('kaiwa');
    const id = await t.ev(`__lecture.beats().find(x=>x.kind==='kaiwa').data.id`);
    await t.cho(`(__g['${id}']||{n:0}).n>12`, 30000).catch(() => 0); await chup(t, 'cau');
    await t.cho(`!SenseiAvatarNoi.dangPhat()`, 15000).catch(() => 0);
    xet('tung cau', DS.filter((l) => l.id === id), await t.ev(`__g`));
  }

  if (phan !== 'mieng') for (const k of ['kaiwa-intro', 'kaiwa-run']) {
    await den(k); await t.cho(`!!__cdAI.thoai`, 14000).catch(() => 0); await sleep(900);   // kaiwa-intro: the noi phan truoc
    const r = await t.ev(doThoai(co));
    console.log(`${co} ${bai} ${k}: ${r.n} canh, chu nho nhat ${r.nho}px, chan dung ${Math.round(r.cao)}px`);
    kt(!r.ra.length, k + ' bo cuc x' + r.ra.length, r.ra.slice(0, 6).join(' ; '));
    kt(r.nho >= (co === 'phone' ? 18 : 26), k + ' chu du to', r.nho);
    if (ra) for (const x of ['ap-phich', 'dem', 'tap-chi', 'truyen-tranh', 'vuon-tra', 'ban-ve']) { await t.ev(`(()=>{document.querySelector('.cd-lop[data-che-do="ai"]').dataset.kieu='${x}';__cdAI.thoai&&__cdAI.thoai.xep()})()`); await sleep(350); await chup(t, k + '-' + x); }
  }
  const loi = t.loi().map((x) => x.text).filter((x) => !/favicon|api\/|net::ERR|404|501|AudioContext/.test(x));
  kt(!loi.length, 'khong loi console', loi.slice(0, 3).join(' | ').slice(0, 400));
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 600)); } finally { await donDep(); }
console.log(hong ? `HONG ${hong}, dat ${dat}` : `DAT ${dat}/${dat}`);
process.exit(hong ? 1 : 0);
