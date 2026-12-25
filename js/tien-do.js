/**
 * TIEN DO HOC + TAI KHOAN (window.SenseiTienDo)
 *
 * Luu tren may truoc (localStorage), dong bo len /api/* (tai_khoan.py) sau: khong dang nhap van hoc va
 * van nho cho dang do; dang nhap thi hoc tiep duoc tren may khac. Khach dang nhap / dang ky -> tien do
 * khach gop vao tai khoan.
 *
 * Mot bai = { luc, nhip, tong, xong, cau: { <id cau>: [0|1, luc] } }  (luc / xong: ms epoch, xong 0 = chua)
 * app.js goi: moBai / ghiNhip / ghiXong / ghiCau, doc lay / tom / ganNhat, nghe su kien 'sensei-tien-do'.
 */
(function () {
  'use strict';

  const KHO = 'sensei_tien_do', KHO_NGUOI = 'sensei_nguoi';
  const q = new URLSearchParams(location.search);
  // ?noLive (kiem thu giao dien) chay tren may chu tep tinh, khong co /api. ?taiKhoan ep bat.
  const COI_API = !q.has('noLive') || q.has('taiKhoan');

  const docKho = (k, macDinh) => { try { return JSON.parse(localStorage.getItem(k)) || macDinh; } catch (e) { return macDinh; } };
  const ghiKho = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* che do rieng tu / day kho */ } };

  let nguoi = docKho(KHO_NGUOI, null);
  let coMayChu = false;
  const khoCua = (n) => (n ? KHO + ':' + n.id : KHO);
  let bai = docKho(khoCua(nguoi), {});
  const ban = new Set();         // bai doi ma may chu chua co
  let hen = null, dangGui = false;

  const khoaBai = (cap, so) => cap + '-' + Number(so);
  const baoDoi = () => window.dispatchEvent(new CustomEvent('sensei-tien-do'));

  /** Gop hai ban cua mot bai. Cung quy tac voi gop_bai() trong tai_khoan.py. */
  function gop(a, b) {
    if (!a || !b) return a || b;
    const moi = b.luc >= a.luc ? b : a;
    const cau = { ...a.cau };
    for (const [k, v] of Object.entries(b.cau || {})) if (!cau[k] || v[1] >= cau[k][1]) cau[k] = v;
    return { luc: moi.luc, nhip: moi.nhip, tong: moi.tong, xong: a.xong && b.xong ? Math.min(a.xong, b.xong) : a.xong || b.xong || 0, cau };
  }
  const chuoi = (r) => JSON.stringify([r.luc, r.nhip, r.tong, r.xong, Object.entries(r.cau || {}).sort((x, y) => (x[0] < y[0] ? -1 : 1))]);

  function sua(cap, so, doi, giuLuc) {
    const k = khoaBai(cap, so);
    const cu = gop(bai[k], docKho(khoCua(nguoi), {})[k]) || { luc: 0, nhip: 0, tong: 0, xong: 0, cau: {} };   // tab khac co the vua ghi
    bai[k] = { ...cu, cau: { ...cu.cau }, luc: (giuLuc && cu.luc) || Date.now() };
    doi(bai[k]);
    ghiKho(khoCua(nguoi), { ...docKho(khoCua(nguoi), {}), [k]: bai[k] });
    ban.add(k);
    if (nguoi) henGui(4000);
  }

  // ------------------------------------------------------------------ may chu
  async function goi(viec, than) {
    const res = await fetch('/api/' + viec, than === undefined ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(than) });
    let d = {};
    try { d = await res.json(); } catch (e) { /* khong phai JSON */ }
    if (!res.ok) throw Object.assign(new Error(d.loi || 'Máy chủ đang bận. Thử lại sau ít phút.'), { ma: res.status });
    return d;
  }

  function henGui(ms) { clearTimeout(hen); hen = setTimeout(gui, ms); }

  /** Day cac bai da doi. true = may chu da co het. */
  async function gui() {
    clearTimeout(hen);
    if (!nguoi || !ban.size) return true;
    if (dangGui) { henGui(1500); return false; }
    const cua = nguoi.id, ds = [...ban];
    dangGui = true;
    ds.forEach((k) => ban.delete(k));
    try {
      const kq = await goi('tien-do', { bai: Object.fromEntries(ds.map((k) => [k, bai[k]])) });
      if (nguoi && nguoi.id === cua) nhan(kq.bai);
      return true;
    } catch (e) {
      if (nguoi && nguoi.id === cua) {
        ds.forEach((k) => ban.add(k));
        if (e.ma === 401) hetPhien(); else henGui(30000);
      }
      return false;
    } finally { dangGui = false; }
  }

  /** Gop du lieu may chu vao may nay */
  function nhan(tu) {
    let doi = false;
    for (const [k, r] of Object.entries(tu || {})) {
      const g = gop(r, bai[k]);
      if (!bai[k] || chuoi(g) !== chuoi(bai[k])) { bai[k] = g; doi = true; }
    }
    if (doi) { ghiKho(khoCua(nguoi), bai); baoDoi(); }
  }

  async function dongBoHet() {
    if (!nguoi) return;
    const cua = nguoi.id;
    const { bai: tu } = await goi('tien-do');
    if (!nguoi || nguoi.id !== cua) return;
    nhan(tu);
    for (const k of Object.keys(bai)) if (!tu[k] || chuoi(tu[k]) !== chuoi(bai[k])) ban.add(k);
    await gui();
  }

  function datNguoi(n, gopKhach) {
    clearTimeout(hen);
    ban.clear();
    nguoi = n;
    ghiKho(KHO_NGUOI, n);
    bai = docKho(khoCua(n), {});
    if (n && gopKhach) {
      const khach = docKho(KHO, {});
      for (const [k, r] of Object.entries(khach)) bai[k] = gop(bai[k], r);
      ghiKho(khoCua(n), bai);
      ghiKho(KHO, null);
    }
    veNut();
    baoDoi();
  }

  function hetPhien() {
    datNguoi(null);
    window.__showToast?.('Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục đồng bộ tiến độ.', 'info', 7000);
  }

  async function khoiDong() {
    if (!COI_API) return;
    try {
      const { nguoi: n } = await goi('toi');
      coMayChu = true;
      if (n) {
        if (!nguoi || nguoi.id !== n.id) datNguoi(n, false); else { nguoi = n; ghiKho(KHO_NGUOI, n); }
        await dongBoHet();
      } else if (nguoi) hetPhien();
    } catch (e) {
      // Mat mang / may chu cu khong co /api: van hoc bang ban luu tren may
      if (nguoi && !e.ma) { coMayChu = true; henGui(30000); }
    }
    veNut();
    baoDoi();
  }

  addEventListener('online', () => { if (nguoi) dongBoHet().catch(() => {}); });
  addEventListener('pagehide', () => {
    if (!nguoi || !ban.size || !navigator.sendBeacon) return;
    const than = JSON.stringify({ bai: Object.fromEntries([...ban].map((k) => [k, bai[k]])) });
    navigator.sendBeacon('/api/tien-do', new Blob([than], { type: 'application/json' }));
  });
  addEventListener('storage', (e) => {
    if (e.key === KHO_NGUOI) location.reload();             // tab khac doi tai khoan
    else if (e.key === khoCua(nguoi)) { bai = docKho(khoCua(nguoi), {}); baoDoi(); }
  });

  // ------------------------------------------------------------------ giao dien
  const nut = document.getElementById('taiKhoanBtn');
  let hop = null, cheDo = 'dang-nhap';

  function veNut() {
    if (!nut) return;
    nut.classList.toggle('hidden', !coMayChu);
    nut.classList.toggle('is-vao', !!nguoi);
    nut.querySelector('span').textContent = nguoi ? nguoi.ten : 'Đăng nhập';
    const nhan = nguoi ? 'Tài khoản ' + nguoi.ten : 'Đăng nhập để lưu tiến độ học';
    nut.title = nhan;
    nut.setAttribute('aria-label', nhan);
  }

  const MAN = {
    'dang-nhap': { ten: 'Đăng nhập', nut: 'Đăng nhập', o: ['ten', 'mk'] },
    'dang-ky': { ten: 'Tạo tài khoản', nut: 'Tạo tài khoản', o: ['ten', 'moi'] },
    'tai-khoan': { ten: 'Tài khoản', o: [] },
    'doi-mk': { ten: 'Đổi mật khẩu', nut: 'Đổi mật khẩu', o: ['mk', 'moi'] },
    xoa: { ten: 'Xóa tài khoản', nut: 'Xóa vĩnh viễn', o: ['mk'] },
  };
  const O = {
    ten: { nhan: 'Tên đăng nhập', loai: 'text', ac: 'username' },
    mk: { nhan: 'Mật khẩu', loai: 'password', ac: 'current-password' },
    moi: { nhan: 'Mật khẩu mới', loai: 'password', ac: 'new-password', goi: 'Ít nhất 8 ký tự' },
  };

  function dungHop() {
    hop = document.createElement('dialog');
    hop.className = 'tk-hop';
    hop.setAttribute('aria-labelledby', 'tkTen');
    document.body.appendChild(hop);
    // Esc chi dong hop nay, khong dong luon man chon bai phia sau (app.js nghe tren document)
    hop.addEventListener('keydown', (e) => e.stopPropagation());
    hop.addEventListener('mousedown', (e) => { if (e.target === hop) hop.close(); });
    hop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tk]');
      if (!b) return;
      const viec = b.dataset.tk;
      if (viec === 'dong') hop.close(); else if (viec === 'ra') dangXuat(b); else veHop(viec);
    });
    hop.addEventListener('submit', guiForm);
  }

  function veHop(che) {
    cheDo = che;
    const m = MAN[che];
    const oHtml = m.o.map((k) => {
      const o = O[k], nhan = k === 'moi' && che === 'dang-ky' ? 'Mật khẩu' : o.nhan;
      return `<label class="tk-o"><span>${nhan}</span>
        <input name="${k}" type="${o.loai}" autocomplete="${o.ac}" required maxlength="${k === 'ten' ? 32 : 128}"
          ${k === 'moi' ? 'minlength="8"' : ''} autocapitalize="none" spellcheck="false">
        ${o.goi ? `<small>${o.goi}</small>` : ''}</label>`;
    }).join('');
    const duoi = {
      'dang-nhap': '<p class="tk-phu">Chưa có tài khoản? <button type="button" data-tk="dang-ky">Tạo tài khoản</button></p>',
      'dang-ky': `<p class="tk-phu">Chúng tôi chỉ lưu tên đăng nhập, mật khẩu đã mã hóa và tiến độ học. Không có email nên hãy nhớ mật khẩu.</p>
        <p class="tk-phu">Đã có tài khoản? <button type="button" data-tk="dang-nhap">Đăng nhập</button></p>`,
      'tai-khoan': `<p class="tk-chao">Đang đăng nhập: <b></b></p><p class="tk-phu">${tomTatHoc()}</p>
        <div class="tk-hang"><button type="button" class="ctl ctl-ghost" data-tk="doi-mk">Đổi mật khẩu</button>
        <button type="button" class="ctl ctl-go" data-tk="ra">Đăng xuất</button></div>
        <p class="tk-phu"><button type="button" class="is-xoa" data-tk="xoa">Xóa tài khoản</button></p>`,
      'doi-mk': '<p class="tk-phu"><button type="button" data-tk="tai-khoan">Quay lại</button></p>',
      xoa: '<p class="tk-phu"><button type="button" data-tk="tai-khoan">Không xóa, quay lại</button></p>',
    }[che];
    hop.innerHTML = `<form class="tk-form" novalidate>
      <div class="tk-dau"><h2 id="tkTen">${m.ten}</h2>
        <button type="button" class="ctl-icon ctl-icon-sm" data-tk="dong" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>
      ${che === 'dang-nhap' || che === 'dang-ky' ? '<p class="tk-phu">Lưu tiến độ để học tiếp trên máy khác.</p>' : ''}
      ${che === 'xoa' ? '<p class="tk-phu">Tài khoản và toàn bộ tiến độ học sẽ mất hẳn, không khôi phục được.</p>' : ''}
      ${oHtml}<p class="tk-loi" role="alert" hidden></p>
      ${m.nut ? `<button type="submit" class="ctl ctl-go tk-gui">${m.nut}</button>` : ''}${duoi}</form>`;
    const b = hop.querySelector('.tk-chao b');
    if (b) b.textContent = nguoi ? nguoi.ten : '';
    if (!hop.open) hop.showModal();
    (hop.querySelector('input') || hop.querySelector('.ctl-go')).focus();
  }

  function tomTatHoc() {
    const ds = Object.values(bai);
    return `${ds.filter((r) => r.xong).length} bài đã học xong, ${ds.filter((r) => !r.xong && r.nhip > 0).length} bài đang học dở.`;
  }

  function baoLoi(s) { const p = hop.querySelector('.tk-loi'); if (p) { p.textContent = s; p.hidden = !s; } }

  async function guiForm(e) {
    e.preventDefault();
    const f = e.target, v = (k) => (f.elements[k] ? f.elements[k].value : '');
    const trong = [...f.querySelectorAll('input')].find((i) => !i.value);
    if (trong) { baoLoi('Hãy điền đủ các ô.'); trong.focus(); return; }
    const nutGui = f.querySelector('.tk-gui');
    if (nutGui.disabled) return;
    nutGui.disabled = true;
    baoLoi('');
    try {
      if (cheDo === 'dang-nhap' || cheDo === 'dang-ky') {
        const { nguoi: n } = await goi(cheDo, { ten: v('ten'), matKhau: v(cheDo === 'dang-ky' ? 'moi' : 'mk') });
        datNguoi(n, true);
        hop.close();
        window.__showToast?.(`Xin chào ${n.ten}! Tiến độ học sẽ được lưu vào tài khoản.`);
        dongBoHet().catch(() => henGui(30000));
      } else if (cheDo === 'doi-mk') {
        await goi('doi-mat-khau', { matKhau: v('mk'), moi: v('moi') });
        hop.close();
        window.__showToast?.('Đã đổi mật khẩu. Các máy khác sẽ phải đăng nhập lại.');
      } else {
        await goi('xoa-tai-khoan', { matKhau: v('mk') });
        ghiKho(khoCua(nguoi), null);
        datNguoi(null);
        hop.close();
        window.__showToast?.('Đã xóa tài khoản và tiến độ học.');
      }
    } catch (err) {
      baoLoi(err.ma ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
      nutGui.disabled = false;
    }
  }

  async function dangXuat(b) {
    b.disabled = true;
    const daGui = await gui();
    try { await goi('dang-xuat', {}); } catch (e) { baoLoi('Chưa đăng xuất được. Kiểm tra mạng rồi thử lại.'); b.disabled = false; return; }
    if (daGui) ghiKho(khoCua(nguoi), null);                 // may dung chung: khong de lai tien do cua nguoi truoc
    datNguoi(null);
    hop.close();
  }

  function moHop() { if (!hop) dungHop(); veHop(nguoi ? 'tai-khoan' : 'dang-nhap'); }
  if (nut) nut.addEventListener('click', moHop);

  window.SenseiTienDo = {
    lay: (cap, so) => bai[khoaBai(cap, so)] || null,
    /** Bai mo gan nhat con dang hoc do: { cap, so, r } | null */
    ganNhat() {
      const e = Object.entries(bai).filter(([, r]) => r.nhip > 0).sort((a, b) => b[1].luc - a[1].luc)[0];
      if (!e) return null;
      const [cap, so] = e[0].split('-');
      return { cap, so: Number(so), r: e[1] };
    },
    ghiNhip: (cap, so, nhip, tong) => sua(cap, so, (r) => { r.nhip = nhip; r.tong = tong; }),
    ghiXong: (cap, so) => { sua(cap, so, (r) => { r.nhip = 0; r.xong = r.xong || Date.now(); }); baoDoi(); },
    /** onTap = lam lai o hop "Ôn câu sai": khong tinh la vua mo bai do (giu nguyen bai "Học tiếp") */
    ghiCau: (cap, so, id, dung, onTap) => sua(cap, so, (r) => { r.cau[id] = [dung ? 1 : 0, Date.now()]; }, onTap),
    /** Cau trac nghiem lan gan nhat con sai, cu truoc: [{ cap, so, id }] */
    cauSai: () => Object.entries(bai).flatMap(([k, r]) => Object.entries(r.cau || {}).filter(([, v]) => !v[0])
      .map(([id, v]) => ({ cap: k.split('-')[0], so: Number(k.split('-')[1]), id, luc: v[1] }))).sort((a, b) => a.luc - b.luc),
    /** Bai hoc xong gan nhat { cap, so } | null */
    vuaXong() {
      const e = Object.entries(bai).filter(([, r]) => r.xong).sort((a, b) => b[1].xong - a[1].xong)[0];
      return e ? { cap: e[0].split('-')[0], so: Number(e[0].split('-')[1]) } : null;
    },
    daHoc: () => Object.keys(bai).length > 0,
    khach: () => coMayChu && !nguoi,
    moHop,
    _t: { gop, gui, get ban() { return ban.size; }, get nguoi() { return nguoi; } },
  };
  khoiDong();
})();
