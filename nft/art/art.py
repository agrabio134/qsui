"""Entangled Pairs: the full art set.

1,111 pairs. Every pair is two pieces (A spin up, B spin down) in opposite colours, and every
piece has two looks: observed, and quantum safe. One sealed picture is shared by all.

  python3 art.py manifest          write manifest.json + traits.bin (what goes on chain)
  python3 art.py sheet             sample sheet for review
  python3 art.py render [from to]  render the pictures into out/
"""
import json, math, random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

HERE = Path(__file__).parent
N = 64
CX, CY = 32, 25
SEED = 1111
PAIRS = 1111


def pal(bg0, bg1, line, hot, c0, c1, c2, grid):
    return dict(bg0=bg0, bg1=bg1, line=line, hot=hot, c0=c0, c1=c1, c2=c2, grid=grid)


P = {
    'Cyan': pal((4, 8, 34), (8, 22, 78), (120, 225, 255), (225, 250, 255), (6, 30, 120), (20, 88, 230), (70, 160, 255), (40, 110, 255)),
    'Magenta': pal((20, 4, 36), (58, 10, 84), (255, 130, 235), (255, 232, 252), (86, 10, 110), (190, 40, 210), (250, 120, 240), (200, 60, 255)),
    'Green': pal((3, 20, 16), (6, 56, 44), (120, 255, 190), (228, 255, 240), (4, 80, 50), (20, 190, 120), (120, 250, 180), (30, 200, 130)),
    'Orange': pal((30, 10, 4), (84, 30, 8), (255, 170, 100), (255, 240, 225), (120, 40, 6), (240, 110, 30), (255, 180, 110), (255, 120, 40)),
    'Violet': pal((12, 6, 38), (36, 18, 96), (180, 150, 255), (240, 232, 255), (50, 24, 140), (120, 80, 240), (180, 150, 255), (120, 80, 255)),
    'Lime': pal((22, 22, 4), (64, 62, 8), (240, 240, 110), (255, 255, 230), (110, 104, 6), (220, 210, 40), (250, 245, 140), (230, 220, 50)),
    'Ice': pal((6, 14, 30), (20, 44, 80), (200, 235, 255), (255, 255, 255), (40, 80, 130), (140, 190, 235), (220, 240, 255), (120, 180, 240)),
    'Red': pal((30, 4, 8), (84, 10, 20), (255, 120, 130), (255, 235, 238), (120, 8, 24), (230, 40, 60), (255, 130, 140), (255, 50, 80)),
}
GOLD = pal((6, 8, 30), (16, 26, 80), (255, 222, 130), (255, 252, 230), (120, 70, 8), (238, 170, 40), (255, 228, 140), (255, 190, 60))
GREY = pal((5, 8, 24), (10, 18, 48), (96, 120, 170), (170, 190, 230), (18, 28, 60), (34, 50, 96), (62, 84, 140), (40, 60, 120))

# trait tables: the order here is the index stored on chain, so never reorder after launch
STRUCTURES = ['Atom', 'Cage', 'Crowned Rings', 'Tesseract', 'Helix', 'Pulsar', 'Broken Orbit', 'Twin Core', 'The Hole', 'The Box']
S_WEIGHT = [22, 16, 14, 13, 12, 10, 8, 5]
CORES = ['Sphere', 'Diamond', 'Cube', 'Ring', 'None']
C_WEIGHT = [40, 28, 22, 10]
SCENES = ['Grid', 'Skyline', 'Range', 'Sea', 'Deep Space', 'Void']
SC_WEIGHT = [26, 20, 18, 16, 12, 8]
COLORS = [('Cyan', 'Magenta'), ('Green', 'Orange'), ('Violet', 'Lime'), ('Ice', 'Red'), ('Cyan', 'Orange'), ('Magenta', 'Green'),
          ('Violet', 'Ice'), ('Red', 'Cyan'), ('Lime', 'Magenta'), ('Green', 'Violet'), ('Orange', 'Ice'), ('Red', 'Lime')]
RARE_HOLE, RARE_BOX = 8, 9
RARES = [(RARE_HOLE, c) for c in (10, 0, 2, 5, 7)] + [(RARE_BOX, c) for c in (9, 4, 3, 8, 6)]


def put(px, x, y, c):
    if 0 <= x < N and 0 <= y < N:
        px[x, y] = c


# ---------------- scenes ----------------
def base(p, seed):
    im = Image.new('RGB', (N, N)); px = im.load()
    for y in range(N):
        for x in range(N):
            k = max(0.0, 1 - math.hypot(x - 32, y - 28) / 40) * 0.9
            px[x, y] = tuple(int(p['bg0'][i] + (p['bg1'][i] - p['bg0'][i]) * k) for i in range(3))
    return im


def stars(im, p, seed, n, ymax=N):
    px = im.load(); r = random.Random(seed)
    for _ in range(n):
        put(px, r.randrange(N), r.randrange(ymax), p['hot'] if r.random() < 0.33 else p['line'])


def scene_grid(p, seed):
    im = base(p, seed); stars(im, p, seed, 26, 46); d = ImageDraw.Draw(im)
    for y in (50, 53, 57, 62):
        d.line([(0, y), (N, y)], fill=p['grid'])
    for vx in range(-40, 105, 12):
        d.line([(32 + (vx - 32) * 0.35, 50), (vx, 63)], fill=p['grid'])
    return im


def scene_city(p, seed):
    im = base(p, seed); stars(im, p, seed, 40, 46); d = ImageDraw.Draw(im); px = im.load()
    r = random.Random(seed * 3 + 1); x = 0
    while x < N:
        w = r.randrange(4, 9); h = r.randrange(7, 17)
        d.rectangle([x, 63 - h, x + w - 1, 63], fill=p['c0'])
        d.line([(x, 63 - h), (x + w - 1, 63 - h)], fill=p['c1'])
        for yy in range(63 - h + 2, 63, 3):
            for xx in range(x + 1, x + w - 1, 2):
                if r.random() < 0.45:
                    put(px, xx, yy, p['hot'] if r.random() < 0.4 else p['line'])
        x += w + 1
    return im


def scene_mountain(p, seed):
    im = base(p, seed); stars(im, p, seed, 44, 40); d = ImageDraw.Draw(im)
    r = random.Random(seed * 11 + 2)
    mx = r.choice((6, 47))
    d.ellipse([mx, 4, mx + 9, 13], fill=p['hot']); d.ellipse([mx + 3, 3, mx + 11, 11], fill=p['bg0'])
    def ridge(y0, amp, step):
        pts = [(0, 63), (0, y0)]; x = 0; up = True
        while x < 63:
            x = min(63, x + r.randrange(step - 3, step + 4)); pts.append((x, y0 - (r.randrange(4, amp) if up else 0) + r.randrange(0, 3))); up = not up
        return pts + [(63, 63)]
    d.polygon(ridge(50, 12, 10), fill=p['bg1'], outline=p['c1'])
    d.polygon(ridge(57, 8, 11), fill=p['c0'], outline=p['line'])
    return im


def scene_ocean(p, seed):
    im = base(p, seed); stars(im, p, seed, 24, 40); d = ImageDraw.Draw(im)
    d.ellipse([18, 34, 46, 62], fill=p['c2'])
    for yy in (41, 45, 48):
        d.line([(18, yy), (46, yy)], fill=p['bg1'])
    d.rectangle([0, 50, 63, 63], fill=p['bg0'])
    r = random.Random(seed * 5 + 3)
    for yy in range(51, 64, 2):
        x = r.randrange(0, 5)
        while x < N:
            w = r.randrange(3, 9)
            d.line([(x, yy), (min(63, x + w), yy)], fill=p['grid'] if yy % 4 else p['line'])
            x += w + r.randrange(2, 7)
    return im


def scene_space(p, seed):
    im = base(p, seed); stars(im, p, seed, 70); d = ImageDraw.Draw(im); px = im.load()
    r = random.Random(seed * 5 + 4)
    for _ in range(140):
        t = r.random()
        put(px, int(t * 64 + r.gauss(0, 4)), int(58 - t * 50 + r.gauss(0, 4)), p['c0'] if r.random() < 0.6 else p['c1'])
    left = r.random() < 0.5
    x0 = -6 if left else 44
    d.ellipse([x0, 46, x0 + 26, 72], fill=p['c0'], outline=p['c1'])
    d.line([(x0 + 4, 53), (x0 + 22, 50)], fill=p['c1']); d.line([(x0 + 2, 58), (x0 + 25, 55)], fill=p['c2'])
    return im


def scene_void(p, seed):
    im = base(p, seed); stars(im, p, seed, 46); px = im.load()
    r = random.Random(seed * 13 + 5)
    for _ in range(3):  # shooting stars
        x, y, n = r.randrange(6, 58), r.randrange(44, 60), r.randrange(4, 8)
        for k in range(n):
            put(px, x + k, y - k // 2, p['hot'] if k == n - 1 else p['c2'])
    return im


SCENE_FN = [scene_grid, scene_city, scene_mountain, scene_ocean, scene_space, scene_void]


# ---------------- cores ----------------
def arrow(im, cx, cy, up, col=(255, 255, 255), small=False):
    d = ImageDraw.Draw(im); s = -1 if up else 1; h = 3 if small else 4
    d.rectangle([cx - 1, cy - h, cx, cy + h], fill=col)
    tip = cy + (h + 1) * s
    for i in range(h):
        d.rectangle([cx - 1 - i, tip - s * (i + 1), cx + i, tip - s * (i + 1)], fill=col)
    d.rectangle([cx - 1, tip, cx, tip], fill=col)


def core_sphere(im, p, cx, cy, r):
    px = im.load()
    for y in range(cy - r - 1, cy + r + 2):
        for x in range(cx - r - 1, cx + r + 2):
            dd = math.hypot(x - cx, y - cy)
            if dd <= r + 0.5:
                h = math.hypot(x - (cx - r * 0.35), y - (cy - r * 0.4))
                put(px, x, y, p['c0'] if dd > r - 1.2 else (p['c2'] if h < r * 0.55 else p['c1']))


def core_diamond(im, p, cx, cy, r):
    px = im.load(); r += 1
    for y in range(cy - r, cy + r + 1):
        for x in range(cx - r, cx + r + 1):
            dd = abs(x - cx) + abs(y - cy)
            if dd <= r:
                put(px, x, y, p['c0'] if dd > r - 1.5 else (p['c2'] if (x - cx) + (y - cy) < -r * 0.3 else p['c1']))


def core_cube(im, p, cx, cy, r):
    d = ImageDraw.Draw(im); r -= 1
    d.rectangle([cx - r, cy - r, cx + r, cy + r], fill=p['c1'], outline=p['c0'])
    d.polygon([(cx - r + 1, cy - r + 1), (cx + r - 1, cy - r + 1), (cx - r + 1, cy + r - 1)], fill=p['c2'])


def core_ring(im, p, cx, cy, r):
    d = ImageDraw.Draw(im)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=p['bg0'], outline=p['hot'])
    d.ellipse([cx - r + 1, cy - r + 1, cx + r - 1, cy + r - 1], outline=p['c2'])
    d.ellipse([cx - r + 2, cy - r + 2, cx + r - 2, cy + r - 2], outline=p['c1'])


CORE_FN = [core_sphere, core_diamond, core_cube, core_ring]


# ---------------- structures ----------------
def orbit(cx, cy, a, b, deg, steps=240):
    th = math.radians(deg); out = []
    for i in range(steps):
        t = 2 * math.pi * i / steps; x, y = a * math.cos(t), b * math.sin(t)
        out.append((round(cx + x * math.cos(th) - y * math.sin(th)), round(cy + x * math.sin(th) + y * math.cos(th))))
    return out


def hexa(r, n=6, rot=30):
    return [(CX + r * math.cos(math.radians(360 / n * k + rot)), CY + r * math.sin(math.radians(360 / n * k + rot))) for k in range(n)]


def st_atom(im, p, core, up, mirror, seed):
    px = im.load()
    for i, deg in enumerate((0, 60, 120)):
        pts = orbit(CX, CY, 24, 8, -deg if mirror else deg)
        for (x, y) in pts:
            put(px, x, y, p['line'])
        ex, ey = pts[(40 + i * 67) % len(pts)]
        for dx in (0, 1):
            for dy in (0, 1):
                put(px, ex + dx, ey + dy, p['hot'])
    core(im, p, CX, CY, 9); arrow(im, CX, CY, up)


def st_cage(im, p, core, up, mirror, seed):
    d = ImageDraw.Draw(im); o, i = hexa(21), hexa(13)
    d.polygon(o, outline=p['line']); d.polygon(i, outline=p['c2'])
    for a, b in zip(o, i):
        d.line([a, b], fill=p['line'])
    for v in o:
        d.rectangle([v[0] - 1, v[1] - 1, v[0] + 1, v[1] + 1], fill=p['hot'])
    core(im, p, CX, CY, 8); arrow(im, CX, CY, up)


def st_rings(im, p, core, up, mirror, seed):
    px = im.load(); tilt = 22 if mirror else -22
    allp = [orbit(CX, CY, a, b, tilt) for a, b in ((27, 8), (22, 6), (17, 4))]
    cols = (p['c1'], p['line'], p['hot'])
    for pts, col in zip(allp, cols):
        for (x, y) in pts:
            put(px, x, y, col)
    core(im, p, CX, CY, 9)
    for pts, col in zip(allp, cols):
        for (x, y) in pts[:len(pts) // 2]:
            put(px, x, y, col)
    d = ImageDraw.Draw(im)
    for dx, h in ((-6, 5), (0, 8), (6, 5)):
        d.polygon([(CX + dx - 2, CY - 11), (CX + dx + 2, CY - 11), (CX + dx, CY - 11 - h)], fill=p['hot'])
    arrow(im, CX, CY, up)


def st_tesseract(im, p, core, up, mirror, seed):
    d = ImageDraw.Draw(im); s = -1 if mirror else 1
    o = [(CX - 19, CY - 19), (CX + 19, CY - 19), (CX + 19, CY + 19), (CX - 19, CY + 19)]
    i = [(x * 0.58 + CX * 0.42 + 4 * s, y * 0.58 + CY * 0.42 - 3) for x, y in o]
    d.polygon(o, outline=p['line']); d.polygon(i, outline=p['c2'])
    for a, b in zip(o, i):
        d.line([a, b], fill=p['line'])
    for v in o + i:
        d.rectangle([v[0] - 1, v[1] - 1, v[0] + 1, v[1] + 1], fill=p['hot'])
    core(im, p, CX + 4 * s, CY - 3, 7); arrow(im, CX + 4 * s, CY - 3, up, small=True)


def st_helix(im, p, core, up, mirror, seed):
    px = im.load(); d = ImageDraw.Draw(im); ph = math.pi if mirror else 0
    for x in range(5, 60):
        t = (x - 5) / 54 * 2.5 * 2 * math.pi + ph
        y1, y2 = CY + 12 * math.sin(t), CY - 12 * math.sin(t)
        if (x - 5) % 5 == 0:
            d.line([(x, y1), (x, y2)], fill=p['c1'])
    for x10 in range(50, 600):
        x = x10 / 10; t = (x - 5) / 54 * 2.5 * 2 * math.pi + ph
        put(px, round(x), round(CY + 12 * math.sin(t)), p['line'])
        put(px, round(x), round(CY - 12 * math.sin(t)), p['hot'])
    core(im, p, CX, CY, 8); arrow(im, CX, CY, up)


def st_pulsar(im, p, core, up, mirror, seed):
    px = im.load(); rot = 22.5 if mirror else 0
    for k in range(8):
        a = math.radians(45 * k + rot); ln = 24 if k % 2 == 0 else 17
        for t in range(11, ln):
            put(px, round(CX + t * math.cos(a)), round(CY + t * math.sin(a)), p['hot'] if t > ln - 4 else p['line'])
    for rr, col, stepk in ((15, p['c2'], 2), (21, p['c1'], 3)):
        for k, (x, y) in enumerate(orbit(CX, CY, rr, rr, 0, 120)):
            if k % stepk == 0:
                put(px, x, y, col)
    core(im, p, CX, CY, 8); arrow(im, CX, CY, up)


def st_broken(im, p, core, up, mirror, seed):
    px = im.load(); r = random.Random(5)
    for i, deg in enumerate((15, 75, 135)):
        pts = orbit(CX, CY, 25, 8, -deg if mirror else deg, 220)
        for k, (x, y) in enumerate(pts):
            if (k // 16 + i) % 3:
                put(px, x, y, p['line'])
            elif r.random() < 0.25:
                put(px, x + r.randrange(-3, 4), y + r.randrange(-3, 4), p['hot'])
    core(im, p, CX, CY, 9)
    ImageDraw.Draw(im).line([(CX - 8, CY + 3), (CX - 3, CY - 1), (CX - 1, CY + 2), (CX + 4, CY - 5), (CX + 8, CY - 6)], fill=p['bg0'])
    arrow(im, CX, CY, up)


def st_twin(im, p, core, up, mirror, seed):
    px = im.load(); a = 27
    for k in range(400):
        t = 2 * math.pi * k / 400; s = 1 + math.sin(t) ** 2
        x, y = a * math.cos(t) / s, a * math.sin(t) * math.cos(t) / s * 1.5
        put(px, round(CX + x), round(CY + (-y if mirror else y)), p['line'])
    for cx in (CX - 13, CX + 13):
        core(im, p, cx, CY, 6); arrow(im, cx, CY, up, small=True)
    ImageDraw.Draw(im).rectangle([CX - 5, CY - 1, CX + 5, CY], fill=p['hot'])


STRUCT_FN = [st_atom, st_cage, st_rings, st_tesseract, st_helix, st_pulsar, st_broken, st_twin]


# ---------------- rares ----------------
def rare_hole(p, seed, white):
    im = scene_space(p, seed); px = im.load(); d = ImageDraw.Draw(im); cy = 27
    ring = [orbit(CX, cy, a, b, -8, 220) for a, b in ((28, 7), (26, 6), (23, 5))]
    cols = (p['c1'], p['line'], p['hot'])
    for pts, col in zip(ring, cols):
        for (x, y) in pts:
            put(px, x, y, col)
    for rr, col in ((15, p['line']), (14, p['hot'])):
        for k in range(200):
            t = math.pi + math.pi * k / 199
            put(px, round(CX + rr * math.cos(t)), round(cy + rr * math.sin(t)), col)
    d.ellipse([CX - 11, cy - 11, CX + 11, cy + 11], fill=(255, 255, 255) if white else (0, 0, 0), outline=p['hot'])
    if white:
        d.ellipse([CX - 5, cy - 5, CX + 5, cy + 5], outline=p['c2'])
        for k in range(12):
            t = math.radians(30 * k)
            for q in range(17, 22):
                put(px, round(CX + q * math.cos(t)), round(cy + q * math.sin(t) * 0.9), p['hot'])
    for pts, col in zip(ring, cols):
        for (x, y) in pts[:len(pts) // 2]:
            if y >= cy:
                put(px, x, y, col)
    return im


def rare_box(p, seed, ghost):
    im = scene_grid(p, seed); d = ImageDraw.Draw(im); px = im.load()
    hx0, hx1, hy0, hy1 = 22, 41, 14, 33
    ears = [[(22, 15), (25, 7), (30, 14)], [(33, 14), (38, 7), (41, 15)]]
    if not ghost:
        d.rectangle([hx0, hy0, hx1, hy1], fill=p['c1'], outline=p['c0'])
        for e in ears:
            d.polygon(e, fill=p['c1'], outline=p['c0'])
        d.rectangle([hx0 + 1, hy0 + 1, hx1 - 1, hy0 + 2], fill=p['c2'])
        for ex in (26, 35):
            d.rectangle([ex, 20, ex + 2, 24], fill=p['hot']); d.rectangle([ex + 1, 21, ex + 1, 24], fill=p['bg0'])
        d.rectangle([31, 26, 32, 27], fill=p['hot'])
        for wx in (-1, 1):
            d.line([(31 + wx * 4, 27), (31 + wx * 9, 26)], fill=p['hot']); d.line([(31 + wx * 4, 29), (31 + wx * 9, 30)], fill=p['hot'])
    else:
        edge = [(x, hy0) for x in range(hx0, hx1 + 1)] + [(hx1, y) for y in range(hy0, hy1)] + [(hx0, y) for y in range(hy0, hy1)]
        for k, (x, y) in enumerate(edge):
            if k % 2 == 0:
                put(px, x, y, p['line'])
        for e in ears:
            for (ax, ay), (bx, by) in ((e[0], e[1]), (e[1], e[2])):
                steps = max(abs(bx - ax), abs(by - ay))
                for s in range(0, steps + 1, 2):
                    put(px, round(ax + (bx - ax) * s / steps), round(ay + (by - ay) * s / steps), p['line'])
        for ex in (27, 36):
            for k in range(-2, 3):
                put(px, ex + k, 22 + k, p['hot']); put(px, ex + k, 22 - k, p['hot'])
        for (x, y) in orbit(31, 4, 9, 2, 0, 60):
            put(px, x, y, p['hot'])
    d.rectangle([15, 33, 48, 52], fill=p['c0'], outline=p['line'])
    d.line([(15, 33), (8, 27)], fill=p['line']); d.line([(48, 33), (55, 27)], fill=p['line'])
    d.line([(8, 27), (15, 29)], fill=p['line']); d.line([(55, 27), (48, 29)], fill=p['line'])
    d.rectangle([28, 39, 35, 46], outline=p['c2']); d.rectangle([31, 41, 32, 44], fill=p['hot'])
    return im


# ---------------- quantum safe look ----------------
def shield_back(im):
    """Gold lattice shield and rays, drawn behind the structure."""
    d = ImageDraw.Draw(im); px = im.load()
    for rr, col in ((29, GOLD['c1']), (26, GOLD['c0'])):
        d.polygon(hexa(rr), outline=col)
    for k in range(12):
        a = math.radians(30 * k + 15)
        for t in range(30, 34):
            put(px, round(CX + t * math.cos(a)), round(CY + t * math.sin(a)), GOLD['hot'])


def shield_front(im):
    """Gold corner brackets and a small lock, drawn last."""
    d = ImageDraw.Draw(im); g, h = GOLD['line'], GOLD['hot']
    for x0, sx in ((1, 1), (62, -1)):
        for y0, sy in ((1, 1), (62, -1)):
            d.line([(x0, y0), (x0 + 7 * sx, y0)], fill=g); d.line([(x0, y0), (x0, y0 + 7 * sy)], fill=g)
            d.point((x0 + sx, y0 + sy), fill=h)
    d.rectangle([29, 56, 34, 60], fill=g); d.rectangle([30, 53, 30, 55], fill=h); d.rectangle([33, 53, 33, 55], fill=h)
    d.rectangle([30, 52, 33, 52], fill=h); d.rectangle([31, 57, 32, 59], fill=GOLD['c0'])


def sealed():
    p = GREY; im = scene_grid(p, 3); d = ImageDraw.Draw(im); px = im.load(); r = random.Random(12)
    for _ in range(170):
        put(px, r.randrange(N), r.randrange(48), r.choice((p['c1'], p['c2'], p['c0'])))
    d.rectangle([17, 10, 46, 43], fill=p['c0'], outline=p['line']); d.rectangle([19, 12, 44, 41], fill=p['c1'])
    d.rectangle([19, 12, 44, 13], fill=p['c2'])
    for x in (17, 46):
        for y in (10, 43):
            px[x, y] = p['bg0']
    d.rectangle([27, 17, 28, 23], fill=p['hot']); d.rectangle([35, 17, 36, 23], fill=p['hot']); d.rectangle([28, 15, 35, 16], fill=p['hot'])
    d.rectangle([24, 23, 39, 36], fill=p['hot']); d.rectangle([26, 25, 37, 34], fill=(120, 190, 255))
    d.rectangle([31, 27, 32, 32], fill=p['bg0']); d.rectangle([30, 27, 33, 29], fill=p['bg0'])
    return im


# ---------------- the set ----------------
def pick(r, weights):
    return r.choices(range(len(weights)), weights)[0]


def build_set():
    """1,111 rows of (structure, core, scene, colours). Fixed seed, so it is the same set every run."""
    r = random.Random(SEED); seen = set(); rows = []
    while len(rows) < PAIRS - len(RARES):
        t = (pick(r, S_WEIGHT), pick(r, C_WEIGHT), pick(r, SC_WEIGHT), r.randrange(len(COLORS)))
        if t not in seen:
            seen.add(t); rows.append(t)
    for s, c in RARES:
        rows.append((s, 4, 4 if s == RARE_HOLE else 0, c))
    r.shuffle(rows)
    return rows


def piece(row, art_id, side, safe=False):
    """One 64x64 picture. side 0 = A (spin up), 1 = B (spin down)."""
    s, c, sc, col = row
    p = P[COLORS[col][side]]; seed = art_id * 2 + 7
    if s == RARE_HOLE:
        im = rare_hole(p, seed, side == 1)
    elif s == RARE_BOX:
        im = rare_box(p, seed, side == 1)
    else:
        im = SCENE_FN[sc](p, seed)
        if safe:
            shield_back(im)
        STRUCT_FN[s](im, p, CORE_FN[c], side == 0, side == 1, seed)
    if safe:
        if s >= RARE_HOLE:
            shield_back_rare(im)
        shield_front(im)
    return im


def shield_back_rare(im):
    d = ImageDraw.Draw(im)
    d.rectangle([4, 4, 59, 59], outline=GOLD['c1']); d.rectangle([6, 6, 57, 57], outline=GOLD['c0'])


def side_name(row, side):
    if row[0] == RARE_HOLE:
        return ('Black Hole', 'White Hole')[side]
    if row[0] == RARE_BOX:
        return ('Alive', 'Not Alive')[side]
    return ('Spin Up', 'Spin Down')[side]


def upscale(im, S=12):
    """Sharp pixels at full size, glow worked out small and stretched (fast, and the pixels stay crisp)."""
    G = N * 6
    small = im.resize((G, G), Image.NEAREST)
    bright = small.point(lambda v: v if v > 170 else 0)
    g1 = bright.filter(ImageFilter.GaussianBlur(9)); g2 = bright.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * 0.8))
    glow = ImageChops.screen(g1, g2).resize((N * S, N * S), Image.BICUBIC)
    out = ImageChops.screen(im.resize((N * S, N * S), Image.NEAREST), glow)
    d = ImageDraw.Draw(out, 'RGBA')
    for k in range(0, N * S, S):
        d.line([(k, 0), (k, N * S)], fill=(0, 0, 20, 70)); d.line([(0, k), (N * S, k)], fill=(0, 0, 20, 70))
    return out


def font(sz, bold=False):
    return ImageFont.truetype(str(HERE / f"Silkscreen-{'Bold' if bold else 'Regular'}.ttf"), sz)


def manifest():
    rows = build_set(); out = []
    for i, row in enumerate(rows):
        s, c, sc, col = row
        out.append({'art': i, 'structure': STRUCTURES[s], 'core': CORES[c], 'scene': SCENES[sc], 'rare': s >= RARE_HOLE,
                    'a': {'colour': COLORS[col][0], 'state': side_name(row, 0)}, 'b': {'colour': COLORS[col][1], 'state': side_name(row, 1)}})
    (HERE / 'manifest.json').write_text(json.dumps(out, indent=0))
    (HERE / 'traits.bin').write_bytes(bytes(v for row in rows for v in row))
    from collections import Counter
    for name, idx, names in (('structure', 0, STRUCTURES), ('core', 1, CORES), ('scene', 2, SCENES)):
        cnt = Counter(r[idx] for r in rows)
        print(name, ', '.join(f'{names[k]} {v}' for k, v in sorted(cnt.items(), key=lambda kv: -kv[1])))
    print('colours', dict(Counter(r[3] for r in rows)))
    return rows


def render(lo, hi, S=12):
    rows = build_set(); out = HERE / 'out'; out.mkdir(exist_ok=True)
    upscale(sealed(), S).save(out / 'sealed.png')
    for i in range(lo, hi):
        for side in (0, 1):
            for safe in (False, True):
                upscale(piece(rows[i], i, side, safe), S).save(out / f"{i}{'ab'[side]}{'s' if safe else ''}.png")
        if i % 50 == 0:
            print(i, flush=True)


def sheet():
    rows = build_set()
    show = []
    for s in range(8):  # one of each structure, then the rares
        show.append(next(i for i, r in enumerate(rows) if r[0] == s and i not in show and all(rows[j][2] != r[2] or rows[j][1] != r[1] for j in show[-2:])))
    show += [next(i for i, r in enumerate(rows) if r[0] == RARE_HOLE), next(i for i, r in enumerate(rows) if r[0] == RARE_BOX)]
    CS = 5; C = N * CS; W, H = 1500, 250 + 5 * 440 + 470
    im = Image.new('RGB', (W, H), (3, 6, 24)); d = ImageDraw.Draw(im)
    for x in range(0, W, 30):
        d.line([(x, 0), (x, H)], fill=(7, 13, 44))
    for y in range(0, H, 30):
        d.line([(0, y), (W, y)], fill=(7, 13, 44))
    d.text((70, 54), "ENTANGLED PAIRS", font=font(72, True), fill=(235, 248, 255))
    d.text((74, 140), "THE SET / 1,111 PAIRS / 2,222 PIECES", font=font(24), fill=(110, 200, 255))
    for n, i in enumerate(show):
        row = rows[i]; col, rw = n % 2, n // 2; x0 = 70 + col * 700; y0 = 210 + rw * 440
        rare = row[0] >= RARE_HOLE
        d.text((x0, y0), f"ART {i:04d}" + ("  RARE" if rare else ""), font=font(30, True), fill=(255, 222, 130) if rare else (235, 248, 255))
        t = STRUCTURES[row[0]] if rare else f"{STRUCTURES[row[0]]} / {CORES[row[1]]} / {SCENES[row[2]]}"
        d.text((x0, y0 + 38), t.upper(), font=font(17), fill=(150, 175, 225))
        for k, side in enumerate((0, 1)):
            xx = x0 + k * (C + 20); p = P[COLORS[row[3]][side]]
            d.rectangle([xx - 4, y0 + 66, xx + C + 3, y0 + 73 + C], fill=(255, 222, 130) if rare else p['line'])
            im.paste(upscale(piece(row, i, side), CS), (xx, y0 + 70))
    y0 = 210 + 5 * 440
    d.text((70, y0), "QUANTUM SAFE FORM", font=font(30, True), fill=(255, 222, 130))
    d.text((70, y0 + 38), "SAME PIECE, GOLD SHIELD AND LOCK, ONCE BOTH HOLDERS ADD A QUANTUM-SAFE KEY", font=font(17), fill=(150, 175, 225))
    for k, (i, side) in enumerate(((show[0], 0), (show[2], 1), (show[5], 0), (show[8], 0))):
        xx = 70 + k * (C + 26)
        d.rectangle([xx - 4, y0 + 66, xx + C + 3, y0 + 73 + C], fill=(255, 222, 130))
        im.paste(upscale(piece(rows[i], i, side, True), CS), (xx, y0 + 70))
    im.save(HERE / 'sheet.png'); print('sheet ok')


# ---------------- v2: one image for the pair ----------------
def dim(im, x0, x1):
    """Fade one side: the half that belongs to the partner."""
    px = im.load()
    for x in range(x0, x1):
        for y in range(N):
            r, g, b = px[x, y][:3]; m = (r * 3 + g * 6 + b) // 10
            px[x, y] = tuple(int((c * 0.45 + m * 0.55) * 0.34) for c in (r, g, b))


def pass_mark(im, side):
    """Gold corners and a small tick on the side that has shown its pass."""
    d = ImageDraw.Draw(im); g, h = GOLD['line'], GOLD['hot']
    x0, sx = ((1, 1), (62, -1))[side]
    for y0, sy in ((1, 1), (62, -1)):
        d.line([(x0, y0), (x0 + 7 * sx, y0)], fill=g); d.line([(x0, y0), (x0, y0 + 7 * sy)], fill=g)
        d.point((x0 + sx, y0 + sy), fill=h)
    bx = 5 if side == 0 else 52
    for k, (dx, dy) in enumerate(((0, 2), (1, 3), (2, 4), (3, 3), (4, 2), (5, 1), (6, 0))):
        d.point((bx + dx, 53 + dy), fill=h); d.point((bx + dx, 54 + dy), fill=g)


def joined(row, art_id, view, passed=False, safe=False):
    """The pair's one image: left half in A's colour, right half in B's.
    view 0 / 1 = whose piece this is; their side is lit and the partner's is faded.
    safe = final form, both sides lit, gold guard and lock."""
    a = piece(row, art_id, 0, safe); b = piece(row, art_id, 1, safe)
    im = a.copy(); im.paste(b.crop((N // 2, 0, N, N)), (N // 2, 0))
    if safe:
        return im
    if view == 0:
        dim(im, N // 2, N)
    else:
        dim(im, 0, N // 2)
    if passed:
        pass_mark(im, view)
    return im


def unpaired():
    """A piece with no partner yet: one particle, one empty place."""
    p = GREY; im = scene_grid(p, 3); d = ImageDraw.Draw(im); px = im.load(); r = random.Random(12)
    for _ in range(170):
        put(px, r.randrange(N), r.randrange(48), r.choice((p['c1'], p['c2'], p['c0'])))
    d.ellipse([12, 20, 26, 34], fill=p['c1'], outline=p['hot']); d.ellipse([16, 24, 22, 30], fill=(120, 190, 255)); d.rectangle([18, 26, 20, 28], fill=p['hot'])
    for k in range(0, 360, 30):
        x = 44 + 7 * math.cos(math.radians(k)); y = 27 + 7 * math.sin(math.radians(k))
        px[int(round(x)), int(round(y))] = p['line']
    for x in range(28, 36, 2):
        px[x, 27] = p['c2']
    return im


def render2(lo, hi, S=12):
    rows = build_set(); out = HERE / 'out2'; out.mkdir(exist_ok=True)
    save = lambda im, name: upscale(im, S).save(out / name, compress_level=3)
    save(sealed(), 'sealed.png'); save(unpaired(), 'unpaired.png')
    for i in range(lo, hi):
        for view in (0, 1):
            for passed in (False, True):
                save(joined(rows[i], i, view, passed), f"{i}{'ab'[view]}{'p' if passed else ''}.png")
        save(joined(rows[i], i, 0, safe=True), f"{i}s.png")
        if i % 50 == 0:
            print(i, flush=True)


def sheet2():
    rows = build_set(); CS = 5; C = N * CS
    show = [7, next(i for i, r in enumerate(rows) if r[0] == 1), next(i for i, r in enumerate(rows) if r[0] == 4),
            next(i for i, r in enumerate(rows) if r[0] == RARE_HOLE), next(i for i, r in enumerate(rows) if r[0] == RARE_BOX)]
    cols = ['YOUR PIECE (A)', 'PARTNER PIECE (B)', 'A HAS ITS PASS', 'BOTH: FINAL FORM']
    W = 70 + 4 * (C + 24) + 46; H = 330 + len(show) * (C + 60) + 40
    im = Image.new('RGB', (W, H), (3, 6, 24)); d = ImageDraw.Draw(im)
    d.text((70, 44), "ENTANGLED PAIRS", font=font(60, True), fill=(235, 248, 255))
    d.text((72, 116), "TWO PIECES / TWO OWNERS / ONE IMAGE", font=font(22), fill=(110, 200, 255))
    im.paste(upscale(unpaired(), 3), (70, 160)); d.text((70 + N * 3 + 14, 170), "UNPAIRED", font=font(20, True), fill=(235, 248, 255))
    d.text((70 + N * 3 + 14, 198), "NO PARTNER YET", font=font(15), fill=(150, 175, 225))
    im.paste(upscale(sealed(), 3), (640, 160)); d.text((640 + N * 3 + 14, 170), "ENTANGLED", font=font(20, True), fill=(235, 248, 255))
    d.text((640 + N * 3 + 14, 198), "IN SUPERPOSITION", font=font(15), fill=(150, 175, 225))
    for k, t in enumerate(cols):
        d.text((70 + k * (C + 24), 380), t, font=font(17, True), fill=(255, 222, 130) if k == 3 else (235, 248, 255))
    for n, i in enumerate(show):
        y0 = 410 + n * (C + 60); row = rows[i]
        pics = [joined(row, i, 0), joined(row, i, 1), joined(row, i, 0, True), joined(row, i, 0, safe=True)]
        for k, pic in enumerate(pics):
            im.paste(upscale(pic, CS), (70 + k * (C + 24), y0))
        d.text((70, y0 + C + 8), f"ART {i:04d}  {STRUCTURES[row[0]].upper()}" + ("  RARE" if row[0] >= RARE_HOLE else ""), font=font(16), fill=(150, 175, 225))
    im = im.crop((0, 0, W, 410 + len(show) * (C + 60)));  im.save(HERE / 'sheet2.png'); print('sheet2 ok', im.size)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'manifest'
    if cmd == 'manifest':
        manifest()
    elif cmd == 'sheet':
        sheet()
    elif cmd == 'sheet2':
        sheet2()
    elif cmd == 'render2':
        lo, hi = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, PAIRS)
        render2(lo, hi)
    elif cmd == 'render':
        lo, hi = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, PAIRS)
        render(lo, hi)
