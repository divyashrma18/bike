"""Raw Kling images in assets-src/ -> web-ready public/stills/ and public/custom/.

Engine: registers the cold still onto the hot one so the page can heat it live.
Customiser: registers each option onto the base bike, then keeps only the parts
that changed, as transparent layers. Layers stack, so options combine freely.
Run: python3 tools/assets.py
"""
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC, PUB = ROOT / "assets-src", ROOT / "public"
W, H = 2240, 1260


def load(name):
    img = cv2.imread(str(SRC / f"{name}.png")).astype(np.float32) / 255
    h, w = img.shape[:2]
    nh = round(w * 9 / 16)
    if nh <= h:
        t = (h - nh) // 2
        img = img[t:t + nh]
    else:
        nw = round(h * 16 / 9)
        l = (w - nw) // 2
        img = img[:, l:l + nw]
    return cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)


def edges(img, s=0.45):
    g = cv2.cvtColor(cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    g = cv2.GaussianBlur(np.sqrt(g), (0, 0), 1.2)
    m = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
    return np.minimum(m / (m.std() * 4), 1).astype(np.float32)


def register(ref, img, s=0.45):
    warp = np.eye(2, 3, dtype=np.float32)
    a, b = edges(ref), edges(img)
    for blur in (31, 11, 5):
        score, warp = cv2.findTransformECC(
            a, b, warp, cv2.MOTION_AFFINE,
            (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, blur)
    warp[:, 2] /= s
    print("  ecc %.3f" % score)
    return cv2.warpAffine(img, warp, (W, H), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REPLICATE).clip(0, 1)


def region(polys=(), circles=(), feather=6):
    """Shapes are given in a 1300 x 731 view of the frame."""
    k = W / 1300
    m = np.zeros((H, W), np.float32)
    for p in polys:
        cv2.fillPoly(m, [np.round(np.array(p) * k).astype(np.int32)], 1.0)
    for x, y, r in circles:
        cv2.circle(m, (round(x * k), round(y * k)), round(r * k), 1.0, -1)
    return cv2.GaussianBlur(m, (0, 0), feather)


def layer(base, img, reg, lo=0.05, hi=0.13, grow=9):
    d = np.abs(cv2.GaussianBlur(img, (0, 0), 1.5) - cv2.GaussianBlur(base, (0, 0), 1.5)).max(axis=2)
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow))
    a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    a = cv2.dilate(cv2.morphologyEx(a, cv2.MORPH_OPEN, ker), ker)
    return cv2.GaussianBlur(a, (0, 0), 2.0) * reg


def save(rel, img, alpha=None, q=84):
    p = PUB / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    out = (img.clip(0, 1) * 255).round().astype(np.uint8)
    if alpha is not None:
        a = (alpha.clip(0, 1) * 255).round().astype(np.uint8)
        out[a == 0] = 0
        out = np.dstack([out, a])
    cv2.imwrite(str(p), out, [cv2.IMWRITE_WEBP_QUALITY, q])
    print(rel, p.stat().st_size // 1024, "KB")


TANK = [(622, 280), (622, 245), (700, 195), (770, 158), (848, 185), (848, 280)]
REAR = [(222, 300), (222, 255), (340, 215), (440, 222), (530, 330), (480, 368), (400, 320)]
FRONT = [(872, 400), (872, 330), (960, 270), (1095, 270), (1095, 310), (965, 335), (915, 400)]
SEAT = [(325, 262), (325, 212), (450, 205), (520, 250), (640, 232), (640, 275), (520, 312), (440, 305)]
WHEELS = [(312, 430, 134), (1037, 430, 134)]

if __name__ == "__main__":
    hot = load("hot_a")
    save("stills/engine_hot.webp", hot)
    save("stills/engine_cold.webp", register(hot, load("eng_b")))
    save("stills/reveal.webp", load("rev_b"))

    base = load("fb_b")
    save("custom/base.webp", base, q=88)
    opts = {n: register(base, load(f"o_{n}")) for n in ("red", "steel", "spoke", "black", "tan")}
    paint = region([TANK, REAR, FRONT])
    save("custom/paint-ember.webp", opts["red"], layer(base, opts["red"], paint))
    save("custom/paint-steel.webp", opts["steel"], layer(base, opts["steel"], paint))
    save("custom/wheels-laced.webp", opts["spoke"], layer(base, opts["spoke"], region(circles=WHEELS)))
    whole = region([[(200, 40), (1120, 40), (1120, 580), (200, 580)]])
    save("custom/finish-black.webp", opts["black"], layer(base, opts["black"], whole, 0.09, 0.18))
    save("custom/seat-tan.webp", opts["tan"], layer(base, opts["tan"], region([SEAT])))
