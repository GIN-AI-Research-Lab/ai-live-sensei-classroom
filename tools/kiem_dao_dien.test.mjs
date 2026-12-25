// Che do "AI dao dien": moi nhip N5 bai 1 x 6 phong cach x 6 bo cuc cua phong cach do — khoi khong tran khung, khong de nhau, khong de meo,
// chu khong tran o, chu khong qua nho. Kem loc ma la trong ban ghi loi noi va cong cu gia lap.
//   node tools/kiem_dao_dien.test.mjs [desktop|phone] [phan/so phan] [thu muc anh]     vd: desktop 1/4 — bo cuc cua 1/4 so nhip (~1 phut); chay cac phan song song
import fs from 'node:fs';
import { doKhoi } from './che-do/khung/do-dao-dien.mjs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [co = 'desktop', phan = '1/1', ra] = process.argv.slice(2), [PH, SP] = phan.split('/').map(Number);
const [W, H] = co === 'phone' ? [390, 844] : [1440, 900];
let hong = 0, dat = 0;
const kt = (ok, ten, them = '') => { if (ok) dat++; else { hong++; console.log('HONG', ten, them); } };
if (ra) fs.mkdirSync(ra, { recursive: true });
try {
  const goc = await moServer(), c = await moChrome({ w: W, h: H }), t = new Trang(c.cdp, goc);
  await t.batDau(W, H);
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&phongCach=ai&kieuAI=ap-phich' });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);

  // ---- loc ma la trong ban ghi
  const loc = await t.ev(`(()=>{const f=(ds)=>{const o={};return ds.map(x=>GeminiLiveClient.prototype._locMa.call(o,x)).join('|')};return [
    f(['Chào <LMDX>x<b>1</b></LMDX>bạn']), f(['Chào <LM','DX>abc','</LMDX> bạn']), f(['a < b','c']), f(['bình thường']), (()=>{const o={},g=GeminiLiveClient.prototype._locMa;return g.call(o,'mẫu <N1> là gì')+g.call(o,undefined,true)})()]})()`);
  kt(loc[0] === 'Chào bạn', 'loc ma mot goi', loc[0]);
  kt(loc[1].replace(/\|/g, '') === 'Chào  bạn', 'loc ma bi cat', loc[1]);
  kt(loc[2].replace(/\|/g, '') === 'a < bc', 'giu dau < thuong', loc[2]);
  kt(loc[4] === 'mẫu  là gì', 'the khong dong: het luot tra lai chu', loc[4]);
  kt(loc[3] === 'bình thường', 'giu loi thuong', loc[3]);

  await t.ev(`jumpToLesson('N5',1)`); await sleep(1200);
  const N = await t.ev(`__lecture.plan().length`);
  await t.ev(`(()=>{const s=document.createElement('style');s.textContent='.cd-lop *{animation:none!important;transition:none!important}';document.head.append(s)})()`);
  await t.ev(`__lecture.startFrom(0).then(()=>1)`); await sleep(2500);
  await t.cho(`SenseiCheDo.hienTai()==='ai'`, 15000).catch(() => 0);   // css cho phong chu Google, may ban thi hon 2,5 s
  kt(await t.ev(`SenseiCheDo.hienTai()`) === 'ai', 'che do ai dang ap');

  // ---- bo cuc: do trong trang, 1 lan goi cho moi nhip
  const DO = doKhoi(co);
  const gom = {}; let soCanh = 0, nho = 99;
  for (let i = PH - 1; i < N; i += SP) {
    if (i) { await t.ev(`__lecture.startFrom(${i}).then(()=>1)`); await sleep(500); }
    const r = await t.ev(DO);
    if (!r) continue;
    soCanh += r.n; nho = Math.min(nho, r.nho);
    r.ra.forEach((x) => { const [loai] = x.split(/ (?=\S+\/)/), k = r.kind + ' ' + loai; (gom[k] = gom[k] || []).push(i + ':' + x); });
    if (ra && ( !gom['anh' + r.kind])) {
      if (!gom['anh' + r.kind]) Object.defineProperty(gom, 'anh' + r.kind, { value: 1 });
      const bc = ['can_canh', 'hai_cot', 'vay_quanh', 'anh_lon', 'bac_thang', 'bia_sach'], ks = ['ap-phich', 'dem', 'tap-chi', 'truyen-tranh', 'vuon-tra', 'ban-ve'];
      for (let j = 0; j < 6; j++) {
        await t.ev(`(async()=>{const L=document.querySelector('.cd-lop[data-che-do="ai"]');L.dataset.kieu='${ks[j]}';L.dataset.nen='${['chinh', 'dao', 'diu'][(i + j) % 3]}';__cdAI.dung('${bc[j]}');await document.fonts.ready;__cdAI.dung('${bc[j]}')})()`);
        await sleep(900); await t.chup(`${ra}/${co}-${String(i).padStart(2, '0')}-${r.kind}-${j}.jpg`);
      }
    }
  }
  console.log(`${co} ${phan}: ${N} nhip, ${soCanh} canh, chu nho nhat ${nho} px`);
  kt(soCanh > 72 * 0.8 * N / SP, 'du so canh', soCanh);
  for (const [k, ds] of Object.entries(gom)) kt(false, `${k} x${ds.length}`, ds.slice(0, 3).join(' ; '));

  // ---- cong cu gia lap
  await t.ev(`(()=>{window.__kh=0;window.__ls=[];setInterval(()=>{const s=__cdAI.st;if(document.querySelector('.ai-ve'))window.__kh=1;if(!s||!s.hien[0])return;const x=[s.nh.i,s.bc,s.hien[0].id,document.querySelector('.cd-lop').dataset.nen].join('/');if(__ls[__ls.length-1]!==x){__ls.push(x);if(s.nh.i===1&&s.bc==='bia_sach')window.__s1={bc:s.bc,ids:s.hien.map(y=>y.id),nen:document.querySelector('.cd-lop').dataset.nen}}},40)})()`);
  await t.ev(`__lecture.startFrom(1).then(()=>1)`); await sleep(700);
  const cc = await t.ev(`(()=>{const g=(n,a)=>SenseiMotion.khiCongCu(n,a);const r=g('dung_canh',{bo_cuc:'bia_sach',chinh:'nghia',khoi:['nghia','tu','khong_co'],nen:'dao',ghi_them:'thử 龍 lạ',bo_cuc_2:'can_canh',chinh_2:'ghi_chu',nen_2:'diu',kieu_nhan:'khoanh'});return r})()`);
  await t.cho(`!!window.__s1`, 20000).catch(() => 0);
  const s1 = (await t.ev(`window.__s1||null`)) || { ids: [] };
  kt(cc && cc.success, 'dung_canh tra thanh cong', JSON.stringify(cc));
  kt(s1.bc === 'bia_sach' && s1.ids[0] === 'nghia' && s1.ids.includes('tu') && s1.nen === 'dao', 'AI dung canh', JSON.stringify(s1));
  kt(!s1.ids.includes('khong_co') && !s1.ids.includes('ghi_them'), 'bo khoi la va ghi chu co chu Nhat ngoai bai', JSON.stringify(s1.ids));
  await t.cho(`__ls.includes('1/can_canh/ghi_chu/diu')||__ls.some(x=>x[0]==='2')`, 40000).catch(() => 0); await sleep(300);
  const s2 = await t.ev(`({ls:__ls,kh:__kh})`);
  kt(s2.ls.includes('1/can_canh/ghi_chu/diu'), 'canh 2 theo loi', JSON.stringify(s2));
  kt(s2.kh, 'net nhan manh ve theo chu', JSON.stringify(s2));
  const loi = t.loi().map((x) => x.text).filter((x) => !/favicon|api\/|net::ERR|404|501/.test(x));
  kt(!loi.length, 'khong loi console', loi.slice(0, 3).join(' | ').slice(0, 400));
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 600)); } finally { await donDep(); }
console.log(hong ? `HONG ${hong}, dat ${dat}` : `DAT ${dat}/${dat}`);
process.exit(hong ? 1 : 0);
