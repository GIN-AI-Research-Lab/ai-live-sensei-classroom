"""Do vi tri mom meo tung khung cho clip CAM XUC (vui, buon...) -> <clip>-kin.mp4 (mieng da khep) + <clip>-kin.mieng.json, de meo van nhep mieng theo tieng khi dien.
Cung quy uoc voi 3 clip noi-kin: ref = noi-kin khung 0; f[i] = [tx, ty, s, r, conf, occ, kL, kR]: p = s*R(r)*q + (tx, ty).
Kem "gain" (bu sang / mau theo khung, x1e-3) ngay trong tep.
    python tools/meo_do_mieng.py vui buon ... [--xem THU_MUC]     (--xem: ghep thu o 'a' de nhin bang mat)
"""
import json, sys, os, subprocess
import cv2, numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sensei-meo', 'clip')
TR = 282.0
# Khung giu lai cho ban noi: bo luc gam ha to / tay che mom. Di toi roi di nguoc lai (khong co moi noi, dau va cuoi deu o tu the nghi)
DOAN = {'gian': [*range(359, 203, -1), *range(204, 360)], 'that-vong': [*range(0, 128), *range(127, -1, -1)]}
CHE = {'cui-chao': (44, 138)}       # cam khuat sau khan (cui dau): de nguyen hinh goc, khong ve mieng
MAT_NA_NHO = {'suy-nghi'}      # tay chong cam sat mieng: chi va dung vung atlas
META = json.load(open(os.path.join(D, 'mieng.json'), encoding='utf-8'))
AX, AY = META['anchor']; CW, CH = META['size']

def doc(ten):
    c = cv2.VideoCapture(os.path.join(D, ten + '.mp4')); ra = []
    while True:
        ok, k = c.read()
        if not ok: return ra
        ra.append(k)

def o_atlas(ten):
    a = cv2.imread(os.path.join(D, 'mieng-1x.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    x, y, w, h = META['atlas_1x']['cells'][ten]
    return a[y:y + h, x:x + w]

REF = doc('noi-kin')[0]; REFG = cv2.cvtColor(REF, cv2.COLOR_BGR2GRAY)
# Diem bam: mui, song mui, ma tren, tran (khong lay mieng / cam: luon cu dong; mat bi RANSAC loai khi chop)
MN = np.zeros(REFG.shape, np.uint8)
cv2.ellipse(MN, (284, 205), (95, 62), 0, 0, 360, 255, -1)
cv2.ellipse(MN, (284, 246), (30, 16), 0, 0, 360, 255, -1)
P0 = cv2.goodFeaturesToTrack(REFG, 260, .004, 5, mask=MN, blockSize=5).astype(np.float32)
GAN_MUI = np.exp(-((P0[:, 0, 0] - 284) ** 2 + (P0[:, 0, 1] - 246) ** 2) / (2 * 45 ** 2))

def dong_dang(a, b, w):
    """Dong dang co trong so a -> b"""
    w = w / w.sum(); ca = (a * w[:, None]).sum(0); cb = (b * w[:, None]).sum(0); x = a - ca; y = b - cb
    c = (w * (x * y).sum(1)).sum(); d = (w * (x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0])).sum(); n = (w * (x * x).sum(1)).sum()
    A = np.array([[c, -d], [d, c]]) / n
    return A, cb - A @ ca

def ncc(a, b, m):
    a = a[m].astype(np.float32); b = b[m].astype(np.float32); a -= a.mean(); b -= b.mean()
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-6))

def muot(x, s=2.0):
    r = int(3 * s); k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s)); k /= k.sum()
    return np.convolve(np.pad(x, r, mode='edge'), k, 'valid')

# Va khep mieng: long mom + cam cua khung tham chieu, hoa mau vao khung (Poisson). Mat na rong hon atlas de phu het mieng cuoi to
MVA = np.zeros((494, 540), np.uint8)
cv2.fillPoly(MVA, [np.array([[284, 259], [262, 256], [240, 256], [222, 261], [206, 270], [199, 284], [206, 302], [230, 316], [262, 323],
                             [284, 325], [308, 323], [338, 315], [360, 300], [370, 282], [366, 268], [352, 259], [330, 254], [306, 256]], np.int32)], 255)

def ma(t):
    a, b = t[2] * np.cos(t[3]), t[2] * np.sin(t[3])
    return np.array([[a, -b, t[0]], [b, a, t[1]]], np.float32)

def va(k, m, nho=False):
    n = cv2.warpAffine(REF, m, (540, 494), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    mm = cv2.warpAffine((al > .35).astype(np.uint8) * 255 if nho else MVA, m, (540, 494)); mm = np.where(mm > 127, 255, 0).astype(np.uint8)
    x, y, w, h = cv2.boundingRect(mm)
    if w < 20 or x < 2 or y < 2 or x + w > 537 or y + h > 491: return k
    r = cv2.seamlessClone(n, k, mm, (x + w // 2, y + h // 2), cv2.NORMAL_CLONE)
    return r

yy, xx = np.mgrid[0:494, 0:540].astype(np.float32)
MUI = ((xx - 284) / 30) ** 2 + ((yy - 246) / 15) ** 2 < 1          # mui: kiem khop
al = np.zeros((494, 540), np.float32); al[AY:AY + CH, AX:AX + CW] = o_atlas('kin')[..., 3]
VIEN = (cv2.dilate(al, np.ones((9, 9))) > .5) & (al < .9) & (yy > 262)   # vien mat na: so mau de bu sang, do bi che
VT = VIEN & (xx < 262); VP = VIEN & (xx > 306)

def chay(ten, xem):
    K = doc(ten); n = len(K); T = np.zeros((n, 4)); conf = np.zeros(n); G = np.zeros((n, 3)); che = np.zeros(n)
    A = np.eye(2); t = np.zeros(2); truoc = REFG
    ptruoc = P0.copy()
    for i, k in enumerate(K):
        g = cv2.cvtColor(k, cv2.COLOR_BGR2GRAY)
        doan = (P0[:, 0] @ A.T + t).astype(np.float32)[:, None]
        # buoc 1: di tu khung truoc (chuyen dong nho); buoc 2: khoa lai theo khung tham chieu cho khoi troi
        if i:
            q, s1, _ = cv2.calcOpticalFlowPyrLK(truoc, g, doan, None, winSize=(21, 21), maxLevel=4)
            ok = s1[:, 0] > 0
            M, inl = cv2.estimateAffinePartial2D(P0[ok, 0], q[ok, 0], ransacReprojThreshold=3)
            if M is not None: A, t = M[:, :2], M[:, 2]
        W = cv2.warpAffine(g, np.hstack([A, t[:, None]]).astype(np.float32), (540, 494), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
        q, s1, e = cv2.calcOpticalFlowPyrLK(REFG, W, P0, P0.copy(), winSize=(25, 25), maxLevel=2, flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
        r, s2, _ = cv2.calcOpticalFlowPyrLK(W, REFG, q, None, winSize=(25, 25), maxLevel=2)
        d = np.linalg.norm((r - P0)[:, 0], axis=1); lech = np.linalg.norm((q - P0)[:, 0], axis=1)
        ok = (s1[:, 0] > 0) & (s2[:, 0] > 0) & (d < .8) & (lech < 14)
        if ok.sum() >= 12:
            M, inl = cv2.estimateAffinePartial2D(P0[ok, 0], q[ok, 0], ransacReprojThreshold=2.5)
            if M is not None:
                inl = inl[:, 0] > 0
                if inl.sum() >= 10:
                    a2, t2 = dong_dang(P0[ok, 0][inl], q[ok, 0][inl], GAN_MUI[ok][inl] + .06)
                    t = A @ t2 + t; A = A @ a2
        s = np.hypot(A[0, 0], A[1, 0]); T[i] = [t[0], t[1], s, np.arctan2(A[1, 0], A[0, 0])]
        W3 = cv2.warpAffine(k, np.hstack([A, t[:, None]]).astype(np.float32), (540, 494), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP).astype(np.float32)
        # khoa mui: so mau mui trong +-28 px, ve dung cho neu lech
        Wg = cv2.cvtColor(W3.astype(np.uint8), cv2.COLOR_BGR2GRAY)
        R = cv2.matchTemplate(Wg[226 - 24:264 + 24, 252 - 28:316 + 28], REFG[226:264, 252:316], cv2.TM_CCOEFF_NORMED)
        phat = np.hypot(*np.meshgrid(np.arange(-28, 29), np.arange(-24, 25))) * .006
        _, _, _, (mx, my) = cv2.minMaxLoc((R - phat).astype(np.float32)); conf[i] = R[my, mx]
        if R[my, mx] > .55: T[i, :2] = t + A @ np.array([mx - 28, my - 24], np.float64)
        # che: mau vien lech han (chan / do / nen xanh lot vao)
        for v in (VT, VP):
            x = W3[v]; la = (np.abs(x - REF[v].astype(np.float32) * np.median(x / np.maximum(REF[v], 1), 0)).max(1) > 70).mean()
            che[i] = max(che[i], la)
        truoc = g
    # vuot muot
    for j in range(4): T[:, j] = muot(T[:, j], 1.2)
    occ = np.where(conf < .5, 1.0, 0.0)
    if ten in CHE: occ[CHE[ten][0]:CHE[ten][1]] = 1
    occ = cv2.dilate(occ[:, None].astype(np.float32), np.ones((7, 1)))[:, 0]
    V = [k if occ[i] else va(k, ma(T[i]), ten in MAT_NA_NHO) for i, k in enumerate(K)]
    # bu sang: vien mat na cua khung DA VA so voi khung tham chieu
    for i, k in enumerate(V):
        W3 = cv2.warpAffine(k, ma(T[i]), (540, 494), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP).astype(np.float32)
        G[i] = np.mean([np.median(W3[v], 0) / np.maximum(np.median(REF[v].astype(np.float32), 0), 1) for v in (VT, VP)], 0)[::-1]
    G = np.stack([muot(np.clip(G[:, j], .8, 1.08), 3) for j in range(3)], 1)
    if ten in DOAN:
        ds = DOAN[ten]; V = [V[i] for i in ds]
        K = [K[i] for i in ds]; T, G, occ, conf, che = T[ds], G[ds], occ[ds], conf[ds], che[ds]; n = len(ds)
    ra = os.path.join(D, ten + '-kin.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', '540x494', '-r', '60', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', ra], stdin=subprocess.PIPE)
    for v in V: ff.stdin.write(v.tobytes())
    ff.stdin.close(); ff.wait()
    f = [[round(T[i, 0], 2), round(T[i, 1], 2), round(T[i, 2], 4), round(T[i, 3], 4), round(float(np.clip(conf[i], 0, 1)), 2), int(occ[i]), 1, 1] for i in range(n)]
    ga = {c: [int(round((G[i, j] - 1) * 1000)) for i in range(n)] for j, c in enumerate('rgb')}
    ga['gx'] = [0] * n; ga['gy'] = [0] * n
    json.dump({'clip': ten + '-kin', 'khung': n, 'truc': TR, 'f': f, 'gain': ga}, open(os.path.join(D, ten + '-kin.mieng.json'), 'w'), separators=(',', ':'))
    print(f"{ten}: {n} khung, conf p10 {np.percentile(conf, 10):.2f} min {conf.min():.2f}, che {occ.mean() * 100:.0f}% khung, s {T[:, 2].min():.2f}-{T[:, 2].max():.2f}, gain {G.min():.2f}-{G.max():.2f}", flush=True)
    if xem:
        oa, ok_ = o_atlas('a'), o_atlas('kin'); hang = []
        for i in range(0, n, max(1, n // 12)):
            k = K[i].astype(np.float32) / 255; v = V[i].astype(np.float32) / 255; c = np.zeros((494, 540, 4), np.float32)
            c[AY:AY + CH, AX:AX + CW] = oa; c[..., :3] *= c[..., 3:] * G[i][::-1]
            a, b = T[i, 2] * np.cos(T[i, 3]), T[i, 2] * np.sin(T[i, 3])
            w = cv2.warpAffine(c, np.array([[a, -b, T[i, 0]], [b, a, T[i, 1]]], np.float32), (540, 494)); h = 0 if occ[i] else 1
            r = w[..., :3] * h + v * (1 - w[..., 3:] * h)
            x0 = int(np.clip(T[i, 0] + 284 * a - 246 * b - 130, 0, 280)); y0 = int(np.clip(T[i, 1] + 246 * a + 284 * b - 130, 0, 274))
            o3 = [z[y0:y0 + 220, x0:x0 + 260].copy() for z in (k, v, r)]
            cv2.putText(o3[0], f'{i} {conf[i]:.2f} {che[i]:.2f}', (4, 16), 0, .5, (1, 1, 1), 1); hang.append(np.hstack(o3))
        hang = hang[:12]; luoi = np.vstack([np.hstack(hang[j:j + 3]) for j in range(0, 12, 3)])
        cv2.imwrite(os.path.join(xem, 'mieng-' + ten + '.jpg'), (np.clip(cv2.resize(luoi, None, fx=.7, fy=.7, interpolation=cv2.INTER_AREA), 0, 1) * 255).astype(np.uint8))

a = sys.argv[1:]; xem = None
if '--xem' in a: i = a.index('--xem'); xem = a[i + 1]; del a[i:i + 2]
for t in a: chay(t, xem)
