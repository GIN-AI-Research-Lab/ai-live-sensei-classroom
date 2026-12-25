/**
 * HOI BAI NHU LOP THAT (window.SenseiHoiBai)
 *
 *   hoi  : hoc vien dang hoi (mic / go chu)  -> san khau giu nguyen khung hinh, meo nghe va cu dong, im lau thi giuc
 *   cho  : da gui, cho Sensei                -> mo NGAY muc duoc hoi (go chu: biet luon; noi: theo ban ghi loi hoc vien / tool / cau dau cua Sensei)
 *   dap  : Sensei dang tra loi
 *   xong : "Hoi them" / "Hoc tiep" + dem nguoc; het gio thi tu giang tiep (chi khi luc hoi bai dang giang)
 *
 * app.js giu mic, socket, bai giang; tep nay chi giu trang thai luot hoi va nhung gi hien ra. Khong bao gio chan viec hoi khi chua giang.
 */
(function () {
  'use strict';
  const TG = {
    giucMic: [13000, 27000], boMic: 45000,                   // bat mic ma chua noi gi: giuc hai lan roi tat mic, hoc tiep
    imSauNoi: 3000, demGui: 3,                               // noi xong, im: bao truoc (giay) roi tu gui
    giucChu: [25000, 60000], boChu: 120000,                  // mo o go ma khong go
    demTiep: 12,                                             // giay cho truoc khi tu hoc tiep
    choThem: 1300,                                           // Sensei ngung bao lau thi coi la da dap xong
  };
  const NGUONG = 6, NOI_IT = 5;                              // muc tieng; so mau vuot nguong moi coi la da noi
  const HD_NGHE = [['cx', 'suy_nghi'], ['dt', 'cui_chao'], ['cx', 'vui'], ['cx', 'suy_nghi']];

  let o = null;                                              // do app.js dua vao (batDau)
  const S = { pha: '', kieu: '', dangGiang: false, muc: null, tren: -1, t0: 0, noiLuc: 0, soNoi: 0, giuc: 0, dem: 0, hoc: '', sensei: '', nhip: 0, xongLuot: false, tiengLuc: 0, hen: 0, hdLuc: 0, hdI: 0, tuMuc: '' };
  const chon = (a, b) => (window.SenseiTinhCach ? SenseiTinhCach.chon(a, b) : b);
  const bayGio = () => performance.now();

  // ------------------------------------------------------------------ bong thoai canh meo
  let bong = null;
  function taoBong() {
    if (bong) return bong;
    bong = document.createElement('div');
    bong.className = 'hb-bong';
    bong.setAttribute('role', 'status');
    bong.hidden = true;
    document.body.appendChild(bong);
    return bong;
  }
  function noi(chu, nut) {
    const b = taoBong();
    b.replaceChildren();
    b.classList.toggle('chi-nut', !chu);
    if (chu) { const p = document.createElement('p'); p.textContent = chu; b.appendChild(p); }
    if (nut && nut.length) {
      const h = document.createElement('div');
      h.className = 'hb-nut';
      nut.forEach((n) => {
        const e = document.createElement('button');
        e.type = 'button';
        e.className = 'ctl ' + (n.chinh ? 'ctl-go' : 'ctl-ghost');
        e.textContent = n.ten;
        if (n.id) e.dataset.hb = n.id;
        e.addEventListener('click', n.lam);
        h.appendChild(e);
      });
      b.appendChild(h);
    }
    b.hidden = false;
  }
  function anBong() { if (bong) bong.hidden = true; }

  // ------------------------------------------------------------------ meo: nghe, gat dau, ngam nghi (khong noi)
  function meo(loai, ten) {
    const av = window.SenseiAvatar;
    try { if (av) (loai === 'dt' ? av.dienDongTac : av.camXuc).call(av, ten); } catch (e) { /* meo chua san sang */ }
  }

  // ------------------------------------------------------------------ tim muc duoc hoi
  const boDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const thuong = (s) => String(s || '').normalize('NFC').toLowerCase();
  const gon = (s) => String(s || '').normalize('NFKC').replace(/[\s、。，．！？!?「」『』（）()・…~〜]/g, '');
  const JP = /[\u3040-\u30ff\u3400-\u9fff々]/;
  const kata = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const chuCau = (d) => gon(((d && d.tokens) || []).map((t) => t.text || t.kanji || '').join(''));
  const chuCauHan = (d) => gon(((d && d.tokens) || []).map((t) => t.kanji || t.text || '').join(''));
  const SO = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 };
  const coTu = (cau, tu) => new RegExp('(^|[^\\p{L}\\p{N}])' + tu.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}\\p{N}])', 'u').test(cau);
  /** Phan than cua dong tu / tinh tu (買います -> 買い, 買): hoi "買って" van ra dung tu */
  const than = (s) => (/ます$/.test(s) && s.length > 3 ? s.replace(/ます$/, '') : '');

  /**
   * Cau hoi noi ve muc nao cua bai. Tra ve { nhip, diem } hoac null.
   * dau: chi so nhip dang day (de "tu nay / cau nay" va khi hai muc ngang diem thi lay muc gan hon).
   */
  function timMuc(cau, ds, dau, tuSensei) {
    const g = kata(gon(cau)), t = thuong(cau), k = boDau(cau);
    if (!t.trim()) return null;
    const hoiHan = /(chu han|kanji|han tu|net|viet the nao|cach viet|viet sao|am on|am kun|bo thu)/.test(k);
    const hoiThoai = /(hoi thoai|cau thoai|kaiwa|nhan vat)/.test(k), hoiBai = /(bai tap|trac nghiem|cau hoi so|dap an)/.test(k), hoiMau = /(ngu phap|mau cau|cong thuc|cau truc|the te|chia)/.test(k);
    // "tu thu 3", "cau 2 bai tap", "chu han so 4"
    const m = tuSensei ? null : k.match(/(?:^|\s)(tu vung|tu|chu han|kanji|chu|mau cau|ngu phap|mau|cau thoai|hoi thoai|cau hoi|bai tap|cau)\s+(?:thu|so)?\s*(\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)(?=\s|[?.,!]|$)/);
    if (m && !(m[1] === 'tu' && !/thu|so|\d/.test(m[0]))) {
      const n = Number(m[2]) || SO[m[2]] || 0;
      const nhom = /thoai/.test(m[1]) || (m[1] === 'cau' && hoiThoai) ? 'kaiwa' : /bai tap|cau hoi/.test(m[1]) || (m[1] === 'cau' && hoiBai) ? 'quiz'
        : /mau|ngu phap/.test(m[1]) ? 'grammar-intro' : /chu|kanji/.test(m[1]) ? 'kanji' : /^tu/.test(m[1]) ? 'vocab'
          : { vocab: 'vocab', kanji: 'kanji', grammar: 'example', kaiwa: 'kaiwa', quiz: 'quiz' }[(ds[dau] || {}).chapter] || '';
      const trong = ds.filter((b) => b.kind === nhom && (nhom !== 'example' || b.subIndex === (ds[dau] || {}).subIndex));
      if (n && trong[n - 1]) return { nhip: trong[n - 1], diem: 90 };
    }
    let hay = null;
    const xet = (b, diem) => {
      if (diem <= 0) return;
      const xa = Math.abs(b.index - (dau >= 0 ? dau : 0));
      if (!hay || diem > hay.diem || (diem === hay.diem && xa < hay.xa)) hay = { nhip: b, diem, xa };
    };
    const chua = (s) => { const x = kata(gon(s)); return x && JP.test(x) && g.includes(x) ? x.length : 0; };
    for (const b of ds) {
      const d = b.data || {};
      if (b.kind === 'vocab') {
        const han = chua(d.kanji), am = Math.max(chua(d.word), chua(d.furigana));
        let x = han ? 40 + han * 6 : am >= 2 ? 30 + am * 5 : 0;
        if (!x) {
          const th = than(gon(d.kanji)), tk = kata(than(gon(d.word)));
          const goc = th.replace(/[\u3040-\u309f]+$/, '');
          if (goc && g.includes(goc)) x = 32 + goc.length * 5; else if (tk.length >= 2 && g.includes(tk)) x = 24 + tk.length * 4;
        }
        const ro = thuong(d.romaji);
        if (!x && ro.length >= 4 && (coTu(t, ro) || (/masu$/.test(ro) && coTu(t, ro.replace(/masu$/, ' masu'))))) x = 34 + ro.length;
        if (!x && !tuSensei) {
          const ng = thuong(d.meaningVi).replace(/\(.*?\)/g, '').split(/[;,/]/).map((s) => s.trim()).filter(Boolean);
          const trung = ng.filter((s) => coTu(t, s)).sort((a, c) => c.length - a.length)[0];
          // mot tieng Viet le ("lam", "den"...) chi tinh khi cau hoi dung no nhu mot tu dang duoc hoi
          if (trung && (/\s/.test(trung) || new RegExp('(từ|nghĩa là|tiếng nhật|nói)\\s+(là\\s+)?["“]?' + trung + '|["“]' + trung + '["”]', 'u').test(t))) x = 20 + trung.length;
        }
        if (x && hoiHan) x -= 12;
        xet(b, x);
      } else if (b.kind === 'kanji') {
        const kana = d.loai === 'kana' || d.bangChu;
        const c = gon(d.character);
        let x = c && gon(cau).includes(c) ? (hoiHan || kana ? 60 : 30) : 0;
        if (!x && d.hanViet && !tuSensei && thuong(d.hanViet).split(/[\s,/]+/).some((h) => h && new RegExp('(chữ|hán|kanji)\\s+["“]?' + h + '($|[^\\p{L}])', 'u').test(t))) x = 50;
        if (!x && kana && d.romaji && new RegExp('(chữ|âm)\\s+["“]?' + d.romaji + '($|[^\\p{L}])', 'u').test(t)) x = 50;
        xet(b, x);
      } else if (b.kind === 'example' || b.kind === 'kaiwa') {
        const a = kata(chuCau(d)), h = kata(chuCauHan(d)), dai = Math.max(a.length, h.length);
        let x = 0;
        if (dai >= 5 && (g.includes(a) || g.includes(h))) x = 70 + dai;
        else {
          // trich mot khuc cua cau: phan tieng Nhat dai nhat trong cau hoi nam gon trong cau nay
          const khuc = (kata(gon(cau)).match(/[\u3041-\u309fー\u30a0-\u30ff\u3400-\u9fff々]+/g) || []).sort((p, q) => q.length - p.length)[0] || '';
          if (khuc.length >= 5 && (a.includes(khuc) || h.includes(khuc))) x = 42 + khuc.length * 3;
        }
        if (x && b.kind === 'kaiwa' && hoiThoai) x += 8;
        xet(b, x);
      } else if (b.kind === 'grammar-intro') {
        const ten = String(d.title || '').replace(/^\d+\.\s*/, '');
        const mau = (ten.match(/[\u3040-\u30ff\u3400-\u9fff々]+/g) || []).filter((s) => s.length >= 2 && g.includes(kata(s))).sort((p, q) => q.length - p.length)[0];
        let x = mau ? 36 + mau.length * 5 + (hoiMau ? 8 : 0) : 0;
        if (!x && !tuSensei) {
          const tieng = [...new Set(boDau(ten).match(/[a-z]{2,}/g) || [])].filter((w) => !/^(cua|cac|cho|voi|trong|tieng|nhat|da|duoc|hoc|va)$/.test(w));
          const co = tieng.filter((w) => coTu(k, w)).length;
          if (co >= 3 && co >= tieng.length * .6) x = 26 + co * 2;
        }
        xet(b, x);
      }
    }
    return hay && hay.diem >= 20 ? { nhip: hay.nhip, diem: hay.diem } : null;
  }

  /** Muc theo id Sensei dua trong tool (voc-…, kan-…, ex-…, dia-…, card-…) */
  function theoId(id, ds) {
    id = String(id || '').replace(/^st-/, '');
    if (!id) return null;
    return ds.find((b) => b.targetId === id || (b.data && b.data.id === id) || (b.data && b.data.slideId === id))
      || ds.find((b) => b.data && Array.isArray(b.data.tokens) && b.data.tokens.some((t) => t && t.id === id)) || null;
  }

  /** Danh sach muc kem id de Sensei biet duong goi highlight_element */
  function danhMuc(ds) {
    return ds.map((b) => {
      const d = b.data || {};
      const id = b.targetId || d.slideId;
      if (!id || b.kind === 'quiz') return '';
      const ten = b.kind === 'vocab' ? `${d.kanji || d.word} = ${d.meaningVi}` : b.kind === 'kanji' ? `chữ ${d.character}` : b.kind === 'grammar-intro' ? `mẫu ${d.title}` : chuCauHan(d);
      return `${id}: ${ten}`;
    }).filter(Boolean).join('\n');
  }

  function mo(b, tu) {
    if (!b || !o || (S.muc && S.muc.index === b.index)) return false;
    // muc dang nam san tren man: khong dung lai canh
    if (b.index === S.tren) { S.muc = b; S.tuMuc = tu + ':dang-day'; return true; }
    S.muc = b; S.tuMuc = tu; S.tren = b.index;
    try { o.moMuc(b, S.dangGiang); } catch (e) { console.warn('[hoi-bai] mo muc', e); return false; }
    return true;
  }

  // ------------------------------------------------------------------ nhip 250 ms
  function chayNhip() { clearInterval(S.nhip); S.nhip = setInterval(() => { try { nhip(); } catch (e) { console.warn('[hoi-bai]', e); } }, 250); }
  function nhip() {
    const t = bayGio();
    if ((S.pha === 'hoi' || S.pha === 'cho') && t > S.hdLuc) {
      S.hdLuc = t + 6000 + Math.random() * 5000;
      const [l, ten] = HD_NGHE[S.hdI++ % HD_NGHE.length];
      meo(l, ten);
    }
    if (S.pha === 'hoi') (S.kieu === 'mic' ? nhipMic : nhipChu)(t);
    else if (S.pha === 'xong') nhipXong(t);
    else if (S.pha === 'cho' && t - S.t0 > 90000) dapXong();   // khong bao gio co tieng: dung giu bai giang mai
  }
  function nhipMic(t) {
    if (!S.micMo) { S.t0 = t; return; }                      // con cho quyen micro
    if (S.soNoi >= NOI_IT) {
      const im = t - S.noiLuc;
      if (im < TG.imSauNoi) { if (S.dem) { S.dem = 0; anBong(); } return; }
      const con = Math.ceil(TG.demGui - (im - TG.imSauNoi) / 1000);
      if (con <= 0) { S.dem = 0; o.guiMic(); return; }
      if (con !== S.dem) { S.dem = con; noi(chon(`Hỏi xong chưa? Tao trả lời sau ${con}…`, `Bạn hỏi xong rồi nhỉ? Mình trả lời sau ${con}…`)); }
      return;
    }
    const cho = t - S.t0;
    if (cho >= TG.boMic) { o.huyMic(); return; }
    if (cho >= TG.boMic - 6000) { noi(chon('Không hỏi thì tao dạy tiếp đây.', S.dangGiang ? 'Chưa có câu hỏi thì mình học tiếp nhé.' : 'Mình tắt micro nhé, cần hỏi thì bạn bấm lại.')); return; }
    if (S.giuc < TG.giucMic.length && cho >= TG.giucMic[S.giuc]) {
      noi(S.giuc++ ? chon('Mic vẫn bật đấy. Hỏi đi, hoặc gõ chữ cũng được.', 'Mình vẫn đang nghe đây. Khó nói thì bạn gõ chữ cũng được nhé.')
        : chon('Hỏi gì hỏi lẹ đi, tao đang chờ.', 'Bạn hỏi đi, mình đang nghe đây.'));
      meo('dt', 'noi_tay_trai');
    }
  }
  function nhipChu(t) {
    if (o.dangGoChu()) return;                               // con chu trong o: dang nghi cach hoi, khong giuc, khong dong
    const cho = t - S.t0;
    if (cho >= TG.boChu) { o.dongChat(); return; }
    if (S.giuc < TG.giucChu.length && cho >= TG.giucChu[S.giuc]) {
      const lan = S.giuc++;
      noi(lan ? chon('Không hỏi nữa thì đóng ô chat lại, tao dạy tiếp.', 'Chưa nghĩ ra cũng không sao. Đóng ô gõ là mình học tiếp nhé.')
        : chon('Định hỏi gì thì gõ đi, tao đang chờ.', 'Bạn định hỏi gì nào? Cứ gõ ra, mình đang chờ.'));
      if (!lan) { try { o.giucBangLoi(); } catch (e) { /* chua vao lop: bong thoai la du */ } }
      meo('dt', 'noi_tay_trai');
    }
  }
  function nhipXong(t) {
    if (!S.dangGiang) { if (t - S.t0 > 9000) ketThuc(); return; }
    const con = Math.ceil(TG.demTiep - (t - S.t0) / 1000);
    if (con <= 0) { tiep(); return; }
    const n = bong && bong.querySelector('[data-hb="tiep"]');
    if (n && con !== S.dem) { S.dem = con; n.textContent = `Học tiếp (${con})`; }
  }

  // ------------------------------------------------------------------ chuyen pha
  function doiPha(p) { S.pha = p; document.body.dataset.hoiBai = p; if (!p) delete document.body.dataset.hoiBai; }
  /** Bat dau hoi. Goi TRUOC khi app tam dung bai giang (san khau con song thi moi giu duoc khung). */
  function batDau(kieu, dangGiang, deps) {
    if (deps) o = deps;
    // hoi them trong luc Sensei dang dap / dang dem nguoc: van nho la bai dang giang do
    const tiepLuot = !!S.pha;
    const nhoGiang = tiepLuot ? S.dangGiang : !!dangGiang;
    Object.assign(S, { kieu, dangGiang: nhoGiang, muc: null, t0: bayGio(), noiLuc: 0, soNoi: 0, giuc: 0, dem: 0, hoc: '', sensei: '', tuMuc: '', micMo: false, hdLuc: bayGio() + 900, coTieng: false });
    clearTimeout(S.hen);
    anBong();
    doiPha('hoi');
    if (!tiepLuot) S.tren = nhoGiang ? o.viTri() : -1;
    if (nhoGiang) o.giuKhung();
    chayNhip();
    return nhoGiang;
  }
  function micMo() { S.micMo = true; S.t0 = bayGio(); }
  function tiengMic(v) {
    if (S.pha !== 'hoi' || S.kieu !== 'mic' || !(v > NGUONG)) return;
    S.soNoi++;
    S.noiLuc = bayGio();
    if (S.soNoi === NOI_IT) anBong();
  }
  function goChu() { if (S.pha === 'hoi' && S.kieu === 'chu') { S.t0 = bayGio(); anBong(); } }
  /** Da gui. cau: chu hoc vien go ('' = hoi bang giong, ban ghi toi sau). Tra ve muc da mo (hoac null). */
  function gui(cau) {
    if (!S.pha || !o) return null;
    doiPha('cho');
    S.dem = 0; S.sensei = ''; S.coTieng = false; S.t0 = bayGio();
    S.muc = null; S.tuMuc = '';
    if (cau) { S.hoc = ''; S.kieu = 'chu'; }
    anBong();
    if (cau) { const r = timMuc(cau, o.ds(), o.viTri()); if (r) mo(r.nhip, 'go'); }
    else xetLoiHoc();
    return S.muc;
  }
  function xetLoiHoc() {
    if (!S.hoc.trim() || S.pha === 'hoi') return;
    const r = timMuc(S.hoc, o.ds(), o.viTri());
    if (r) mo(r.nhip, 'noi');
  }
  /** Ban ghi loi hoc vien: thuong toi dau luot tra loi */
  function loiHoc(doan) {
    if (!S.pha || S.kieu !== 'mic') return;
    S.hoc += doan;
    if (S.pha === 'cho' || (S.pha === 'dap' && !S.muc)) xetLoiHoc();
  }
  /** Loi Sensei: chua biet hoi muc nao thi lay muc duoc nhac trong ~160 chu dau */
  function loiSensei(doan) {
    if (S.pha !== 'cho' && S.pha !== 'dap') return;
    S.sensei += doan;
    if (S.muc || S.sensei.length > 220) return;
    const r = timMuc(S.sensei, o.ds(), o.viTri(), true);
    if (r && r.diem >= 34) mo(r.nhip, 'sensei');
  }
  /** Tool cua Sensei trong luot tra loi. Tra ve ket qua neu da lo, null = app xu ly nhu cu. */
  function congCu(ten, a) {
    if (!S.pha || S.pha === 'xong') return null;
    if (S.pha === 'hoi') return { success: false, error: 'học viên đang hỏi, chờ học viên hỏi xong' };
    if (ten !== 'highlight_element' && ten !== 'draw_on_board') return null;
    const b = theoId(a && a.target_id, o.ds());
    if (!b) return null;
    const moi = mo(b, 'tool');
    // vua mo ca muc thi khong khoanh them (canh dang vao); muc dang mo san thi de duong cu khoanh / ve
    return moi && !/dang-day$/.test(S.tuMuc) ? { success: true, daMo: b.targetId || 'mau-cau' } : null;
  }
  /** Vua gui cau hoi: goi tieng toi trong 400 ms dau con la duoi cau Sensei dang noi do (tra loi that som nhat ~600 ms) */
  const conLuotCu = () => S.pha === 'cho' && bayGio() - S.t0 < 400;
  function coTieng() {
    if (S.pha === 'cho') { S.coTieng = true; S.xongLuot = false; doiPha('dap'); anBong(); }
    S.tiengLuc = bayGio();
    clearTimeout(S.hen);
  }
  /** Server chot luot (khong phai luot cu): loa con doc thi cho loa */
  function luotXong() {
    S.xongLuot = true;
    if (S.pha === 'dap' && !o.dangNoi()) hetTieng();
  }
  /** Loa vua im (hoac luot xong ma khong con tieng): cho them chut, khong noi tiep thi coi la dap xong */
  function hetTieng() {
    if (S.pha !== 'dap') return;
    clearTimeout(S.hen);
    S.hen = setTimeout(() => {
      if (S.pha !== 'dap') return;
      // loa trong nhung server chua chot luot: mang nghen, Sensei con noi tiep (toi da 8 s)
      if (o.dangNoi() || (!S.xongLuot && bayGio() - S.tiengLuc < 8000)) hetTieng(); else dapXong();
    }, TG.choThem);
  }
  function dapXong() {
    doiPha('xong');
    S.t0 = bayGio(); S.dem = TG.demTiep;
    // Sensei da hoi "ro chua" bang loi: chi can mot hang nut gon, khong che noi dung vua giang
    if (S.dangGiang) noi('',
      [{ ten: 'Hỏi thêm', id: 'them', lam: hoiThem }, { ten: `Học tiếp (${TG.demTiep})`, id: 'tiep', chinh: true, lam: tiep }]);
    else ketThuc();
  }
  function hoiThem() { const k = S.kieu; anBong(); if (k === 'mic') o.moMic(); else o.moChat(); }
  function tiep() { const g = S.dangGiang; ketThuc(true); if (g) o.giangTiep(); }
  /** Dong luot hoi. giuSan: bai giang chay tiep ngay (canh cu chuyen thang sang muc dang do, khong ve luoi) */
  function ketThuc(giuSan) {
    if (!S.pha) return;
    clearInterval(S.nhip); clearTimeout(S.hen);
    const g = S.dangGiang;
    doiPha(''); S.dangGiang = false; S.muc = null; S.dem = 0;
    anBong();
    if (g && !giuSan) o.thaKhung();
  }

  window.SenseiHoiBai = {
    batDau, micMo, tiengMic, goChu, gui, loiHoc, loiSensei, congCu, conLuotCu, coTieng, luotXong, hetTieng, ketThuc, tiep, timMuc, theoId, danhMuc, TG,
    get pha() { return S.pha; },
    get kieu() { return S.kieu; },
    get dangGiang() { return S.dangGiang; },
    get muc() { return S.muc; },
    trangThai: () => ({ pha: S.pha, kieu: S.kieu, dangGiang: S.dangGiang, muc: S.muc && S.muc.index, tu: S.tuMuc, hoc: S.hoc, soNoi: S.soNoi, bong: bong && !bong.hidden ? bong.textContent : '' }),
  };
})();
