/**
 * BAO CO BAN MOI — tab mo san tu truoc luc dua ban moi len van chay ma cu, va tep nap sau (js/che-do/<k>.js) la ma moi.
 * Ghi ETag cua vai tep chinh sau khi mo trang; luc quay lai tab (hoac moi 15 phut) hoi lai, khac thi hien mot dong moi tai lai.
 * Khong bao gio tu tai lai trang, khong hien khi dang giang (cho giang xong). ?moPhong: tat, tru khi co &banMoi.
 */
(function () {
  'use strict';
  const q = location.search;
  if (!/^https?:$/.test(location.protocol) || (/[?&]moPhong\b/i.test(q) && !/[?&]banMoi\b/i.test(q)) || !window.fetch) return;
  const TEP = ['js/app.js', 'js/motion.js', 'js/dao-dien.js', 'js/gemini-live.js', 'js/hoi-bai.js', 'js/che-do/che-do.js', 'js/che-do/ai.js', 'css/styles.css'];
  const GIAN = 5 * 60000;
  let goc = null, lan = 0, coMoi = false, boQua = false, dong = null;
  const dau = (u) => fetch(u, { method: 'HEAD', cache: 'no-cache' }).then((r) => (r.ok ? r.headers.get('etag') || r.headers.get('last-modified') || '' : ''), () => '');
  const lay = () => Promise.all(TEP.map(dau));
  function hien() {
    const giang = document.body.classList.contains('dang-giang');
    if (dong) dong.hidden = giang;
    if (!coMoi || boQua || giang || dong) return;
    dong = document.createElement('div');
    dong.className = 'ban-moi';
    dong.setAttribute('role', 'status');
    dong.innerHTML = '<span>Lớp học có bản mới.</span><button type="button" class="ban-moi-tai">Tải lại</button><button type="button" class="ban-moi-dong" aria-label="Để sau">Để sau</button>';
    dong.querySelector('.ban-moi-tai').onclick = () => location.reload();
    dong.querySelector('.ban-moi-dong').onclick = () => { boQua = true; dong.remove(); dong = null; };
    document.body.appendChild(dong);
  }
  async function hoi(ep) {
    if (!goc || coMoi || document.hidden || (!ep && Date.now() - lan < GIAN)) return coMoi;
    lan = Date.now();
    const m = await lay();
    // mat mang / may chu loi ('') khong tinh la khac
    coMoi = m.some((x, i) => x && goc[i] && x !== goc[i]);
    hien();
    return coMoi;
  }
  setTimeout(() => lay().then((x) => { goc = x; lan = Date.now(); }), 4000);
  document.addEventListener('visibilitychange', () => hoi());
  setInterval(() => hoi(), 15 * 60000);
  new MutationObserver(hien).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.SenseiBanMoi = { hoi: () => hoi(true), get goc() { return goc; } };
})();
