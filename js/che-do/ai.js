/* ==========================================================================
   Che do san khau AI — "AI đạo diễn": Gemini Live len kich ban hai canh cho moi muc bang cong cu dung_canh.
   Khai bao cong cu, danh sach khoi, loi dan, phong cach buoi: js/dao-dien.js. Hop dong: docs/che-do/HUONG-DAN-API.md.

   Moi muc = mot tap KHOI (id -> phan tu song suot nhip). Bo cuc = ham thuan tinh o (px) cho tung khoi; doi bo cuc
   la FLIP. Chu trong o tu co vua o (vua()), o nao cham goc meo thi bi cat (tranhMeo()) -> AI chon gi cung khong vo.
   AI im: hien khoi chinh ngay, sau CHO_AI ms tu dung bang mot bo cuc chua dung gan day. Khoi AI bo quen ma Sensei
   da noi toi (cue) hoac toi het nhip -> tu them vao.
   ========================================================================== */
(function () {
  'use strict';
  const SC = window.SenseiCheDo, DD = window.SenseiDaoDien;
  if (!SC || !DD) return;

  // Phong chu nap rieng, khong @import trong ai.css: mang cham thi che do van len ngay bang chu du phong, tai xong tu do lai (fontXong)
  const phong = document.createElement('link');
  phong.rel = 'stylesheet';
  phong.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&family=Be+Vietnam+Pro:wght@400;500;700;800&family=Dela+Gothic+One&family=IBM+Plex+Mono:wght@500;700&family=Playfair+Display:wght@500;700&family=RocknRoll+One&family=Shippori+Mincho+B1:wght@500;700&family=Zen+Kaku+Gothic+New:wght@500;700&family=Zen+Maru+Gothic:wght@500;700&display=swap';
  document.head.appendChild(phong);

  const CHO_AI = 2000, CANH_TOI_DA = 4, GIAN_CANH = 1800;
  const JP = /[぀-ヿ一-鿿々]+/g;
  let L = null, C = null, G = null, san = null, dau = null, st = null;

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
  const NANG = { tu: 1.5, net: 1.6, cau: 1.7, 'cong-thuc': 1.4, 'tieu-de': 1.6, anh: 2.1, nghia: 1.15, phu: .6, jp: 1, 'dap-an': .7 };
  const nang = (k) => (NANG[k.loai] || 1) * (['nghia', 'ghi', 'y', 'dap-an'].includes(k.loai) ? kep(k.chu.length / 45, .8, 3) : 1);
  /** Chia o theo truc (x | y) theo trong so */
  function chia(o, ds, truc, khe, ts) {
    const t = ts || ds.map(nang), tong = t.reduce((a, b) => a + b, 0), dai = (truc === 'x' ? o.w : o.h) - khe * (ds.length - 1);
    let p = truc === 'x' ? o.x : o.y;
    return ds.map((k, i) => {
      const d = dai * t[i] / tong, r = truc === 'x' ? { x: p, y: o.y, w: d, h: o.h } : { x: o.x, y: p, w: o.w, h: d };
      p += d + khe;
      return r;
    });
  }
  /** Hang ngang: khoi chu dai can be ngang, chia rong hon hang doc */
  const nangNgang = (k) => (k.loai === 'phu' ? kep(k.chu.length / 11, .7, 1.6) : ['ghi', 'y'].includes(k.loai) ? 1.9 : k.loai === 'nghia' ? 1.5 : k.loai === 'anh' ? 1.4 : nang(k));
  /** Cot nhieu khoi: ghep hai khoi mot hang de moi o van cao, chu van to. dau: khoi dau (vd nghia) giu nguyen hang neu le */
  function cot(o, ds, khe, max) {
    if (ds.length <= max) return chia(o, ds, 'y', khe);
    const hang = Math.min(max, Math.ceil(ds.length / 2)), n = Math.ceil(ds.length / hang), nhom = [];
    let d = 0;
    for (let i = 0; i < hang; i++) { const c = i < hang * n - ds.length ? n - 1 : n; nhom.push(ds.slice(d, d + c)); d += c; }
    const oo = chia(o, nhom, 'y', khe, nhom.map((g) => Math.max(...g.map(nang))));
    return nhom.flatMap((g, i) => chia(oo[i], g, 'x', khe, g.map(nangNgang)));
  }
  /** Luoi n o: cot <= max, hang chia deu */
  function luoi(o, ds, cotMax, khe) {
    if (!ds.length) return [];
    const cot = Math.min(cotMax, ds.length), hang = Math.ceil(ds.length / cot), ra = [];
    for (let h = 0; h < hang; h++) {
      const nhom = ds.slice(h * cot, (h + 1) * cot);
      ra.push(...chia({ x: o.x, w: o.w, y: o.y + h * (o.h + khe) / hang, h: (o.h + khe) / hang - khe }, nhom, 'x', khe, nhom.map(nangNgang)));
    }
    return ra;
  }
  const tachO = (o, tl, truc, khe) => (truc === 'x'
    ? [{ ...o, w: (o.w - khe) * tl }, { ...o, x: o.x + (o.w - khe) * tl + khe, w: (o.w - khe) * (1 - tl) }]
    : [{ ...o, h: (o.h - khe) * tl }, { ...o, y: o.y + (o.h - khe) * tl + khe, h: (o.h - khe) * (1 - tl) }]);

  /** Moi ham: (K, chinh, phu[]) -> [o cua chinh, ...o cua phu]. Vung dung = K.x..K.w; phan day tranh meo truoc khi chia */
  const LA_MO_BAI = ['ten_bai', 'mau_bai', 'tranh_bai'];
  const V = (K) => ({ x: K.x, y: K.y, w: K.w, h: K.h });
  /** Day man (hang duoi): neu cham meo thi thu ngan ca hang de cac o deu nhau */
  const day = (o, K) => tranhMeo(o, K);
  const nhieuChu = (p) => p.some((k) => k.chu.length > 60);
  const XEP = {
    can_canh(K, c, p) {
      const dai = K.dt && nhieuChu(p), [a, b] = tachO(V(K), p.length ? (dai ? .3 : K.dt ? .52 : .66) : 1, 'y', K.khe);
      return [tranhMeo(a, K), ...luoi(day(b, K), p, dai ? 1 : K.dt ? 2 : 5, K.khe)];
    },
    trung_tam(K, c, p) {
      const [a, b] = tachO(V(K), p.length ? (K.dt ? (nhieuChu(p) ? .26 : .4) : .5) : 1, 'y', K.khe);
      const a2 = K.dt ? a : { ...a, x: a.x + a.w * .12, w: a.w * .76 };
      return [tranhMeo(a2, K), ...luoi(day(b, K), p, K.dt ? (p.length > 3 && !nhieuChu(p) ? 2 : 1) : p.length === 4 ? 2 : 3, K.khe)];
    },
    hai_cot(K, c, p) {
      if (K.dt) return XEP.doc(K, c, p, nhieuChu(p) ? .26 : .42);
      const [a, b] = tachO(V(K), p.length ? .46 : 1, 'x', K.khe * 1.6);
      return [tranhMeo(a, K), ...cot(tranhMeo2(b, K), p, K.khe, 4)];
    },
    hai_cot_dao(K, c, p) {
      if (K.dt) return XEP.docDao(K, c, p);
      const [b, a] = tachO(V(K), p.length ? .5 : 0, 'x', K.khe * 1.6);
      return [tranhMeo2(a, K), ...cot(b, p, K.khe, 5)];
    },
    anh_lon(K, c, p) {
      const ds = [c, ...p], ia = ds.findIndex((k) => k.loai === 'anh');
      if (ia < 0) return XEP.hai_cot(K, c, p);
      const chu = ds.filter((k, i) => i !== ia);
      let oa, oc;
      if (K.dt) { const [a, b] = tachO(V(K), .36, 'y', K.khe); oa = a; oc = cot(day(b, K), chu, K.khe, 4); }
      else { const [a, b] = tachO(V(K), .42, 'x', K.khe * 1.8); oa = a; oc = cot(tranhMeo2(b, K), chu, K.khe, 4); }
      let n = 0;
      return ds.map((k, i) => (i === ia ? oa : oc[n++]));
    },
    bac_thang(K, c, p) {
      // toi da 5 bac; nhieu khoi hon thi ghep doi tu bac cuoi len
      const o = day(V(K), K), du = Math.max(0, p.length - 4), nhom = [[c]];
      p.forEach((k, i) => { const cuoi = nhom[nhom.length - 1]; if (cuoi.length === 1 && nhom.length > 1 && i > 0 && p.length - i <= du * 2 - 1 && (p.length - i) % 2 === 1) cuoi.push(k); else nhom.push([k]); });
      const n = nhom.length, buoc = n > 1 ? (K.dt ? .1 : .3) * o.w / (n - 1) : 0;
      return chia(o, nhom, 'y', K.khe, nhom.map((g) => Math.max(...g.map(nang))))
        .flatMap((r, i) => chia({ ...r, x: r.x + buoc * i, w: r.w - buoc * (n - 1) }, nhom[i], 'x', K.khe, nhom[i].map(nangNgang)));
    },
    so_sanh(K, c, p) {
      const ds = [c, ...p];
      if (K.dt) { const [a, b] = tachO(V(K), p.length ? (nhieuChu(p) ? .26 : .34) : 1, 'y', K.khe); return [tranhMeo(a, K), ...luoi(day(b, K), p, nhieuChu(p) ? 1 : 2, K.khe)]; }
      if (ds.length > 4) { const [a, b] = tachO(V(K), .55, 'y', K.khe); return [...luoi(a, ds.slice(0, 3), 3, K.khe), ...luoi(day(b, K), ds.slice(3), 4, K.khe)]; }
      return luoi(day(V(K), K), ds, 4, K.khe);
    },
    vay_quanh(K, c, p) {
      if (p.length < 2 || (K.dt && nhieuChu(p))) return XEP.trung_tam(K, c, p);
      const n = Math.ceil(p.length / 2), tl = K.dt ? .24 : .26, k = K.khe;
      const [t, r] = tachO(V(K), tl, 'y', k), [g, d] = tachO(r, 1 - tl / (1 - tl), 'y', k);
      return [tranhMeo(K.dt ? g : { ...g, x: g.x + g.w * .1, w: g.w * .8 }, K), ...luoi(t, p.slice(0, n), n, k), ...luoi(day(d, K), p.slice(n), p.length - n, k)];
    },
    doc(K, c, p, tl) { const [a, b] = tachO(V(K), p.length ? tl : 1, 'y', K.khe); return [a, ...cot(day(b, K), p, K.khe, 4)]; },
    docDao(K, c, p) {
      const [b, a] = tachO(V(K), .5, 'y', K.khe);
      return p.length ? [day(a, K), ...cot(b, p, K.khe, 4)] : [tranhMeo(V(K), K)];
    },
  };
  /** Cot phai: luon cat chieu cao tren dau meo (cat ngang thi cot qua hep) */
  function tranhMeo2(o, K) { const m = K.meo; return m && o.x + o.w > m.x && o.y + o.h > m.y ? { ...o, h: m.y - 8 - o.y } : o; }

  // ------------------------------------------------------------------ khoi
  const LON = { tu: 300, net: 0, cau: 92, nghia: 78, 'cong-thuc': 72, 'tieu-de': 104, phu: 90, jp: 60, ghi: 40, y: 44, 'tu-nho': 120, 'dap-an': 60 };
  function noiDung(k) {
    const e = C.esc, nhan = k.nhan ? `<small>${e(k.nhan)}</small>` : '';
    switch (k.loai) {
      case 'tu': return `<span lang="ja">${C.ruby(k.chu, k.doc)}</span>`;
      case 'tu-nho': return `<span lang="ja">${C.ruby(k.chu, k.doc)}</span><em>${C.jp(k.nghia || '')}</em>`;
      case 'cau': {                              // dau cau dinh vao tu truoc, khong roi xuong dau dong
        const ds = k.tokens || [], dau = (t) => t && /^[。、！？!?…」』）]+$/.test(t.kanji || t.text || '');
        return `<span lang="ja">${ds.map((t, i) => `${dau(ds[i + 1]) && !dau(t) ? '<span class="ai-dinh">' : ''}<span class="ai-tok${t.isKeyGrammar ? ' is-khoa' : ''}" data-i="${i}">${C.tok(t, i, ds)}</span>${dau(t) && !dau(ds[i + 1]) && i ? '</span>' : ''}`).join('')}</span>`;
      }
      case 'cong-thuc': {
        const ct = C.congThuc(k.chu);
        return ct && ct.phan && ct.phan.length
          ? ct.phan.map((p, i) => `<span class="ai-phan ${p.loai === 'o' ? 'is-o' : 'is-chu'}" data-j="${i}">${C.jp(p.chu || p.nhan || '')}</span>`).reduce((s, h, i) => (i && /^[、。・,;]+$/.test(String(ct.phan[i].chu || '').trim()) ? s.slice(0, -1).concat(`<span class="ai-dinh">${s[s.length - 1]}${h}</span>`) : s.concat(h)), []).join('') : C.jp(k.chu);
      }
      case 'phu': return `<span>${e(k.chu).replace(/-/g, '\u2011')}</span>`;   // gach noi khong ngat dong ("-chan")
      default: return nhan + `<span>${C.jp(k.chu)}</span>`;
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
      if (k.loai === 'net') { t.lang = 'ja'; k.coNet = !!(window.SenseiStrokes && SenseiStrokes.get && SenseiStrokes.get(k.chu)); if (!k.coNet) t.textContent = k.chu; }
    }
    k.el = el;
    return el;
  }
  /** Co chu lon nhat ma noi dung con vua o (tim nhi phan). Do theo .ai-chu, dem cua khoi tinh rieng */
  function vua(k, o, chinh) {
    if (k.loai === 'anh' || !(o.w > 0 && o.h > 0)) return;
    const t = k.el.firstElementChild;
    if (k.coNet) { const c = Math.floor(Math.min(o.w, o.h) * .92); t.style.width = t.style.height = c + 'px'; return; }
    const cs = getComputedStyle(k.el), w = o.w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = o.h - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let a = st.K.dt ? 12 : 13, b = Math.max(a, Math.min((LON[k.loai] || (k.loai === 'net' ? 320 : 48)) * (chinh && (k.loai === 'ghi' || k.loai === 'y') ? 1.7 : 1), h));
    t.style.maxWidth = w + 'px';
    for (let i = 0; i < 9 && b - a > 1; i++) {
      const m = (a + b) / 2;
      t.style.fontSize = m + 'px';
      if (t.scrollWidth <= w + 1 && t.offsetWidth <= w + 1 && t.offsetHeight <= h + 1) a = m; else b = m;
    }
    t.style.fontSize = Math.floor(a) + 'px';
  }

  const VAO = {
    truot: { x: -70, opacity: 0, duration: .5, ease: 'power3.out' },
    phong_to: { scale: .55, opacity: 0, duration: .5, ease: 'back.out(1.7)' },
    lat: { rotationY: 80, opacity: 0, duration: .6, ease: 'power3.out', transformPerspective: 900 },
    roi: { y: -90, rotation: -5, opacity: 0, duration: .6, ease: 'bounce.out' },
    viet_ra: { clipPath: 'inset(0% 100% 0% 0%)', duration: .7, ease: 'power2.inOut' },
    mo_dan: { opacity: 0, y: 12, duration: .6, ease: 'power1.out' },
  };

  /** Man chua duoc bao nhieu khoi ma chu van doc duoc: bo bot tu cuoi (dauTien) hoac bo khoi cu nhat, luon giu khoi chinh */
  function gioiHan(ids, boCu) {
    const dt = doKhung().dt, dai = (ds) => ds.slice(1).reduce((t, id) => t + (/anh|nguoi/.test(id) ? 40 : st.khoi.get(id).chu.length), 0);
    ids = ids.filter((id) => st.khoi.has(id));
    while (ids.length > 2 && (ids.length > (dt ? 5 : 8) || dai(ids) > (dt ? 210 : 900))) ids = boCu ? [ids[0], ...ids.slice(2)] : ids.slice(0, -1);
    return ids;
  }
  /** Khoi co cue rieng: chua len man cho toi khi Sensei noi toi (hoac het nhip); khoi dang co luc do chiem tron cho */
  const HEN_LO = { vocab: /^(nghia|ghi_chu)$/, kanji: /^(nghia|am_|meo_nho|de_nham|tu_ghep)/, 'grammar-intro': /^(y_|luu_y|van_hoa)/, example: /^nghia$/, kaiwa: /^nghia$/, quiz: /^dap_an/ };
  const duocLo = (id, i) => { const k = st.khoi.get(id), re = HEN_LO[st.nh.kind]; return !!k && (i === 0 || k.daLo || (id !== 'ghi_them' ? !re || !re.test(id) : st.haiCanh)); };
  /** Dua cac khoi len bo cuc moi: khoi cu FLIP toi o moi, khoi moi vao theo hieu ung, khoi thua roi san */
  function dung(bc, ids, o = {}) {
    if (!st || !L) return;
    const ds = gioiHan(ids.filter(duocLo), o.boCu).map((id) => st.khoi.get(id));
    if (!ds.length) return;
    const [c, ...p] = ds;
    st.canh = ids;                               // ca khoi con doi: noi toi thi len dung thu tu nay
    if (o.hieuUng) st.hieuUng = o.hieuUng;
    st.K = doKhung();
    const oo = (XEP[bc] || XEP.hai_cot)(st.K, c, p), nhip = st;
    const cu = new Map(st.hien.map((k) => [k, { r: k.o, f: parseFloat(k.el.firstElementChild.style.fontSize) || 0 }]));
    st.hien.filter((k) => !ds.includes(k)).forEach((k) => { if (o.ngay) { G.killTweensOf(k.el); k.el.remove(); } else bo(k.el); });
    ds.forEach((k, i) => {
      const r = oo[i], moi = !cu.has(k);
      if (moi) { if (k.el) { G.killTweensOf(k.el); k.el.remove(); } k.daVe = 0; dungKhoi(k); san.appendChild(k.el); }
      k.o = r;
      k.el.classList.toggle('is-chinh', i === 0);
      Object.assign(k.el.style, { left: Math.round(r.x) + 'px', top: Math.round(r.y) + 'px', width: Math.round(r.w) + 'px', height: Math.round(r.h) + 'px' });
      vua(k, r, i === 0);
      // the co nen lam khoi chinh: om sat chu, khong de mot mang mau rong
      if (i === 0 && ['cong-thuc', 'ghi', 'y', 'jp', 'tu-nho'].includes(k.loai)) {
        const h = Math.min(r.h, k.el.firstElementChild.offsetHeight + (st.K.dt ? 44 : 110));
        k.o = { ...r, y: r.y + (r.h - h) / 2, h };
        k.el.style.top = Math.round(k.o.y) + 'px'; k.el.style.height = Math.round(h) + 'px';
      }
    });
    // chuyen dong sau khi do xong het (khong xen doc / ghi bo cuc)
    ds.forEach((k, i) => {
      const x = cu.get(k);
      if (o.ngay) { G.killTweensOf(k.el); G.set(k.el, { clearProps: 'transform,opacity,clipPath' }); } else if (x) {
        const f = parseFloat(k.el.firstElementChild.style.fontSize) || 0, tl = x.f && f ? x.f / f : x.r.w / k.o.w;
        G.killTweensOf(k.el);
        G.fromTo(k.el, { x: x.r.x + x.r.w / 2 - k.o.x - k.o.w / 2, y: x.r.y + x.r.h / 2 - k.o.y - k.o.h / 2, scale: kep(tl, .3, 3), opacity: 1, rotation: 0, rotationY: 0, clipPath: 'none' },
          { x: 0, y: 0, scale: 1, duration: D(.65), ease: 'power3.inOut', clearProps: 'transform' });
      } else {
        const v = VAO[o.hieuUng] || VAO.phong_to;
        if (C.giam) G.from(k.el, { opacity: 0, duration: .12 });
        else G.from(k.el, { ...v, delay: i * .09, clearProps: 'transform,clipPath,opacity' });
      }
      if (k.coNet && !k.daVe) { k.daVe = 1; if (o.ngay) veNet(k, 0); else nhip.api.hen(() => veNet(k), 1300); }
    });
    if (o.nen) L.dataset.nen = o.nen;
    ds.forEach((k) => { k.daHien = k.daLo = 1; });
    st.hien = ds;
    st.bc = bc;
  }
  function bo(el) {
    el.classList.add('is-roi');
    G.killTweensOf(el);
    G.to(el, { opacity: 0, scale: .92, duration: D(.25), ease: 'power1.in', onComplete: () => el.remove() });
  }
  function veNet(k, tre) {
    const t = k.el && k.el.firstElementChild;
    if (!t || t.firstChild) return;
    if (!C.vietNet(t, k.chu, { tocDo: tre === 0 ? .12 : .42 })) t.textContent = k.chu;
  }

  /** Bao dam khoi id dang o tren san (cue noi toi khoi AI chua dua len): dua vao cuoi bo cuc hien tai */
  function coMat(id) {
    if (!st || !st.khoi.has(id) || st.tua) return false;
    const k = st.khoi.get(id);
    k.daLo = 1;
    if (!st.hien.includes(k)) dung(st.bc || 'hai_cot', st.canh.includes(id) ? st.canh : [...st.canh, id], { hieuUng: st.hieuUng || 'mo_dan', boCu: true });
    return true;
  }
  const NHAN_MAC_DINH = { tu: 'phong_to', nghia: 'to_mau', cau: 'gach_chan', ghi: 'to_mau', y: 'to_mau', 'tu-nho': 'gach_chan' };
  function nhanManh(id) {
    const k = st && st.hien.find((x) => x.id === id);
    if (!k) return;
    const now = performance.now();
    if (k.nhanLuc && now - k.nhanLuc < 1500) return;
    k.nhanLuc = now;
    // kieu AI chon cho khoi co chu; khoi con lai (chu ve net, anh, cong thuc) va luc AI im: mac dinh theo loai
    const kieu = (NHAN_MAC_DINH[k.loai] && st.kieuNhan) || NHAN_MAC_DINH[k.loai] || 'phong_to';
    const el = k.el, api = st.api;
    el.querySelectorAll('.ai-khoanh').forEach((x) => x.remove());
    DD.NHAN.forEach((n) => el.classList.remove('n-' + n));
    san.classList.toggle('co-roi', kieu === 'den_roi');
    if (kieu === 'khoanh') {
      el.insertAdjacentHTML('beforeend', '<svg class="ai-khoanh" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M52 4C22 2 3 24 4 52s24 46 50 44 44-22 42-48S72 1 40 8"/></svg>');
      const t = el.firstElementChild, s = el.lastElementChild;
      Object.assign(s.style, { left: t.offsetLeft - 10 + 'px', top: t.offsetTop - 8 + 'px', width: t.offsetWidth + 20 + 'px', height: t.offsetHeight + 16 + 'px' });
    }
    el.classList.add('n-' + kieu);
    api.hen(() => {
      el.classList.remove('n-' + kieu);
      el.querySelectorAll('.ai-khoanh').forEach((x) => x.remove());
      if (kieu === 'den_roi') san.classList.remove('co-roi');
    }, kieu === 'rung' ? 700 : 2600);
  }

  /** Do + xep lai canh dang co (doi co man, phong chu vua tai xong lam chu rong ra) */
  function canLai() {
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
  const fontXong = () => { clearTimeout(henFont); henFont = setTimeout(canLai, 120); };

  // ------------------------------------------------------------------ cong cu cua AI
  function aiDungCanh(a) {
    if (!st || st.tua || st.soCanh >= CANH_TOI_DA) return;
    const co = (id) => st.khoi.has(id), ds = (Array.isArray(a.khoi) ? a.khoi : []).map(String).filter(co);
    const chinh = co(a.chinh) ? a.chinh : ds[0];
    if (!chinh) return;
    // Mo bai: AI hay goi canh cua tu dau tien khi moi chao — cho toi luc Sensei doc tu do
    if (st.moBai && !st.vaoMuc && !LA_MO_BAI.includes(chinh)) { st.choSau = a; return; }
    const now = performance.now();
    if (st.soCanh && now - st.canhLuc < GIAN_CANH) return;    // doi canh dap don: bo canh sau
    const ghi = String(a.ghi_them || '').replace(/\s+/g, ' ').trim();
    if (ghi && ghi.length <= 80 && (ghi.match(JP) || []).every((x) => st.chuBai.includes(x))) st.khoi.set('ghi_them', { id: 'ghi_them', loai: 'ghi', chu: ghi });
    const ids = [...new Set([chinh, ...ds])];
    if (ghi && co('ghi_them')) ids.push('ghi_them');
    st.soCanh++; st.canhLuc = now; st.cuaAI = true;
    st.hai = { bc: DD.BO_CUC[a.bo_cuc_2] ? a.bo_cuc_2 : '', chinh: co(a.chinh_2) ? a.chinh_2 : '', nen: DD.NEN.includes(a.nen_2) ? a.nen_2 : '' };
    st.kieuNhan = DD.NHAN.includes(a.kieu_nhan) ? a.kieu_nhan : '';
    const bc = DD.BO_CUC[a.bo_cuc] ? a.bo_cuc : 'hai_cot';
    DD.ghiBoCuc(bc);
    dung(bc, ids.slice(0, 7), { hieuUng: a.hieu_ung, nen: DD.NEN.includes(a.nen) ? a.nen : /di/.test(a.nen) ? 'diu' : 'chinh' });
  }
  /** AI im: tu dung (bo cuc chua dung gan day). Nhip mo bai: canh ten bai */
  function tuDung(ngay) {
    if (!st || st.cuaAI || st.tua) return;
    const ds = [...st.khoi.values()].filter((k) => !LA_MO_BAI.includes(k.id) && k.id !== 'ghi_them');
    const hop = { cau: ['can_canh', 'trung_tam'], 'cong-thuc': ['trung_tam', 'hai_cot', 'bac_thang'], y: ['trung_tam', 'can_canh'] }[ds[0].loai];
    const bc = DD.goiY(DD.coAnh(ds), 8).find((b) => !hop || hop.includes(b)) || 'trung_tam';
    DD.ghiBoCuc(bc);
    dung(bc, ds.map((k) => k.id), { hieuUng: DD.HIEU_UNG[Math.floor(Math.random() * DD.HIEU_UNG.length)], nen: 'chinh', ngay });
  }

  /** Canh 2: Sensei noi toi khoi AI da hen (chinh_2), hoac toi nua sau cua muc (meo nho, luu y, tu ghep). AI im: app tu chon bo cuc, nen */
  const NUA_SAU = { vocab: /^ghi_chu$/, kanji: /^(meo_nho|tu_ghep_1)$/, 'grammar-intro': /^(luu_y|van_hoa)$/ };
  function canhHai(id) {
    const re = NUA_SAU[st.nh.kind];
    if (st.tua || st.haiCanh || performance.now() - st.vaoLuc < 3000) return false;
    const h = st.hai || {};
    if (id !== h.chinh && !(re && re.test(id))) return false;
    st.khoi.get(id).daLo = 1;
    const c = h.chinh && duocLo(h.chinh, 1) ? h.chinh : id, ds = [...new Set([c, id, ...st.canh])];
    const bc = (h.bc && h.bc !== st.bc && h.bc) || DD.goiY(DD.coAnh(st.hien), 8).find((b) => b !== st.bc && (st.nh.kind !== 'grammar-intro' || b !== 'vay_quanh')) || 'trung_tam';
    st.haiCanh = true;
    DD.ghiBoCuc(bc);
    dung(bc, ds, { hieuUng: 'phong_to', nen: h.nen || DD.NEN.filter((n) => n !== L.dataset.nen)[Math.floor(Math.random() * 2)] });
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

  // ------------------------------------------------------------------ hoi thoai (may nhac chu: dong dang noi giua man)
  function dungThoai(nh) {
    const chiNghia = nh.kind === 'kaiwa-intro', K = doKhung(), ds = Array.isArray(nh.data) ? nh.data : [];
    const v = tranhMeo(V(K), K), hop = mk('ai-thoai', san);
    Object.assign(hop.style, { left: v.x + 'px', top: v.y + 'px', width: v.w + 'px', height: v.h + 'px' });
    const cuon = mk('ai-thoai-cuon', hop);
    const dong = ds.map((l, i) => mk('ai-dong' + (i % 2 ? ' is-phai' : ''), cuon,
      `${l.avatarUrl ? `<img src="${C.esc(l.avatarUrl)}" alt="">` : ''}<div><b>${C.jp(l.speaker || '')}</b>${chiNghia ? '' : `<p lang="ja">${(l.tokens || []).map((t, j, a) => `<span class="ai-tok" data-i="${j}">${C.tok(t, j, a)}</span>`).join('')}</p>`}<em>${C.jp(l.meaningVi || '')}</em></div>`));
    const toi = (i, ngay) => {
      const d = dong[i];
      if (!d) return;
      dong.forEach((x, j) => { x.classList.toggle('is-dang', j === i); });
      const y = kep(d.offsetTop + d.offsetHeight / 2 - hop.clientHeight / 2, 0, Math.max(0, cuon.offsetHeight - hop.clientHeight));
      G.to(cuon, { y: -y, duration: ngay ? 0 : D(.5), ease: 'power3.inOut', overwrite: true });
    };
    toi(0, true);
    G.from(dong, { opacity: 0, y: D(24), duration: D(.45), stagger: D(.08), clearProps: 'opacity,transform' });
    return { toi, dong };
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

  // ------------------------------------------------------------------ nhip
  function donSan(ngay) {
    if (!san) return;
    [...san.children].forEach((e) => { if (ngay) { G.killTweensOf(e); e.remove(); } else bo(e); });
    san.classList.remove('co-roi');
  }
  function ghiDau(trai, phai) { dau.innerHTML = `<b>${C.jp(trai || '')}</b><span>${C.esc(phai || '')}</span>`; }

  function dungNhip(nh, api) {
    donSan(!!nh.laBatDau);
    st = null;
    const ch = nh.chuong;
    if (nh.laBatDau) L.dataset.kieu = DD.buoi().id;
    ghiDau(ch ? `${ch.ten} · ${ch.i}/${ch.n}` : '', DD.buoi().ten);
    L.dataset.nen = 'chinh';
    if (nh.kind === 'kaiwa-intro' || nh.kind === 'kaiwa-run') {
      const t = dungThoai(nh);
      let cur = 0;
      return {
        cue(id, tt) { const m = /^(?:C2|R)\.(\d+)/.exec(id); if (m) api.henLuc(tt.T, () => t.toi(cur = +m[1])); },
        dongThoai(line, i) { t.toi(cur = i); },
        karaoke(ds) { karaoke(ds, api, () => t.dong[cur]); },
      };
    }
    const moBai = nh.i === 0 && nh.laBatDau && !nh.isResume;
    const ds = DD.khoi(nh.beat, nh.bai, moBai);
    if (!ds.length) return null;
    const S = st = { nh, api, moBai, khoi: new Map(ds.map((k) => [k.id, k])), hien: [], canh: [], bc: null, soCanh: 0, canhLuc: 0, vaoLuc: performance.now(), hai: null, kieuNhan: '', cuaAI: false, K: null, tua: false, chuBai: '' };
    try { S.chuBai = JSON.stringify(nh.data) + JSON.stringify(nh.bai.vocabList); } catch (e) { /* khong co: ghi chu co chu Nhat bi bo */ }
    ds.forEach((k) => { if (k.src) api.taiAnh(k.src); });
    // Khung dau khong bao gio trong: khoi chinh hien ngay, AI (hoac tuDung) dung tiep quanh no
    if (moBai) dung(S.khoi.has('tranh_bai') ? 'anh_lon' : 'can_canh', LA_MO_BAI.filter((x) => S.khoi.has(x)), { hieuUng: 'mo_dan' });
    else { dung('can_canh', [ds[0].id], { hieuUng: 'phong_to' }); api.hen(tuDung, CHO_AI); }
    let o = null;
    return {
      congCu(ten, a, { T } = {}) {
        if (st !== S || !DD.laCongCu(ten)) return;
        const lam = () => { if (st === S) { aiDungCanh(a); } };
        if (T != null && T > api.bayGio() + .1) api.henLuc(T, lam); else lam();
      },
      cue(id, tt) {
        api.henLuc(tt.T, () => {
          if (st !== S) return;
          if (S.moBai && !S.vaoMuc && /^[VK][1-7]/.test(id)) {              // het loi chao: sang canh cua muc dau
            S.vaoMuc = true; S.vaoLuc = performance.now();
            if (S.choSau) { S.canhLuc = 0; aiDungCanh(S.choSau); } else { S.cuaAI = false; tuDung(); }
          }
          const j = /^G[23](?:c|p)?\.(\d+)/.exec(id), kid = j ? 'cong_thuc' : theoCue(nh.kind, id).find((x) => S.khoi.has(x));
          if (kid && canhHai(kid)) return;
          if (!kid || !coMat(kid)) return;
          const k = S.khoi.get(kid);
          if (j) { k.el.querySelectorAll('.is-dang').forEach((e) => e.classList.remove('is-dang')); const e = k.el.querySelector(`[data-j="${j[1]}"]`); if (e) e.classList.add('is-dang'); return; }
          if (k.coNet) veNet(k);
          if (tt.via !== 'nen') api.hen(() => { if (st === S) nhanManh(kid); }, 550);
        });
      },
      karaoke(ds2) { karaoke(ds2, api, () => { const k = S.khoi.get('cau'); return k && k.el; }); },
      het() {
        if (st !== S || S.tua) return;
        const con = S.canh.filter((id) => !LA_MO_BAI.includes(id)), thieu = [...S.khoi.keys()].filter((id) => !LA_MO_BAI.includes(id) && !S.khoi.get(id).daHien);
        S.khoi.forEach((k) => { k.daLo = 1; });
        if (thieu.length) dung(S.bc === 'anh_lon' && S.moBai ? 'hai_cot' : S.bc || 'hai_cot', [...new Set([...con, ...thieu])], { hieuUng: 'mo_dan', boCu: true });
        S.hien.forEach((k) => { if (k.coNet) veNet(k); });
      },
      oBaiTap() {
        S.tua = true;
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
      L.dataset.kieu = DD.buoi().id;
      L.dataset.nen = 'chinh';
      mk('ai-nen', L);
      dau = mk('ai-dau', L);
      san = mk('ai-san', L);
      coBang = document.body.classList.contains('co-bang');
      nhinBang.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      if (document.fonts) document.fonts.addEventListener('loadingdone', fontXong);
    },
    ketThuc() { nhinBang.disconnect(); if (document.fonts) document.fonts.removeEventListener('loadingdone', fontXong); clearTimeout(henFont); donSan(true); L = C = G = san = dau = st = null; },
    dungNhip(nh, api) { return L && C.khung().h > 300 ? dungNhip(nh, api) : null; },
    theChuong(info) {
      if (!L) return false;
      donSan();
      st = null;
      L.dataset.nen = 'dao';
      ghiDau('', DD.buoi().ten);
      const h = mk('ai-chuong', san, `<small>Phần tiếp theo</small><b>${C.jp(info.tenMoi || '')}</b>${info.meta ? `<span>${C.jp(String(info.meta))}</span>` : ''}`);
      G.from([...h.children], { y: D(50), opacity: 0, duration: D(.55), stagger: D(.1), ease: 'power3.out' });
      return true;
    },
    theXong() { donSan(true); st = null; return false; },
    doiCo: canLai,
  });
  // Kiem thu (tools/kiem_dao_dien.test.mjs): dung thang mot bo cuc cho nhip dang chay
  try { if (/[?&]moPhong\b/.test(location.search)) window.__cdAI = { dung: (bc, ids) => { st.khoi.forEach((k) => { k.daLo = 1; }); dung(bc, ids || [...st.khoi.keys()].filter((x) => x !== 'ghi_them' && !LA_MO_BAI.includes(x)), { ngay: true }); }, get st() { return st; }, meo: () => doKhung().meo }; } catch (e) { /* bo qua */ }
})();
