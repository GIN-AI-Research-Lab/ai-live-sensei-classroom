// Hoi bai giua luc giang: khung hinh giu nguyen, im lau thi giuc, gui xong thi mo dung muc duoc hoi, dap xong tu hoc tiep.
//   NHIP=<so|kieu nhip> node tools/kiem_hoi_bai.test.mjs <chu|khac|mic|giuc|luoi> [che do: ai|b|h|s|r|mac-dinh] [thu muc anh] [w h]     (moi phan ~40-60 giay, chay song song duoc)
import fs from 'node:fs';
import { moChrome, moServer, Trang, donDep, sleep } from './che-do/khung/cdp-lib.mjs';
const [, , phan = 'chu', cheDo = 'ai', ANH = '', W = '393', H = '760'] = process.argv;
let hong = 0, dat = 0;
const kt = (d, ten, them) => { if (d) dat++; else { hong++; console.log('HONG ' + ten, them === undefined ? '' : JSON.stringify(them)); } };
try {
  const goc = await moServer(process.env.GOC || undefined), w = +W, h = +H, c = await moChrome({ w, h }), t = new Trang(c.cdp, goc);
  await t.batDau(w, h);
  const loi = [];
  t.c.on && t.c.on('Runtime.exceptionThrown', (e) => loi.push(String(e.exceptionDetails && (e.exceptionDetails.exception || {}).description || '').slice(0, 200)));
  await t.c.send('Page.navigate', { url: `${goc}/index.html?noLive&moPhong${cheDo === 'mac-dinh' ? '' : '&phongCach=' + cheDo}&kieuAI=dem` });
  await t.cho(`window.jumpToLesson&&document.querySelectorAll('.lesson-card').length>100`, 30000);
  await t.ev(`window.__loi=[];addEventListener('error',e=>__loi.push(e.message));const cw=console.warn;console.warn=(...a)=>{const s=a.map(String).join(' ');if(/hoi-bai|san khau|motion|che-do/i.test(s))__loi.push(s.slice(0,200));cw(...a)};1`);
  await t.ev(`jumpToLesson('N5',14),1`); await t.cho(`__lecture.plan().length>0`, 20000); await sleep(300);
  const anh = async (ten) => { if (!ANH) return; fs.mkdirSync(ANH, { recursive: true }); const { data } = await t.c.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(`${ANH}/${phan}-${cheDo}-${w}-${ten}.jpg`, Buffer.from(data, 'base64')); };
  const hb = () => t.ev(`(()=>({...SenseiHoiBai.trangThai(),tt:__lecture.state().lectureState,i:__lecture.index(),dg:document.body.classList.contains('dang-giang'),giu:SenseiMotion.dangGiu()}))()`);
  // chu + vi tri cua moi khoi dang thay tren san khau (bo dau noi / song am tu dong)
  const khung = () => t.ev(`(()=>{const s=document.querySelector('.san-khau-giang');if(!s||s.hidden)return '';const o=[];const tw=document.createTreeWalker(s,NodeFilter.SHOW_TEXT);let n;while(n=tw.nextNode()){const e=n.parentElement,x=n.nodeValue.trim();if(!x)continue;const g=document.createRange();g.selectNodeContents(n);const r=g.getBoundingClientRect();if(r.width<1||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;o.push(x+'@'+Math.round(r.x/6)+','+Math.round(r.y/6))}return o.join('|')})()`);
  // cung chu, moi khoi lech khong qua 18 px (che do H co may quay troi rat cham)
  const nhuNhau = (a, b) => { const p = a.split('|'), q = b.split('|'); return p.length === q.length && p.every((x, i) => { const [c1, v1] = x.split('@'), [c2, v2] = q[i].split('@'), [x1, y1] = v1.split(','), [x2, y2] = v2.split(','); return c1 === c2 && Math.abs(x1 - x2) <= 3 && Math.abs(y1 - y2) <= 3; }); };
  const sanKhau = () => t.ev(`(()=>{const s=document.querySelector('.san-khau-giang');return s&&!s.hidden&&getComputedStyle(s).opacity>.9?s.innerText:''})()`);
  const doi = async (dk, ms) => { const t0 = Date.now(); let x; do { x = await hb(); if (dk(x)) return { x, ms: Date.now() - t0 }; await sleep(150); } while (Date.now() - t0 < ms); return { x, ms: -1 }; };
  const goChat = (s) => t.ev(`(()=>{const i=document.getElementById('chatInput');i.value=${JSON.stringify(s)};i.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('sendChatBtn').click();return 1})()`);
  // mic gia: khong xin quyen, tu bom muc tieng
  await t.ev(`(()=>{const A=__audioEngine;A.startMic=async()=>{A.isMicActive=true;return true};A.stopMic=()=>{A.isMicActive=false};window.__noi=(ms,v=30)=>{const t0=performance.now();const f=()=>{if(performance.now()-t0>ms)return;A.onMicVolume(v);setTimeout(f,80)};f()};return 1})()`);
  if (phan === 'luoi') {      // chua giang: hoi thi mo muc tren luoi, khong bao gio tu giang
    await goChat('chữ hán 待 viết thế nào'); await sleep(900);
    let x = await hb(); kt(x.muc != null && x.tt === 'IDLE' && !x.dg, 'chua giang: mo muc tren luoi', x);
    kt(await t.ev(`document.querySelector('#kan-n5-14-1')?.getBoundingClientRect().height>0`), 'dang o chuong chu Han'); await anh('luoi');
    const r = await doi((y) => !y.pha, 40000); kt(r.ms >= 0 && r.x.tt === 'IDLE', 'dap xong thi dong, khong tu giang', r.x);
  } else {
    const NHIP = process.env.NHIP || '1';   // so nhip, hoac kieu nhip (kaiwa-run, quiz, grammar-intro...)
    const nhip = /^\d+$/.test(NHIP) ? +NHIP : await t.ev(`__lecture.plan().findIndex(b=>b.kind===${JSON.stringify(NHIP)})`);
    await t.ev(`(__lecture.startFrom(${nhip}),1)`);
    await doi((x) => x.tt === 'PLAYING' && x.dg, 8000); await sleep(9000);
    const i0 = (await hb()).i;
    if (phan === 'giuc') await t.ev(`Object.assign(SenseiHoiBai.TG,{giucMic:[2500,5000],boMic:14000,giucChu:[2500,60000],boChu:9000}),1`);
    if (phan === 'chu' || phan === 'khac') {
      await t.ev(`document.getElementById('chatToggleBtn').click(),1`); await sleep(1800);
      const a = await khung(), x = await hb(); await anh('1-dang-hoi'); await sleep(6000); const b = await khung();
      kt(x.pha === 'hoi' && x.tt === 'PAUSED' && x.dg && x.giu, 'mo o go: tam dung, san khau con nguyen', x);
      kt(a.length > 3 && nhuNhau(a, b), 'khung hinh dung yen 6 giay', [a.slice(0, 200), b.slice(0, 200)]);
      kt(!(await t.ev(`__audioEngine.isPlaybackActive()`)), 'Sensei im');
      const hoi = phan === 'chu' ? ['chữ hán 待 viết thế nào', '待'] : ['sao phải làm như vậy ạ', ''];
      await goChat(hoi[0]); const g = await doi((y) => y.pha === 'cho' || y.pha === 'dap', 3000);
      if (hoi[1]) {
        await sleep(1500); const s = await sanKhau(), y = await hb();
        kt(y.muc != null && s.includes(hoi[1]) && y.tt === 'PAUSED', 'mo ngay muc duoc hoi', [y, s.slice(0, 120)]); await anh('2-mo-muc'); await sleep(3500); await anh('3-dang-dap');
        const s2 = await sanKhau(); kt(/ĐÃI/i.test(s2), 'hien du noi dung cua muc', s2.slice(0, 160));
      } else { await sleep(3000); const y = await hb(); kt(y.muc == null && nhuNhau(await khung(), a), 'khong ro hoi muc nao: giu nguyen khung', y); }
      const r = await doi((y) => y.pha === 'xong', 45000); kt(r.ms >= 0, 'dap xong thi hoi lai', r.x); await sleep(300); await anh('4-dap-xong');
      const o = await t.ev(`(()=>{const e=document.querySelector('.hb-bong'),r=e.getBoundingClientRect();return [r.left,r.right,innerWidth,r.top,r.bottom,innerHeight,e.innerText]})()`);
      kt(o[0] >= 0 && o[1] <= o[2] && o[4] <= o[5] && /Học tiếp/.test(o[6]), 'bong hoi lai nam gon trong man', o);
      if (phan === 'khac') { await t.ev(`document.querySelector('[data-hb="them"]').click(),1`); await sleep(400); const y = await hb(); kt(y.pha === 'hoi' && y.dangGiang && await t.ev(`!document.getElementById('chatDock').classList.contains('hidden')`), 'hoi them: mo lai o go', y); await t.ev(`document.getElementById('chatCloseBtn').click(),1`); }
      const q = await doi((y) => y.tt === 'PLAYING', 16000); await sleep(2500);
      const z = await hb(); kt(q.ms >= 0 && z.i === i0 && !z.pha && !z.giu && z.dg, 'tu hoc tiep dung muc dang do', [i0, z]);
      kt((await sanKhau()).length > 3, 'san khau giang lai'); await anh('5-hoc-tiep');
    } else if (phan === 'mic') {
      await t.ev(`document.getElementById('raiseHandBtn').click(),1`); await doi((y) => y.pha === 'hoi', 4000); await sleep(1700); const a = await khung(); await anh('1-dang-hoi');
      await t.ev(`__noi(2500),1`); await sleep(5200); const b = await khung(); let x = await hb();
      kt(x.pha === 'hoi' && x.soNoi > 5 && nhuNhau(a, b), 'dang noi: giu khung, chua gui', x);
      const r = await doi((y) => /trả lời sau/.test(y.bong), 5000); kt(r.ms >= 0, 'im thi bao truoc', r.x); await anh('2-dem-nguoc');
      const g = await doi((y) => y.pha !== 'hoi', 6000); kt(g.ms >= 0 && (g.x.pha === 'cho' || g.x.pha === 'dap'), 'tu gui', g.x);
      await t.ev(`SenseiHoiBai.loiHoc('買います nghĩa là gì'),1`); await sleep(1600);
      x = await hb(); kt(x.muc === 0 && (await sanKhau()).includes('買'), 'ban ghi loi hoc vien -> mo muc', x); await anh('3-mo-muc');
      const d = await doi((y) => y.pha === 'xong', 45000); kt(d.ms >= 0, 'dap xong', d.x);
      const q = await doi((y) => y.tt === 'PLAYING', 16000); kt(q.ms >= 0 && q.x.i === i0, 'tu hoc tiep', q.x);
    } else if (phan === 'giuc') {
      await t.ev(`document.getElementById('raiseHandBtn').click(),1`);
      let r = await doi((y) => y.bong.length > 5, 6000); kt(r.ms >= 0, 'mic im: giuc', r.x); await anh('1-giuc-mic');
      r = await doi((y) => y.tt === 'PLAYING', 16000); kt(r.ms >= 0 && !r.x.pha, 'khong hoi: tat mic, hoc tiep', r.x); kt(!(await t.ev(`__audioEngine.isMicActive`)), 'mic da tat');
      await sleep(4000); await t.ev(`document.getElementById('chatToggleBtn').click(),1`);
      r = await doi((y) => y.bong.length > 5, 6000); kt(r.ms >= 0, 'o go de trong: giuc', r.x); await anh('2-giuc-chu');
      await t.ev(`(()=>{const i=document.getElementById('chatInput');i.value='em hỏi';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(8500);
      let x = await hb(); kt(x.pha === 'hoi' && !x.bong, 'dang go do: khong giuc, khong dong', x);
      await t.ev(`document.getElementById('chatInput').value='',1`);
      r = await doi((y) => y.tt === 'PLAYING', 12000); kt(r.ms >= 0 && await t.ev(`document.getElementById('chatDock').classList.contains('hidden')`), 'bo trong lau: dong o go, hoc tiep', r.x);
    }
  }
  const e = [...(await t.ev(`__loi`)), ...loi]; kt(!e.length, 'khong loi trang', e.slice(0, 4));
} catch (e) { hong++; console.log('HONG', String(e.stack || e).slice(0, 700)); } finally { await donDep(); }
console.log(`${phan} ${cheDo}: ${hong ? `HONG ${hong}, dat ${dat}` : 'DAT ' + dat}`); process.exit(hong ? 1 : 0);
