/**
 * AI DAO DIEN (window.SenseiDaoDien) — Gemini Live tu dung man hinh cho che do san khau 'ai'.
 *
 * Phan nhe, nap san: khai bao cong cu, danh sach KHOI cua tung muc, loi dan, phong cach cua buoi.
 * Phan ve: js/che-do/ai.js (chi nap khi chon che do).
 *
 * Chia viec: AI chon bo cuc, khoi chinh, thu tu, hieu ung, nen, cho nhan manh. App giu noi dung (chu Nhat, nghia,
 * anh lay tu giao trinh, AI chi goi bang id), tinh vi tri de khong tran / khong de meo, va tu dung khi AI im.
 * Cong cu CHI khai bao luc che do nay dang duoc chon (gemini-live.js sendSetup); bat / tat che do -> vao phien moi.
 */
(function () {
  'use strict';

  const BO_CUC = {
    can_canh: 'khối chính cực lớn giữa màn, các khối khác thành một dải nhỏ bên dưới',
    trung_tam: 'khối chính ở giữa phía trên, các khối khác thành hàng bên dưới',
    hai_cot: 'khối chính nửa trái, các khối khác xếp dọc bên phải',
    hai_cot_dao: 'như hai_cot nhưng khối chính bên phải',
    anh_lon: 'ảnh chiếm gần nửa màn, chữ bên cạnh (chỉ khi có khối ảnh)',
    bac_thang: 'các khối xếp bậc thang từ trên xuống, hợp khi giảng từng bước',
    so_sanh: 'các khối thành cột ngang hàng, hợp khi đặt cạnh nhau để so',
    vay_quanh: 'khối chính giữa, các khối khác ở bốn góc',
  };
  const HIEU_UNG = ['truot', 'phong_to', 'lat', 'roi', 'viet_ra', 'mo_dan', 'nay', 'xoay'];
  // cach sang canh 2 (js/che-do/ai.js MAN); bien_hinh: khong che man, cac khoi bay sang cho moi
  const CHUYEN = {
    bien_hinh: 'các khối tự bay sang chỗ mới', quet_cheo: 'dải màu quét chéo, dứt khoát', vong_tron: 'vòng tròn loang ra', rem: 'rèm sập rồi mở',
    o_vuong: 'ô vuông ghép kín rồi tan', lat_trang: 'lật trang sách', toc_do: 'vạch tốc độ manga, gây bất ngờ', muc_loang: 'mực loang, dịu', ke_net: 'vạch sáng quét như máy vẽ',
  };
  const NEN = ['chinh', 'dao', 'diu'];
  const NHAN = ['khoanh', 'gach_chan', 'to_mau', 'phong_to', 'rung', 'den_roi'];

  // Phong cach ca buoi (mau, chu, dang the: css/che-do/ai.css [data-kieu])
  const KIEU = [
    { id: 'ap-phich', ten: 'Áp phích', khi: 'mạnh, dứt khoát, chữ to như áp phích phim' },
    { id: 'dem', ten: 'Đêm thành phố', khi: 'tối, ấm, như dạo phố đêm Tokyo' },
    { id: 'tap-chi', ten: 'Tạp chí', khi: 'thanh lịch, thoáng, như trang tạp chí' },
    { id: 'truyen-tranh', ten: 'Truyện tranh', khi: 'nghịch, nhanh, như khung manga' },
    { id: 'vuon-tra', ten: 'Vườn trà', khi: 'dịu, chậm rãi, gần thiên nhiên' },
    { id: 'ban-ve', ten: 'Bản vẽ', khi: 'gọn, chính xác, như bản vẽ kỹ thuật' },
  ];

  // MOT lenh dau muc cho ca kich ban hai canh, app canh gio theo loi. KHONG cho goi giua chung: do voi gemini-4-live,
  // goi cong cu luc dang noi hay lam no ket luot som -> muc bi giang thieu (bo mat phan "Luu y").
  const S = { type: 'STRING' };
  const KHAI_BAO = [{
    name: 'dung_canh',
    description: 'Lên kịch bản hình cho mục đang dạy: hai cảnh nối tiếp dựng từ các khối có sẵn. Màn hình tự hiện từng khối và tự chuyển cảnh theo lời bạn nói. Gọi ĐÚNG MỘT LẦN, đầu lượt, trước khi nói. Chỉ dùng khi lời dặn có mục ĐẠO DIỄN MÀN HÌNH.',
    parameters: {
      type: 'OBJECT',
      properties: {
        bo_cuc: { type: 'STRING', enum: Object.keys(BO_CUC), description: 'Bố cục cảnh 1. ' + Object.entries(BO_CUC).map(([k, v]) => k + ': ' + v).join('; ') },
        chinh: { ...S, description: 'id khối quan trọng nhất của cảnh 1' },
        khoi: { type: 'ARRAY', items: S, description: 'id các khối dùng trong mục, theo thứ tự ưu tiên trên màn' },
        bo_cuc_2: { type: 'STRING', enum: Object.keys(BO_CUC), description: 'Bố cục cảnh 2, khác cảnh 1' },
        chinh_2: { ...S, description: 'id khối quan trọng nhất của cảnh 2, thường là thứ nói ở nửa sau (mẹo nhớ, lưu ý, từ ghép, nghĩa). Cảnh 2 bắt đầu khi bạn nói tới nó' },
        nen: { type: 'STRING', enum: NEN, description: 'Nền cảnh 1. chinh: nền chính; dao: nền màu nhấn mạnh mẽ; diu: nền dịu' },
        nen_2: { type: 'STRING', enum: NEN, description: 'Nền cảnh 2' },
        hieu_ung: { type: 'STRING', enum: HIEU_UNG, description: 'cách các khối xuất hiện' },
        chuyen_canh: { type: 'STRING', enum: Object.keys(CHUYEN), description: 'Cách chuyển sang cảnh 2, đổi luôn giữa các mục. ' + Object.entries(CHUYEN).map(([k, v]) => k + ': ' + v).join('; ') },
        kieu_nhan: { type: 'STRING', enum: NHAN, description: 'cách làm nổi khối đang được nói tới' },
      },
      required: ['bo_cuc', 'chinh', 'khoi', 'bo_cuc_2', 'chinh_2', 'nen', 'nen_2', 'hieu_ung', 'chuyen_canh', 'kieu_nhan'],
    },
  }];

  // ------------------------------------------------------------------ phong cach cua buoi
  const KHOA = 'sensei_dao_dien';
  let kieu = null;
  const ngau = (ds) => ds[Math.floor(Math.random() * ds.length)];
  /** Phong cach buoi nay; doiBuoi() -> buoi sau chon cai khac 3 buoi gan nhat */
  function buoi() {
    if (kieu) return kieu;
    let ep = null, gan = [];
    try { ep = new URLSearchParams(location.search).get('kieuAI'); gan = JSON.parse(localStorage.getItem(KHOA)) || []; } catch (e) { /* kho bi chan */ }
    kieu = KIEU.find((k) => k.id === ep) || ngau(KIEU.filter((k) => !gan.includes(k.id)));
    try { localStorage.setItem(KHOA, JSON.stringify([kieu.id, ...gan.filter((x) => x !== kieu.id)].slice(0, 3))); } catch (e) { /* nhu tren */ }
    return kieu;
  }
  const vuaDung = [];
  const ghiBoCuc = (b) => { vuaDung.unshift(b); vuaDung.length = Math.min(vuaDung.length, 2); };
  /** n bo cuc nen dung cho muc nay: khac 2 canh truoc, bo anh_lon khi khong co anh */
  function goiY(coAnh, n) {
    const ds = Object.keys(BO_CUC).filter((b) => !vuaDung.includes(b) && (coAnh || b !== 'anh_lon'));
    for (let i = ds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ds[i], ds[j]] = [ds[j], ds[i]]; }
    return ds.slice(0, n);
  }

  // ------------------------------------------------------------------ khoi cua tung muc
  const chuCau = (toks) => (toks || []).map((t) => t.kanji || t.text).join('');
  const cauThanh = (s) => {                      // cung cach tach voi app.js buildBeatPromptMuc (toi da 3 y)
    const y = String(s || '').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
    return y.length <= 3 ? y : [...y.slice(0, 2), y.slice(2).join(' ')];
  };
  /** [{ id, loai, chu, ... }] — loai quyet dinh cach ve (js/che-do/ai.js); chu = noi dung bao cho AI */
  function khoi(beat) {
    const d = beat.data || {}, ra = [];
    const them = (id, loai, chu, o) => { if (chu) ra.push({ id, loai, chu: String(chu), ...o }); };
    switch (beat.kind) {
      case 'vocab':
        them('tu', 'tu', d.kanji || d.word, { doc: d.furigana });
        them('cach_doc', 'phu', d.romaji);
        them('nghia', 'nghia', d.meaningVi);
        if (d.imageUrl) them('anh', 'anh', 'ảnh minh họa', { src: d.imageUrl });
        them('ghi_chu', 'ghi', d.accentNote);
        break;
      case 'kanji':
        them('chu', 'net', d.character);
        if (d.loai === 'kana' || !d.hanViet) them('cach_doc', 'phu', d.romaji); else them('han_viet', 'phu', d.hanViet);
        them('nghia', 'nghia', d.meaningVi);
        them('am_on', 'jp', (d.onyomi || []).join('、'), { nhan: 'Âm On' });
        them('am_kun', 'jp', (d.kunyomi || []).join('、'), { nhan: 'Âm Kun' });
        them('meo_nho', 'ghi', d.meoNho);
        them('de_nham', 'ghi', d.sosanh);
        (d.commonWords || []).slice(0, 3).forEach((w, i) => them('tu_ghep_' + (i + 1), 'tu-nho', w.word, { doc: w.furigana, nghia: w.meaningVi }));
        break;
      case 'grammar-intro':
        them('cong_thuc', 'cong-thuc', d.grammarFormula || d.title);
        cauThanh(d.explanation).forEach((c, i) => them('y_' + (i + 1), 'y', c));
        them('luu_y', 'ghi', d.teacherTips);
        them('van_hoa', 'ghi', d.culturalNotes);
        break;
      case 'example':
        them('cau', 'cau', chuCau(d.tokens), { tokens: d.tokens });
        them('nghia', 'nghia', d.meaningVi);
        them('cong_thuc', 'cong-thuc', beat.slide && beat.slide.grammarFormula);
        break;
      case 'kaiwa':
        if (d.avatarUrl) them('nguoi_noi', 'anh', d.speaker, { src: d.avatarUrl, tron: true });
        them('cau', 'cau', chuCau(d.tokens), { tokens: d.tokens });
        them('nghia', 'nghia', d.meaningVi);
        break;
      case 'quiz':
        them('cau_hoi', 'y', d.question);
        (d.options || []).forEach((o, i) => them('dap_an_' + 'abcd'[i], 'dap-an', o, { nhan: 'ABCD'[i] }));
        break;
      default:
    }
    return ra;
  }
  const coAnh = (ds) => ds.some((k) => k.loai === 'anh');

  const bat = () => !!(window.SenseiCheDo && window.SenseiCheDo.muon && window.SenseiCheDo.muon() === 'ai');

  /** Doan them vao cuoi loi dan cua moi muc */
  function loiDan(beat, bai, moBai) {
    const ds = khoi(beat);
    if (ds.length < 2) return '\n\nMàn hình mục này tự chạy: KHÔNG gọi dung_canh.';
    const k = buoi();
    return `

ĐẠO DIỄN MÀN HÌNH: bạn tự dựng hình cho mục này. Phong cách cả buổi: "${k.ten}" (${k.khi}).
Các khối có sẵn (id = nội dung):
${ds.map((x) => `- ${x.id} = ${x.chu.length > 90 ? x.chu.slice(0, 88) + '…' : x.chu}`).join('\n')}
- Gọi dung_canh ĐÚNG MỘT LẦN ngay đầu lượt, trước khi nói, cho cả hai cảnh của mục này${moBai ? ' (màn mở bài đã có sẵn, không cần dựng)' : beat.isChapterStart ? ' (màn dẫn sang phần mới đã có sẵn, không cần dựng)' : ''}. Chọn hai bố cục hợp nội dung trong số: ${goiY(coAnh(ds), 4).join(', ')}.
- Đổi hiệu ứng, nền, kiểu nhấn mạnh cho hợp ý và khác các mục trước.
- Sau lệnh đó giảng LIỀN MỘT MẠCH đủ mọi ý của mục, KHÔNG gọi thêm công cụ nào: màn hình tự hiện từng khối và chuyển cảnh theo lời bạn.
- KHÔNG gọi write_on_board, write_kanji, draw_on_board: nét chữ và công thức màn hình tự vẽ.
- KHÔNG nói về việc dựng màn hình hay đổi cảnh, không đọc tên lệnh hay id.`;
  }

  window.SenseiDaoDien = {
    BO_CUC, CHUYEN, HIEU_UNG, NEN, NHAN, KIEU, KHAI_BAO,
    bat, buoi, khoi,
    baiSau: () => '',   /* app.js gan: ten bai ke tiep cung cap (canh ket bai) */
    loiDan, goiY, ghiBoCuc, coAnh,
    doiBuoi: () => { kieu = null; },
    laCongCu: (ten) => ten === 'dung_canh',
  };
})();
