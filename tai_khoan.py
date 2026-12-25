#!/usr/bin/env python3
"""
Tai khoan hoc vien + tien do hoc (chi dung thu vien chuan). server.py goi xu_ly() cho moi /api/*.

  GET  /api/toi            -> {nguoi: {id, ten} | null}
  POST /api/dang-ky        {ten, matKhau}        -> {nguoi} + cookie phien
  POST /api/dang-nhap      {ten, matKhau}        -> {nguoi} + cookie phien
  POST /api/dang-xuat
  POST /api/doi-mat-khau   {matKhau, moi}        (cac phien khac bi thoat)
  POST /api/xoa-tai-khoan  {matKhau}             (xoa ca tien do)
  GET  /api/tien-do        -> {bai: {"N5-1": {...}}}
  POST /api/tien-do        {bai: {...}}          -> {bai: ban da gop cua cac bai vua gui}

Du lieu: .du-lieu/sensei.db (SQLite; thu muc an nen server.py khong bao gio phuc vu, da gitignore).
Khong thu email nen khong tu lay lai mat khau duoc; chu may chu dat lai bang:
  python tai_khoan.py dat-lai <ten>      python tai_khoan.py sao-luu <tep.db>
"""
import collections
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import unicodedata

GOC = os.path.dirname(os.path.abspath(__file__))
TEP_DB = os.environ.get('SENSEI_DB') or os.path.join(GOC, '.du-lieu', 'sensei.db')

COOKIE = 'sensei_phien'
HAN_PHIEN = 90 * 24 * 3600
THAN_TOI_DA = 256 * 1024            # du cho ca 110 bai x 10 cau
TEN_OK = re.compile(r'[^\W_][\w.\-]{2,31}')
BAI_OK = re.compile(r'(?:KANA|N[1-5])-[1-9]\d?')
CAU_OK = re.compile(r'[\w\-]{1,60}', re.ASCII)
CAU_TOI_DA = 40                     # moi bai co 10 cau soan tay

# scrypt ton 16 MB moi lan: VPS chi co 1 GB nen toi da 2 lan cung luc
_scrypt_cho = threading.BoundedSemaphore(2)
_khoa_tao = threading.Lock()
_da_tao = set()


# ---------------------------------------------------------------- co so du lieu
@contextlib.contextmanager
def ket_noi():
    os.makedirs(os.path.dirname(TEP_DB), exist_ok=True)
    db = sqlite3.connect(TEP_DB, timeout=10, isolation_level=None)
    try:
        db.execute('PRAGMA foreign_keys=ON')
        with _khoa_tao:
            if TEP_DB not in _da_tao:
                db.execute('PRAGMA journal_mode=WAL')
                db.executescript('''
                  CREATE TABLE IF NOT EXISTS nguoi (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, ten TEXT NOT NULL, ten_chuan TEXT NOT NULL UNIQUE,
                    muoi BLOB NOT NULL, bam BLOB NOT NULL, tao_luc INTEGER NOT NULL);
                  CREATE TABLE IF NOT EXISTS phien (
                    ma BLOB PRIMARY KEY, nguoi_id INTEGER NOT NULL REFERENCES nguoi(id) ON DELETE CASCADE,
                    het_han INTEGER NOT NULL);
                  CREATE INDEX IF NOT EXISTS phien_nguoi ON phien(nguoi_id);
                  CREATE TABLE IF NOT EXISTS tien_do (
                    nguoi_id INTEGER NOT NULL REFERENCES nguoi(id) ON DELETE CASCADE,
                    bai TEXT NOT NULL, du_lieu TEXT NOT NULL, PRIMARY KEY (nguoi_id, bai));
                ''')
                if os.name == 'posix':
                    os.chmod(os.path.dirname(TEP_DB), 0o700)
                    os.chmod(TEP_DB, 0o600)
                _da_tao.add(TEP_DB)
        yield db
    finally:
        db.close()


@contextlib.contextmanager
def giao_dich(db):
    db.execute('BEGIN IMMEDIATE')
    try:
        yield
    except BaseException:
        db.execute('ROLLBACK')
        raise
    db.execute('COMMIT')


# ---------------------------------------------------------------- mat khau, phien
def bam_mk(mat_khau, muoi):
    mk = unicodedata.normalize('NFKC', mat_khau).encode('utf-8')
    with _scrypt_cho:
        return hashlib.scrypt(mk, salt=muoi, n=2 ** 14, r=8, p=1, dklen=32)


def chuan_ten(ten):
    return unicodedata.normalize('NFKC', ten).strip().casefold()


def _ma_phien(token):
    return hashlib.sha256(token.encode('ascii', 'replace')).digest()


def tao_phien(db, nguoi_id):
    token, nay = secrets.token_urlsafe(32), int(time.time())
    db.execute('DELETE FROM phien WHERE het_han < ?', (nay,))
    db.execute('INSERT INTO phien VALUES (?,?,?)', (_ma_phien(token), nguoi_id, nay + HAN_PHIEN))
    return token


# ---------------------------------------------------------------- chan do mat khau
class GioiHan:
    """Dem su kien trong cua so thoi gian, trong RAM (khoi dong lai thi dem lai)."""

    def __init__(self):
        self._k = threading.Lock()
        self._d = collections.OrderedDict()

    def _hang(self, khoa, giay):
        q, nay = self._d.setdefault(khoa, collections.deque()), time.monotonic()
        self._d.move_to_end(khoa)
        while q and nay - q[0] > giay:
            q.popleft()
        while len(self._d) > 5000:
            self._d.popitem(last=False)
        return q

    def day(self, khoa, n, giay):
        with self._k:
            return len(self._hang(khoa, giay)) >= n

    def ghi(self, khoa, giay):
        with self._k:
            self._hang(khoa, giay).append(time.monotonic())


GIOI_HAN = GioiHan()


# ---------------------------------------------------------------- tien do
def _so(v, lon):
    return max(0, min(lon, int(v))) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v \
        and abs(v) != float('inf') else 0


def chuan_bai(r):
    """Lam sach mot ban ghi tien do tu trinh duyet. luc / xong / moc cua cau: ms epoch."""
    if not isinstance(r, dict):
        return None
    tran = int(time.time() * 1000) + 60_000      # dong ho may khach chay nhanh: khong cho thang mai
    cau = {}
    vao = r.get('cau')
    if isinstance(vao, dict):
        for k, v in vao.items():
            if len(cau) >= CAU_TOI_DA:
                break
            if CAU_OK.fullmatch(str(k)) and isinstance(v, list) and len(v) == 2:
                cau[k] = [1 if v[0] else 0, _so(v[1], tran)]
    return {'luc': _so(r.get('luc'), tran), 'nhip': _so(r.get('nhip'), 999), 'tong': _so(r.get('tong'), 999),
            'xong': _so(r.get('xong'), tran), 'cau': cau}


def gop_bai(a, b):
    """Gop hai ban cua mot bai (hai may). Cung quy tac voi gop() trong js/tien-do.js."""
    if not a or not b:
        return a or b
    moi = b if b['luc'] >= a['luc'] else a
    xong = [x for x in (a['xong'], b['xong']) if x]
    cau = dict(a['cau'])
    for k, v in b['cau'].items():
        if k not in cau or v[1] >= cau[k][1]:
            cau[k] = v
    if len(cau) > CAU_TOI_DA:
        cau = dict(sorted(cau.items(), key=lambda kv: -kv[1][1])[:CAU_TOI_DA])
    return {'luc': moi['luc'], 'nhip': moi['nhip'], 'tong': moi['tong'],
            'xong': min(xong) if xong else 0, 'cau': cau}


# ---------------------------------------------------------------- HTTP
class Loi(Exception):
    def __init__(self, ma, noi):
        super().__init__(noi)
        self.ma, self.noi = ma, noi


def _ip(h):
    # server.py chi nghe 127.0.0.1 sau cloudflared: chi tin CF-Connecting-IP khi goi tu chinh may nay
    ip = h.client_address[0]
    return h.headers.get('CF-Connecting-IP', ip) if ip in ('127.0.0.1', '::1') else ip


def _cookie(h):
    for phan in h.headers.get('Cookie', '').split(';'):
        ten, _, v = phan.strip().partition('=')
        if ten == COOKIE and v:
            return v
    return ''


def _dat_cookie(h, token, han):
    # Origin da duoc _doc_than kiem la chinh trang nay: https -> cookie chi di qua https
    return '%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax%s' % (
        COOKIE, token, han, '; Secure' if h.headers.get('Origin', '').startswith('https://') else '')


def _tra(h, ma, du_lieu, cookie=None):
    than = json.dumps(du_lieu, ensure_ascii=False).encode('utf-8')
    h._rieng = True                     # end_headers cua server.py: no-store + CORP same-origin
    h.send_response(ma)
    h.send_header('Content-Type', 'application/json; charset=utf-8')
    h.send_header('Content-Length', str(len(than)))
    if cookie:
        h.send_header('Set-Cookie', cookie)
    if h.close_connection:
        h.send_header('Connection', 'close')
    h.end_headers()
    h.wfile.write(than)


def _doc_than(h):
    """Doc than (co gioi han) TRUOC roi moi xet: tu choi khi than con nam trong o doc thi may khach chi thay
    ket noi bi ngat, khong nhan duoc thong bao loi. Khong doc duoc het thi phai dong ket noi (keep-alive)."""
    h.close_connection, giu = True, h.close_connection
    dai = h.headers.get('Content-Length', '')
    if not (dai.isascii() and dai.isdigit()):
        raise Loi(411, 'Thiếu độ dài yêu cầu.')
    if len(dai) > 9 or int(dai) > THAN_TOI_DA:
        raise Loi(413, 'Dữ liệu gửi lên quá lớn.')
    raw = h.rfile.read(int(dai))
    if len(raw) != int(dai):
        raise Loi(400, 'Yêu cầu bị đứt giữa chừng.')
    h.close_connection = giu
    host = h.headers.get('Host', '')
    if h.headers.get('Origin', '') not in ('https://' + host, 'http://' + host):
        raise Loi(403, 'Yêu cầu không đến từ trang này.')
    if h.headers.get('Content-Type', '').split(';')[0].strip().lower() != 'application/json':
        raise Loi(415, 'Sai định dạng yêu cầu.')
    try:
        d = json.loads(raw.decode('utf-8')) if raw else {}
    except (ValueError, RecursionError):
        raise Loi(400, 'Sai định dạng yêu cầu.')
    if not isinstance(d, dict):
        raise Loi(400, 'Sai định dạng yêu cầu.')
    return d


def _nguoi(db, h):
    token = _cookie(h)
    r = db.execute('SELECT n.id, n.ten FROM phien p JOIN nguoi n ON n.id = p.nguoi_id '
                   'WHERE p.ma = ? AND p.het_han > ?', (_ma_phien(token), int(time.time()))).fetchone() if token else None
    return {'id': r[0], 'ten': r[1]} if r else None


def _can_nguoi(db, h):
    n = _nguoi(db, h)
    if not n:
        raise Loi(401, 'Bạn chưa đăng nhập hoặc phiên đã hết hạn.')
    return n


def _chuoi(d, khoa):
    v = d.get(khoa)
    return v if isinstance(v, str) else ''


def _mk_moi(mk):
    if len(mk) < 8:
        raise Loi(400, 'Mật khẩu cần ít nhất 8 ký tự.')
    if len(mk) > 128:
        raise Loi(400, 'Mật khẩu tối đa 128 ký tự.')
    return mk


def _kiem_mk(db, h, ten_chuan, mk):
    """Dung mat khau -> (id, ten). Sai qua nhieu lan thi khoa tam theo IP va theo ten."""
    ip_k, ten_k = ('sai-ip', _ip(h)), ('sai-ten', ten_chuan[:64])
    if GIOI_HAN.day(ip_k, 20, 600) or GIOI_HAN.day(ten_k, 10, 600):
        raise Loi(429, 'Sai mật khẩu quá nhiều lần. Đợi khoảng 10 phút rồi thử lại.')
    r = db.execute('SELECT id, ten, muoi, bam FROM nguoi WHERE ten_chuan = ?', (ten_chuan,)).fetchone()
    # Ten khong co van bam mot lan: thoi gian tra loi khong tiet lo ten nao ton tai
    bam = bam_mk(mk[:128], r[2] if r else b'\0' * 16)
    if not (r and len(mk) <= 128 and hmac.compare_digest(bam, r[3])):
        GIOI_HAN.ghi(ip_k, 600)
        GIOI_HAN.ghi(ten_k, 600)
        raise Loi(401, 'Tên đăng nhập hoặc mật khẩu không đúng.')
    return r[0], r[1]


def _dang_ky(db, h, d):
    ten, mk = unicodedata.normalize('NFKC', _chuoi(d, 'ten')).strip(), _mk_moi(_chuoi(d, 'matKhau'))
    if not TEN_OK.fullmatch(ten):
        raise Loi(400, 'Tên đăng nhập dài 3–32 ký tự, gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới; '
                       'không có khoảng trắng.')
    ip_k = ('tao', _ip(h))
    if GIOI_HAN.day(ip_k, 10, 3600) or GIOI_HAN.day('tao-tat-ca', 200, 86400):
        raise Loi(429, 'Đang có quá nhiều tài khoản mới được tạo. Thử lại sau.')
    if db.execute('SELECT 1 FROM nguoi WHERE ten_chuan = ?', (chuan_ten(ten),)).fetchone():
        raise Loi(409, 'Tên này đã có người dùng. Chọn tên khác nhé.')
    GIOI_HAN.ghi(ip_k, 3600)
    GIOI_HAN.ghi('tao-tat-ca', 86400)
    muoi = secrets.token_bytes(16)
    bam = bam_mk(mk, muoi)
    try:
        with giao_dich(db):
            nid = db.execute('INSERT INTO nguoi (ten, ten_chuan, muoi, bam, tao_luc) VALUES (?,?,?,?,?)',
                             (ten, chuan_ten(ten), muoi, bam, int(time.time()))).lastrowid
            token = tao_phien(db, nid)
    except sqlite3.IntegrityError:
        raise Loi(409, 'Tên này đã có người dùng. Chọn tên khác nhé.')
    return {'nguoi': {'id': nid, 'ten': ten}}, _dat_cookie(h, token, HAN_PHIEN)


def _dang_nhap(db, h, d):
    nid, ten = _kiem_mk(db, h, chuan_ten(_chuoi(d, 'ten')), _chuoi(d, 'matKhau'))
    with giao_dich(db):
        token = tao_phien(db, nid)
    return {'nguoi': {'id': nid, 'ten': ten}}, _dat_cookie(h, token, HAN_PHIEN)


def _dang_xuat(db, h, d):
    db.execute('DELETE FROM phien WHERE ma = ?', (_ma_phien(_cookie(h)),))
    return {'nguoi': None}, _dat_cookie(h, '', 0)


def _doi_mat_khau(db, h, d):
    n = _can_nguoi(db, h)
    moi = _mk_moi(_chuoi(d, 'moi'))
    _kiem_mk(db, h, chuan_ten(n['ten']), _chuoi(d, 'matKhau'))
    muoi = secrets.token_bytes(16)
    bam = bam_mk(moi, muoi)
    with giao_dich(db):
        db.execute('UPDATE nguoi SET muoi = ?, bam = ? WHERE id = ?', (muoi, bam, n['id']))
        db.execute('DELETE FROM phien WHERE nguoi_id = ? AND ma <> ?', (n['id'], _ma_phien(_cookie(h))))
    return {'nguoi': n}, None


def _xoa_tai_khoan(db, h, d):
    n = _can_nguoi(db, h)
    _kiem_mk(db, h, chuan_ten(n['ten']), _chuoi(d, 'matKhau'))
    db.execute('DELETE FROM nguoi WHERE id = ?', (n['id'],))      # CASCADE: phien + tien do
    return {'nguoi': None}, _dat_cookie(h, '', 0)


def _doc_tien_do(db, nid):
    return {b: json.loads(s) for b, s in db.execute('SELECT bai, du_lieu FROM tien_do WHERE nguoi_id = ?', (nid,))}


def _ghi_tien_do(db, h, d):
    n = _can_nguoi(db, h)
    vao, ra = d.get('bai'), {}
    if not isinstance(vao, dict):
        raise Loi(400, 'Sai định dạng yêu cầu.')
    with giao_dich(db):
        cu = _doc_tien_do(db, n['id'])
        for bai, r in vao.items():
            r = chuan_bai(r) if BAI_OK.fullmatch(bai) else None
            if r:
                ra[bai] = gop_bai(cu.get(bai), r)
        db.executemany('INSERT OR REPLACE INTO tien_do VALUES (?,?,?)',
                       [(n['id'], b, json.dumps(r, separators=(',', ':'))) for b, r in ra.items()])
    return {'bai': ra}, None


POST = {'dang-ky': _dang_ky, 'dang-nhap': _dang_nhap, 'dang-xuat': _dang_xuat, 'doi-mat-khau': _doi_mat_khau,
        'xoa-tai-khoan': _xoa_tai_khoan, 'tien-do': _ghi_tien_do}


def xu_ly(h, cach):
    """h: handler cua server.py; cach: 'GET' | 'POST'."""
    viec = h.path.split('?')[0][len('/api/'):]
    try:
        if cach == 'POST':
            d = _doc_than(h)
            if viec not in POST:
                raise Loi(404, 'Không có chức năng này.')
            with ket_noi() as db:
                kq, cookie = POST[viec](db, h, d)
            return _tra(h, 200, kq, cookie)
        with ket_noi() as db:
            if viec == 'toi':
                return _tra(h, 200, {'nguoi': _nguoi(db, h)})
            if viec == 'tien-do':
                return _tra(h, 200, {'bai': _doc_tien_do(db, _can_nguoi(db, h)['id'])})
        raise Loi(404, 'Không có chức năng này.')
    except Loi as e:
        _tra(h, e.ma, {'loi': e.noi})
    except sqlite3.Error as e:
        h.log_message('[tai-khoan] loi co so du lieu: %r', e)
        _tra(h, 503, {'loi': 'Máy chủ đang bận. Thử lại sau ít phút.'})


# ---------------------------------------------------------------- lenh cho chu may chu
def main(av):
    if len(av) == 2 and av[0] == 'dat-lai':
        tam, muoi = secrets.token_urlsafe(9), secrets.token_bytes(16)
        with ket_noi() as db, giao_dich(db):
            r = db.execute('SELECT id FROM nguoi WHERE ten_chuan = ?', (chuan_ten(av[1]),)).fetchone()
            if not r:
                sys.exit('Khong co tai khoan nay.')
            db.execute('UPDATE nguoi SET muoi = ?, bam = ? WHERE id = ?', (muoi, bam_mk(tam, muoi), r[0]))
            db.execute('DELETE FROM phien WHERE nguoi_id = ?', (r[0],))
        print('Mat khau tam:', tam, '(nhac hoc vien doi lai sau khi dang nhap)')
    elif len(av) == 2 and av[0] == 'sao-luu':
        if os.path.exists(av[1]):
            sys.exit('Tep da ton tai, khong ghi de.')
        with ket_noi() as db:
            dich = sqlite3.connect(av[1])
            db.backup(dich)
            dich.close()
        print('Da sao luu ra', av[1])
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
