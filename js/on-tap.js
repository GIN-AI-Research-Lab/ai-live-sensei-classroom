/**
 * ON CAU SAI (window.SenseiOnTap) — lam lai cac cau trac nghiem da chon sai, gop tu moi bai.
 *
 * Danh sach lay o SenseiTienDo.cauSai(); cham va giai thich bang giao trinh san co, KHONG goi AI
 * (quota key mien phi danh cho giong Sensei). Lam dung thi cau do ra khoi danh sach.
 */
(function () {
  'use strict';
  const MOI_LUOT = 15;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let hop = null, ds = [], i = 0, dung = 0, lan = 0;

  async function layCau() {
    const kho = window.__slideEngine.loader, ra = [];
    for (const c of window.SenseiTienDo.cauSai()) {
      if (ra.length >= MOI_LUOT) break;
      try {
        await kho.ensureLessonLoaded(c.cap, c.so);
        const cau = (kho.getExercises(c.cap, c.so) || []).find((e) => e.id === c.id);
        if (cau && (cau.options || []).length) ra.push({ ...c, cau });   // giao trinh da doi, khong con cau nay -> bo qua
      } catch (e) { /* bai nay chua tai duoc: de luot sau */ }
    }
    return ra;
  }

  const dau = (ten) => `<div class="tk-dau"><h2 id="otTen">${ten}</h2>
    <button type="button" class="ctl-icon ctl-icon-sm" data-ot="dong" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>`;
  const ve = (html) => { hop.innerHTML = `<div class="tk-form">${html}</div>`; hop.scrollTop = 0; };

  function veCau() {
    const { cap, so, cau } = ds[i];
    ve(`${dau(`Ôn câu sai · ${i + 1}/${ds.length}`)}
      <p class="tk-phu">${esc(window.SenseiCapDo ? window.SenseiCapDo.ten(cap) : cap)} · Bài ${so}</p>
      ${cau.imageUrl ? `<div class="qz-img"><img src="${esc(cau.imageUrl)}" alt="Tranh tình huống"></div>` : ''}
      <p class="qz-text">${esc(String(cau.question).replace(/^\[(Dễ|Vừa|Khó)\]\s*/, ''))}</p>
      <div class="ot-ds">${cau.options.map((o, k) => `<button type="button" class="qz-opt" data-ot-chon="${k}">
        <span class="qz-key">${String.fromCharCode(65 + k)}</span><span class="qz-opt-text">${esc(o)}</span></button>`).join('')}</div>
      <div class="ot-kq" aria-live="polite"></div>`);
    hop.querySelector('.qz-opt').focus();
  }

  function chon(k) {
    const { cap, so, id, cau } = ds[i], ok = k === cau.correctIndex;
    hop.querySelectorAll('.qz-opt').forEach((b, n) => {
      b.disabled = true;
      if (n === cau.correctIndex) b.classList.add(ok ? 'is-correct' : 'is-answer'); else if (n === k) b.classList.add('is-wrong');
    });
    if (ok) dung++;
    window.SenseiTienDo.ghiCau(cap, so, id, ok, true);
    hop.querySelector('.ot-kq').innerHTML = `<div class="qz-fb ${ok ? 'is-ok' : 'is-no'}">
        <span class="qz-fb-nhan"><i class="fa-solid ${ok ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>${ok ? 'Chính xác' : 'Chưa đúng · đáp án đúng là ' + String.fromCharCode(65 + cau.correctIndex)}</span>
        ${cau.explanation ? `<p class="qz-fb-tip">${esc(cau.explanation)}</p>` : ''}</div>
      <button type="button" class="ctl ctl-go tk-gui" data-ot="tiep">${i + 1 < ds.length ? 'Câu tiếp theo' : 'Xem kết quả'}</button>`;
    const nut = hop.querySelector('[data-ot="tiep"]');
    nut.focus({ preventScroll: true });
    nut.scrollIntoView({ block: 'nearest' });
  }

  function ketQua() {
    const con = window.SenseiTienDo.cauSai().length;
    ve(`${dau('Ôn câu sai')}
      <p class="tk-chao">Đúng <b>${dung}/${ds.length}</b> câu.</p>
      <p class="tk-phu">${con ? `Còn ${con} câu cần ôn. Bạn có thể làm tiếp ngay hoặc để lần sau.` : 'Bạn đã sửa hết các câu làm sai.'}</p>
      <div class="tk-hang">${con ? '<button type="button" class="ctl ctl-ghost" data-ot="dong">Để sau</button><button type="button" class="ctl ctl-go" data-ot="lai">Ôn tiếp</button>'
        : '<button type="button" class="ctl ctl-go" data-ot="dong">Xong</button>'}</div>`);
    hop.querySelector('.tk-hang .ctl-go').focus();
  }

  async function mo() {
    if (!hop) {
      hop = document.createElement('dialog');
      hop.className = 'tk-hop ot-hop';
      hop.setAttribute('aria-labelledby', 'otTen');
      document.body.appendChild(hop);
      hop.addEventListener('keydown', (e) => e.stopPropagation());   // Esc / mui ten khong lot xuong danh sach bai
      hop.addEventListener('close', () => { lan++; window.dispatchEvent(new CustomEvent('sensei-tien-do')); });
      hop.addEventListener('click', (e) => {
        const o = e.target.closest('[data-ot-chon]'), b = e.target.closest('[data-ot]');
        if (o && !o.disabled) chon(Number(o.dataset.otChon));
        else if (b && b.dataset.ot === 'dong') hop.close();
        else if (b && b.dataset.ot === 'lai') mo();
        else if (b && b.dataset.ot === 'tiep') { if (++i < ds.length) veCau(); else ketQua(); }
      });
    }
    const nay = ++lan;
    ve(`${dau('Ôn câu sai')}<p class="tk-phu">Đang lấy câu hỏi…</p>`);
    if (!hop.open) hop.showModal();
    const moi = await layCau();
    if (nay !== lan || !hop.open) return;       // da dong trong luc cho
    ds = moi; i = 0; dung = 0;
    if (ds.length) veCau();
    else ve(`${dau('Ôn câu sai')}<p class="tk-phu">Chưa lấy được câu hỏi. Kiểm tra mạng rồi thử lại.</p>`);
  }

  window.SenseiOnTap = { mo };
})();
