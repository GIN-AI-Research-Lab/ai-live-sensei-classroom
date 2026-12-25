"""Ve bo khau hinh kieu anime cho meo (mieng.png 2x, mieng-1x.png + ban webp): giu nguyen long mom + moi tren cua o 'kin',
ve khoang mieng ben duoi. Mat na alpha, vi tri o khong doi (mieng.json giu nguyen).   python tools/meo_ve_mieng_anime.py [anh xem]"""
import json, os, sys
import cv2, numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sensei-meo', 'clip')
M = json.load(open(os.path.join(D, 'mieng.json'), encoding='utf-8')); O = M['cells']; W, H = 270, 126; K = 6
goc = np.array(Image.open(os.path.join(D, 'mieng.png')).convert('RGBA')).astype(np.float32)
x, y, _, _ = O['kin']; KIN = goc[y:y + H, x:x + W]
nen = cv2.resize(KIN[..., :3], (W * K, H * K), interpolation=cv2.INTER_CUBIC)
xs = np.arange(W * K) / K; X, Y = np.meshgrid(xs, np.arange(H * K) / K)
# mep moi tren (hinh ω) do tren o 'kin'
P = np.array([(50, 38), (62, 45), (78, 53), (95, 56.5), (112, 56), (126, 52.5), (135, 48.5), (144, 52.5), (156, 55), (170, 54), (184, 49.5), (198, 42), (212, 31)], float)
moi = np.interp(xs, P[:, 0], P[:, 1]); moi = cv2.GaussianBlur(moi[None].astype(np.float32), (0, 0), 2.2 * K)[0]
mem = lambda d, r=2.: np.clip(d / r + .5, 0, 1)                    # d > 0 = ben trong (px o 2x)
def tron(a, b, w): return a * (1 - w[..., None]) + np.asarray(b, np.float32) * w[..., None]

def ve(kieu, cx, rong, sau, mu=1.9, luoi=.6):
    """Mieng nho duoi moi hinh ω: long mieng hong dam dan len tren, luoi to, mep mem, khong rang, khong vien gat.
    rong / sau: nua be ngang va do sau; mu: do vuong cua day; kieu 'oval' (o, u): hinh tron rieng, khong bam het moi"""
    u = (X - cx) / rong; tren = moi[None, :] + 0 * Y
    if kieu == 'oval':
        cy = 49 + sau; f = 1 - (np.abs(u) ** mu + np.abs((Y - cy) / sau) ** mu) ** (1 / mu)
        d = np.minimum(f * min(rong, sau), Y - tren + 1); day = 49 + 2 * sau
    else:
        d = np.minimum(np.minimum(Y - tren, (50 + sau * np.clip(1 - np.abs(u) ** mu, 0, 1) ** (1 / mu) - Y) * .8), (1 - np.abs(u)) * rong); day = 50 + sau
    d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 1.6 * K); t = mem(d, 2.0)
    im = nen * (1 - .20 * np.exp(-np.clip(-d, 0, None) / 5) * (1 - t))[..., None]           # bong mem quanh mieng
    im = tron(im, (214, 138, 128), mem(d + 2.6, 3.2) * np.clip((Y - tren) / 6, 0, 1) * .75)   # moi duoi hong nhat
    v = np.clip((Y - 48) / max(day - 48, 1), 0, 1)[..., None]
    im = tron(im, np.array([98, 30, 40], np.float32) * (1 - v) + np.array([176, 72, 78], np.float32) * v, t)
    if luoi:
        ry = (day - 50) * luoi; e = 1 - np.sqrt(((X - cx) / (rong * .74)) ** 2 + ((Y - (day + ry * .12)) / (ry * 1.1)) ** 2)
        w = mem(e * ry, 3.) * mem(d - 1.2, 2.)
        im = tron(im, (238, 132, 136), w); im = tron(im, (255, 186, 184), w * np.clip(e * 1.5 - .3, 0, .6))
        im = tron(im, (206, 96, 104), w * np.clip(1 - np.abs(X - cx) / 2.4, 0, 1) * np.clip(e * 2, 0, 1) * .22)
    im = im * (1 - .38 * np.clip(1 - (Y - tren) / 9, 0, 1) * t)[..., None]                    # bong moi tren
    return cv2.resize(im.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)

HINH = {
    'kin': KIN[..., :3],
    'a': ve('bat', 135, 42, 50, 1.9, .62),
    'e': ve('bat', 135, 43, 31, 1.95, .60),
    'i': ve('bat', 135, 46, 18, 1.9, .60),
    'o': ve('oval', 135, 20, 22, 2.0, .55),
    'u': ve('oval', 135, 12, 11, 2.0, .40),
    'o2': ve('bat', 135, 32, 21, 1.9, .58),
}
def xuat(ten, cells, size, ti):
    a = np.zeros((size[1], size[0], 4), np.uint8)
    for k, im in HINH.items():
        c = np.dstack([im, KIN[..., 3]]); cx, cy, cw, ch = cells[k]
        if ti == 1: c = cv2.resize(c, (cw, ch), interpolation=cv2.INTER_AREA)
        a[cy:cy + ch, cx:cx + cw] = np.clip(c + .5, 0, 255).astype(np.uint8)
    i = Image.fromarray(a, 'RGBA'); i.save(os.path.join(D, ten + '.png'), optimize=True); i.save(os.path.join(D, ten + '.webp'), lossless=True, exact=True, method=6)
    return a
a2 = xuat('mieng', O, M['atlas'], 2); xuat('mieng-1x', M['atlas_1x']['cells'], M['atlas_1x']['atlas'], 1)
if len(sys.argv) > 1:
    al = a2[..., 3:] / 255.; Image.fromarray((a2[..., :3] * al + np.array([225, 150, 70]) * (1 - al)).astype(np.uint8)).resize((870, 826), Image.LANCZOS).save(sys.argv[1])
