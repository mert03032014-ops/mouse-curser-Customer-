"""Piksel art Hatsune Miku imleç paketi (hayran işi, ticari değil).

48x48 mantıksal piksel tuval. Her parça ayrı çizilir, kendi 1px koyu kenarını alır,
sonra sırayla üst üste konur.
"""
import math
from PIL import Image

W = H = 48

P = {
    'O': (27, 34, 44, 255),      # kenar çizgisi
    'a': (57, 197, 187, 255),    # ok / saç turkuaz
    'A': (143, 240, 230, 255),   # açık turkuaz
    'd': (28, 140, 132, 255),    # koyu turkuaz
    's': (255, 226, 207, 255),   # ten
    'S': (240, 190, 165, 255),   # ten gölge
    'e': (16, 110, 104, 255),    # göz
    'w': (255, 255, 255, 255),
    'g': (204, 212, 218, 255),   # gri üst
    'G': (152, 165, 174, 255),   # gri gölge
    'k': (43, 48, 54, 255),      # siyah
    'K': (72, 80, 90, 255),      # siyah açık
    'p': (255, 79, 123, 255),    # pembe
    'b': (255, 150, 175, 255),   # yanak
    'r': (86, 176, 240, 255),    # ok mavi
    'R': (180, 228, 255, 255),   # ok parlama
    'D': (46, 118, 196, 255),    # ok gölge
}


class Layer:
    def __init__(self):
        self.px = {}

    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < W and 0 <= y < H:
            self.px[(x, y)] = c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def ellipse(self, cx, cy, rx, ry, c):
        for y in range(H):
            for x in range(W):
                if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1:
                    self.set(x, y, c)

    def poly(self, pts, c):
        for y in range(H):
            for x in range(W):
                if inside(x + .5, y + .5, pts):
                    self.set(x, y, c)

    def outline(self, c='O'):
        """Şeklin kendi sınır piksellerini koyu yap (içeri doğru 1px)."""
        edge = [(x, y) for (x, y) in self.px
                if any((x + dx, y + dy) not in self.px for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        for p in edge:
            self.px[p] = c
        return self


def inside(x, y, pts):
    n, r = len(pts), False
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            r = not r
        j = i
    return r


def compose(layers):
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for L in layers:
        for (x, y), c in L.px.items():
            img.putpixel((x, y), P[c])
    return img


# ---------------- elle çizilmiş sprite'lar ----------------

HEAD = [  # 20 genişlik; sütun 0 = x 16, satır 0 = y 1
    "......OOOOOOOO......",
    "....OOaaaaaaaaOO....",
    "...OaaAAAaaAAAaaO...",
    "..OaaAAaaaaaaAAaaO..",
    "..OaaaaaaOOaaaaaaO..",
    ".OaaaaaaOssOaaaaaaO.",
    ".OaaaaaOssssOaaaaaO.",
    ".OaaOaOssssssOaOaaO.",
    ".OaaOOssssssssOOaaO.",
    ".OaaOOOOssssOOOOaaO.",
    ".OaaOweessssweeOaaO.",
    ".OaaOeeesssseeeOaaO.",
    ".OaaOaAassssaAaOaaO.",
    ".OaaObsssOOsssbOaaO.",
    ".OaaOssssssssssOaaO.",
    ".OaaaOOssssssOOaaaO.",
    ".OaaaaaOOOOOOaaaaaO.",
    ".OaaO..........OaaO.",
    "..OaO..........OaO..",
    "...O............O...",
]
HEAD_X, HEAD_Y = 16, 1

BODY = [  # 16 genişlik; sütun 0 = x 18, satır 0 = y 18
    "....OOOssOOO....",
    "..OsOggaaggOsO..",
    ".OkkOggaaggOkkO.",
    ".OkkOggaaggOkkO.",
    "OkkkOgaaaagOkkkO",
    "OaaaOggaaggOaaaO",
    "OssOkkkkkkkkOssO",
    ".OOkkKkkKkkKkOO.",
    "..OaaaaaaaaaaO..",
    "..OOOOOOOOOOOO..",
]
BODY_X, BODY_Y = 18, 18


def sprite(rows, x0, y0, skip='.'):
    L = Layer()
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c != skip:
                L.set(x0 + i, y0 + j, c)
    return L


def check():
    for name, rows, w in (('HEAD', HEAD, 20), ('BODY', BODY, 16)):
        for j, r in enumerate(rows):
            assert len(r) == w, f'{name} satır {j}: {len(r)} != {w}: {r!r}'


# ---------------- prosedürel parçalar ----------------

def arrow():
    L = Layer()
    L.poly([(0, 0), (0, 38), (9, 30), (14, 40), (18, 38), (13, 28), (26, 28)], 'r')
    L.outline()
    for y in range(4, 33):
        if L.px.get((2, y)) == 'r':
            L.set(2, y, 'R')
    for y in range(6, 26):
        if L.px.get((3, y)) == 'r':
            L.set(3, y, 'R')
    for (x, y), c in list(L.px.items()):
        if c == 'r' and L.px.get((x + 1, y)) == 'O' and x > 4 and y < 28:
            L.set(x, y, 'D')
    return L


def twin_tail(side, sway):
    """Tokadan aşağı akan kuyruk. side=-1 sol, +1 sağ."""
    L = Layer()
    x0 = 15 if side < 0 else 36
    centers = []
    for y in range(4, 45):
        t = (y - 4) / 40
        off = side * 3 * math.sin(min(1, t * 2.2) * math.pi / 2) + sway * t * t
        w = 2.6 - 1.4 * t
        xc = x0 + off
        centers.append((xc, y))
        for x in range(int(round(xc - w)), int(round(xc + w)) + 1):
            L.set(x, y, 'a')
    L.outline()
    for xc, y in centers:
        xl = int(round(xc - side * 0.8))
        if L.px.get((xl, y)) == 'a' and 6 < y < 38:
            L.set(xl, y, 'A')
        xr = int(round(xc + side * 1.2))
        if L.px.get((xr, y)) == 'a' and y > 12:
            L.set(xr, y, 'd')
    return L


def hair_ties():
    L = Layer()
    for x0 in (13, 36):
        L.rect(x0, 2, x0 + 2, 6, 'k')
        L.outline()
        for x in range(x0, x0 + 3):
            L.set(x, 3, 'p'); L.set(x, 5, 'p')
    return L


def headset():
    L = Layer()
    for x0 in (15, 35):
        L.rect(x0, 9, x0 + 1, 13, 'k')
        L.set(x0, 11, 'A'); L.set(x0 + 1, 11, 'A')
    return L


def legs(swing):
    out = []
    for i, x in enumerate((23, 27)):
        s = swing if i == 0 else -swing
        dx = int(round(s))
        L = Layer()
        L.rect(x, 28, x + 1, 28, 's')
        L.rect(x, 29, x + 1, 29, 'a')
        L.rect(x, 30, x + 1, 30, 'k')
        L.rect(x + dx, 31, x + 1 + dx, 33, 'k')
        L.rect(x + dx - (1 if i == 0 else 0), 34, x + 1 + dx + (1 if i == 1 else 0), 34, 'k')
        L.outline()
        # outline() üst satırı da koyu yaptı; ten ve turkuaz şeridi geri koy
        L.set(x, 28, 's'); L.set(x + 1, 28, 's')
        out.append(L)
    return out


def face_overrides(blink=False, mouth='smile'):
    L = Layer()
    ex = [(HEAD_X + 5, HEAD_Y + 10), (HEAD_X + 12, HEAD_Y + 10)]
    if blink:
        for x, y in ex:
            for dx in range(3):
                L.set(x + dx, y, 's'); L.set(x + dx, y + 1, 'O'); L.set(x + dx, y + 2, 's')
    mx, my = HEAD_X + 9, HEAD_Y + 13
    if mouth == 'open':
        L.set(mx, my, 'O'); L.set(mx + 1, my, 'O'); L.set(mx, my + 1, 'p'); L.set(mx + 1, my + 1, 'p')
    elif mouth == 'sing':
        L.set(mx, my, 'p'); L.set(mx + 1, my, 'p'); L.set(mx, my + 1, 'p'); L.set(mx + 1, my + 1, 'p')
        L.set(mx - 1, my, 'O'); L.set(mx + 2, my, 'O')
    return L


def normal_frame(t, tail_front=False):
    swing = math.sin(t * 2 * math.pi * 0.5) * 1.0
    sway = math.sin(t * 2 * math.pi * 0.5 - 0.7) * 1.2
    blink = (t % 3.5) < 0.12
    back = [arrow(), twin_tail(-1, -sway)] if tail_front else [twin_tail(-1, -sway), arrow()]
    layers = [*back, twin_tail(1, sway), *legs(swing),
              sprite(BODY, BODY_X, BODY_Y), sprite(HEAD, HEAD_X, HEAD_Y),
              face_overrides(blink), headset(), hair_ties()]
    return compose(layers)


check()

if __name__ == '__main__':
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else 'frame.png'
    normal_frame(0.3).save(out)
