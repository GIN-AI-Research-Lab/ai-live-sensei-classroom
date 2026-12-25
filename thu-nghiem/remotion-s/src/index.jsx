/* Thu nghiem: che do "Bang den" dung Remotion <Player> CHAY SONG (khong render video).
   Player phat lien tuc nhu mot dong ho khung hinh (FPS); dao dien (motion.js -> js/che-do/r.js)
   day "muc" vao canh hien tai voi from = khung luc cau do VANG LEN. Moi hinh ve la ham thuan cua
   (frame - from) -> tua / dung / chay lai deu dung, va cung composition nay render offline duoc. */
import React, { useImperativeHandle, useRef, useSyncExternalStore, forwardRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { AbsoluteFill, useCurrentFrame, interpolate, spring, Easing } from 'remotion';

const FPS = 30;
const DAI = FPS * 60 * 60 * 3;           // 3 gio: du cho mot buoi
const XOA = 16;                          // so khung cuc tay lau bang
const PHAN = '#f4efe0', VANG = '#f6d77a', HONG = '#f2a7b5', XANH = '#9fd8e8';

const kep = (x, a, b) => Math.max(a, Math.min(b, x));
const viTri = (m, an) => (m.cot
  ? { position: 'relative', width: m.w ? m.w + '%' : undefined, marginTop: (m.cach || 0) + 'cqh', visibility: an ? 'hidden' : undefined }
  : { left: m.x + '%', top: m.y + '%', width: m.w ? m.w + '%' : undefined });
const tienDo = (f, from, dur) => kep((f - from) / Math.max(1, dur), 0, 1);

/* ---- chu viet phan: hien tung ky tu trai -> phai (clip-path), toc do theo so chu */
function ChuPhan({ m, f }) {
  const n = Array.from(m.chu || '').length || 1;
  const dur = m.dur || kep(n * 3, 6, 36);
  const p = Easing.out(Easing.quad)(tienDo(f, m.from, dur));
  if (f < m.from && !m.cot) return null;
  return (
    <div className={'rs-chu rs-' + (m.vai || 'tu')} lang={m.jp ? 'ja' : undefined}
      style={{ ...viTri(m, f < m.from), color: m.mau || PHAN,
        clipPath: `inset(-30% ${(1 - p) * 101}% -30% -8%)` }}>
      {m.chu}
    </div>
  );
}

/* ---- chu Han / kana theo thu tu net (du lieu SenseiStrokes = KanjiVG, khung 109) */
function NetChu({ m, f }) {
  if (f < m.from) return null;
  const nets = m.nets || [];
  const moiNet = m.moiNet || 7;
  return (
    <svg className="rs-net" viewBox="0 0 109 109" style={{ left: m.x + '%', top: m.y + '%', width: m.w + '%' }}>
      {nets.map((d, i) => (
        <path key={'m' + i} d={d} className="rs-net-mo" />
      ))}
      {nets.map((d, i) => {
        const p = tienDo(f, m.from + i * moiNet, moiNet);
        return p > 0 ? <path key={i} d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} className="rs-net-ve" /> : null;
      })}
    </svg>
  );
}

/* ---- anh nam cham: roi xuong + lac nhe (spring) */
function AnhNamCham({ m, f }) {
  if (f < m.from) return null;
  const s = spring({ frame: f - m.from, fps: FPS, config: { damping: 11, mass: 0.7 } });
  return (
    <div className="rs-anh" style={{ left: m.x + '%', top: m.y + '%', width: m.w + '%',
      transform: `translateY(${(1 - s) * -40}px) rotate(${interpolate(s, [0, 1], [-7, m.nghieng || -2])}deg)`, opacity: kep(s * 2, 0, 1) }}>
      <img src={m.src} alt="" />
      <i className="rs-nc" />
    </div>
  );
}

/* ---- gach chan / vong tron phan */
function GachPhan({ m, f }) {
  if (f < m.from && !m.cot) return null;
  const p = Easing.inOut(Easing.cubic)(tienDo(f, m.from, m.dur || 10));
  return (
    <svg className="rs-gach" viewBox="0 0 100 10" preserveAspectRatio="none" style={viTri(m, f < m.from)}>
      <path d="M2 6 Q 30 2 55 6 T 98 5" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} stroke={m.mau || VANG} />
    </svg>
  );
}

/* ---- cau vi du: token hien ngay, sang len luc token VANG (karaoke) */
function CauKaraoke({ m, f }) {
  if (f < m.from && !m.cot) return null;
  const vao = tienDo(f, m.from, 8);
  return (
    <div className="rs-cau" lang="ja" style={{ ...viTri(m), opacity: vao }}>
      {m.tok.map((t, i) => {
        const T = m.luc && m.luc[i];
        const s = T == null ? 0 : tienDo(f, T, 5);
        return (
          <span key={i} className={'rs-tok' + (t.khoa ? ' rs-khoa' : '')}
            style={{ color: s > 0 ? (t.khoa ? VANG : '#fffbe9') : 'rgba(244,239,224,.55)', transform: `translateY(${-4 * s * (1 - tienDo(f, (T || 0) + 5, 8))}px)` }}>
            {t.furi ? <ruby>{t.chu}<rt>{t.furi}</rt></ruby> : t.chu}
          </span>
        );
      })}
    </div>
  );
}

const VE = { chu: ChuPhan, net: NetChu, anh: AnhNamCham, gach: GachPhan, cau: CauKaraoke };

function Canh({ canh, f, ra }) {
  // ra = khung bat dau bi cuc tay xoa (canh cu)
  let clip;
  if (ra != null) {
    const p = Easing.inOut(Easing.quad)(tienDo(f, ra, XOA));
    if (p >= 1) return null;
    clip = `inset(0 0 0 ${p * 100}%)`;
  }
  return (
    <AbsoluteFill style={{ clipPath: clip }}>
      {canh.muc.filter((m) => !m.cot).map((m) => { const C = VE[m.loai]; return C ? <C key={m.key} m={m} f={f} /> : null; })}
      {Object.entries(canh.cots || {}).map(([k, c]) => (
        <div key={k} className="rs-cot" style={{ left: c.x + '%', top: c.y + '%', width: c.w + '%' }}>
          {canh.muc.filter((m) => m.cot === k).map((m) => { const C = VE[m.loai]; return C ? <C key={m.key} m={m} f={f} /> : null; })}
        </div>
      ))}
    </AbsoluteFill>
  );
}

function CucTay({ f, ra }) {
  if (ra == null) return null;
  const p = tienDo(f, ra, XOA);
  if (p <= 0 || p >= 1) return null;
  return <div className="rs-cuc-tay" style={{ left: `calc(${Easing.inOut(Easing.quad)(p) * 100}% - 4%)` }} />;
}

/* Composition: canhs = [{id, from, muc:[...]}]; canh cuoi la canh dang song, canh ke truoc dang bi xoa */
export function BangDen({ canhs }) {
  const f = useCurrentFrame();
  const n = canhs.length;
  const cu = n > 1 ? canhs[n - 2] : null;
  const moi = n ? canhs[n - 1] : null;
  return (
    <AbsoluteFill className="rs-bang">
      <div className="rs-bui" />
      {cu ? <Canh canh={cu} f={f} ra={moi.from} /> : null}
      {moi ? <Canh canh={moi} f={f} /> : null}
      {cu ? <CucTay f={f} ra={moi.from} /> : null}
    </AbsoluteFill>
  );
}

/* ---- cau noi cho JS thuong (che do r) */
const Vo = forwardRef(function Vo({ kho }, ref) {
  const canhs = useSyncExternalStore(kho.nghe, kho.lay);
  const { w, h } = useSyncExternalStore(kho.nghe, kho.co);
  const pl = useRef(null);
  useImperativeHandle(ref, () => ({
    player: () => pl.current,
    khung: () => (pl.current ? pl.current.getCurrentFrame() : 0),
  }), []);
  return (
    <Player ref={pl} component={BangDen} inputProps={{ canhs }} durationInFrames={DAI} fps={FPS}
      compositionWidth={w} compositionHeight={h} autoPlay loop={false} controls={false}
      clickToPlay={false} doubleClickToFullscreen={false} spaceKeyToPlayOrPause={false}
      acknowledgeRemotionLicense
      style={{ width: '100%', height: '100%' }} />
  );
});

function mount(el, { w, h }) {
  const root = createRoot(el);
  const ref = React.createRef();
  let canhs = [];
  let hien = [];
  let dem = 0;
  const subs = new Set();
  let co = { w, h };
  const kho = { lay: () => hien, co: () => co, nghe: (fn) => { subs.add(fn); return () => subs.delete(fn); } };
  const day = () => { hien = canhs.slice(-2); subs.forEach((fn) => fn()); };
  root.render(<Vo ref={ref} kho={kho} />);
  // composition = dung kich thuoc that cua o (san khau mo rong sau batDau / xoay man hinh)
  const ro = new ResizeObserver(() => {
    const r = el.getBoundingClientRect();
    const nw = Math.max(320, Math.round(r.width)), nh = Math.max(320, Math.round(r.height));
    if (nw !== co.w || nh !== co.h) { co = { w: nw, h: nh }; subs.forEach((fn) => fn()); }
  });
  ro.observe(el);
  const bay = () => (ref.current ? ref.current.khung() : 0);
  return {
    FPS,
    /** khung hien tai cua dong ho Player */
    bayGio: bay,
    /** giay tre (tu api.tre) -> khung tuyet doi */
    khungSau: (giay) => bay() + Math.max(0, Math.round((giay || 0) * FPS)),
    /** mo canh moi (canh cu bi cuc tay lau) */
    canh(muc, treGiay, cots) {
      const from = bay() + Math.round((treGiay || 0) * FPS);
      canhs = canhs.slice(-1).concat([{ id: ++dem, from, cots: cots || null, muc: (muc || []).map((m) => Object.assign({ key: 'k' + dem + '-' + Math.random().toString(36).slice(2, 7) }, m)) }]);
      day();
    },
    /** them / sua muc trong canh hien tai (cung key thi thay the) */
    them(m) {
      const c = canhs[canhs.length - 1];
      if (!c) return;
      const i = m.key ? c.muc.findIndex((x) => x.key === m.key) : -1;
      const moi = Object.assign({ key: 'k' + Math.random().toString(36).slice(2, 9) }, m);
      c.muc = i >= 0 ? c.muc.map((x, j) => (j === i ? Object.assign({}, x, m) : x)) : c.muc.concat([moi]);
      canhs = canhs.slice();
      day();
    },
    /** dua moi muc con cho cue ve "ngay bay gio" (m.het) */
    ngay() {
      const c = canhs[canhs.length - 1];
      if (!c) return;
      const f = bay();
      c.muc = c.muc.map((m) => (m.from > f ? Object.assign({}, m, { from: f }) : m));
      canhs = canhs.slice();
      day();
    },
    go() { ro.disconnect(); try { root.unmount(); } catch (e) {} },
  };
}

window.SenseiRemotionS = { mount, FPS };
