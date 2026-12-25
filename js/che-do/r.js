/* ==========================================================================
   Che do san khau R — "Bảng đen (Remotion thử)": THU NGHIEM dung Remotion <Player> chay song.
   Khong render video: composition BangDen (thu-nghiem/remotion-s/src/index.jsx -> vendor/remotion-s/remotion-s.js)
   phat lien tuc nhu dong ho khung hinh; file nay chi doi su kien dao dien (cue / karaoke / het) thanh
   "muc" co from = khung luc cau do VANG LEN (api.tre). Moi hinh ve la ham thuan cua khung -> cung
   composition render offline duoc bang @remotion/renderer.
   Pham vi thu: vocab, kanji/kana, grammar-intro, example, kaiwa*, quiz (o the that). Chua co the chuong / the xong rieng.
   Giay phep Remotion: mien phi ca nhan / cong ty <= 3 nguoi; lon hon can Company License.
   ========================================================================== */
(function () {
  'use strict';
  const SC = window.SenseiCheDo;
  if (!SC) return;

  const PHAN = '#f4efe0', VANG = '#f6d77a', HONG = '#f2a7b5', XANH = '#9fd8e8';
  const st = { R: null, lop: null, goc: null, o: null, api: null, w: 0, h: 0 };

  const chuTok = (t) => String((t && (t.kanji || t.text)) || '');
  const tok = (ds, khoa) => (ds || []).map((t) => ({ chu: chuTok(t), furi: t.kanji && t.furigana && t.furigana !== t.kanji ? t.furigana : '', khoa: !!(khoa && t.isKeyGrammar) }));

  /* mot nhip: muc nhan dien hien ngay (so le), muc "doi duoc noi" co du phong; cue keo som lai */
  function taoNhip(nh, api) {
    const R = st.R;
    const F = R.FPS;
    const now = R.bayGio();
    const muc = [];
    const cho = {};                      // key -> from du phong (khung)
    const them = (m, giay) => { m.from = now + Math.round((giay || 0) * F); muc.push(m); return m; };
    const doi = (key, m, duPhong) => { m.key = key; them(m, duPhong); cho[key] = m.from; };
    const d = nh.data || {};
    const k = api.khung();
    const dt = k.w < 640 || k.h > k.w * 1.2;   // doc hep: mot cot, bo anh sang goc
    const tre = 0;                       // canh moi vao ngay luc doi nhip (cuc tay lau)
    let karaokeKey = null;

    // Bo cuc: chu xep theo COT dong chay (giu cho tu dau) -> chu dai tu day dong duoi, khong de nhau.
    // Doc hep: mot cot rong, anh / net thu nho o goc phai tren. Day cot chua mep duoi cho meo (api.meo).
    const cots = {};
    const C = (k, x, y, w) => { cots[k] = { x, y, w }; return k; };
    const meo = api.meo();
    const chuaMeo = meo && !dt ? Math.max(0, 100 - (meo.x / k.w) * 100) : 0;

    switch (nh.kind) {
      case 'vocab': {
        const chu = d.kanji || d.word || '';
        const a = C('a', 6, 5, dt ? 88 : 56);
        if (d.wordType) them({ cot: a, loai: 'chu', vai: 'nhan', chu: api.loaiTu(d.wordType) || '', mau: HONG }, 0.5);
        them({ cot: a, loai: 'chu', vai: 'tu', jp: true, chu, cach: 1, w: dt && d.imageUrl ? 62 : undefined }, 0.15);
        doi('gach', { cot: a, loai: 'gach', w: Math.min(90, 10 + Array.from(chu).length * 16), dur: 9 }, 1.8);
        them({ cot: a, loai: 'chu', vai: 'doc', jp: true, chu: (d.kanji && d.furigana ? d.furigana + '  ·  ' : '') + (d.romaji || ''), mau: XANH }, 0.35);
        doi('nghia', { cot: a, loai: 'chu', vai: 'nghia', chu: '= ' + (d.meaningVi || ''), cach: 3, mau: VANG }, 3.2);
        if (d.accentNote) doi('meo', { cot: a, loai: 'chu', vai: 'phu', chu: '★ ' + d.accentNote, cach: 3, w: dt ? 70 : 100 }, 4.5);
        if (d.imageUrl) them(dt ? { loai: 'anh', src: d.imageUrl, x: 64, y: 8, w: 28, nghieng: 3 } : { loai: 'anh', src: d.imageUrl, x: 64, y: 10, w: 26, nghieng: 2 }, 0.25);
        break;
      }
      case 'kanji': {
        const ch = d.character || '';
        const nets = (window.SenseiStrokes && SenseiStrokes.get(ch)) || null;
        if (nets) doi('net', { loai: 'net', nets, x: 5, y: dt ? 5 : 8, w: dt ? 44 : 30, moiNet: nh.laKana ? 9 : 6 }, 0.3);
        else them({ loai: 'chu', vai: 'tu', jp: true, chu: ch, x: 6, y: 8 }, 0.15);
        const a = dt ? C('a', 6, 30, 88) : C('a', 40, 8, 54 - chuaMeo * 0.3);
        const hv = nh.laKana ? (d.romaji || '') : (d.hanViet || '');
        if (hv) doi('hv', { cot: a, loai: 'chu', vai: 'hv', chu: hv.toUpperCase(), mau: VANG }, 2.0);
        doi('nghia', { cot: a, loai: 'chu', vai: 'nghia', chu: d.meaningVi || d.meoNho || '', cach: 1.5 }, 3.2);
        if (!nh.laKana) {
          if ((d.onyomi || []).length) them({ cot: a, loai: 'chu', vai: 'phu', jp: true, chu: 'On: ' + d.onyomi.join('、'), cach: 3, mau: XANH }, 0.6);
          if ((d.kunyomi || []).length) them({ cot: a, loai: 'chu', vai: 'phu', jp: true, chu: 'Kun: ' + d.kunyomi.join('、'), cach: 1, mau: XANH }, 0.75);
        } else if (d.sosanh) doi('ss', { cot: a, loai: 'chu', vai: 'phu', chu: '⚠ ' + d.sosanh, cach: 3, mau: HONG }, 5);
        (d.commonWords || []).slice(0, 3).forEach((w, i) => doi('k7.' + i, { cot: a, loai: 'chu', vai: 'phu', jp: true, chu: w.word + (w.furigana ? '（' + w.furigana + '）' : '') + ' — ' + (w.meaningVi || ''), cach: i ? 1 : 3 }, 4 + i * 1.2));
        break;
      }
      case 'grammar-intro': {
        const a = C('a', 6, 5, dt ? 88 : 80);
        them({ cot: a, loai: 'chu', vai: 'nhan', chu: 'Mẫu câu', mau: HONG }, 0.1);
        them({ cot: a, loai: 'chu', vai: 'cau', chu: d.title || '', cach: 1 }, 0.2);
        doi('ct', { cot: a, loai: 'chu', vai: 'form', jp: true, chu: d.grammarFormula || '', cach: 3, mau: VANG }, 1.2);
        doi('gach', { cot: a, loai: 'gach', w: 60 }, 1.6);
        const cau = String(d.explanation || '').split(/(?<=[.!?。])\s+/).filter(Boolean).slice(0, 3);
        cau.forEach((c, s) => doi('G4.' + s, { cot: a, loai: 'chu', vai: 'phu', chu: '• ' + c, cach: s ? 1 : 2, w: dt ? 100 : 82 }, 3.2 + s * 2.5));
        break;
      }
      case 'example':
      case 'kaiwa': {
        const a = C('a', 6, 7, dt ? 88 : 72);
        const f = nh.beat && nh.beat.slide && nh.beat.slide.grammarFormula;
        if (f && nh.kind === 'example') them({ cot: a, loai: 'chu', vai: 'nhan', jp: true, chu: f, mau: HONG }, 0.1);
        if (nh.kind === 'kaiwa' && d.speaker) them({ cot: a, loai: 'chu', vai: 'nhan', chu: d.speaker, mau: HONG }, 0.1);
        karaokeKey = 'cau';
        doi('cau', { cot: a, loai: 'cau', tok: tok(d.tokens, true), luc: [], cach: 5 }, 0.2);
        doi('nghia', { cot: a, loai: 'chu', vai: 'nghia', chu: '→ ' + (d.meaningVi || ''), cach: 5, mau: VANG }, 3.5);
        break;
      }
      case 'kaiwa-intro':
      case 'kaiwa-run': {
        karaokeKey = 'kw';
        const a = C('a', 5, 6, dt ? 90 : 72);
        (Array.isArray(d) ? d : []).slice(0, 4).forEach((ln, i) => {
          them({ cot: a, loai: 'chu', vai: 'nhan', chu: ln.speaker || '', cach: i ? 3 : 0, mau: i % 2 ? XANH : HONG }, 0.15 + i * 0.15);
          doi('kw' + i, { cot: a, loai: 'cau', tok: tok(ln.tokens), luc: [] }, 0.25 + i * 0.15);
        });
        break;
      }
      case 'quiz': {
        const a = C('a', 6, 5, 88);
        them({ cot: a, loai: 'chu', vai: 'nhan', chu: 'Bài tập', mau: HONG }, 0.1);
        them({ cot: a, loai: 'chu', vai: 'phu', jp: true, chu: d.question || '', cach: 1 }, 0.2);
        break;
      }
      default:
        them({ loai: 'chu', vai: 'cau', chu: (nh.beat && nh.beat.label) || '', x: 6, y: 20 }, 0.1);
    }
    R.canh(muc, tre, cots);

    // cue: keo muc "doi" ve dung luc nghe (chi som hon, khong lui)
    const keo = (key, tt) => {
      if (!(key in cho)) return;
      const f = R.khungSau(api.tre(tt));
      if (f < cho[key]) { cho[key] = f; R.them({ key, from: f }); }
    };
    const dongKw = {};
    return {
      cue(id, tt) {
        if (id === 'V2' || id === 'V2b') keo('gach', tt);
        else if (id === 'V3' || id === 'K3' || id === 'E5' || id === 'F4') keo('nghia', tt);
        else if (id === 'V4') keo('meo', tt);
        else if (id === 'K1b' || id === 'K1') keo('net', tt);
        else if (id === 'K2') keo('hv', tt);
        else if (id === 'K5' && nh.laKana) keo('ss', tt);
        else if (/^K7\.\d+/.test(id)) keo('k7.' + id.split('.')[1], tt);
        else if (/^G[23]/.test(id)) { keo('ct', tt); keo('gach', tt); }
        else if (/^G4\.\d+/.test(id)) keo('G4.' + id.split('.')[1], tt);
      },
      karaoke(ds) {
        if (!karaokeKey || !ds || !ds.length) return;
        const key = karaokeKey === 'kw' ? 'kw' + (dongKw.i || 0) : 'cau';
        const luc = [];
        ds.forEach((x) => { if (x.i != null) luc[x.i] = R.khungSau(api.treT(x.T)); });
        R.them({ key, luc });
      },
      dongThoai(line, i) { dongKw.i = i; },
      het() { R.ngay(); },
      oBaiTap() {
        // o that cho the bai tap (dao dien chuyen #card-<id> vao day)
        if (!st.o) { st.o = document.createElement('div'); st.o.className = 'rs-o'; st.lop.appendChild(st.o); }
        st.o.hidden = false;
        return st.o;
      },
      raCho() { if (st.o) st.o.hidden = true; },
      roi() { if (st.o) st.o.hidden = true; },
    };
  }

  SC.dangKy({
    id: 'r',
    ten: 'Bảng đen (Remotion thử)',
    can: ['SenseiRemotionS'],
    batDau(lop, ctx) {
      st.lop = lop;
      const k = ctx.khung();
      st.w = Math.max(320, Math.round(k.w)); st.h = Math.max(320, Math.round(k.h));
      st.goc = document.createElement('div');
      st.goc.className = 'rs-goc';
      lop.appendChild(st.goc);
      st.R = window.SenseiRemotionS.mount(st.goc, { w: st.w, h: st.h });
    },
    ketThuc() {
      if (st.R) st.R.go();
      st.R = null; st.goc = null; st.o = null; st.lop = null;
    },
    dungNhip(nh, api) {
      if (!st.R) return null;
      return taoNhip(nh, api);
    },
  });

  try { if (/[?&](moPhong|debug)\b/.test(location.search)) window.__cdR = st; } catch (e) {}
})();
