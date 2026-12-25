// Meo Sensei: moi bieu cam trong luc NOI van nhep mieng theo tieng; canvas dung mat do diem anh cua man (dien thoai 3x, ca che do nhe);
// moi loai nhip deu ra du bieu cam.   node tools/kiem_meo_bieu_cam.test.mjs [cx1,cx2,...] [thu muc anh]
import fs from 'node:fs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [ds, ra] = process.argv.slice(2), CX = (ds || 'vui,de_biu,that_vong,ngac_nhien,buon,gian,xau_ho,suy_nghi,chao,cui_chao').split(',');
let hong = 0, dat = 0;
const kt = (ok, ten, them = '') => { if (ok) dat++; else { hong++; console.log('HONG', ten, them); } };
if (ra) fs.mkdirSync(ra, { recursive: true });
try {
  const goc = await moServer(), c = await moChrome({ w: 390, h: 844 }), t = new Trang(c.cdp, goc);
  await t.batDau(390, 844);
  await t.c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await t.c.send('Page.navigate', { url: goc + '/index.html?noLive&moPhong&lite=1&phongCach=ai&kieuAI=truyen-tranh' });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100&&window.__senseiClip`, 30000);
  await t.ev(`jumpToLesson('N5',1)`); await sleep(800);
  await t.ev(`__lecture.startFrom(2).then(()=>1)`);
  await t.cho(`SenseiAvatar.trangThai().khauHinh==='san'&&SenseiAvatar.trangThai().noi`, 30000);
  // Tieng Sensei gia lap la am sin (khong co nguyen am): thay bang chuoi a-i-u-e-o 6 am/giay theo dong ho tieng, khi loa dang keu
  await t.ev(`(()=>{const K=SenseiKhauHinh,g=K.layLuc.bind(K),N=['a','i','u','e','o'];K.layLuc=(x)=>{const l=g(x);if(!l||!l.co)return l;const j=Math.floor(x*6),f=x*6-j,n=N[j%5];return {...l,a:n,b:n,t:0,mo:Math.max(0,Math.sin(Math.PI*f))}};return 1})()`);
  await t.cho(`[...document.querySelectorAll('body>div[aria-hidden]>canvas')].some(x=>x.offsetWidth>60)`, 15000).catch(() => 0);
  const w = await t.ev(`(()=>{const k=[...document.querySelectorAll('body>div[aria-hidden]>canvas')].find(x=>x.offsetWidth>60);return k&&[k.width,k.offsetWidth]})()`);
  kt(w && w[0] >= Math.min(540, w[1] * 2.9), 'canvas meo net tren man 3x (che do nhe)', JSON.stringify(w));
  for (const k of CX) {
    const ten = k.replace('_', '-') + '-kin';
    await t.ev(`window.__m={n:0,mo:0,khoa:{}};clearInterval(window.__mi);window.__mi=setInterval(()=>{const s=SenseiAvatar.trangThai();if(s.clip!=='${ten}'||!s.noi)return;__m.n++;if(s.mom&&!/^kin1/.test(s.mom))__m.mo++;__m.khoa[(s.mom||'').split('0.')[0].split('1.')[0]]=1},40);1`);
    let co = false;
    for (let l = 0; l < 5 && !co; l++) {        // cho luc dang noi roi moi xin (giong app: doi mat o tieng dau)
      await t.cho(`SenseiAvatar.trangThai().noi`, 12000).catch(() => 0);
      await t.ev(`SenseiAvatar.${/chao/.test(k) ? 'dienDongTac' : 'camXuc'}('${k}')`);
      co = await t.cho(`SenseiAvatar.trangThai().clip==='${ten}'`, 7000).then(() => true, () => false);
    }
    kt(co, `${k}: dien ban noi`, JSON.stringify(await t.ev(`SenseiAvatar.trangThai()`)));
    if (ra) for (let i = 0; i < 3; i++) { await sleep(i ? 900 : 1100); const s = await t.c.send('Page.captureScreenshot', { format: 'png', clip: { x: 200, y: 560, width: 190, height: 180, scale: 1 } }); fs.writeFileSync(`${ra}/${k}-${i}.png`, Buffer.from(s.data, 'base64')); }
    await t.cho(`__m.n>25||SenseiAvatar.trangThai().clip!=='${ten}'`, 6000).catch(() => 0);
    const m = await t.ev(`__m`);
    kt(m.n > 8 && m.mo / m.n > .4 && m.mo / m.n < .98, `${k}: mieng theo tieng`, JSON.stringify(m)); console.log(`  ${k}: noi ${m.n} mau, mieng mo ${Math.round(100 * m.mo / Math.max(1, m.n))}%`);
  }
  const loi = t.loi().map((x) => x.text).filter((x) => !/favicon|api\/|net::ERR|404|501|AudioContext/.test(x));
  kt(!loi.length, 'khong loi console', loi.slice(0, 3).join(' | ').slice(0, 400));
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 600)); } finally { await donDep(); }
console.log(hong ? `HONG ${hong}, dat ${dat}` : `DAT ${dat}/${dat}`);
process.exit(hong ? 1 : 0);
