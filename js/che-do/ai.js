/* ==========================================================================
   Che do san khau AI — "AI đạo diễn": Gemini Live len kich ban hai canh cho moi muc bang cong cu dung_canh.
   Khai bao cong cu, danh sach khoi, loi dan, phong cach buoi: js/dao-dien.js. Hop dong: docs/che-do/HUONG-DAN-API.md.

   Moi muc = mot tap KHOI (id -> phan tu song suot nhip). Bo cuc = ham thuan tinh o (px) cho tung khoi; doi bo cuc
   la FLIP. Ca canh chung mot thang co chu, lay ti le lon nhat con vua va khong cham meo (giai()) -> AI chon gi cung khong vo.
   AI im: hien khoi chinh ngay, sau CHO_AI ms tu dung bang mot bo cuc chua dung gan day. Khoi AI bo quen ma Sensei
   da noi toi (cue) hoac toi het nhip -> tu them vao.
   ========================================================================== */
(function () {
  'use strict';
  const SC = window.SenseiCheDo;
  let DD = window.SenseiDaoDien;
  if (!SC || !DD) return;
  // Tab mo tu truoc luc dua ban moi len: js/dao-dien.js (nap luc mo trang) la ban cu ma tep nay (nap luc vao che do) la ban moi.
  // Hai tep phai cung BAN; lech thi nap lai dao-dien.js. Doi hinh dang KIEU / ham dung chung giua hai tep -> tang BAN o CA HAI.
  const BAN = 2, khopBan = () => !!DD && DD.BAN === BAN;
  if (!khopBan()) {
    const cu = DD, s = document.createElement('script');
    s.src = 'js/dao-dien.js?ban=' + BAN + '-' + Date.now();
    s.onload = () => { DD = window.SenseiDaoDien; if (cu.baiSau) DD.baiSau = cu.baiSau; if (L) L.dataset.kieu = DD.buoi().id; if (!khopBan()) console.warn('[ai] dao-dien.js van lech ban'); };
    document.head.appendChild(s);
  }

  // Phong chu nap rieng, khong @import trong ai.css: mang cham thi che do van len ngay bang chu du phong, tai xong tu do lai (fontXong)
  const phong = document.createElement('link');
  phong.rel = 'stylesheet';
  phong.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&family=Be+Vietnam+Pro:wght@400;500;700;800&family=Dela+Gothic+One&family=IBM+Plex+Mono:wght@500;700&family=Playfair+Display:wght@500;700&family=RocknRoll+One&family=Shippori+Mincho+B1:wght@500;700&family=Zen+Kaku+Gothic+New:wght@500;700&family=Zen+Maru+Gothic:wght@500;700&display=swap';
  document.head.appendChild(phong);

  const CHO_AI = 2000, CANH_TOI_DA = 4, GIAN_CANH = 1800;
  // Nhip hoc: moi hieu ung chay cham lai (TOC < 1); hai lan man hinh doi cach nhau it nhat GIAN_LO; canh 2 chi vao khi canh 1 da dung yen
  // du CANH_YEN; canh dung yen lau moi tu xep lai MOT lan; sang muc moi chi sau khi du thoi gian doc cai vua hien (khoangNghi)
  const TOC = .8, GIAN_LO = 1900, CANH_YEN = 3800, TU_XEP = 13000, NGHI_IT = 1500, NGHI_NHIEU = 5000;
  const JP = /[぀-ヿ一-鿿々]+/g;
  let L = null, C = null, G = null, san = null, dau = null, st = null, thoai = null;   // st: nhip bang khoi; thoai: canh hoi thoai

  const D = (s) => (C && C.giam ? 0 : s);
  const kep = (x, a, b) => Math.max(a, Math.min(b, x));
  function mk(cls, cha, html, tag) {
    const e = document.createElement(tag || 'div');
    e.className = cls;
    if (html != null) e.innerHTML = html;
    if (cha) cha.appendChild(e);
    return e;
  }

  // ------------------------------------------------------------------ khung + bo cuc
  function doKhung() {
    const k = { ...C.khung() }, dt = k.w < 640 || (k.w < 820 && k.h > k.w * 1.2);
    let meo = C.meo();
    // Bang cua Sensei mo o ben phai (may tinh): san con lai la phan ben trai bang, meo cung lui sang trai
    const bang = !dt && document.body.classList.contains('co-bang') && document.getElementById('bangPhan'), rb = bang && bang.getBoundingClientRect();
    if (rb && rb.width > 0 && rb.width < k.w * .6) {
      const lui = L.getBoundingClientRect().left + k.w - rb.left;
      if (lui > 0) { k.w -= lui; if (meo) meo = { ...meo, x: meo.x - lui }; }
    }
    const le = dt ? 14 : Math.round(kep(k.w * .035, 24, 72)), tren = dt ? 42 : 58;
    return { W: k.w, H: k.h, dt, le, khe: dt ? 10 : Math.round(kep(k.w * .014, 12, 26)), meo, x: le, y: tren, w: k.w - 2 * le, h: k.h - tren - (dt ? 12 : le * .7) };
  }
  /** O cham goc meo: cat be ngang hoac chieu cao, giu ben nao con nhieu dien tich hon */
  function tranhMeo(o, K) {
    const m = K.meo;
    if (!m || o.x + o.w <= m.x || o.y + o.h <= m.y) return o;
    const w = m.x - 8 - o.x, h = m.y - 8 - o.y;
    return Math.max(0, w) * o.h > Math.max(0, h) * o.w ? { ...o, w } : { ...o, h };
  }
  // ------------------------------------------------------------------ dan trang: MOT thang co chu cho ca canh
  // Moi loai khoi co co chu goc [khoi chinh, khoi phu]; ca canh nhan chung mot ti le s, lay s lon nhat con vua cho.
  // Nho vay khoi cung vai luon cung co chu, chinh luon to hon phu; the om vua chu; ca cum canh giua vung trong.
  const CO_MAY = { tu: [150, 66], net: [270, 130], cau: [66, 44], nghia: [60, 40], 'cong-thuc': [58, 36], phu: [54, 30], jp: [58, 30], ghi: [40, 24], y: [42, 24], 'tu-nho': [88, 36], 'dap-an': [46, 32], anh: [340, 210] };
  const CO_DT = { tu: [92, 46], net: [190, 104], cau: [42, 31], nghia: [36, 26], 'cong-thuc': [34, 24], phu: [30, 20], jp: [36, 20], ghi: [25, 16], y: [27, 16], 'tu-nho': [58, 24], 'dap-an': [30, 21], anh: [180, 118] };
  const THE_DAI = ['ghi', 'y'], THE_NGAN = ['jp', 'tu-nho', 'dap-an', 'cong-thuc'], laThe = (k) => THE_DAI.includes(k.loai) || THE_NGAN.includes(k.loai), laO = (k) => k.loai === 'anh' || k.loai === 'net';
  const caoDong = {};
  /** Dung han moi tween dang cham vao el (hoac mang el). Khong dung G.killTweensOf: goi voi mot phan so dich cua tween chua toi gio chay
      thi tween van con, toi gio lai dat khoi ve cho cu roi bo do. */
  const ngung = (el) => G.getTweensOf(el).forEach((t) => t.kill());
  let dongBang = false;                          // cong cu chup / do: giu nguyen canh, bo qua loi giang
  const yen = () => dongBang || !!(window.SenseiMotion && SenseiMotion.dungYen && SenseiMotion.dungYen());   // + hoc vien dang hoi bai (js/hoi-bai.js)
  let dotFont = 0;                               // tang khi phong chu tai xong: bo so do cu
  const V = (K) => ({ x: K.x, y: K.y, w: K.w, h: K.h });
  const nCot = (con, o) => { con = con.filter(Boolean); return con.length === 1 && !(o && o.bac) ? con[0] : con.length ? { truc: 'y', con, ...o } : null; };
  const nHang = (con, o) => { con = con.filter(Boolean); return con.length > 1 ? { truc: 'x', con, ...o } : con[0] || null; };
  const nLuoi = (ds, n) => {                     // chia deu cac hang: 5 the, toi da 4 cot -> 3 + 2
    if (!ds.length) return null;
    const hang = Math.ceil(ds.length / n), ra = [];
    for (let i = 0, d = 0; i < hang; i++) { const c = Math.ceil((ds.length - d) / (hang - i)); ra.push(ds.slice(d, d + c)); d += c; }
    return { luoi: ra };
  };
  const dem = (k, chinh, K) => (!laThe(k) ? [0, 0] : chinh ? (K.dt ? [16, 12] : [44, 28]) : K.dt ? [12, 8] : [22, 14]);

  const boc = (n, tt) => n && { truc: 'y', con: [n], tt };      // tt: hinh trang tri nam sau cum nay (veTrangTri)
  const khung = (n) => n && { truc: 'y', con: [n], tt: 'khung', dem: 1 };
  /** Cay bo cuc: chu + phien am di lien mot cum; nghia va anh dung ngoai the; the ngan va the dai chia luoi rieng */
  function dungCay(bc, ds, K) {
    // ghi chu ngan lam khoi chinh thi khong du nang de ganh mot cot / bac dau: lay tu dang day lam truc, ghi chu van duoc nhan rieng
    const truc = ds.find((k) => k.loai === 'tu' || k.loai === 'net');
    if (truc && THE_DAI.includes(ds[0].loai) && ['hai_cot', 'hai_cot_dao', 'chia_doi', 'bac_thang', 'khung_tranh'].includes(bc)) ds = [truc, ...ds.filter((k) => k !== truc)];
    const dt = K.dt, c = ds[0], la = (k, tang) => ({ k, chinh: k === c, tang: (tang || 1) * (k === goc && k !== c ? (dt ? 1.55 : 1.7) : k === c && goc && c !== goc && THE_DAI.includes(c.loai) ? .8 : 1) });
    // tu / chu dang day luon phai noi bat, ke ca khi AI lay ghi chu hay anh lam khoi chinh
    const goc = ds.find((k) => k.loai === 'tu' || k.loai === 'net'), kem = goc && c.loai !== 'phu' && ds.find((k) => k.loai === 'phu');
    const cum = (k, tang) => (k === goc && kem ? nCot([la(k, tang), la(kem)], { sat: 1 }) : la(k, tang));
    const con = ds.slice(1).filter((k) => k !== kem), mo = con.filter((k) => !laThe(k)), the = con.filter(laThe);
    const ngan = the.filter((k) => THE_NGAN.includes(k.loai)), dai = the.filter((k) => THE_DAI.includes(k.loai));
    const dapAn = ngan.length > 1 && ngan.every((k) => k.loai === 'dap-an');
    const khoiThe = (a, b, x = ngan, y = dai) => nCot([nLuoi(x.map((k) => la(k)), dapAn ? (dt && x.some((k) => k.chu.length > 13) ? 1 : 2) : x.some((k) => k.chu.length > 26) ? Math.min(a, dt ? 1 : 2) : a), nLuoi(y.map((k) => la(k)), b)]);
    const anh = mo.find((k) => k.loai === 'anh'), moChu = mo.filter((k) => k !== anh);
    const doi = (ds2) => {                       // khoi ngoai the: anh dung canh nghia, con lai moi khoi mot hang (may tinh: mot hang)
      const a = ds2.find((k) => k.loai === 'anh'), b = ds2.filter((k) => k !== a);
      if (!dt) return nHang(ds2.map((k) => cum(k)), { om: 1 });
      const cuoi = b[b.length - 1];
      return a && cuoi && cuoi.chu.length <= 14 ? nCot([...b.slice(0, -1).map((k) => cum(k)), nHang([la(a), cum(cuoi)], { om: 1 })]) : nCot(ds2.map((k) => cum(k)));
    };
    const nghiaNgan = mo.every((k) => k.loai === 'anh' || k.chu.length <= 24), gon = c.loai === 'net' || (c.loai === 'tu' && c.chu.length <= 2), keBen = !dt || (gon && nghiaNgan);   // khoi chinh du hep de dung canh khoi khac tren dien thoai
    const haiCot = (dao) => {
      if (!con.length) return cum(c);
      if (dt) {
        if (keBen && mo.length) { const h = [cum(c), nCot(mo.map((k) => cum(k)))]; return nCot([nHang(dao ? h.reverse() : h, { ts: dao ? [.52, .48] : [.48, .52] }), khoiThe(2, 1)]); }
        return dao && mo.length ? nCot([doi(mo), cum(c), khoiThe(2, 1)]) : nCot([cum(c), doi(mo), khoiThe(2, 1)]);
      }
      const phai = nCot([...moChu.map((k) => cum(k)), anh && la(anh), khoiThe(2, dai.length > 5 ? 2 : 1)], { trai: 1 }), h = [cum(c), phai];
      return nHang(dao ? h.reverse() : h, { ts: ((r) => (dao ? [1 - r, r] : [r, 1 - r]))(THE_DAI.includes(c.loai) && c.chu.length > 24 && dapAn ? .62 : .46) });
    };
    ds.forEach((k) => k.el && k.el.classList.toggle('is-doc-dung', bc === 'chu_doc' && k === goc && DD.docDuoc([k])));
    const hangMo = (x) => (dt ? doi(x) : nHang(x.map((k) => cum(k)), { om: 1 }));
    switch (bc) {
      case 'bia_sach': if (!dt && anh && c !== anh) return nHang([nCot([boc(cum(c, 1.25), con.length > 1 ? 'gach' : ''), ...moChu.map((k) => cum(k)), khoiThe(2, 1)], { trai: 2 }), la(anh, 1.75)], { ts: [.62, .38] });
        return nCot([boc(cum(c, dt ? 1.25 : 1.45), con.length && c.loai !== 'cau' ? 'gach' : ''), dt ? doi(mo) : nHang([...moChu, anh].filter(Boolean).map((k) => cum(k)), { om: 1 }), khoiThe(dt ? 2 : 4, dt ? 1 : 3)], { trai: 2 });
      case 'dai_ngang': {
        const canh = anh && c !== anh && keBen;
        return nCot([boc(canh ? nHang([cum(c, 1.1), la(anh)], { om: 1 }) : cum(c, 1.15), 'dai'), hangMo(canh ? moChu : mo), khoiThe(dt ? 2 : 4, dt ? 1 : 3)]);
      }
      case 'vong_sang': {
        const giua = boc(cum(c, 1.05), 'vong');
        return dt || !nghiaNgan ? nCot([giua, hangMo(mo), khoiThe(dt ? 2 : 4, dt ? 1 : 3)]) : nCot([nHang([anh && la(anh), giua, ...moChu.map((k) => cum(k))], { om: 1 }), khoiThe(4, 3)]);
      }
      case 'chia_doi': {
        const r = haiCot(false);
        if (r.con && r.con.length > 1) r.tt = 'chia';
        return r;
      }
      case 'khung_tranh': {
        if (!mo.length) return dt ? nCot([khung(cum(c)), khoiThe(2, 1)]) : nHang([khung(cum(c)), khoiThe(2, dai.length > 5 ? 2 : 1)], { ts: [.46, .54] });
        return nCot([dt ? nCot([khung(cum(c)), khung(doi(mo))]) : nHang([khung(cum(c)), khung(nCot([...moChu.map((k) => cum(k)), anh && la(anh)]))], { ts: [.56, .44] }), khoiThe(dt ? 2 : 4, dt ? 1 : 3)]);
      }
      case 'chu_doc': {
        if (!goc || !DD.docDuoc([goc])) return haiCot(true);
        const kh = ds.filter((k) => k !== goc && k.loai !== 'phu'), ph = ds.find((k) => k.loai === 'phu'), m2 = kh.filter((k) => !laThe(k)), a2 = m2.find((k) => k.loai === 'anh'), t2 = kh.filter(laThe);
        const the2 = khoiThe(2, 1, t2.filter((k) => THE_NGAN.includes(k.loai)), t2.filter((k) => THE_DAI.includes(k.loai))), chu2 = [...m2.filter((k) => k !== a2).map((k) => la(k)), a2 && la(a2)], cot = nCot([la(goc, 1.1), ph && la(ph)], { sat: 1 });
        // dien thoai: the ghi chu trai het be ngang o duoi, khong bi bop vao cot canh chu doc
        if (dt) return nCot([m2.length ? nHang([nCot(chu2), cot], { om: 1, tt: 'ke' }) : cot, the2]);
        return nHang([nCot([...chu2, the2], { trai: 1 }), cot], { om: 1, tt: 'ke' });
      }
      case 'can_canh': return nCot([cum(c, 1.25), doi(mo), khoiThe(dt ? 2 : 4, dt ? 1 : 3)]);
      case 'trung_tam': {
        const tren = anh && (!dt || gon) ? nHang([la(anh), cum(c)], { om: 1 }) : nCot([anh && la(anh), cum(c)]);
        return nCot([tren, ...moChu.map((k) => cum(k)), khoiThe(dt ? 2 : 3, dt ? 1 : 2)]);
      }
      case 'hai_cot': return haiCot(false);
      case 'hai_cot_dao': return haiCot(true);
      case 'anh_lon': {
        const a = c.loai === 'anh' ? c : anh;
        if (!a) return haiCot(false);
        const chu = [...(c === a ? [] : [c]), ...moChu], phai = [...chu.map((k) => cum(k)), khoiThe(2, 1)];
        return dt ? nCot([la(a, 1.25), ...phai]) : nHang([la(a, 1.7), nCot(phai, { trai: 1 })], { ts: [.44, .56] });
      }
      case 'bac_thang': {
        // may tinh thap: anh di chung bac voi khoi sau no, it bac thi chu moi to
        const gop = !dt && anh && 1 + mo.length + the.length > 3 ? (the.length === 1 ? the[0] : !the.length && moChu.length > 1 ? moChu[moChu.length - 1] : null) : null;
        if (gop) return nCot([cum(c, .85), ...moChu.filter((k) => k !== gop).map((k) => cum(k)), nHang([la(anh), cum(gop)], { om: 1 })], { bac: 1 });
        if (mo.length + the.length < 2) return haiCot(false);   // hai khoi chua thanh bac
        const u = [cum(c, .75), ...mo.map((k) => cum(k)), ...the.map((k) => la(k))], tang = u.length > 5 ? u.slice(0, 4 - (the.length > 4 ? 1 : 0)) : u, conLai = u.slice(tang.length);
        if (conLai.length) tang.push(khoiThe(dt ? 2 : 4, dt ? 1 : 2, conLai.map((x) => x.k).filter((k) => ngan.includes(k)), conLai.map((x) => x.k).filter((k) => dai.includes(k))));
        return nCot(tang, { bac: 1 });
      }
      case 'so_sanh': return nCot([keBen ? nHang([cum(c), ...mo.map((k) => cum(k, k === anh ? .8 : 1))], { om: 1 }) : nCot([cum(c), doi(mo)]), khoiThe(dt ? 2 : 4, dt ? 1 : Math.max(2, Math.min(4, dai.length)))]);
      default: {                                 // vay_quanh
        const giua = keBen ? nHang([cum(c), ...mo.map((k) => cum(k))], { om: 1 }) : nCot([cum(c), doi(mo)]);
        if (the.length < 2) return mo.length > 1 ? nCot([doi(mo.slice(0, 1)), cum(c), doi(mo.slice(1)), khoiThe(2, 1)]) : nCot([khoiThe(2, 1), giua]);
        const nua = Math.ceil(the.length / 2), nh = (x) => khoiThe(dt ? 2 : 4, dt ? 1 : 3, x.filter((k) => ngan.includes(k)), x.filter((k) => dai.includes(k)));
        return nCot([nh(the.slice(0, nua)), giua, nh(the.slice(nua))]);
      }
    }
  }

  /** Kich thuoc chu cua khoi o co f, be ngang toi da w. Nho lai: tim ti le s phai do nhieu lan */
  function doChu(k, f, w, nhanh) {
    const key = (nhanh ? 'n' : '') + (k.el.classList.contains('is-doc-dung') ? 'd' : '') + L.dataset.kieu + dotFont + '|' + f + '|' + Math.round(w), m = k.soDo || (k.soDo = new Map());
    if (m.has(key)) return m.get(key);
    const t = k.el.firstElementChild;
    k.el.style.width = Math.ceil(w) + 120 + 'px';
    t.style.fontSize = f + 'px'; t.style.maxWidth = w + 'px';
    const r = { w: t.offsetWidth + 1, h: t.offsetHeight, dong: 1, sw: Math.max(t.scrollWidth, t.offsetWidth) };
    if (nhanh && k.loai !== 'cong-thuc') {                                 // uoc so dong theo chieu cao mot dong, khoi doc tung manh chu
      if (r.w >= w - 2) { const g = k.loai + L.dataset.kieu + dotFont; if (!caoDong[g]) { const cs = parseFloat(getComputedStyle(t).lineHeight); caoDong[g] = cs / f || 1.3; } r.dong = Math.max(1, Math.round(r.h / (caoDong[g] * f))); }
    } else if (nhanh) r.dong = r.w >= w - 2 ? dongChu(t, true).length : 1;   // manh cong thuc co vien, dem: cao dong khong suy ra tu co chu
    else if (r.w >= w - 2 && k.loai !== 'tu') {       // da xuong dong: lay be ngang that cua dong dai nhat de the om sat
      const x = dongChu(t, k.loai === 'cong-thuc');
      r.dong = x.length;
      const hep = x.length ? Math.ceil(Math.max(...x.map((d) => d.r)) - Math.min(...x.map((d) => d.x)) + f * .16) + 2 : r.w;
      if (hep < r.w - 1) { t.style.maxWidth = hep + 'px'; if (t.offsetHeight <= r.h && t.scrollWidth <= hep + 1) r.w = hep; t.style.maxWidth = w + 'px'; }
    }
    m.set(key, r);
    return r;
  }
  /** Cac dong chu that (px man hinh): gop tung manh chu theo hang, phien am tinh vao dong ngay duoi no */
  function dongChu(t, theoCon) {
    const goc = [], am = [];
    if (theoCon) [...t.children].forEach((e) => goc.push(e.getBoundingClientRect()));
    else {
      const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT), g = document.createRange();
      while (w.nextNode()) { const n = w.currentNode; if (!n.data.trim()) continue; g.selectNodeContents(n); (n.parentElement.closest('rt') ? am : goc).push(...g.getClientRects()); }
    }
    const ds = [];
    goc.filter((r) => r.width > .5).sort((a, b) => a.top - b.top).forEach((r) => {
      const d = ds.find((x) => r.top < x.b - r.height * .4 && r.bottom > x.y + r.height * .4);
      if (d) { d.x = Math.min(d.x, r.left); d.r = Math.max(d.r, r.right); d.y = Math.min(d.y, r.top); d.b = Math.max(d.b, r.bottom); } else ds.push({ x: r.left, r: r.right, y: r.top, b: r.bottom });
    });
    am.forEach((r) => {
      const d = ds.filter((x) => x.b > r.bottom).sort((a, b) => a.y - b.y)[0];
      if (d) { d.y = Math.min(d.y, r.top); d.x = Math.min(d.x, r.left); d.r = Math.max(d.r, r.right); }
    });
    return ds;
  }

  /** Do cay o ti le s trong be ngang w. Q: { K, s, khe, san (co chu nho nhat), tran: {loai: co} } */
  function doCay(n, w, Q) {
    if (n.dem) {                                 // o khung: chua le quanh noi dung
      const p = Q.K.dt ? 12 : 24, m = doCay(n.con[0], w - 2 * p, Q);
      return (n.m = { w: m.w + 2 * p, h: m.h + 2 * p });
    }
    if (n.k) {
      const k = n.k, co = (Q.K.dt ? CO_DT : CO_MAY)[k.loai] || [40, 24], doc = k.el.classList.contains('is-doc-dung'), b = Math.min(doc ? Q.cao * .84 / (k.chu.length * 1.12) : 999, co[n.chinh ? 0 : 1] * n.tang * Q.s) * (k.loai === 'cau' && n.chinh && k.chu.length <= 7 ? 1.35 : k.loai === 'cong-thuc' && !n.chinh && k.chu.length > 24 ? .72 : 1);
      if (k.loai === 'anh' || k.coNet) { const d = Math.floor(Math.min(b, w)); return (n.m = { w: d, h: d }); }
      const [px, py] = dem(k, n.chinh, Q.K), rong = n.rong = Math.max(40, Math.floor(w - 2 * px)), dai = n.chinh && k.chu.length > 40 && k.loai !== 'tu' ? kep(Math.sqrt(40 / k.chu.length), .55, 1) : 1;
      const bac = (x) => (x > 60 ? Math.round(x / 4) * 4 : x > 26 ? Math.round(x / 2) * 2 : Math.round(x));   // lam tron co chu: do lai it lan hon
      let f = bac(Math.max(Q.san, Math.min(b * dai, n.chinh ? 999 : Math.min(Q.tran[k.loai] || 999, k.loai === 'tu' ? 999 : (Q.fChinh || 999) * .82)))), m = doChu(k, f, rong, Q.nhanh);
      for (let i = 0; i < 4 && m.sw > rong + 1 && f > Q.san; i++) { f = Math.max(Q.san, Math.min(f - 1, Math.floor(f * rong / m.sw))); m = doChu(k, f, rong, Q.nhanh); }
      // nghia / cau ngan ma be thanh cot chu hep thi xau: thu nho cho it dong lai
      const nhieu = k.loai === 'nghia' ? (k.chu.length <= 12 ? 1 : k.chu.length <= 30 ? 2 : k.chu.length <= 75 ? 3 : 9) : k.loai === 'cau' ? Math.ceil(k.chu.length / (Q.K.dt ? 7 : 9)) : k.loai === 'cong-thuc' ? Math.max(Q.K.dt ? 3 : 2, Math.ceil(k.chu.length / (Q.K.dt ? 11 : 24))) : k.loai === 'jp' ? (k.chu.length <= 9 ? 2 : 3) : k.loai === 'tu-nho' ? 3 : k.loai === 'dap-an' ? 2 : 99;
      while (m.dong > nhieu && f > Q.san + 3) { f = Math.max(Q.san + 3, Math.floor(f * .92)); m = doChu(k, f, rong, Q.nhanh); }
      if (m.sw > rong + 1) Q.tranNgang = true;
      if (!n.chinh && f < Math.round(b)) Q.moi[k.loai] = Math.min(Q.moi[k.loai] || 999, f);
      n.f = f;
      if (n.chinh && k.loai !== 'phu') Q.fMoi = f; else if (!n.chinh && k.loai !== 'tu') Q.toNhat = Math.max(Q.toNhat || 0, f);
      return (n.m = { w: Math.min(w, m.w + 2 * px), h: m.h + 2 * py });
    }
    const khe = n.sat ? Math.max(13, Q.khe * .55) : Q.khe;
    if (n.luoi) {                                // cac the cung be ngang; hang thieu the thi canh giua
      const cot = Math.max(...n.luoi.map((h) => h.length)), max = (w - khe * (cot - 1)) / cot;
      n.luoi.forEach((h) => h.forEach((x) => doCay(x, max, Q)));
      n.cw = Math.min(max, Math.max(...n.luoi.flat().map((x) => x.m.w)) + (Q.K.dt ? 6 : 20));
      const cao = n.luoi.map((h) => Math.max(...h.map((x) => x.m.h))), to = Math.max(...cao);
      n.cao = cao.map((c) => (c > to * .62 ? to : c));
      return (n.m = { w: n.cw * cot + khe * (cot - 1), h: n.cao.reduce((a, b) => a + b, 0) + khe * (n.cao.length - 1) });
    }
    if (n.truc === 'y') {
      n.con.forEach((x) => doCay(x, n.bac ? w * (Q.K.dt ? .88 : .6) : w, Q));
      return (n.m = { w: n.bac ? w : Math.max(...n.con.map((x) => x.m.w)), h: n.con.reduce((a, x) => a + x.m.h, 0) + khe * (n.con.length - 1) });
    }
    const kx = khe * (Q.K.dt ? 1.2 : 2) * (n.tt === 'chia' ? 1.7 : 1), trong = w - kx * (n.con.length - 1);
    if (n.ts) n.con.forEach((x, i) => doCay(x, trong * n.ts[i], Q));
    else {                                       // om: anh va chu ve net giu kich thuoc rieng, chu chia phan con lai
      const laCung = (x) => x.k ? x.k.loai === 'anh' || x.k.coNet : x.sat && x.con[0].k && laO(x.con[0].k), cung = n.con.filter(laCung), mem = n.con.filter((x) => !laCung(x));
      cung.forEach((x) => doCay(x, trong / n.con.length * 1.15, Q));
      let con = trong - cung.reduce((a, x) => a + x.m.w, 0);
      const nangHon = (x) => (x.chinh || (x.con && x.con[0].chinh) ? 1.7 : 1);   // khoi chinh duoc chia rong hon
      let tong = mem.reduce((a, x) => a + nangHon(x), 0);
      mem.map((x) => [x, doCay(x, con, Q).w]).sort((a, b) => a[1] / nangHon(a[0]) - b[1] / nangHon(b[0])).forEach(([x, r]) => { const phan = con * nangHon(x) / tong; if (r > phan) doCay(x, phan, Q); con -= x.m.w; tong -= nangHon(x); });
    }
    return (n.m = { w: n.ts ? w : n.con.reduce((a, x) => a + x.m.w, 0) + kx * (n.con.length - 1), h: Math.max(...n.con.map((x) => x.m.h)) });
  }
  /** Dat cay vao vung (x, y, w, h) -> ra: [{ k, f, o, trai }] */
  function datCay(n, x, y, w, h, Q, ra, trai) {
    const tt = ra.tt || (ra.tt = []);
    if (n.dem) {
      const m = n.con[0].m, rong = n.day2 ? w : Math.min(w, Math.max(n.m.w, w * .999));
      tt.push({ loai: 'khung', x, y, w: rong, h });
      return datCay(n.con[0], x, y + (h - m.h) / 2, rong, m.h, Q, ra, false);
    }
    if (n.tt && n.con.length === 1) {
      const m = n.con[0].m, x0 = trai ? x : x + (w - m.w) / 2, y0 = y + (h - m.h) / 2;
      tt.push({ loai: n.tt, x: x0, y: y0, w: m.w, h: m.h, khe: Q.khe });
    }
    if (n.k) {
      const day = n.day && laThe(n.k), rw = day ? w : Math.min(w, n.m.w), rh = day ? h : n.m.h;
      ra.push({ k: n.k, f: n.f, rong: n.rong, trai, chinh: n.chinh, o: { x: trai ? x : x + (w - rw) / 2, y: y + (h - rh) / 2, w: rw, h: rh } });
      return;
    }
    const khe = n.sat ? Math.max(13, Q.khe * .55) : Q.khe;
    let p = y + (h - n.m.h) / 2;
    if (n.luoi) {
      n.luoi.forEach((hg, i) => {
        const r = hg.length * n.cw + (hg.length - 1) * khe;
        let q = trai ? x : x + (w - r) / 2;
        hg.forEach((e) => { e.day = 1; datCay(e, q, p, n.cw, n.cao[i], Q, ra, false); q += n.cw + khe; });
        p += n.cao[i] + khe;
      });
      return;
    }
    if (n.truc === 'y') {
      const t = trai || n.trai === 2 || n.trai && !Q.K.dt;
      if (n.tt === 'chia') tt.push({ loai: 'chia', doc: 0, vi: p + n.con[0].m.h + khe / 2 });
      n.con.forEach((e, i) => {
        if (n.bac) { const bw = e.m.w; datCay(e, x + i * (w - Math.max(...n.con.map((z) => z.m.w))) / Math.max(1, n.con.length - 1), p, bw, e.m.h, Q, ra, false); } else datCay(e, x, p, w, e.m.h, Q, ra, t);
        p += e.m.h + khe;
      });
      return;
    }
    const kx = khe * (Q.K.dt ? 1.2 : 2) * (n.tt === 'chia' ? 1.7 : 1);
    let q = trai ? x : x + (w - n.m.w) / 2;
    if (n.tt) tt.push({ loai: n.tt, doc: 1, vi: q + (n.ts ? (w - kx * (n.con.length - 1)) * n.ts[0] : n.con[0].m.w) + kx / 2, y, h });
    n.con.forEach((e, i) => { const r = n.ts ? (w - kx * (n.con.length - 1)) * n.ts[i] : e.m.w; datCay(e, q, y, r, h, Q, ra, false); q += r + kx; });
  }
  /** Xep ds theo bo cuc bc: thu cac vung trong (ca san, tren dau meo, ben trai meo), lay vung cho chu to nhat. null: khong vua */
  function giai(bc, ds, K, san0) {
    const cay = dungCay(bc, ds, K), v = V(K), m = K.meo, vung = [];
    if (!m || !K.dt) vung.push([v, 1.04]);
    if (m) { vung.push([{ ...v, h: Math.min(v.h, m.y - 8 - v.y) }, 1]); if (!K.dt) vung.push([{ ...v, w: Math.min(v.w, m.x - 12 - v.x) }, bc === 'chu_doc' ? 1.5 /* can chieu cao */ : 1]); }
    const cham = (ra) => m && ra.some(({ o }) => o.x + o.w > m.x - 6 && o.y + o.h > m.y - 6);
    const thu = (o, s, khe, ky) => {
      const Q = { K, s, cao: o.h, nhanh: !ky, khe: khe || K.khe * 1.3, san: san0 || (K.dt ? 14 : 17), tran: {}, moi: {} };
      doCay(cay, o.w, Q);
      if (Object.keys(Q.moi).length || Q.toNhat > Q.fMoi * .82) { Q.fChinh = Q.fMoi; Q.tran = Q.moi; Q.moi = {}; Q.tranNgang = false; doCay(cay, o.w, Q); }
      if (Q.tranNgang || cay.m.h > o.h + .5 || cay.m.w > o.w + 1) return null;
      const ra = [];
      datCay(cay, o.x, o.y, o.w, o.h, Q, ra);
      return cham(ra) ? null : ra;
    };
    let tot = null;
    vung.forEach(([o, uu]) => {
      let a = K.dt ? .5 : .45, b = K.dt ? 1.75 : 1.7;
      if (tot) { a = Math.max(a, tot.s * tot.uu / uu * 1.03); if (a >= b) return; }   // vung sau chi dang do khi cho chu to hon vung truoc
      let ra = thu(o, a);
      if (!ra) return;
      const het = thu(o, b);
      if (het) { a = b; ra = het; } else for (let i = 0; i < 6; i++) { const s = (a + b) / 2, r = thu(o, s); if (r) { a = s; ra = r; } else b = s; }
      if (!tot || a * uu > tot.s * tot.uu) tot = { s: a, uu, o, ra };
    });
    if (!tot) return null;
    for (let s = tot.s; ; s *= .93) { const r = thu(tot.o, s, 0, true); if (r) { tot.s = s; tot.ra = r; break; } if (s < .45) { tot.s = s; break; } }   // do ky moi biet xuong dong that: ha dan toi khi vua
    for (const nhan of [2.6, 2.1, 1.7]) { const r = thu(tot.o, tot.s, K.khe * nhan, true); if (r) { tot.ra = r; break; } }   // con thua cho: gian khoang cach
    tot.ra.s = tot.s;
    return tot.ra;
  }

  // ------------------------------------------------------------------ khoi
  /** Cau theo tung tu (karaoke). Dau cau dinh vao tu truoc, khong roi xuong dau dong */
  function cauHtml(tokens) {
    const ds = tokens || [], dau = (t) => t && /^[。、！？!?…」』）]+$/.test(t.kanji || t.text || '');
    return `${ds.map((t, i) => `${dau(ds[i + 1]) && !dau(t) ? '<span class="ai-dinh">' : ''}<span class="ai-tok${t.isKeyGrammar ? ' is-khoa' : ''}" data-i="${i}">${C.tok(t, i, ds)}</span>${dau(t) && !dau(ds[i + 1]) && i ? '</span>' : ''}`).join('')}`;
  }
  function noiDung(k) {
    const e = C.esc, nhan = k.nhan ? `<small>${e(k.nhan)}</small>` : '';
    switch (k.loai) {
      case 'tu': return `<span lang="ja">${C.ruby(k.chu, k.doc)}</span>`;
      case 'tu-nho': return `<span lang="ja">${C.ruby(k.chu, k.doc)}</span><em>${C.jp(k.nghia || '')}</em>`;
      case 'cau': return `<span lang="ja">${cauHtml(k.tokens)}</span>`;
      case 'cong-thuc': {
        const ct = C.congThuc(k.chu);
        return ct && ct.phan && ct.phan.length
          ? ct.phan.map((p, i) => `<span class="ai-phan ${p.loai === 'o' ? 'is-o' : 'is-chu'}" data-j="${i}">${C.jp(p.chu || p.nhan || '')}</span>`).reduce((s, h, i) => (i && /^[、。・,;]+$/.test(String(ct.phan[i].chu || '').trim()) ? s.slice(0, -1).concat(`<span class="ai-dinh">${s[s.length - 1]}${h}</span>`) : s.concat(h)), []).join('')
          : k.chu.split(/\s*\u3000\s*|\s{2,}/).filter(Boolean).map((x) => `<span class="ai-ve-ct">${C.jp(x)}</span>`).join('');   // khong tach duoc o: moi ve mot cum, xuong dong theo ve
      }
      case 'phu': return `<span>${e(k.chu).replace(/-/g, '\u2011')}</span>`;   // gach noi khong ngat dong ("-chan")
      default: return nhan + `<span>${C.jp(k.chu.replace(/([(（])\s+/g, '$1').replace(/\s+([)）])/g, '$1').replace(/(^|[\s'"(（])-(?=\S)/g, '$1\u2011'))}</span>`;   // ngoac dinh vao chu, khong roi xuong dau dong
    }
  }
  function dungKhoi(k) {
    const el = mk('ai-khoi l-' + k.loai, null);
    el.dataset.khoi = k.id;
    if (k.loai === 'anh') {
      if (k.tron) el.classList.add('is-tron');
      const im = new Image();
      im.decoding = 'async'; im.alt = ''; im.src = k.src;
      el.appendChild(im);
    } else {
      const t = mk('ai-chu', el, k.loai === 'net' ? '' : noiDung(k));
      bocTieng(k, t);
      if (k.loai === 'net') { t.lang = 'ja'; k.coNet = !!(window.SenseiStrokes && SenseiStrokes.get && SenseiStrokes.get(k.chu)); if (!k.coNet) t.textContent = k.chu; }
    }
    k.el = el;
    return el;
  }
  // ------------------------------------------------------------------ hieu ung vao: chu cai, tieng, manh cong thuc, anh deu co kieu rieng
  const VAO = {
    truot: { x: -70, opacity: 0, duration: .5, ease: 'power3.out' },
    phong_to: { scale: .6, opacity: 0, duration: .5, ease: 'back.out(1.2)' },
    lat: { rotationY: 80, opacity: 0, duration: .6, ease: 'power3.out', transformPerspective: 900 },
    roi: { y: -90, rotation: -5, opacity: 0, duration: .6, ease: 'bounce.out' },
    viet_ra: { clipPath: 'inset(0% 100% 0% 0%)', duration: .7, ease: 'power2.inOut' },
    mo_dan: { opacity: 0, y: 12, duration: .6, ease: 'power1.out' },
    nay: { y: 60, scaleY: .4, opacity: 0, duration: .8, ease: 'elastic.out(1,.6)', transformOrigin: '50% 100%' },
    xoay: { rotation: -9, scale: .7, opacity: 0, duration: .6, ease: 'back.out(1.2)' },
  };
  // tung chu cai cua tu chinh / tung manh cua cau va cong thuc
  const VAO_CHU = {
    truot: { x: -50, opacity: 0, ease: 'power3.out' }, phong_to: { scale: 0, opacity: 0, ease: 'back.out(2.2)' }, lat: { rotationX: -95, opacity: 0, transformPerspective: 600, transformOrigin: '50% 100%', ease: 'back.out(1.4)' },
    roi: { y: -130, rotation: (i) => (i % 2 ? 12 : -12), opacity: 0, ease: 'bounce.out' }, viet_ra: { clipPath: 'inset(-30% 100% -10% 0%)', ease: 'power2.inOut' }, mo_dan: { y: 26, opacity: 0, ease: 'power2.out' },
    nay: { y: 90, scaleY: .3, opacity: 0, transformOrigin: '50% 100%', ease: 'elastic.out(1,.55)' }, xoay: { rotation: (i) => (i % 2 ? 40 : -40), scale: .2, opacity: 0, ease: 'back.out(2)' },
  };
  const VAO_ANH = [
    { clipPath: 'circle(0% at 50% 50%)', duration: .8, ease: 'power2.inOut' },
    { y: -70, rotation: -10, opacity: 0, duration: .75, ease: 'bounce.out' },
    { clipPath: 'inset(0% 0% 100% 0%)', duration: .7, ease: 'power3.inOut' },
    { rotationY: 100, opacity: 0, transformPerspective: 900, duration: .7, ease: 'back.out(1.3)' },
    { scale: 1.5, opacity: 0, duration: .55, ease: 'power3.out' },
  ];
  /** Khoi k vao san, tre giay sau. Tra ve giay ket thuc */
  function vao(k, hieuUng, tre) {
    const el = k.el, xoa = { clearProps: 'transform,clipPath,opacity' }, t = el.firstElementChild;
    const manh = k.loai === 'tu' ? t.querySelectorAll('.ai-kt') : k.loai === 'cau' ? t.querySelectorAll('.ai-tok') : k.loai === 'cong-thuc' ? t.querySelectorAll('.ai-phan') : [];
    if (k.loai === 'anh') { const v = VAO_ANH[Math.floor(Math.random() * VAO_ANH.length)]; G.from(el, { ...v, delay: tre, ...xoa }); return tre + v.duration; }
    if (manh.length) {
      const v = VAO_CHU[hieuUng] || VAO_CHU.phong_to, d = /elastic|bounce/.test(v.ease) ? .8 : .5, st1 = Math.min(.09, .7 / manh.length);
      if (laThe(k)) G.from(el, { opacity: 0, scale: .9, duration: .35, delay: tre, ease: 'power2.out', ...xoa });
      G.from(manh, { ...v, duration: d, stagger: st1, delay: tre + (laThe(k) ? .15 : 0), ...xoa });
      return tre + .15 + d + st1 * manh.length;
    }
    const v = VAO[hieuUng] || VAO.phong_to, tu = t.querySelectorAll('.ai-w');
    G.from(el, { ...v, delay: tre, ...xoa });
    if (tu.length > 2) G.from(tu, { opacity: 0, duration: .25, stagger: Math.min(.05, .9 / tu.length), delay: tre + .2, clearProps: 'opacity' });   // chu hien dan tung tieng nhu dang viet
    return tre + v.duration + (tu.length > 2 ? .5 : 0);
  }
  /** Boc tung tieng (.ai-w, van la inline: khong doi cach xuong dong) va tung chu cua tu chinh (.ai-kt) */
  function bocTieng(k, t) {
    if (k.loai === 'tu') {
      const g = t.firstElementChild;
      [...g.childNodes].forEach((n) => {
        if (n.nodeType === 3) n.replaceWith(...[...n.data].map((c) => { const i = document.createElement('i'); i.className = 'ai-kt'; i.textContent = c; return i; }));
        else { const i = document.createElement('i'); i.className = 'ai-kt'; n.replaceWith(i); i.appendChild(n); }
      });
      return;
    }
    if (!['nghia', 'ghi', 'y', 'dap-an'].includes(k.loai)) return;
    const w = document.createTreeWalker(t.lastElementChild, NodeFilter.SHOW_TEXT), ds = [];
    while (w.nextNode()) if (w.currentNode.data.trim() && !w.currentNode.parentElement.closest('ruby')) ds.push(w.currentNode);
    ds.forEach((n) => n.replaceWith(...n.data.split(/(\s+)/).filter(Boolean).map((c) => { if (!c.trim()) return document.createTextNode(c); const i = document.createElement('i'); i.className = 'ai-w'; i.textContent = c; return i; })));
  }

  // ------------------------------------------------------------------ hinh trang tri theo bo cuc (nam sau moi khoi, khong che chu)
  let tt = null;                                 // { el, chia: 'dai' }
  function oTrangTri(o, K) {                     // o do duoc -> o ve (px)
    const W = K.W, H = K.H;
    if (o.loai === 'khung') return [o.x, o.y, o.w, o.h];
    if (o.loai === 'dai') { const d = Math.min(K.dt ? 14 : 26, o.khe * .5); return [-W * .04, o.y - d, W * 1.08, o.h + 2 * d]; }
    if (o.loai === 'vong') { const r = Math.min(Math.hypot(o.w, o.h) / 2 + (K.dt ? 12 : 26), Math.max(W, H) * .6); return [o.x + o.w / 2 - r, o.y + o.h / 2 - r, 2 * r, 2 * r]; }
    if (o.loai === 'gach') return [o.x, o.y + o.h + o.khe / 2 - 3, Math.min(o.w, K.dt ? 90 : 170), 6];
    if (o.loai === 'ke') return [o.vi - 1, o.y + o.h * .08, 2, o.h * .84];
    return o.doc ? [-2, -2, o.vi + 2, H + 4] : [-2, -2, W + 4, o.vi + 2];
  }
  function veTrangTri(ds, K, ngay, cat) {
    const kieu = ds.map((o) => o.loai + (o.doc || 0)).join(), dat = (e, o) => { const [x, y, w, h] = oTrangTri(o, K).map(Math.round); return { left: x, top: y, width: w, height: h }; };
    if (tt && tt.kieu === kieu && !cat && tt.el.isConnected) {      // cung loai hinh: chay theo cho moi
      [...tt.el.children].forEach((e, i) => { ngung(e); G.set(e, { clearProps: 'transform,opacity' }); if (ngay || C.giam) G.set(e, dat(e, ds[i])); else G.to(e, { ...dat(e, ds[i]), duration: .6, ease: 'power3.inOut' }); });
      return;
    }
    if (tt) { const cu = tt.el; tt = null; if (ngay) { ngung([...cu.children]); cu.remove(); } else if (cat) G.delayedCall(cat, () => cu.remove()); else G.to(cu, { opacity: 0, duration: D(.3), onComplete: () => cu.remove() }); }
    if (!ds.length) return;
    const el = document.createElement('div');
    el.className = 'ai-tt';
    san.insertBefore(el, san.firstChild);
    ds.forEach((o) => {
      const e = mk('tt-' + o.loai + (o.doc ? ' is-doc' : ''), el, '', 'i');
      G.set(e, dat(e, o));
    });
    tt = { el, kieu };
    if (ngay || C.giam) return;
    const v = { khung: { opacity: 0, scale: .92, duration: .45, ease: 'back.out(1.4)' }, dai: { scaleX: 0, transformOrigin: '0% 50%', duration: .6, ease: 'power3.out' }, vong: { scale: 0, duration: .8, ease: 'back.out(1.3)' }, gach: { scaleX: 0, transformOrigin: '0% 50%', duration: .5, ease: 'power3.out' }, ke: { scaleY: 0, transformOrigin: '50% 0%', duration: .7, ease: 'power2.out' }, chia: ds[0].doc ? { xPercent: -100, duration: .65, ease: 'power3.out' } : { yPercent: -100, duration: .65, ease: 'power3.out' } }[ds[0].loai];
    G.from([...el.children], { ...v, delay: cat, stagger: .09, clearProps: 'transform,opacity' });
  }

  // ------------------------------------------------------------------ chuyen canh
  // Man mau quet qua: noi dung doi luc man che kin (treCat giay). 'day', 'sau', 'xoay_san': khong che, canh cu di ra canh moi di vao.
  let treCat = 0, raCu = null, nenLan = 0, manCu = null, chuyenGan = [];
  const khoiMau = (cha, n, cls) => Array.from({ length: n }, () => mk(cls || '', cha, '', 'i'));
  const MAN = {
    quet_cheo(m, W, H, tl) {
      const d = khoiMau(m, 3); d.forEach((e, i) => { Object.assign(e.style, { left: -W * .5 + 'px', top: '-5%', width: W * 2 + 'px', height: '110%', background: `var(--${['p', 'm', 't'][i]})` }); if (i === 2) e.style.background = 'var(--m)'; });
      tl.fromTo(d, { x: -W * 2.3, skewX: -14 }, { x: W * 2.3, skewX: -14, duration: .95, stagger: .05, ease: 'power1.inOut' }, 0); return .52;
    },
    vong_tron(m, W, H, tl) {
      const r = Math.hypot(W, H) * 1.05, x = W * (.2 + Math.random() * .6), y = H * (.2 + Math.random() * .5), d = khoiMau(m, 2);
      d.forEach((e, i) => Object.assign(e.style, { left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', borderRadius: '50%', background: `var(--${i ? 'm' : 'p'})` }));
      tl.fromTo(d, { scale: 0 }, { scale: 1, duration: .5, stagger: .08, ease: 'power2.in' }, 0).to(m, { opacity: 0, duration: .35, ease: 'power1.out' }, .64); return .58;
    },
    rem(m, W, H, tl) {
      const n = W < 640 ? 5 : 9, d = khoiMau(m, n);
      d.forEach((e, i) => Object.assign(e.style, { left: i * 100 / n + '%', top: 0, width: 100 / n + .3 + '%', height: '100%', background: `var(--${i % 2 ? 'm' : 't'})` }));
      if (getComputedStyle(L).getPropertyValue('--t').trim() === 'transparent') d.forEach((e) => { e.style.background = 'var(--m)'; });
      tl.fromTo(d, { scaleY: 0, transformOrigin: (i) => (i % 2 ? '50% 100%' : '50% 0%') }, { scaleY: 1, duration: .34, stagger: .025, ease: 'power3.in' }, 0)
        .set(d, { transformOrigin: (i) => (i % 2 ? '50% 0%' : '50% 100%') }, .58).to(d, { scaleY: 0, duration: .38, stagger: .025, ease: 'power3.out' }, .6); return .57;
    },
    o_vuong(m, W, H, tl) {
      const c = W < 640 ? 4 : 8, h = W < 640 ? 7 : 5, d = khoiMau(m, c * h);
      d.forEach((e, i) => Object.assign(e.style, { left: (i % c) * 100 / c + '%', top: Math.floor(i / c) * 100 / h + '%', width: 100 / c + .3 + '%', height: 100 / h + .3 + '%', background: 'var(--m)' }));
      const tu = [0, 'center', 'end', 'random'][Math.floor(Math.random() * 4)], st1 = { amount: .26, grid: [h, c], from: tu };
      tl.fromTo(d, { scale: 0, rotation: 45 }, { scale: 1.02, rotation: 0, duration: .3, stagger: st1, ease: 'power2.out' }, 0).to(d, { scale: 0, rotation: -45, duration: .3, stagger: st1, ease: 'power2.in' }, .62); return .58;
    },
    lat_trang(m, W, H, tl) {
      const [e] = khoiMau(m, 1, 'ai-trang');
      Object.assign(e.style, { inset: 0 });
      tl.fromTo(e, { rotationY: 92, transformOrigin: '100% 50%', transformPerspective: 1700 }, { rotationY: 0, duration: .45, ease: 'power2.in' }, 0)
        .set(e, { transformOrigin: '0% 50%' }, .48).to(e, { rotationY: -92, duration: .5, ease: 'power2.out' }, .5); return .47;
    },
    toc_do(m, W, H, tl) {
      const r = Math.hypot(W, H), [e] = khoiMau(m, 1);
      Object.assign(e.style, { left: W / 2 - r + 'px', top: H / 2 - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', background: 'repeating-conic-gradient(var(--c) 0 1.3deg, var(--m) 1.3deg 5deg, var(--n) 5deg 6deg, var(--m) 6deg 9deg)' });
      tl.fromTo(e, { scale: .2, opacity: 0, rotation: -8 }, { scale: .8, opacity: 1, rotation: 0, duration: .22, ease: 'power3.out' }, 0).to(e, { scale: 1, duration: .2, ease: 'none' }, .22).to(e, { scale: 2.4, opacity: 0, duration: .35, ease: 'power2.in' }, .42); return .32;
    },
    muc_loang(m, W, H, tl) {
      const n = W < 640 ? 6 : 9, r = Math.max(W, H) * .62, d = khoiMau(m, n);
      d.forEach((e, i) => { const x = ((i * .618 + Math.random() * .12) % 1) * W, y = ((i + .5) / n) * H; Object.assign(e.style, { left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', borderRadius: '46% 54% 52% 48% / 53% 47% 55% 45%', background: 'var(--m)' }); });
      tl.fromTo(d, { scale: 0, rotation: -40 }, { scale: 1.15, rotation: 0, duration: .55, stagger: .025, ease: 'power2.in' }, 0).to(m, { opacity: 0, duration: .45, ease: 'power1.inOut' }, .74); return .7;
    },
    ke_net(m, W, H, tl) {
      const [e, v] = khoiMau(m, 2);
      e.className = 'ai-giay'; Object.assign(e.style, { inset: 0 });
      Object.assign(v.style, { left: '-3px', top: 0, width: '6px', height: '100%', background: 'var(--m)', boxShadow: '0 0 22px 5px var(--m)' });
      tl.fromTo(e, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .42, ease: 'power1.inOut' }, 0).fromTo(v, { x: 0 }, { x: W, duration: .42, ease: 'power1.inOut' }, 0)
        .set(v, { x: 0 }, .5).to(e, { clipPath: 'inset(0% 0% 0% 100%)', duration: .45, ease: 'power1.inOut' }, .5).to(v, { x: W, duration: .45, ease: 'power1.inOut' }, .5); return .46;
    },
    manh_vo(m, W, H, tl) {                       // 4 tam giac nhon tu 4 canh khep vao giua roi bung ra
      const d = khoiMau(m, 4), q = ['0 0,100% 0,50% 58%', '100% 0,100% 100%,42% 50%', '0 100%,100% 100%,50% 42%', '0 0,0 100%,58% 50%'], mau = ['m', 'p', 'm', 'c'];
      d.forEach((e, i) => Object.assign(e.style, { inset: '-2%', background: `var(--${mau[i]})`, clipPath: `polygon(${q[i]})` }));
      const x = (k) => (i) => [0, W * k, 0, -W * k][i], y = (k) => (i) => [-H * k, 0, H * k, 0][i];
      const [day] = khoiMau(m, 1); Object.assign(day.style, { inset: 0, background: 'var(--m)' }); m.insertBefore(day, m.firstChild);
      tl.fromTo(d, { x: x(1.05), y: y(1.05) }, { x: 0, y: 0, duration: .42, stagger: .03, ease: 'power3.in' }, 0).fromTo(day, { opacity: 0 }, { opacity: 1, duration: .04 }, .48).set(day, { opacity: 0 }, .6)
        .to(d, { x: x(1.05), y: y(1.05), rotation: (i) => [6, -6, 5, -5][i], duration: .45, stagger: .02, ease: 'power2.in' }, .6); return .55;
    },
    cua_truot(m, W, H, tl) {                     // hai canh cua giay khep lai roi keo ra
      const d = khoiMau(m, 2, 'ai-cua');
      d.forEach((e, i) => Object.assign(e.style, { top: 0, height: '100%', width: '50.3%', left: i ? '49.7%' : 0 }));
      const ra = (i) => (i ? W * .52 : -W * .52);
      tl.fromTo(d, { x: ra }, { x: 0, duration: .5, ease: 'power2.inOut' }, 0).to(d, { x: ra, duration: .55, ease: 'power2.inOut' }, .68); return .58;
    },
    khung_truot(m, W, H, tl) {                   // 4 khung manga lao vao tu 4 phia, ghep kin, roi tach ra
      const d = khoiMau(m, 4, 'ai-khung-lao'), o = [[-1, -1, 62, 46], [60, -1, 42, 58], [-1, 44, 62, 58], [60, 56, 42, 46]];
      d.forEach((e, i) => { const [l, t2, w, h] = o[i]; Object.assign(e.style, { left: l + '%', top: t2 + '%', width: w + '%', height: h + '%', backgroundColor: `var(--${i % 3 ? 'n' : 'm'})` }); });
      const x = (i) => [-W * 1.1, 0, 0, W * 1.1][i], y = (i) => [0, -H * 1.1, H * 1.1, 0][i];
      tl.fromTo(d, { x, y }, { x: 0, y: 0, duration: .3, stagger: .07, ease: 'power4.out' }, 0).to(d, { x: (i) => -x(i), y: (i) => -y(i), duration: .36, stagger: .04, ease: 'power3.in' }, .66); return .58;
    },
    bong_den(m, W, H, tl) {                      // den dem no sang phu kin roi mo dan
      const [nen] = khoiMau(m, 1), n = W < 640 ? 9 : 14, d = khoiMau(m, n);
      Object.assign(nen.style, { inset: 0, background: 'var(--n)' });
      d.forEach((e, i) => { const r = Math.max(W, H) * (.1 + Math.random() * .16); Object.assign(e.style, { left: ((i * .618) % 1) * W - r + 'px', top: Math.random() * H - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', borderRadius: '50%', background: `radial-gradient(circle, color-mix(in srgb, var(--${i % 3 ? 'm' : 'c'}) 80%, transparent) 0 38%, transparent 70%)` }); });
      tl.fromTo(nen, { opacity: 0 }, { opacity: 1, duration: .4, ease: 'power1.in' }, .12).fromTo(d, { scale: 0, opacity: .9 }, { scale: 1, duration: .6, stagger: .025, ease: 'power2.out' }, 0)
        .to(nen, { opacity: 0, duration: .4 }, .72).to(d, { scale: 1.5, opacity: 0, y: -H * .08, duration: .55, stagger: .015, ease: 'power1.in' }, .68); return .6;
    },
    canh_hoa(m, W, H, tl) {                      // la, canh hoa bay cheo qua man suong
      const [nen] = khoiMau(m, 1), n = W < 640 ? 14 : 24, d = khoiMau(m, n);
      Object.assign(nen.style, { inset: 0, background: 'var(--n)' });
      d.forEach((e, i) => { const r = Math.min(W, H) * (.05 + Math.random() * .09); Object.assign(e.style, { left: -r + 'px', top: H * (i / n) * 1.25 - H * .25 + 'px', width: r * 1.5 + 'px', height: r + 'px', borderRadius: i % 2 ? '0 100% 0 100%' : '100% 0 100% 0', background: `var(--${['m', 'p', 'm', 't'][i % 4]})` }); });
      tl.fromTo(nen, { opacity: 0 }, { opacity: 1, duration: .4, ease: 'power1.inOut' }, .15).to(nen, { opacity: 0, duration: .5, ease: 'power1.inOut' }, .72)
        .fromTo(d, { x: () => -W * .1 - Math.random() * W * .3, y: 0, rotation: () => Math.random() * 180 }, { x: () => W * 1.15 + Math.random() * W * .2, y: () => H * (.12 + Math.random() * .2), rotation: '+=300', duration: () => .95 + Math.random() * .3, ease: 'sine.inOut' }, 0); return .62;
    },
    dong_ho(m, W, H, tl) {                       // kim quet tron phu man, roi quet tiep de mo
      const r = Math.hypot(W, H) / 2 + 4, [e, k] = khoiMau(m, 2), g = { a: 0, b: 0 };
      Object.assign(e.style, { left: W / 2 - r + 'px', top: H / 2 - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', borderRadius: '50%' });
      Object.assign(k.style, { left: W / 2 - 2 + 'px', top: H / 2 - r + 'px', width: '4px', height: r + 'px', background: 'var(--c)', transformOrigin: '50% 100%' });
      const ve = () => { e.style.background = `conic-gradient(transparent ${g.b}deg, var(--m) ${g.b}deg ${g.a}deg, transparent ${g.a}deg)`; k.style.transform = `rotate(${g.a < 360 ? g.a : g.b}deg)`; };
      ve();
      tl.to(g, { a: 360, duration: .5, ease: 'power1.inOut', onUpdate: ve }, 0).to(g, { b: 360, duration: .5, ease: 'power1.inOut', onUpdate: ve }, .62); return .56;
    },
  };
  // khong che man: canh cu di ra theo mot huong, canh moi vao bang hieu ung cua tung khoi
  const DAY = {
    day: () => ({ x: () => -L.clientWidth, duration: .5, ease: 'power3.in' }),
    day_len: () => ({ y: () => -L.clientHeight, duration: .5, ease: 'power3.in' }),
    sau: () => ({ scale: 1.9, opacity: 0, duration: .42, ease: 'power2.in' }),
    no_tung: () => { const W = L.clientWidth, H = L.clientHeight, g = L.getBoundingClientRect(), tam = (e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - g.left - W / 2, y = r.top + r.height / 2 - g.top - H / 2, d = Math.hypot(x, y) || 1; return [x / d, d < 2 ? -1 : y / d]; };
      return { x: (i, e) => tam(e)[0] * W * .9, y: (i, e) => tam(e)[1] * H, rotation: () => Math.random() * 50 - 25, duration: .45, ease: 'power2.in' }; },
    xoay_san: () => ({ rotationY: -75, x: () => -L.clientWidth * .5, opacity: 0, duration: .5, ease: 'power2.in', transformPerspective: 1200 }),
  };
  /** Chay ham doi noi dung fn ben trong mot chuyen canh. chiMan: chi dung loai che man (canh co khoi giu lai) */
  let epChuyen = '';                             // cong cu kiem: cho chay kieu bat ky du khac phong cach
  function voiChuyen(ten, fn, chiMan) {
    let da = false;
    const lam = () => { da = true; return fn(); };
    try { return chayChuyen(ten, lam, chiMan); } catch (e) {
      if (da) throw e;                           // loi cua chinh canh moi
      console.warn('[ai] chuyen canh ' + ten + ' loi, doi thang', e);
      if (manCu) { manCu.tl.kill(); manCu.m.remove(); manCu = null; }
      raCu = null; treCat = 0;
      return fn();
    }
  }
  function chayChuyen(ten, fn, chiMan) {
    if (C.giam || !san || !san.children.length) return fn();
    const hop = (DD.KIEU.find((k) => k.id === L.dataset.kieu) || DD.KIEU[0]).chuyen.filter((x) => !chiMan || MAN[x]), con = hop.filter((x) => !chuyenGan.includes(x));
    if (epChuyen) { ten = epChuyen; epChuyen = ''; } else if (!hop.includes(ten)) ten = (con.length ? con : hop)[Math.floor(Math.random() * (con.length || hop.length))];
    chuyenGan = [ten, ...chuyenGan].slice(0, 2);
    if (MAN[ten]) {
      if (manCu) { manCu.tl.kill(); manCu.m.remove(); }
      const m = mk('ai-man', L), cs = getComputedStyle(L);
      ['m', 'mc', 'c', 't', 'p', 'n'].forEach((x) => m.style.setProperty('--' + x, cs.getPropertyValue('--' + x)));   // giu mau luc bat dau: nen doi giua chung thi man khong nhay mau
      const xong = () => { tl.kill(); m.remove(); if (manCu && manCu.m === m) manCu = null; };
      const tl = G.timeline({ onComplete: xong });
      manCu = { m, tl };
      treCat = MAN[ten](m, L.clientWidth, L.clientHeight, tl);
      L.dataset.chuyen = ten;
      try { return fn(); } finally { treCat = 0; }
    } else {
      raCu = DAY[ten](); treCat = .32; L.dataset.chuyen = ten;
      try { return fn(); } finally { raCu = null; treCat = 0; }
    }
  }
  function datNen(n) {
    const c = ++nenLan, lam = () => { if (c === nenLan && L) L.dataset.nen = n; };
    if (treCat) G.delayedCall(treCat, lam); else lam();
  }
  /** Hinh nen troi sang cho khac o moi muc: moi phong cach mot loai hinh (css .ai-nen i) */
  function doiNen(ngay) {
    const ds = L && L.querySelectorAll('.ai-nen i');
    if (!ds) return;
    ds.forEach((e, i) => { const o = { xPercent: -50, yPercent: -50, x: L.clientWidth * [.08 + Math.random() * .3, .62 + Math.random() * .34, .2 + Math.random() * .6][i], y: L.clientHeight * [.55 + Math.random() * .5, Math.random() * .35, .8 + Math.random() * .25][i], rotation: Math.random() * 90 - 45, scale: .7 + Math.random() * .7 }; if (ngay || C.giam) G.set(e, o); else G.to(e, { ...o, duration: 1.6 + i * .3, ease: 'power2.inOut', overwrite: true }); });
  }

  /** Chat cho: bo mot khoi phu. Khoi dau, tu, chu va nghia o lai toi cung; boCu: khoi vua duoc goi len (cuoi mang) cung o lai */
  const COT_LOI = /^(tu|chu|nghia|cau|cong_thuc|y_1)$/;
  function botMot(ids, boCu) {
    const phu = ids.filter((id, i) => i && !COT_LOI.test(id) && !(boCu && i === ids.length - 1)), x = phu.length ? phu[boCu ? 0 : phu.length - 1] : boCu && ids.length > 2 ? ids[1] : ids[ids.length - 1];
    return ids.filter((id) => id !== x);
  }
  /** Man chua duoc bao nhieu khoi ma chu van doc duoc: bo bot tu cuoi (dauTien) hoac bo khoi cu nhat, luon giu khoi chinh */
  function gioiHan(ids, boCu) {
    const dt = doKhung().dt, dai = (ds) => ds.slice(1).reduce((t, id) => t + (/anh|nguoi/.test(id) ? 40 : st.khoi.get(id).chu.length), 0);
    ids = ids.filter((id) => st.khoi.has(id));
    while (ids.length > 2 && (ids.length > (dt ? 5 : 8) || dai(ids) > (dt ? 210 : 900))) ids = botMot(ids, boCu);
    return ids;
  }
  /** Khoi co cue rieng: chua len man cho toi khi Sensei noi toi (hoac het nhip); khoi dang co luc do chiem tron cho */
  const HEN_LO = { vocab: /^(nghia|ghi_chu)$/, kanji: /^(nghia|am_|meo_nho|de_nham|tu_ghep)/, 'grammar-intro': /^(y_|luu_y|van_hoa)/, example: /^nghia$/, kaiwa: /^nghia$/, quiz: /^dap_an/ };
  const duocLo = (id, i) => { const k = st.khoi.get(id), re = HEN_LO[st.nh.kind]; return !!k && (i === 0 || k.daLo || !re || !re.test(id)); };
  /** Dua cac khoi len bo cuc moi: khoi cu FLIP toi o moi, khoi moi vao theo hieu ung, khoi thua roi san */
  function dung(bc, ids, o = {}) {
    if (!st || !L) return;
    let ds = gioiHan(ids.filter(duocLo), o.boCu).map((id) => st.khoi.get(id));
    if (!ds.length) return;
    st.canh = ids;                               // ca khoi con doi: noi toi thi len dung thu tu nay
    if (o.hieuUng) st.hieuUng = o.hieuUng;
    st.K = doKhung();
    const nhip = st;
    const cu = new Map(st.hien.map((k) => [k, { r: k.o, f: parseFloat(k.el.firstElementChild.style.fontSize) || 0 }]));
    ds.forEach((k) => { if (!cu.has(k)) { if (k.el) { ngung(k.el); k.el.remove(); } k.daVe = 0; k.soDo = null; dungKhoi(k); san.appendChild(k.el); } });
    // Dang chuyen canh: canh cu dung nguyen bang ban sao toi luc man che kin (hoac bay ra), khoi that vao lai nhu moi.
    // Doi chieu chu doc / ngang khong co man che: ban sao mo dan di
    if (!o.ngay) ds.forEach((k) => { if (cu.has(k)) { k.banSao = k.el.cloneNode(true); k.banSao.classList.add('is-ban-sao'); } });
    // dang bay do thi so do sai: dua ve cho dung yen truoc khi do (FLIP ben duoi van bay tu o cu)
    ds.forEach((k) => { if (cu.has(k)) { const e = [k.el, ...k.el.querySelectorAll('.ai-kt, .ai-tok, .ai-phan, .ai-w')]; ngung(e); G.set(e, { clearProps: 'transform,opacity,clipPath' }); } });
    const chieu0 = new Map(ds.map((k) => [k, k.el.classList.contains('is-doc-dung')]));
    let cho = giai(bc, ds, st.K);
    // khong du cho, hoac con cho nhung chu phai be qua co dep: bot mot khoi (Sensei noi toi thi khoi do len lai)
    while ((!cho || (ds.length > 2 && cho.s < .8)) && ds.length > 1) {
      const con = botMot(ds.map((k) => k.id), o.boCu), x = ds.find((k) => !con.includes(k.id));
      ds = ds.filter((k) => k !== x);
      if (!cu.has(x)) { ngung(x.el); x.el.remove(); }
      cho = giai(bc, ds, st.K);
    }
    goNhan();
    (cho || giai(bc, ds, st.K, 11) || []).forEach(({ k, f, rong, o: r, trai, chinh }) => {
      const t = k.el.firstElementChild, [px, py] = dem(k, chinh, st.K), cs = getComputedStyle(k.el), vien = (x) => parseFloat(cs['border' + x + 'Width']) || 0;   // vien the an vao dem, khong an vao cho cua chu
      k.o = r;
      k.el.classList.toggle('is-chinh', !!chinh);
      k.el.classList.toggle('is-trai', !!trai);
      Object.assign(k.el.style, { left: Math.round(r.x) + 'px', top: Math.round(r.y) + 'px', width: Math.ceil(r.w) + 'px', height: Math.ceil(r.h) + 'px', padding: laThe(k) ? `${py - vien('Top')}px ${px - vien('Left')}px` : 0 });
      if (k.loai === 'anh') return;
      if (k.coNet) { t.style.width = t.style.height = Math.floor(r.w) + 'px'; return; }
      t.style.fontSize = f + 'px'; t.style.maxWidth = Math.min(rong, Math.ceil(r.w) - 2 * px) + 'px';   // dung be ngang da do: rong hon 1 px cung co the xuong dong khac
    });
    veTrangTri((cho && cho.tt) || [], st.K, o.ngay, treCat);
    st.hien.filter((k) => !ds.includes(k)).forEach((k) => { if (o.ngay) { ngung(k.el); k.el.remove(); } else bo(k.el); });
    const nv = st.nh.kind === 'kaiwa' && ds.find((k) => k.id === 'nguoi_noi');
    if (nv) ganMieng(nv.el.firstElementChild, st.nh.data);
    // chuyen dong sau khi do xong het (khong xen doc / ghi bo cuc)
    const cat = treCat, T0 = performance.now(), catNgang = cat || o.ngay ? new Set() : bayCat(ds, cu);
    // khoi moi chi vao khi cho cua no da trong: khoi cu con dang roi di (bay .65 s, mo .25 s) thi doi
    const doiTrong = (k) => {
      let c = 0;
      if (!cat) cu.forEach(({ r }, x) => {
        if (x === k && !catNgang.has(k) || !r) return;
        const q = k.o, w = Math.min(q.x + q.w, r.x + r.w) - Math.max(q.x, r.x), h = Math.min(q.y + q.h, r.y + r.h) - Math.max(q.y, r.y);
        if (w > 2 && h > 2) c = Math.max(c, ds.includes(x) && !catNgang.has(x) ? .5 + ds.indexOf(x) * .04 : .25);
      });
      return c;
    };
    ds.forEach((k, i) => {
      const doi = chieu0.get(k) !== k.el.classList.contains('is-doc-dung') || catNgang.has(k), x = cat || doi ? null : cu.get(k);
      if (k.banSao && !x) { san.appendChild(k.banSao); bo(k.banSao); }
      k.banSao = null;
      if (o.ngay) { ngung([k.el, ...k.el.querySelectorAll('.ai-kt, .ai-tok, .ai-phan, .ai-w')]); G.set([k.el, ...k.el.querySelectorAll('.ai-kt, .ai-tok, .ai-phan, .ai-w')], { clearProps: 'transform,opacity,clipPath' }); k.vaoXong = 0; } else if (x) {
        const f = parseFloat(k.el.firstElementChild.style.fontSize) || 0, tl = x.f && f ? x.f / f : x.r.w / k.o.w;
        ngung(k.el);
        const tu = { x: x.r.x + x.r.w / 2 - k.o.x - k.o.w / 2, y: x.r.y + x.r.h / 2 - k.o.y - k.o.h / 2, scale: kep(tl, .3, 3), opacity: 1, rotation: 0, rotationY: 0, clipPath: 'none' };
        G.fromTo(k.el, tu, { x: 0, y: 0, scale: 1, duration: D(.65), delay: D(i * .04), ease: 'power3.inOut', clearProps: 'transform' });
        k.vaoXong = T0 + (.7 + i * .04) * 1000 / TOC;
      } else if (C.giam) { G.from(k.el, { opacity: 0, duration: .12 }); k.vaoXong = T0 + 150; } else k.vaoXong = T0 + vao(k, o.hieuUng, cat + Math.max(i * .11, catNgang.has(k) ? .4 : 0, doiTrong(k))) * 1000 / TOC;
      if (k.coNet && !k.daVe) { k.daVe = 1; if (o.ngay) veNet(k, 0); else nhip.api.hen(() => veNet(k), 1300); }
    });
    // meo chua tai xong luc xep canh: hien ra sau thi xep lai de khong che khoi nao
    if (!st.K.meo && !nhip.choMeo) { nhip.choMeo = true; [900, 2500, 6000].forEach((ms) => nhip.api.hen(() => { if (st === nhip && !nhip.K.meo && C.meo()) canLai(); }, ms)); }
    if (o.nen) datNen(o.nen);
    ds.forEach((k) => { k.daHien = k.daLo = 1; if (!k.hienLuc) k.hienLuc = performance.now() + (o.ngay ? 0 : 350); });
    st.hien = ds;
    st.doiLuc = performance.now();
    st.bc = bc;
  }
  /** Khoi bay sang cho moi ma cat ngang khoi khac: tra ve de no mo di roi hien o cho moi, chu khong de len nhau. Khoi dau danh sach duoc uu tien bay */
  function bayCat(ds, cu) {
    const bay = [], ra = new Set();
    const o = ([a, b], t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });
    ds.forEach((k) => {
      const c = cu.get(k);
      if (!c || !c.r || !k.o) return;
      const d = [c.r, k.o], cham = bay.some((e) => [.2, .35, .5, .65, .8].some((t) => {
        const a = o(d, t), b = o(e, t), w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        return w > 0 && h > 0 && w * h > .08 * Math.min(a.w * a.h, b.w * b.h);
      }));
      if (cham) ra.add(k); else bay.push(d);
    });
    return ra;
  }
  function bo(el) {
    el.classList.add('is-roi');
    ngung(el);
    const xong = { onComplete: () => el.remove() };
    if (raCu) G.to(el, { ...raCu, ...xong });
    else if (treCat) G.delayedCall(treCat, () => el.remove());   // mat luc man che kin
    else G.to(el, { opacity: 0, scale: .92, duration: D(.25), ease: 'power1.in', ...xong });
  }
  function veNet(k, tre) {
    const t = k.el && k.el.firstElementChild;
    if (!t || t.firstChild) return;
    if (!C.vietNet(t, k.chu, { tocDo: tre === 0 ? .12 : .42 })) t.textContent = k.chu;
  }

  /**
   * Dang tra loi cau hoi cua hoc vien: bang cua Sensei thanh khoi that tren canh — chu Han viet tung net, dong ghi bang (giu 3 dong moi nhat).
   * Luc giang binh thuong thi khong: man hinh da tu ve net va cong thuc.
   */
  function bangTraLoi(han, dong) {
    const S = st;
    if (!S || S.tua || thoai) return;
    han = String(han || '').trim(); dong = String(dong || '').replace(/[*_#`]/g, '').trim();
    let ids = null;
    if (han) {
      const co = S.hien.find((k) => k.loai === 'net' && k.chu === han);
      if (co) { nhanManh(co.id); return; }
      if (!(window.SenseiStrokes && SenseiStrokes.get && SenseiStrokes.get(han))) return;
      S.khoi.set('net_hoi', { id: 'net_hoi', loai: 'net', chu: han, daLo: 1 });
      ids = ['net_hoi', ...S.canh.filter((id) => id !== 'net_hoi' && id !== 'anh').slice(0, 3)];
    } else if (dong) {
      const n = (S.soBang = (S.soBang || 0) + 1), id = 'bang_' + n;
      S.khoi.set(id, { id, loai: 'ghi', chu: dong.length > 90 ? dong.slice(0, 88).replace(/\s+\S*$/, '') + '…' : dong, daLo: 1 });
      const bang = [...S.canh.filter((x) => /^bang_/.test(x)), id].slice(-3);
      ids = [...S.canh.filter((x) => !/^bang_/.test(x) && x !== 'anh').slice(0, 2), ...bang];
    }
    if (!ids) return;
    S.cuaAI = true;
    const cu = S.hien.find((k) => k.id === 'net_hoi' && k.chu !== han);
    if (han && cu) { S.hien = S.hien.filter((k) => k !== cu); bo(cu.el); }
    const bc = DD.goiY(ids.map((id) => S.khoi.get(id)), 8).find((b) => b !== 'can_canh') || 'trung_tam';
    dung(bc, ids, { hieuUng: 'viet_ra', boCu: !!dong });
  }

  /** Bao dam khoi id dang o tren san (cue noi toi khoi AI chua dua len): dua vao cuoi bo cuc hien tai */
  function coMat(id) {
    if (!st || !st.khoi.has(id) || st.tua) return false;
    const k = st.khoi.get(id);
    k.daLo = 1;
    if (!st.hien.includes(k)) dung(st.bc || 'hai_cot', [...new Set([...st.canh, ...nghiaTruoc(id), id])], { hieuUng: st.hieuUng || 'mo_dan', boCu: true });
    return true;
  }
  const NHAN_MAC_DINH = { tu: 'khoanh', nghia: 'to_mau', cau: 'gach_chan', ghi: 'to_mau', y: 'to_mau', 'tu-nho': 'gach_chan', jp: 'khoanh', phu: 'gach_chan' };
  const tatNhan = (el) => { el.querySelectorAll('.ai-ve').forEach((x) => x.remove()); [...DD.NHAN, 'vien'].forEach((n) => el.classList.remove('n-' + n)); };
  function goNhan() { if (!san) return; san.querySelectorAll('.ai-khoi').forEach(tatNhan); san.classList.remove('co-roi'); }
  /** Net ve tay quanh / duoi / sau chu, do theo tung dong chu that */
  function veNhan(k, kieu) {
    const el = k.el, t = el.firstElementChild, b = el.getBoundingClientRect(), gx = b.left + el.clientLeft, gy = b.top + el.clientTop;
    const ds = dongChu(t).map((d) => ({ x: d.x - gx, y: d.y - gy, w: d.r - d.x, h: d.b - d.y }));
    if (!ds.length) return kieu;
    if (el.classList.contains('is-doc-dung')) { const a = ds.reduce((p, d) => ({ x: Math.min(p.x, d.x), y: Math.min(p.y, d.y), r: Math.max(p.r, d.x + d.w), b: Math.max(p.b, d.y + d.h) }), { x: 1e9, y: 1e9, r: 0, b: 0 }); ds.length = 0; ds.push({ x: a.x, y: a.y, w: a.r - a.x, h: a.b - a.y }); if (kieu === 'gach_chan') kieu = 'khoanh'; }
    const x0 = Math.min(...ds.map((d) => d.x)), y0 = Math.min(...ds.map((d) => d.y)), w = Math.max(...ds.map((d) => d.x + d.w)) - x0, h = Math.max(...ds.map((d) => d.y + d.h)) - y0;
    if (kieu === 'khoanh' && (ds.length > 2 || (ds.length > 1 && ['cau', 'y', 'ghi'].includes(k.loai)) || w > h * 6) && !(ds.length === 3 && k.loai === 'jp')) kieu = 'gach_chan';   // doan dai ma khoanh thi thanh vong det de len chu
    if (kieu === 'gach_chan' && ds.length > 1 && ['nghia', 'y', 'ghi', 'phu'].includes(k.loai)) kieu = 'to_mau';   // dong duoi co dau thanh: gach dong tren se cat vao dau
    if (ds.length > 2 && laThe(k) && kieu !== 'khoanh') kieu = 'vien';          // doan dai: ve vien quanh ca the, khong to / gach tung dong
    const nho = ds[0].h < 40, r = (a) => (Math.random() - .5) * a, n = (v) => v.toFixed(1);
    let d = '';
    if (kieu === 'khoanh') {                     // vong ve tay: om chu nhat bo goc, hon mot vong, hai dau net lech nhau
      const cs = L.getBoundingClientRect(), trai = b.left + x0 - cs.left, tren = b.top + y0 - cs.top;
      const px = Math.max(4, Math.min(30, 10 + h * .16, trai - 5, cs.width - trai - w - 5)), py = Math.max(2, Math.min(k.loai === 'tu' ? 3 : 9, 3 + h * .05, tren - 5)), rx = w / 2 + px, ry = h / 2 + py, cx = x0 + w / 2, cy = y0 + h / 2, buoc = 64;
      for (let i = 0; i <= buoc; i++) {
        const a = -2.2 + i / buoc * Math.PI * 2.14, c = Math.cos(a), s = Math.sin(a), no = 1 + (i / buoc - .5) * .05, m = k.loai === 'tu' ? .36 : .6;
        d += `${i ? 'L' : 'M'}${n(cx + Math.sign(c) * Math.abs(c) ** m * rx * no)} ${n(cy + Math.sign(s) * Math.abs(s) ** m * ry * no)}`;
      }
    }
    if (kieu === 'vien') { const W = el.clientWidth, H = el.clientHeight, a = 7; d = `M${n(-a + r(4))} ${n(-a + 3)}L${n(W * .5)} ${n(-a - 1)}L${n(W + a)} ${n(-a + r(3))}L${n(W + a - 1)} ${n(H * .5)}L${n(W + a + r(3))} ${n(H + a)}L${n(W * .5)} ${n(H + a - 1)}L${n(-a + r(3))} ${n(H + a)}L${n(-a)} ${n(H * .5)}L${n(-a - 1)} ${n(-a - 6)}`; }
    const svg = kieu === 'khoanh' || kieu === 'vien' ? `<path pathLength="1" d="${d}"/>`
      : ds.map((o, i) => {
        const tre = `style="animation-delay:${(i * .16).toFixed(2)}s"`;
        if (kieu === 'gach_chan') { const y = o.y + o.h + (nho ? 1 : 3); return `<path pathLength="1" ${tre} d="M${n(o.x - 3)} ${n(y + r(3))}Q${n(o.x + o.w * .35)} ${n(y - 3)} ${n(o.x + o.w * .6)} ${n(y + 1)}T${n(o.x + o.w + 4)} ${n(y + r(3))}"/>`; }
        const p = nho ? 5 : 10;
        return `<polygon ${tre} points="${n(o.x - p)},${n(o.y + r(4))} ${n(o.x + o.w + p)},${n(o.y - 1 + r(4))} ${n(o.x + o.w + p - 3)},${n(o.y + o.h + 1 + r(3))} ${n(o.x - p + 3)},${n(o.y + o.h + 1 + r(3))}"/>`;
      }).join('');
    el.insertAdjacentHTML('afterbegin', `<svg class="ai-ve v-${kieu}" aria-hidden="true" style="stroke-width:${nho ? 3.5 : 6}">${svg}</svg>`);
    el.appendChild(el.firstElementChild);        // .ai-chu luon la con dau tien; net to mau nam sau chu nho z-index
    return kieu;
  }
  function nhanManh(id, lan = 0) {
    const k = st && st.hien.find((x) => x.id === id);
    if (!k || yen()) return;
    const now = performance.now(), api = st.api;
    if (k.nhanLuc && now - k.nhanLuc < 1500) return;
    if (k.vaoXong > now && lan < 6) { api.hen(() => nhanManh(id, lan + 1), Math.min(700, k.vaoXong - now + 40)); return; }   // dang bay vao: doi dung yen moi do cho ma ve
    k.nhanLuc = now;
    // kieu AI chon cho khoi co chu; khoi con lai (chu ve net, anh, cong thuc) va luc AI im: mac dinh theo loai
    let kieu = (NHAN_MAC_DINH[k.loai] && st.kieuNhan) || NHAN_MAC_DINH[k.loai] || 'phong_to';
    if (k.loai === 'cau' && kieu === 'to_mau') kieu = 'gach_chan';   // to ca cau thi che mat chu dang doc (karaoke cung mau)
    const el = k.el;
    tatNhan(el);
    san.classList.toggle('co-roi', kieu === 'den_roi');
    if (['khoanh', 'gach_chan', 'to_mau'].includes(kieu)) kieu = veNhan(k, kieu);
    el.classList.add('n-' + kieu);
    const lanNay = (k.lanNhan = (k.lanNhan || 0) + 1);
    api.hen(() => { if (k.lanNhan !== lanNay || !k.el) return; tatNhan(k.el); if (kieu === 'den_roi' && san) san.classList.remove('co-roi'); }, kieu === 'rung' ? 900 : 3600);
  }

  /** Do + xep lai canh dang co (doi co man, phong chu vua tai xong lam chu rong ra) */
  let henLai = 0;
  function canLai() {
    if (!L) return;
    if (manCu) { clearTimeout(henLai); henLai = setTimeout(canLai, 250); return; }   // dang chuyen canh: xep lai bay gio thi canh moi lo ra truoc khi man che kin
    vuaDan();
    if (thoai) thoai.xep();
    if (st && st.tua && st.o) datO();
    if (st && !st.tua && st.hien.length) dung(st.bc, st.canh, { ngay: true, boCu: true });
  }
  /** O dat the bai tap that */
  function datO() {
    const K = doKhung(), v = tranhMeo(V(K), K);
    Object.assign(st.o.style, { left: v.x + 'px', top: v.y + 'px', width: v.w + 'px', height: v.h + 'px' });
  }
  let coBang = false;
  const nhinBang = new MutationObserver(() => {
    const b = document.body.classList.contains('co-bang');
    if (b !== coBang) { coBang = b; clearTimeout(henFont); henFont = setTimeout(canLai, 60); }
  });
  let henFont = 0;
  const fontXong = () => { clearTimeout(henFont); henFont = setTimeout(() => { dotFont++; canLai(); }, 120); };

  // ------------------------------------------------------------------ cong cu cua AI
  const hopBuoi = (b, ds) => DD.buoi().boCuc.includes(b) && DD.hopKhoi(b, ds);
  function aiDungCanh(a) {
    if (!st || st.tua || st.soCanh >= CANH_TOI_DA) return;
    const co = (id) => st.khoi.has(id), ds = (Array.isArray(a.khoi) ? a.khoi : []).map(String).filter(co);
    const chinh = co(a.chinh) ? a.chinh : ds[0];
    if (!chinh) return;
    // Dang mo bai / noi phan: AI goi canh ngay dau luot — cho toi luc Sensei vao muc
    if (st.dan && !st.vaoMuc) { st.choSau = a; return; }
    const now = performance.now();
    if (st.soCanh && now - st.canhLuc < GIAN_CANH) return;    // doi canh dap don: bo canh sau
    const ids = [...new Set([chinh, ...ds])];
    st.soCanh++; st.canhLuc = now; st.cuaAI = true;
    st.hai = { bc: hopBuoi(a.bo_cuc_2, [...st.khoi.values()]) ? a.bo_cuc_2 : '', chinh: co(a.chinh_2) ? a.chinh_2 : '', nen: DD.NEN.includes(a.nen_2) ? a.nen_2 : '', chuyen: DD.CHUYEN[a.chuyen_canh] ? a.chuyen_canh : '' };
    st.kieuNhan = DD.NHAN.includes(a.kieu_nhan) ? a.kieu_nhan : '';
    const bc = hopBuoi(a.bo_cuc, [...st.khoi.values()]) ? a.bo_cuc : DD.goiY([...st.khoi.values()], 1)[0] || 'trung_tam';
    DD.ghiBoCuc(bc);
    dung(bc, ids.slice(0, 7), { hieuUng: a.hieu_ung, nen: DD.NEN.includes(a.nen) ? a.nen : /di/.test(a.nen) ? 'diu' : 'chinh' });
  }
  /** AI im: tu dung (bo cuc chua dung gan day) */
  function tuDung(ngay) {
    if (!st || yen() || st.cuaAI || st.tua || (st.dan && !st.vaoMuc)) return;
    const ds = [...st.khoi.values()];
    const hop = { cau: ['can_canh', 'trung_tam', 'bia_sach', 'dai_ngang', 'vong_sang', 'chia_doi', 'hai_cot_dao', 'anh_lon'], 'cong-thuc': ['trung_tam', 'hai_cot', 'bac_thang', 'bia_sach', 'chia_doi', 'khung_tranh', 'dai_ngang', 'hai_cot_dao'], y: ['trung_tam', 'can_canh', 'bia_sach', 'dai_ngang', 'so_sanh'] }[ds[0].loai];
    const bc = DD.goiY(ds, 8).find((b) => !hop || hop.includes(b)) || 'trung_tam';
    DD.ghiBoCuc(bc);
    dung(bc, ds.map((k) => k.id), { hieuUng: DD.HIEU_UNG[Math.floor(Math.random() * DD.HIEU_UNG.length)], nen: 'chinh', ngay });
  }

  /** Canh 2: Sensei noi toi khoi AI da hen (chinh_2), hoac toi nua sau cua muc (meo nho, luu y, tu ghep). AI im: app tu chon bo cuc, nen */
  const NUA_SAU = { vocab: /^ghi_chu$/, kanji: /^(meo_nho|tu_ghep_1)$/, 'grammar-intro': /^(luu_y|van_hoa)$/ };
  /** Sensei da sang ghi chu / meo nho / luu y ma nghia chua len man (AI khong xep, hoac loi noi khong khop cue): dua nghia len cung */
  const nghiaTruoc = (id) => ['nghia', 'y_1'].filter((x) => x !== id && st.khoi.has(x) && !/^(cau|tu|chu|cong_thuc|cach_doc|han_viet|anh|nguoi_noi)$/.test(id)).map((x) => { st.khoi.get(x).daLo = 1; return x; });
  function canhHai(id) {
    const re = NUA_SAU[st.nh.kind];
    if (st.tua || st.haiCanh || performance.now() - st.vaoLuc < 5000 || performance.now() - st.doiLuc < CANH_YEN) return false;
    const h = st.hai || {};
    if (id !== h.chinh && !(re && re.test(id))) return false;
    st.khoi.get(id).daLo = 1;
    const c = h.chinh && duocLo(h.chinh, 1) ? h.chinh : id, ds = [...new Set([c, ...nghiaTruoc(id), id, ...st.canh])];
    const bc = (h.bc && h.bc !== st.bc && h.bc) || DD.goiY([...st.khoi.values()], 8).find((b) => b !== st.bc) || 'trung_tam';
    st.haiCanh = true;
    DD.ghiBoCuc(bc);
    const doi = () => dung(bc, ds, { hieuUng: DD.HIEU_UNG[Math.floor(Math.random() * DD.HIEU_UNG.length)], nen: h.nen || DD.NEN.filter((n) => n !== L.dataset.nen)[Math.floor(Math.random() * 2)] });
    // bien_hinh: cac khoi bay sang cho moi; con lai: man che roi hien canh moi
    if (h.chuyen === 'bien_hinh' || (!h.chuyen && Math.random() < .5)) doi(); else voiChuyen(h.chuyen, doi, true);
    return true;
  }

  // ------------------------------------------------------------------ cue -> khoi
  const CUE = [
    ['vocab', /^V[12]/, 'tu'], ['vocab', /^V3/, 'nghia'], ['vocab', /^V4/, 'ghi_chu'],
    ['kanji', /^K1/, 'chu'], ['kanji', /^K2/, 'han_viet', 'cach_doc'], ['kanji', /^K3/, 'nghia'], ['kanji', /^K4/, 'meo_nho'],
    ['kanji', /^K5/, 'am_on', 'de_nham'], ['kanji', /^K6/, 'am_kun'],
    ['grammar-intro', /^G0/, 'cong_thuc'], ['grammar-intro', /^G5/, 'luu_y'], ['grammar-intro', /^G6/, 'van_hoa'],
    ['example', /^E[12]/, 'cau'], ['example', /^E5/, 'nghia'], ['kaiwa', /^F[12]/, 'cau'], ['kaiwa', /^F4/, 'nghia'], ['quiz', /^Q1/, 'cau_hoi'],
  ];
  function theoCue(kind, id) {
    let m = /^K7\.(\d)/.exec(id);
    if (m) return ['tu_ghep_' + (+m[1] + 1)];
    if ((m = /^G4\.(\d+)/.exec(id))) return ['y_' + Math.min(3, +m[1] + 1)];
    if ((m = /^Q2\.(\d)/.exec(id))) return ['dap_an_' + 'abcd'[+m[1]]];
    const x = CUE.find((c) => c[0] === kind && c[1].test(id));
    return x ? x.slice(2) : [];
  }

  // ------------------------------------------------------------------ nhep mieng (js/avatar-noi.js)
  // Moi luc chi mot nguoi noi -> mot bo gan. Phai kem lineId: avatar cua tab Hoi thoai cung gan theo lineId va duoc uu tien.
  let mieng = null;
  const tuNhanVat = (url) => (/nv\/([^/]+)\//.exec(url || '') || /nv-([^./]+)\.\w+$/.exec(url || '') || [])[1] || '';
  function goMieng() { if (mieng) { mieng.ct.go(); mieng = null; } }
  function ganMieng(img, line) {
    if (mieng && mieng.img === img && mieng.id === line.id) { mieng.ct.khop(); return; }
    goMieng();
    if (img && line.id && window.SenseiAvatarNoi) mieng = { img, id: line.id, ct: SenseiAvatarNoi.gan(img, { lineId: line.id, nhanVat: tuNhanVat(line.avatarUrl), kMin: 1 }) };
  }
  const khopMieng = () => { if (mieng) mieng.ct.khop(); };

  // ------------------------------------------------------------------ hoi thoai: cac nhan vat dung hang ngang, nguoi dang noi
  // phong to + nhep mieng, bong thoai ben duoi chi vao nguoi do
  function dungThoai(nh) {
    const chiNghia = nh.kind === 'kaiwa-intro', ds = Array.isArray(nh.data) ? nh.data : [], ma = (l) => (l.speaker || '') + '|' + (l.avatarUrl || '');
    const vai = [...new Map(ds.map((l) => [ma(l), l])).values()];
    const nguoi = vai.map((l) => {
      const el = mk('ai-nv', san, `<div class="ai-nv-anh">${l.avatarUrl ? `<img src="${C.esc(l.avatarUrl)}" alt="">` : `<i lang="ja">${C.esc((l.speaker || '?')[0])}</i>`}</div>`);
      return { el, ma: ma(l), img: el.querySelector('img') };
    });
    const bong = mk('ai-bong', san), duoi = mk('ai-bong-duoi', san), chu = mk('ai-bong-chu', bong);
    let cur = -1, o = null;
    /** Chu to nhat con vua bong */
    const vuaBong = () => {
      let a = 15, b = st0.dt ? 42 : 64;
      while (b - a > 1) { const m = (a + b) / 2; chu.style.setProperty('--co', m + 'px'); if (chu.offsetHeight <= o.h - (st0.dt ? 14 : 40) && chu.scrollWidth <= chu.clientWidth + 1) a = m; else b = m; }
      chu.style.setProperty('--co', Math.floor(a) + 'px');
      bong.style.height = Math.round(st0.dt ? kep(chu.offsetHeight + 56, o.h * .5, o.h) : o.h) + 'px';   // dien thoai: bong om theo cau, cau ngan khong de mang trong
    };
    let st0 = null;
    const cauDai = !chiNghia && ds.some((l) => (l.meaningVi || '').length > 150);   // vai bai N1: chan dung nho lai cho chu du to
    const co = {};
    /** Nguoi dang noi to, cac nguoi khac nho lai; ca hang luon can giua */
    const xepNguoi = (ngay) => {
      const noi = ds[cur] ? ma(ds[cur]) : '', rong = nguoi.map((p) => (p.ma === noi ? co.d : co.nho));
      let x = co.x - (rong.reduce((a, b) => a + b, 0) + co.khe * (nguoi.length - 1)) / 2;
      nguoi.forEach((p, i) => {
        p.x = x + rong[i] / 2; x += rong[i] + co.khe;
        G.to(p.el, { x: p.x - co.d / 2, scale: rong[i] / co.d, duration: ngay ? 0 : D(.35), ease: 'power3.out', overwrite: true });
      });
    };
    const chiVao = () => {
      const i = ds[cur] ? nguoi.findIndex((n) => n.ma === ma(ds[cur])) : -1;
      if (i >= 0) G.to(duoi, { x: kep(nguoi[i].x, o.x + 34, o.x + o.w - 34), duration: D(.35), ease: 'power3.out', overwrite: true });
    };
    const xep = () => {
      const K = st0 = doKhung(), v = V(K), n = Math.max(1, nguoi.length), khe2 = K.dt ? 26 : 40;
      const gan = K.dt ? 8 : K.khe, d = Math.floor(Math.min((v.h - khe2) * (K.dt ? (cauDai ? .24 : .46) : .56), 460, n < 2 ? v.w : v.w * (K.dt ? [.6, .56, .44][n - 2] || .34 : .4)));
      const nho = Math.min(d * .74, n < 2 ? d : (v.w - d - gan * (n - 1)) / (n - 1)), khe = Math.min((v.w - d - nho * (n - 1)) / (n + 1), d * .4);
      Object.assign(co, { d, nho, khe: Math.max(gan, khe), x: v.x + v.w / 2 });
      nguoi.forEach((p) => Object.assign(p.el.style, { left: 0, top: Math.round(v.y) + 'px', width: d + 'px', height: d + 'px', fontSize: d * .4 + 'px' }));
      xepNguoi(true);
      o = tranhMeo({ ...v, y: v.y + d + khe2, h: v.h - d - khe2 }, K);
      Object.assign(bong.style, { left: Math.round(o.x) + 'px', top: Math.round(o.y) + 'px', width: Math.round(o.w) + 'px', height: Math.round(o.h) + 'px' });
      duoi.style.top = Math.round(o.y) + 'px';
      vuaBong(); chiVao(); khopMieng();
    };
    const toi = (i) => {
      const l = ds[i];
      if (!l || i === cur) return;              // R.i toi sau dongThoai(i): khong gan lai giua cau
      cur = i;
      chu.innerHTML = `<b>${C.jp(l.speaker || '')}<small>${i + 1}/${ds.length}</small></b>${chiNghia ? '' : `<p lang="ja">${cauHtml(l.tokens)}</p>`}<em>${C.jp(l.meaningVi || '')}</em>`;
      bong.classList.toggle('chi-nghia', chiNghia);
      if (o) { vuaBong(); xepNguoi(); chiVao(); }
      nguoi.forEach((p) => {
        const noi = p.ma === ma(l);
        p.el.classList.toggle('is-dang', noi);
        if (noi && !chiNghia) ganMieng(p.img, l);
      });
      G.fromTo(chu, { opacity: 0, y: D(14) }, { opacity: 1, y: 0, duration: D(.3), ease: 'power2.out', overwrite: true });
    };
    toi(0); xep();
    G.from([...nguoi.map((p) => p.el), bong, duoi], { opacity: 0, duration: D(.4), delay: treCat, clearProps: 'opacity' });
    return { toi, xep, chu };
  }

  function karaoke(ds, api, goc) {
    (ds || []).forEach((x) => {
      if (x.i == null) return;
      api.henLuc(x.T, () => {
        const g = goc();
        if (!g) return;
        g.querySelectorAll('.ai-tok.is-doc').forEach((e) => e.classList.remove('is-doc'));
        const t = g.querySelector(`.ai-tok[data-i="${x.i}"]`);
        if (t) t.classList.add('is-doc');
      });
    });
  }

  // ------------------------------------------------------------------ canh dan chuyen: mo bai, noi phan, ket bai
  // Moi canh la mot chuoi hinh (shot): bo cuc CSS theo em, co chu do cho vua vung trong (khong cham meo). Sensei dan loi, hinh doi theo.
  let dan = null, nhCuoi = null;                 // dan: canh dang hien { loai, i, shots, el }; nhCuoi: nhip gan nhat (bai, cac nhip)
  const cacNhip = () => (nhCuoi && nhCuoi.ctx && nhCuoi.ctx.cacNhip) || [];
  const tenPhan = (ch) => C.tenChuong(ch, nhCuoi && nhCuoi.capDo) || '';
  const loaiNhip = (ds, k) => ds.filter((b) => b && b.kind === k);
  const the = (chu, o = {}) => `<div class="cc-the${o.cls ? ' ' + o.cls : ''}">${o.src ? `<img src="${C.esc(o.src)}" alt="">` : ''}<b lang="ja"${o.co ? ` style="font-size:${o.co}em"` : ''}>${o.doc !== undefined ? C.ruby(chu, o.doc) : C.jp(chu)}</b>${o.phu ? `<span>${C.jp(o.phu)}</span>` : ''}</div>`;
  const nghiaGon = (t) => String(t || '').split(/[,;/(（]/)[0].trim();
  const theTu = (v) => the(v.kanji || v.word, { co: (v.kanji || v.word || '').length > 3 ? kep(4.3 / (v.kanji || v.word).length, .8, 1.35).toFixed(2) : 0, doc: v.furigana || '', src: v.imageUrl, phu: nghiaGon(v.meaningVi) });
  const hang = (ds, cls) => (ds.length ? `<div class="cc-hang ${cls || ''}${ds.length < 4 ? ' is-it' : ''}">${ds.join('')}</div>` : '');
  const mauGon = (d) => String((d && d.title) || '').replace(/^\d+\.\s*/, '');
  /** n phan tu rai deu trong ds, uu tien muc co anh; diem bat dau ngau nhien (mo bai va ket bai khong lap mot bo tu) */
  function rai(ds, n) {
    const a = ds.filter((x) => x && x.imageUrl), b = a.length >= n ? a : ds, ra = [], m = Math.min(n, b.length), lech = Math.random();
    for (let i = 0; i < m; i++) ra.push(b[Math.floor((i + lech) * b.length / m)]);
    return ra;
  }
  /** Lo trinh cac phan: xong / dang / sap toi */
  function loTrinh(ch) {
    const ds = [...new Set(cacNhip().map((b) => b.chapter))], k = ds.indexOf(ch);
    return ds.length > 1 ? `<div class="cc-lo">${ds.map((x, i) => `<i class="${i < k || ch === 'het' ? 'is-xong' : i === k ? 'is-dang' : ''}">${C.jp(tenPhan(x))}</i>`).join('')}</div>` : '';
  }
  /** Xem truoc phan moi: noi dung that cua phan do */
  function xemTruoc(ch, ds) {
    const dt = doKhung().dt, d = (k) => loaiNhip(ds, k).map((b) => b.data).filter(Boolean);
    if (ch === 'vocab') return hang(rai(d('vocab'), dt ? 3 : 4).map(theTu), 'is-anh');
    if (ch === 'kanji') return hang(d('kanji').slice(0, dt ? 6 : 8).map((x) => the(x.character, { cls: 'is-chu', phu: x.hanViet || x.romaji })));
    if (ch === 'grammar') return hang(d('grammar-intro').slice(0, dt ? 3 : 4).map((x) => the(mauGon(x), { cls: 'is-dai' })), 'is-doc');
    if (ch === 'kaiwa') {
      const nguoi = [...new Map(d('kaiwa').map((x) => [x.speaker, x])).values()].slice(0, 4);
      return hang(nguoi.map((x) => the(String(x.speaker || '').replace(/\s*[(（].*$/, ''), { cls: 'is-nguoi', src: x.avatarUrl })), 'is-anh');
    }
    if (ch === 'quiz') { const n = d('quiz').length; return hang(Array.from({ length: Math.min(n, 12) }, (_, i) => the(String(i + 1), { cls: 'is-so' }))); }
    return '';
  }
  /** Hai cau thoai lien nhau ngan nhat trong 6 cau dau: "hoc xong noi duoc" */
  function haiCau(bai) {
    const ds = ((bai && bai.dialogue) || []).slice(0, 6), dai = (l) => (l.tokens || []).reduce((t, x) => t + (x.kanji || x.text || '').length, 0);
    let k = -1, it = 1e9;
    for (let i = 0; i + 1 < ds.length; i++) { const t = dai(ds[i]) + dai(ds[i + 1]); if (t < it) { it = t; k = i; } }
    return k < 0 ? [] : [ds[k], ds[k + 1]];
  }
  function hinhMoBai(nh) {
    const bai = nh.bai || {}, [ten, ...mau] = String(bai.title || '').replace(/^Bài \d+:\s*/, '').split(' — '), ds = cacNhip();
    const dem = [['vocab', 'từ vựng'], ['kanji', String(nh.capDo).toUpperCase() === 'KANA' ? 'chữ cái' : 'chữ Hán'], ['grammar-intro', 'mẫu câu'], ['kaiwa', 'câu hội thoại'], ['quiz', 'câu bài tập']]
      .map(([k, t]) => [loaiNhip(ds, k).length, t]).filter((x) => x[0]).slice(0, doKhung().dt ? 4 : 5);
    const cau = haiCau(bai), kana = String(nh.capDo).toUpperCase() === 'KANA';
    return [
      { nen: 'chinh', html: `<div class="cc-doi">${bai.sceneImageUrl ? `<img class="cc-tranh" src="${C.esc(bai.sceneImageUrl)}" alt="">` : ''}<div class="cc-cot"><small>${C.esc(kana ? 'Nhập môn' : nh.capDo || '')} · Bài ${C.esc(bai.lessonNumber || '')}</small><h2>${C.jp(ten)}</h2>${mau.length ? `<p lang="ja">${C.jp(mau.join(' — '))}</p>` : ''}</div></div>` },
      { nen: 'diu', html: `<h3>Hôm nay mình học</h3><div class="cc-dem">${dem.map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('')}</div>${hang(rai(loaiNhip(ds, 'vocab').map((b) => b.data), 3).map(theTu), 'is-anh')}` },
      cau.length ? { nen: 'dao', html: `<h3>Học xong, bạn ${kana ? 'đọc' : 'nói'} được</h3>${cau.map((l, i) => `<div class="cc-thoai${i && l.speaker !== cau[0].speaker ? ' is-phai' : ''}">${l.avatarUrl ? `<img src="${C.esc(l.avatarUrl)}" alt="">` : ''}<div><p lang="ja">${cauHtml(l.tokens)}</p><span>${C.jp(l.meaningVi || '')}</span></div></div>`).join('')}` } : null,
    ].filter(Boolean);
  }
  function hinhNoi(o) {
    return [{ nen: 'dao', html: `${loTrinh(o.chuong)}<small>${o.tenCu ? `Xong ${C.jp(o.tenCu)} ✓` : 'Bắt đầu từ đây'}</small><h2 class="is-to">${C.jp(o.tenMoi || '')}</h2>${o.meta ? `<p>${C.jp(String(o.meta))}</p>` : ''}${xemTruoc(o.chuong, o.ds || [])}` }];
  }
  function hinhKet(info) {
    const ds = cacNhip(), bai = (nhCuoi && nhCuoi.bai) || {}, q = info.quiz || [], dung = q.filter((x) => x.ketQua === true).length, lam = q.filter((x) => x.ketQua != null).length;
    const mau = loaiNhip(ds, 'grammar-intro').map((b) => b.data).slice(0, 2), sau = DD.baiSau && DD.baiSau();
    return [
      { nen: 'dao', html: `${loTrinh('het')}<h2 class="is-to">Xong bài ${C.esc(bai.lessonNumber || info.bai || '')}!</h2>${lam ? `<p>Đúng ${dung}/${lam} câu bài tập</p><div class="cc-cham">${q.map((x) => `<i class="${x.ketQua == null ? '' : x.ketQua ? 'is-dung' : 'is-sai'}"></i>`).join('')}</div>` : ''}<div class="cc-dem">${(info.hang || []).filter((h) => !h.cham).map((h) => `<div><b>${C.esc(parseInt(h.so, 10) || h.so)}</b><span>${C.jp(String(h.so).replace(/^\d+\s*/, ''))}</span></div>`).join('')}</div>` },
      { nen: 'chinh', html: `<h3>Mang về hôm nay</h3>${hang(rai(loaiNhip(ds, 'vocab').map((b) => b.data), 3).map(theTu), 'is-anh')}${hang(mau.map((x) => the(mauGon(x), { cls: 'is-dai' })), 'is-doc')}` },
      { nen: 'diu', html: `${sau ? `<small>Bài sau</small><h2>${C.jp(sau)}</h2>` : '<h2>Hẹn gặp lại!</h2>'}<p>Luyện thêm: Phát âm và Viết tay ở phần Bài tập</p>` },
    ];
  }
  /** Co chu lon nhat ma canh con vua vung trong */
  function vuaDan() {
    if (!dan || !dan.el.isConnected) return;
    const K = doKhung(), o = tranhMeo(V(K), K), el = dan.el, trong = el.firstElementChild;
    Object.assign(el.style, { left: Math.round(o.x) + 'px', top: Math.round(o.y) + 'px', width: Math.round(o.w) + 'px', height: Math.round(o.h) + 'px' });
    el.classList.toggle('is-hep', o.w < 620);
    let a = 8, b = K.dt ? 30 : 46;
    for (let i = 0; i < 9 && b - a > .4; i++) { const m = (a + b) / 2; trong.style.fontSize = m + 'px'; if (trong.offsetHeight <= o.h && trong.scrollWidth <= o.w + 1) a = m; else b = m; }
    trong.style.fontSize = a.toFixed(1) + 'px';
  }
  function chieu(i) {
    if (!dan || !dan.shots[i] || (dan.i === i && dan.el)) return;
    if (dan.el && !treCat) voiChuyen('', () => chieuHinh(i)); else chieuHinh(i);
  }
  function chieuHinh(i) {
    const cu = dan.el, x = dan.shots[i];
    dan.i = i;
    if (cu) bo(cu);
    dan.el = mk('ai-canh c-' + dan.loai + (dan.kieu ? ' is-dao' : ''), san, `<div class="cc">${x.html}</div>`);
    dan.el.dataset.shot = i;
    datNen(x.nen);
    vuaDan();
    const con = [...dan.el.firstElementChild.children].flatMap((e) => (e.matches('.cc-hang, .cc-dem, .cc-doi') ? [...e.children] : [e]));
    const v = VAO[['truot', 'phong_to', 'roi', 'mo_dan', 'lat'][Math.floor(Math.random() * 5)]];
    if (C.giam) G.from(dan.el, { opacity: 0, duration: .12 });
    else G.from(con, { ...v, stagger: Math.min(.12, .9 / con.length), delay: treCat || (cu ? .15 : 0), clearProps: 'transform,opacity,clipPath' });
  }
  function batDan(loai, shots) { goDan(true); dan = { loai, shots, i: -1, el: null, kieu: Math.random() < .5 }; chieu(0); }
  function goDan(ngay) { if (dan && dan.giu && !ngay) return; if (dan && dan.el) { if (ngay) { ngung(dan.el); dan.el.remove(); } else bo(dan.el); } dan = null; }
  /** Doi hinh theo giay ke tu luc Sensei cat tieng; khong nghe duoc luc do thi tinh tu du giay sau khi vao canh */
  function henHinh(api, moc, du) {
    const d = dan; let da = false;
    const chay = () => { if (da || dan !== d) return; da = true; moc.forEach((s, i) => api.hen(() => { if (dan === d && d.i < i + 1) chieu(i + 1); }, s * 1000)); };
    api.hen(chay, du * 1000);
    return chay;
  }

  // ------------------------------------------------------------------ nhip
  function donSan(ngay) {
    if (!san) return;
    goMieng(); thoai = null; dan = null; tt = null;
    [...san.children].forEach((e) => { if (ngay) { ngung(e); e.remove(); } else bo(e); });
    san.classList.remove('co-roi');
  }
  function ghiDau(trai, phai) { dau.innerHTML = `<b>${C.jp(trai || '')}</b><span>${C.esc(phai || '')}</span>`; }

  function dungNhip(nh, api) {
    try {
      doiNen(!!nh.laBatDau);
      return nh.laBatDau ? vaoNhip(nh, api) : voiChuyen('', () => vaoNhip(nh, api));
    } catch (e) {                                // loi giua chung: don sach roi dung lai khong hieu ung, khong roi ve giao dien mac dinh voi canh cu nam lai
      console.warn('[ai] dung nhip loi, dung lai tu dau', e);
      raCu = null; treCat = 0;
      donSan(true); st = null;
      try { return vaoNhip({ ...nh, laBatDau: true, isResume: true }, api); } catch (e2) { donSan(true); st = null; throw e2; }
    }
  }
  /** ms con can giu man hinh de nguoi hoc doc xong: doc lan luot tung khoi theo luc no hien; khoi chua kip hien se hien o het() */
  function khoangNghi() {
    if (!L || C.giam && !st) return 0;
    if (!st) return thoai ? NGHI_IT : 0;
    if (st.nh.kind === 'quiz') return NGHI_IT;
    const now = performance.now();
    let xong = 0;
    [...st.khoi.values()].map((k) => [k, k.hienLuc || now + 350]).sort((a, b) => a[1] - b[1]).forEach(([k, luc]) => { xong = Math.max(xong, luc) + (k.loai === 'anh' ? 500 : k.loai === 'net' ? 900 : DD.docMat(k.chu)); });
    return kep(xong - now, NGHI_IT, NGHI_NHIEU);
  }
  function vaoNhip(nh, api) {
    nhCuoi = nh;
    DD.khoangNghi = khoangNghi;
    const ch = nh.chuong, moBai = nh.i === 0 && nh.laBatDau && !nh.isResume;
    // Dau phan moi: Sensei dan mot hai cau (app.js loiCauNoi) -> the phan o lai cho toi khi vao muc dau
    const noi = !moBai && !nh.isResume && !!nh.beat.isChapterStart && nh.kind !== 'kaiwa-run', giu = noi && dan && dan.loai === 'noi' && dan.chuong === nh.beat.chapter;
    st = null;
    if (!giu) donSan(!!nh.laBatDau);
    if (nh.laBatDau) L.dataset.kieu = DD.buoi().id;
    const dauMuc = () => ghiDau(ch ? `${ch.ten} · ${ch.i}/${ch.n}` : '', DD.buoi().ten);
    if (moBai) ghiDau('Mở bài', DD.buoi().ten); else dauMuc();
    if (noi && !giu) {
      const dsPhan = cacNhip().filter((b) => b.chapter === nh.beat.chapter);
      batDan('noi', hinhNoi({ chuong: nh.beat.chapter, tenCu: nh.truoc && nh.truoc.chapter !== nh.beat.chapter ? tenPhan(nh.truoc.chapter) : '', tenMoi: ch ? ch.ten : tenPhan(nh.beat.chapter), ds: dsPhan }));
    }
    if (!noi) datNen('chinh');
    if (nh.kind === 'kaiwa-intro' || nh.kind === 'kaiwa-run') {
      let t = null;
      const mo = () => { if (t || nhCuoi !== nh || !L) return t; goDan(); datNen('chinh'); return (t = thoai = dungThoai(nh)); };
      if (noi) api.hen(mo, 9000); else mo();
      return {
        cue(id, tt) { api.henLuc(tt.T, () => { const m = /^(?:C2|R)\.(\d+)/.exec(id); if (/^(C[12]|R)\./.test(id) && mo() && m) t.toi(+m[1]); }); },
        dongThoai(line, i) { if (mo()) t.toi(i); },
        karaoke(ds) { karaoke(ds, api, () => t && t.chu); },
        het() { mo(); },
        roi() { if (t && thoai === t) { thoai = null; goMieng(); } },
      };
    }
    const ds = DD.khoi(nh.beat);
    if (!ds.length) return null;
    const S = st = { nh, api, moBai, dan: moBai || noi, khoi: new Map(ds.map((k) => [k.id, k])), hien: [], canh: [], bc: null, soCanh: 0, canhLuc: 0, vaoLuc: performance.now(), hai: null, kieuNhan: '', cuaAI: false, K: null, tua: false, chuBai: '' };
    try { S.chuBai = JSON.stringify(nh.data) + JSON.stringify(nh.bai.vocabList); } catch (e) { /* khong co: ghi chu co chu Nhat bi bo */ }
    ds.forEach((k) => { if (k.src) api.taiAnh(k.src); });
    // Khung dau khong bao gio trong: khoi chinh hien ngay, AI (hoac tuDung) dung tiep quanh no
    const vaoMuc = S.vao = () => {                  // het loi dan: sang canh cua muc
      if (!S.dan || S.vaoMuc || st !== S) return;
      S.vaoMuc = true; S.vaoLuc = performance.now(); dauMuc();
      voiChuyen('', () => { goDan(); if (S.choSau) { S.canhLuc = 0; aiDungCanh(S.choSau); } else { S.cuaAI = false; tuDung(); } });
    };
    let batTieng = null;
    if (moBai) { batDan('mo', hinhMoBai(nh)); batTieng = henHinh(api, [5.5, 12], 8); }
    else if (noi) api.hen(vaoMuc, 14000);          // Sensei khong nhac toi muc: khong de the phan dung mai
    else if (S.khoi.has('nguoi_noi')) {           // nhan vat noi truoc, Sensei (va AI) chi vao sau khi noi xong: hien ca nguoi lan cau
      dung('anh_lon', ['cau', 'nguoi_noi', 'nghia'], { hieuUng: 'phong_to' });
    } else { dung('can_canh', [ds[0].id], { hieuUng: 'phong_to' }); api.hen(tuDung, CHO_AI); }
    // Canh dung yen lau (Sensei dang ke vi du): khoi tu bay sang bo cuc khac, tu dang day ve lai lam chinh. Toi da 2 lan moi muc
    const doiGio = () => {
      if (st !== S || S.tuDoi) return;
      const cho = TU_XEP - (performance.now() - (S.doiLuc || S.vaoLuc));
      if (cho > 60 || S.tua || yen() || (S.dan && !S.vaoMuc) || S.hien.length < 3) { api.hen(doiGio, Math.max(1500, cho)); return; }
      S.tuDoi = (S.tuDoi || 0) + 1;
      const g = S.hien.find((k) => k.loai === 'tu' || k.loai === 'net' || k.loai === 'cong-thuc') || S.hien[0], ds2 = [g.id, ...S.canh.filter((id) => id !== g.id)];
      const bc = DD.goiY(S.hien, 8).find((b) => b !== S.bc && b !== 'bac_thang') || 'trung_tam';
      DD.ghiBoCuc(bc);
      dung(bc, ds2, { hieuUng: 'phong_to' });
      api.hen(() => { if (st === S) nhanManh(g.id); }, 1200);
    };
    if (['vocab', 'kanji', 'grammar-intro'].includes(nh.kind) && !C.giam) api.hen(doiGio, TU_XEP);
    /** Sensei noi toi khoi kid: dua len man (hoac sang canh 2) roi nhan manh */
    const noiToi = (kid, via, j) => {
      if (!kid) return;
      // man vua doi xong: khoi nay doi mot chut roi vao, cac cue toi trong luc doi gop lai thanh mot lan doi
      const con = GIAN_LO - (performance.now() - (S.doiLuc || 0));
      if (!S.tua && !S.hien.includes(S.khoi.get(kid)) && (S.choLo || con > 60)) {
        if (S.choLo) { S.choLo.push(kid); return; }
        S.choLo = [kid];
        api.hen(() => {
          const ids = S.choLo; S.choLo = null;
          if (st !== S || S.tua || yen() || !ids) return;
          const cuoi = ids[ids.length - 1];
          ids.forEach((id) => { S.khoi.get(id).daLo = 1; });
          if (canhHai(cuoi)) return;
          dung(S.bc || 'hai_cot', [...new Set([...S.canh, ...ids.flatMap(nghiaTruoc), ...ids])], { hieuUng: S.hieuUng || 'mo_dan', boCu: true });
          const c = S.khoi.get(cuoi);
          if (c.coNet) veNet(c);
          api.hen(() => { if (st === S) nhanManh(cuoi); }, 700);
        }, Math.max(60, con));
        return;
      }
      if (canhHai(kid)) return;
      if (!coMat(kid)) return;
      const k = S.khoi.get(kid);
      if (j) { k.el.querySelectorAll('.is-dang').forEach((e) => e.classList.remove('is-dang')); const e = k.el.querySelector(`[data-j="${j[1]}"]`); if (e) e.classList.add('is-dang'); return; }
      if (k.coNet) veNet(k);
      if (via !== 'nen') api.hen(() => { if (st === S) nhanManh(kid); }, 550);
    };
    // Gemini doi khi ngung gui phu de giua chung -> khong co cue: nghia van phai len som, khong de nguoi hoc nhin chu tron
    const treNghia = { vocab: 8500, kanji: 11000, example: 12000, kaiwa: 9000 }[nh.kind];
    if (treNghia && S.khoi.has('nghia')) {
      const xem = () => {
        if (st !== S || S.tua || S.khoi.get('nghia').daHien) return;
        if (S.dan && !S.vaoMuc) { api.hen(xem, 1500); return; }
        const con = treNghia - (performance.now() - S.vaoLuc);
        if (con > 60 || yen()) { api.hen(xem, Math.max(500, con)); return; }
        noiToi('nghia', 'du');
      };
      api.hen(xem, treNghia);
    }
    let o = null;
    return {
      giu() { if (st === S) goNhan(); },
      congCu(ten, a, { T } = {}) {
        if (st === S && (ten === 'write_kanji' || ten === 'write_on_board') && window.SenseiMotion && SenseiMotion.dangGiu()) {
          const viet = () => { if (st === S) bangTraLoi(ten === 'write_kanji' ? (a || {}).character : '', (a || {}).text); };
          if (T != null && T > api.bayGio() + .1) api.henLuc(T, viet); else viet();
          return;
        }
        if (st !== S || !DD.laCongCu(ten)) return;
        const lam = () => { if (st === S) { aiDungCanh(a); } };
        if (T != null && T > api.bayGio() + .1) api.henLuc(T, lam); else lam();
      },
      cue(id, tt) {
        api.henLuc(tt.T, () => {
          if (st !== S || yen()) return;
          if (S.dan && !S.vaoMuc) {
            if (/^[VKGQE]0/.test(id)) { if (batTieng) batTieng(); return; }
            vaoMuc();
          }
          const j = /^G[23](?:c|p)?\.(\d+)/.exec(id), kid = j ? 'cong_thuc' : theoCue(nh.kind, id).find((x) => S.khoi.has(x));
          noiToi(kid, tt.via, j);
        });
      },
      karaoke(ds2) { karaoke(ds2, api, () => { const k = S.khoi.get('cau'); return k && k.el; }); },
      het() {
        if (st !== S || S.tua || yen()) return;
        S.choLo = null;
        vaoMuc();
        const con = S.canh, thieu = [...S.khoi.keys()].filter((id) => !S.khoi.get(id).daHien);
        S.khoi.forEach((k) => { k.daLo = 1; });
        if (thieu.length) dung(S.bc || 'hai_cot', [...new Set([...con, ...thieu])], { hieuUng: 'mo_dan', boCu: true });
        S.hien.forEach((k) => { if (k.coNet) veNet(k); });
      },
      oBaiTap() {
        S.tua = true; S.vaoMuc = true; goDan(); datNen('chinh'); veTrangTri([], S.K, false, 0);
        S.hien.forEach((k) => bo(k.el));
        o = S.o = o || mk('ai-o', san);
        o.hidden = false;
        if (st === S) datO();
        return o;
      },
      raCho() {
        if (o) o.hidden = true;
        S.tua = false; S.hien = [];
        S.khoi.forEach((k) => { k.el = null; k.daVe = 0; k.daLo = 1; });
        if (st === S) { dung('trung_tam', [...S.khoi.keys()], { hieuUng: 'mo_dan' }); const e = S.khoi.get('dap_an_' + 'abcd'[nh.data.correctIndex]); if (e && e.el) e.el.classList.add('is-dung'); }
      },
      roi() { if (st === S) st = null; },
    };
  }

  SC.dangKy({
    id: 'ai',
    ten: 'AI đạo diễn',
    can: ['gsap'],
    batDau(lop, ctx) {
      L = lop; C = ctx; G = ctx.gsap;
      G.globalTimeline.timeScale(TOC);           // chi mot che do chay mot luc; ketThuc tra lai 1
      L.dataset.kieu = DD.buoi().id;
      L.dataset.nen = 'chinh';
      mk('ai-nen', L, '<i></i><i></i><i></i>');
      doiNen(true);
      dau = mk('ai-dau', L);
      san = mk('ai-san', L);
      coBang = document.body.classList.contains('co-bang');
      nhinBang.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      if (document.fonts) document.fonts.addEventListener('loadingdone', fontXong);
    },
    ketThuc() { G.globalTimeline.timeScale(1); DD.khoangNghi = () => 0; nhinBang.disconnect(); if (document.fonts) document.fonts.removeEventListener('loadingdone', fontXong); clearTimeout(henFont); clearTimeout(henLai); if (manCu) { manCu.tl.kill(); manCu.m.remove(); manCu = null; } donSan(true); nhCuoi = null; L = C = G = san = dau = st = null; },
    dungNhip(nh, api) { return L && khopBan() && C.khung().h > 300 ? dungNhip(nh, api) : null; },
    theChuong(info) {
      if (!L) return false;
      donSan();
      st = null;
      ghiDau('', DD.buoi().ten);
      batDan('noi', hinhNoi(info));
      dan.chuong = info.chuong;
      return true;
    },
    theXong(info, api) {
      if (!L) return false;
      donSan();
      st = null;
      ghiDau('Tổng kết', DD.buoi().ten);
      batDan('ket', hinhKet(info));
      // app.js bao luc het loi ket (DD.khiHetLoiKet): bai sau hien cuoi cung
      const d = dan, chay = henHinh(api, [5, 12.5], 7);
      DD.khiTiengKet = () => { if (dan === d) chay(); };
      DD.khiHetLoiKet = () => { if (dan === d) chieu(2); };
      return true;
    },
    doiCo: canLai,
  });
  // Kiem thu (tools/kiem_dao_dien.test.mjs): dung thang mot bo cuc cho nhip dang chay
  try { if (/[?&]moPhong\b/.test(location.search)) window.__cdAI = { MAN: Object.keys(MAN), DAY: Object.keys(DAY), chuyen: (ten, bc) => { epChuyen = ten; voiChuyen(ten, () => dung(bc, st.canh, { hieuUng: 'nay', nen: 'dao' })); return !!manCu; }, tua: (s) => { if (manCu) manCu.tl.pause(s); }, giuNguyen: (v) => { dongBang = v; }, dung: (bc, ids) => { dotFont++; st.vaoMuc = true; goDan(true); st.khoi.forEach((k) => { k.daLo = 1; }); dung(bc, ids || [...st.khoi.keys()], { ngay: true }); }, nhan: (id, kieu) => { st.kieuNhan = kieu; const k = st.khoi.get(id); if (k) k.nhanLuc = 0; nhanManh(id); }, get dan() { return dan; }, chieu, vuaDan, thuXoa: () => { donSan(true); st = null; }, thuGiu: () => { const d = dan; nhCuoi = { ...nhCuoi }; donSan(true); st = null; batDan(d.loai, d.shots); dan.giu = true; }, thuKet: (info) => { donSan(true); st = null; batDan('ket', hinhKet(info)); }, get st() { return st; }, get thoai() { return thoai; }, meo: () => doKhung().meo }; } catch (e) { /* bo qua */ }
})();
