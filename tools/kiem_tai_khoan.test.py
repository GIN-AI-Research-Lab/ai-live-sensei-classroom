#!/usr/bin/env python3
"""Kiem thu tai khoan + tien do qua HTTP that (server.py tren cong tam, DB tam). Chay: python tools/kiem_tai_khoan.test.py"""
import http.client
import json
import os
import socketserver
import sys
import tempfile
import threading
import time

GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, GOC)
TAM = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ['SENSEI_DB'] = os.path.join(TAM.name, 'thu.db')
import server            # noqa: E402
import tai_khoan as tk   # noqa: E402

server.read_env = lambda: {}            # khong doc .env that
server.CORSAndMimeHandler.log_message = lambda *a: None
socketserver.ThreadingTCPServer.daemon_threads = True
may = socketserver.ThreadingTCPServer(('127.0.0.1', 0), server.CORSAndMimeHandler)
threading.Thread(target=may.serve_forever, daemon=True).start()
CONG = may.server_address[1]
HOST = '127.0.0.1:%d' % CONG
dat = hong = 0


def kt(ten, ok, them=''):
    global dat, hong
    dat, hong = dat + bool(ok), hong + (not ok)
    print(('DAT   ' if ok else 'HONG  ') + ten + ('' if ok else '  -> %r' % (them,)))


class May:
    """Mot trinh duyet: nho cookie."""

    def __init__(self, ip='1.1.1.1'):
        self.cookie, self.ip, self.set = '', ip, ''

    def goi(self, viec, than=None, tho=None, **dau):
        c = http.client.HTTPConnection('127.0.0.1', CONG, timeout=20)
        h = {'Host': HOST, 'CF-Connecting-IP': self.ip}
        if self.cookie:
            h['Cookie'] = self.cookie
        if than is not None or tho is not None:
            h.update({'Origin': 'http://' + HOST, 'Content-Type': 'application/json'})
        h.update({k.replace('_', '-'): v for k, v in dau.items()})
        b = tho if tho is not None else json.dumps(than).encode() if than is not None else None
        c.request('POST' if b is not None else 'GET', '/api/' + viec, b, {k: v for k, v in h.items() if v is not None})
        r = c.getresponse()
        self.set = r.getheader('Set-Cookie') or ''
        if self.set:
            self.cookie = self.set.split(';')[0]
        d = r.read()
        c.close()
        return r.status, json.loads(d) if d else {}


def lay(duong):
    c = http.client.HTTPConnection('127.0.0.1', CONG, timeout=20)
    c.request('GET', duong)
    r = c.getresponse()
    r.read()
    return r.status


nay = int(time.time() * 1000)
bai = lambda **k: {**{'luc': nay, 'nhip': 0, 'tong': 84, 'xong': 0, 'cau': {}}, **k}
try:
    a = May()
    kt('chua dang nhap: nguoi = null', a.goi('toi') == (200, {'nguoi': None}))
    kt('chua dang nhap: tien-do 401', a.goi('tien-do')[0] == 401 and a.goi('tien-do', {'bai': {}})[0] == 401)
    for ten, mk in [('ab', 'matkhau123'), ('co khoang trang', 'matkhau123'), ('<script>', 'matkhau123'), ('hop.le', 'ngan'), ('hop.le', 'x' * 129)]:
        kt('dang ky tu choi %r / %d ky tu' % (ten, len(mk)), a.goi('dang-ky', {'ten': ten, 'matKhau': mk})[0] == 400)
    m, d = a.goi('dang-ky', {'ten': 'Nguyễn.An', 'matKhau': 'mật khẩu dài'})
    kt('dang ky ten co dau', m == 200 and d['nguoi']['ten'] == 'Nguyễn.An', (m, d))
    kt('cookie HttpOnly + SameSite, khong Secure tren http', 'HttpOnly' in a.set and 'SameSite=Lax' in a.set and 'Secure' not in a.set, a.set)
    kt('nho phien', a.goi('toi')[1]['nguoi']['ten'] == 'Nguyễn.An')
    kt('ten trung (khac hoa thuong) 409', May().goi('dang-ky', {'ten': 'nguyễn.an', 'matKhau': 'matkhau123'})[0] == 409)

    kt('luu tien do', a.goi('tien-do', {'bai': {'N5-1': bai(nhip=34, cau={'q1': [0, nay - 5]})}})[0] == 200)
    b = May()
    m, _ = b.goi('dang-nhap', {'ten': 'NGUYỄN.AN', 'matKhau': 'mật khẩu dài'}, Origin='https://' + HOST)
    kt('may thu hai dang nhap; https -> cookie Secure', m == 200 and 'Secure' in b.set, (m, b.set))
    kt('may thu hai thay tien do', b.goi('tien-do')[1]['bai']['N5-1']['nhip'] == 34)
    m, d = b.goi('tien-do', {'bai': {'N5-1': bai(luc=nay - 1000, nhip=5, xong=nay - 1000, cau={'q1': [1, nay], 'q2': [1, nay]})}})
    r = d['bai']['N5-1']
    kt('gop: ban cu khong keo lui cho dung, giu xong + cau moi nhat', r['nhip'] == 34 and r['xong'] == nay - 1000 and r['cau'] == {'q1': [1, nay], 'q2': [1, nay]}, r)
    m, d = a.goi('tien-do', {'bai': {'N9-1': bai(), '../x': bai(), 'N4-2': 'hong', 'N4-3': bai(luc=1e300, nhip=float(10 ** 9), cau={'x y': [1, 1], 'ok': [1, 2], 'sai': 3})}})
    r = d.get('bai', {})
    kt('loc du lieu ban', m == 200 and list(r) == ['N4-3'] and r['N4-3']['nhip'] == 999 and r['N4-3']['luc'] < nay + 120000 and list(r['N4-3']['cau']) == ['ok'], (m, d))
    kt('NaN / Infinity khong lam sap', a.goi('tien-do', tho=b'{"bai":{"N4-4":{"luc":NaN,"nhip":Infinity}}}')[0] == 200)

    c = May('2.2.2.2')
    c.goi('dang-ky', {'ten': 'nguoi_khac', 'matKhau': 'matkhau123'})
    kt('nguoi khac khong thay tien do cua minh', c.goi('tien-do')[1] == {'bai': {}})

    kt('nguon la 403', a.goi('tien-do', {'bai': {}}, Origin='https://evil.example')[0] == 403)
    kt('thieu Origin 403', a.goi('dang-xuat', {}, Origin=None)[0] == 403)
    kt('form cheo trang (text/plain) 415', a.goi('dang-xuat', {}, Content_Type='text/plain')[0] == 415)
    kt('than qua lon 413', a.goi('tien-do', tho=b'', Content_Length=str(tk.THAN_TOI_DA + 1))[0] == 413)
    kt('JSON hong / khong phai object 400', a.goi('dang-xuat', tho=b'{')[0] == 400 and a.goi('dang-xuat', tho=b'[]')[0] == 400)
    kt('viec la 404', a.goi('khong-co', {})[0] == 404 and a.goi('khong-co')[0] == 404)

    kt('doi mat khau sai mk cu 401', a.goi('doi-mat-khau', {'matKhau': 'sai', 'moi': 'matkhaumoi1'})[0] == 401)
    kt('doi mat khau', a.goi('doi-mat-khau', {'matKhau': 'mật khẩu dài', 'moi': 'matkhaumoi1'})[0] == 200)
    kt('may nay con phien, may khac bi thoat', a.goi('toi')[1]['nguoi'] and b.goi('toi')[1]['nguoi'] is None)
    cu = a.cookie
    a.goi('dang-xuat', {})
    a.cookie = cu
    kt('dang xuat: token cu het hieu luc tren may chu', a.goi('toi')[1]['nguoi'] is None)

    d1 = May('3.3.3.3')
    ma = [d1.goi('dang-nhap', {'ten': 'nguoi_khac', 'matKhau': 'sai%d' % i})[0] for i in range(11)]
    kt('do mat khau: khoa sau 10 lan', ma == [401] * 10 + [429], ma)

    kt('xoa tai khoan can mat khau', c.goi('xoa-tai-khoan', {'matKhau': ''})[0] in (401, 429))
    tk.GIOI_HAN = tk.GioiHan()
    kt('xoa tai khoan', c.goi('xoa-tai-khoan', {'matKhau': 'matkhau123'})[0] == 200)
    with tk.ket_noi() as db:
        dem = [db.execute('SELECT count(*) FROM ' + b).fetchone()[0] for b in ('nguoi', 'phien')]
        kt('xoa sach phien + tien do; DB khong chua mat khau tho', dem[0] == 1 and not db.execute('SELECT 1 FROM tien_do WHERE nguoi_id NOT IN (SELECT id FROM nguoi)').fetchone(), dem)
    loi = []
    def ghi(i):
        m = May('9.9.9.%d' % i)
        m.goi('dang-nhap', {'ten': 'nguyễn.an', 'matKhau': 'matkhaumoi1'})
        for j in range(5):
            ma, _ = m.goi('tien-do', {'bai': {'N3-%d' % (i + 1): bai(cau={'c%d' % j: [1, nay]})}})
            if ma != 200: loi.append(ma)
    ds = [threading.Thread(target=ghi, args=(i,)) for i in range(8)]
    [t.start() for t in ds]; [t.join() for t in ds]
    a.goi('dang-nhap', {'ten': 'nguyễn.an', 'matKhau': 'matkhaumoi1'})
    r = a.goi('tien-do')[1]['bai']
    kt('8 may ghi cung luc: khong loi, khong mat du lieu', not loi and all(len(r['N3-%d' % (i + 1)]['cau']) == 5 for i in range(8)), loi)
    kt('tep bi mat khong tai duoc, trang van mo', [lay(x) for x in ('/.du-lieu/sensei.db', '/tai_khoan.py', '/api', '/index.html')] == [404, 404, 404, 200])
finally:
    may.shutdown()
    may.server_close()
print('\n%d/%d dat' % (dat, dat + hong))
sys.exit(1 if hong else 0)
