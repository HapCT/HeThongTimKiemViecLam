"""Vẽ ảnh mẫu cho 5 công ty seed: logo chữ, ảnh bìa, 3 ảnh album minh hoạ.
Không dùng ảnh hay logo thật của công ty nào; chỉ là hình khối phẳng theo màu riêng.

Chạy: python backend/scripts/draw_seed_images.py
Kết quả: backend/seed-assets/companies/<id>/{logo,cover,office,training,event}.png
"""
import os
import random
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..', 'seed-assets', 'companies')
FONT_BOLD = 'C:/Windows/Fonts/segoeuib.ttf'

# id công ty trong seed -> (chữ trên logo, màu chính, màu phụ)
COMPANIES = {
    1: ('FPT', (232, 100, 27), (35, 64, 120)),
    2: ('VT', (11, 142, 134), (25, 52, 64)),
    3: ('VNG', (61, 122, 58), (242, 176, 52)),
    4: ('Mo', (165, 0, 100), (54, 30, 70)),
    5: ('RKS', (31, 90, 166), (120, 200, 230)),
}

PAPER = (246, 247, 244)
INK = (28, 43, 39)
SKIN = [(241, 201, 168), (222, 172, 130), (196, 140, 100), (250, 220, 190)]
SHIRT = [(70, 110, 160), (200, 90, 80), (90, 150, 110), (230, 180, 70), (120, 100, 170), (60, 60, 70)]


def mix(c1, c2, t):
    return tuple(round(a + (b - a) * t) for a, b in zip(c1, c2))


def font(size):
    try:
        return ImageFont.truetype(FONT_BOLD, size)
    except OSError:
        return ImageFont.load_default()


def person(d, x, y, s, rnd, facing_screen=False):
    """Người đơn giản: đầu tròn + thân bo góc. (x, y) là chân, s là chiều cao."""
    body_w, body_h = s * 0.42, s * 0.5
    head = s * 0.2
    shirt = rnd.choice(SHIRT)
    d.rounded_rectangle([x - body_w / 2, y - body_h, x + body_w / 2, y], radius=body_w * 0.4, fill=shirt)
    hx, hy = x, y - body_h - head * 0.55
    d.ellipse([hx - head / 2, hy - head / 2, hx + head / 2, hy + head / 2], fill=rnd.choice(SKIN))
    hair = rnd.choice([(40, 30, 25), (70, 45, 30), (20, 20, 20), (110, 70, 40)])
    if facing_screen:
        d.ellipse([hx - head / 2, hy - head / 2, hx + head / 2, hy + head / 2], fill=hair)
    else:
        d.chord([hx - head / 2, hy - head / 2, hx + head / 2, hy + head / 2], 180, 360, fill=hair)


def plant(d, x, y, s, green):
    d.rounded_rectangle([x - s * 0.25, y - s * 0.35, x + s * 0.25, y], radius=6, fill=(190, 120, 80))
    for dx, dy, r in [(-0.2, -0.65, 0.28), (0.18, -0.7, 0.3), (0, -0.95, 0.3)]:
        cx, cy = x + dx * s, y + dy * s
        d.ellipse([cx - r * s, cy - r * s, cx + r * s, cy + r * s], fill=green)


def windows(d, w, h, base, top=0.08, rows=1):
    """Dải cửa sổ kính phía sau."""
    sky = mix(base, (255, 255, 255), 0.82)
    frame = mix(base, INK, 0.35)
    n = 6
    gap = w * 0.02
    pane_w = (w - gap * (n + 1)) / n
    y0, y1 = h * top, h * (0.42 if rows == 1 else 0.5)
    for i in range(n):
        x0 = gap + i * (pane_w + gap)
        d.rectangle([x0, y0, x0 + pane_w, y1], fill=sky, outline=frame, width=4)
        # toà nhà phía xa
        for k in range(2):
            bx = x0 + pane_w * (0.15 + 0.45 * k)
            bh = (y1 - y0) * (0.35 + 0.25 * ((i + k) % 3) / 2)
            d.rectangle([bx, y1 - bh, bx + pane_w * 0.3, y1 - 2], fill=mix(sky, base, 0.25))


def desk_row(d, w, y, base, rnd, people=True):
    desk = (214, 190, 160)
    d.rectangle([w * 0.04, y, w * 0.96, y + 18], fill=desk)
    for i in range(4):
        cx = w * (0.15 + i * 0.235)
        # màn hình
        d.rounded_rectangle([cx - 70, y - 105, cx + 70, y - 12], radius=8, fill=INK)
        d.rectangle([cx - 60, y - 96, cx + 60, y - 22], fill=mix(base, (255, 255, 255), 0.55))
        for ln in range(3):
            d.rectangle([cx - 50, y - 86 + ln * 18, cx - 50 + rnd.randint(40, 100), y - 78 + ln * 18], fill=mix(base, INK, 0.2))
        d.rectangle([cx - 6, y - 12, cx + 6, y], fill=INK)
        if people and rnd.random() < 0.8:
            person(d, cx + rnd.randint(-20, 20), y + 150, 230, rnd, facing_screen=True)


def draw_logo(path, text, main, accent):
    size = 512
    img = Image.new('RGB', (size, size), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([24, 24, size - 24, size - 24], radius=96, fill=main)
    # vạch màu phụ dưới chữ
    d.rounded_rectangle([size * 0.3, size * 0.74, size * 0.7, size * 0.78], radius=8, fill=mix(accent, (255, 255, 255), 0.35))
    f = font(230 if len(text) <= 2 else 170)
    box = d.textbbox((0, 0), text, font=f)
    tw, th = box[2] - box[0], box[3] - box[1]
    d.text(((size - tw) / 2 - box[0], (size - th) / 2 - box[1] - 10), text, font=f, fill=(255, 255, 255))
    img.save(path, optimize=True)


def draw_cover(path, main, accent, rnd):
    w, h = 1600, 480
    img = Image.new('RGB', (w, h), mix(main, (255, 255, 255), 0.86))
    d = ImageDraw.Draw(img)
    # đường chân trời toà nhà
    x = 0
    while x < w:
        bw = rnd.randint(90, 180)
        bh = rnd.randint(140, 330)
        col = mix(main, (255, 255, 255), rnd.uniform(0.45, 0.7))
        d.rectangle([x, h - bh, x + bw, h], fill=col)
        for wy in range(h - bh + 20, h - 20, 34):
            for wx in range(x + 14, x + bw - 20, 30):
                if rnd.random() < 0.6:
                    d.rectangle([wx, wy, wx + 14, wy + 16], fill=mix(col, (255, 255, 255), 0.5))
        x += bw + rnd.randint(6, 20)
    # mặt trời và dải màu phụ
    d.ellipse([w * 0.74, 50, w * 0.74 + 150, 200], fill=mix(accent, (255, 255, 255), 0.25))
    d.rectangle([0, h - 26, w, h], fill=main)
    img.save(path, optimize=True)


def draw_office(path, main, accent, rnd):
    w, h = 1200, 800
    img = Image.new('RGB', (w, h), PAPER)
    d = ImageDraw.Draw(img)
    windows(d, w, h, main)
    d.rectangle([0, h * 0.42, w, h * 0.46], fill=mix(main, INK, 0.2))
    d.rectangle([0, h * 0.78, w, h], fill=mix(main, (255, 255, 255), 0.7))
    desk_row(d, w, h * 0.6, main, rnd)
    plant(d, w * 0.05, h * 0.78, 130, (70, 140, 90))
    plant(d, w * 0.95, h * 0.78, 150, (60, 120, 80))
    img.save(path, optimize=True)


def draw_training(path, main, accent, rnd):
    w, h = 1200, 800
    img = Image.new('RGB', (w, h), mix(main, (255, 255, 255), 0.9))
    d = ImageDraw.Draw(img)
    # bảng trắng
    d.rounded_rectangle([w * 0.18, h * 0.08, w * 0.82, h * 0.46], radius=10, fill=(255, 255, 255), outline=mix(main, INK, 0.3), width=6)
    # biểu đồ cột trên bảng
    for i, v in enumerate([0.4, 0.65, 0.5, 0.85, 0.7]):
        bx = w * 0.26 + i * w * 0.07
        d.rectangle([bx, h * 0.4 - v * h * 0.25, bx + w * 0.045, h * 0.4], fill=main if i % 2 == 0 else accent)
    d.line([w * 0.62, h * 0.16, w * 0.76, h * 0.16], fill=INK, width=6)
    d.line([w * 0.62, h * 0.22, w * 0.73, h * 0.22], fill=INK, width=6)
    d.line([w * 0.62, h * 0.28, w * 0.75, h * 0.28], fill=INK, width=6)
    # người trình bày
    person(d, w * 0.88, h * 0.72, 330, rnd)
    # bàn và người nghe
    d.rectangle([0, h * 0.86, w, h], fill=mix(main, (255, 255, 255), 0.65))
    for row, (yy, s) in enumerate([(h * 0.84, 260), (h * 1.02, 300)]):
        for i in range(5 - row):
            person(d, w * (0.12 + i * 0.17 + row * 0.08), yy, s, rnd, facing_screen=True)
    img.save(path, optimize=True)


def draw_event(path, main, accent, rnd):
    w, h = 1200, 800
    img = Image.new('RGB', (w, h), mix(INK, main, 0.25))
    d = ImageDraw.Draw(img)
    # sân khấu + băng rôn
    d.rectangle([w * 0.1, h * 0.12, w * 0.9, h * 0.36], fill=main)
    d.rectangle([w * 0.14, h * 0.17, w * 0.86, h * 0.31], fill=mix(main, (255, 255, 255), 0.2))
    for i in range(6):
        d.rectangle([w * 0.18 + i * w * 0.11, h * 0.22, w * 0.18 + i * w * 0.11 + w * 0.07, h * 0.26], fill=accent)
    d.rectangle([0, h * 0.5, w, h * 0.56], fill=mix(main, INK, 0.4))
    # luồng đèn sân khấu: lớp sáng bán trong suốt
    light = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ld = ImageDraw.Draw(light)
    for i in range(5):
        cx = w * (0.15 + i * 0.175)
        ld.polygon([(cx - 8, 0), (cx + 8, 0), (cx + 80, h * 0.5), (cx - 80, h * 0.5)], fill=(255, 250, 220, 38))
    img.paste(Image.alpha_composite(img.convert('RGBA'), light).convert('RGB'))
    d = ImageDraw.Draw(img)
    # khán giả
    for row in range(3):
        for i in range(9):
            x = w * (0.04 + i * 0.115) + (row % 2) * 40 + rnd.randint(-10, 10)
            person(d, x, h * (0.82 + row * 0.12), 200 + row * 40, rnd, facing_screen=True)
    img.save(path, optimize=True)


def main():
    for cid, (text, main_c, accent) in COMPANIES.items():
        out = os.path.join(ROOT, str(cid))
        os.makedirs(out, exist_ok=True)
        rnd = random.Random(cid * 97)
        draw_logo(os.path.join(out, 'logo.png'), text, main_c, accent)
        draw_cover(os.path.join(out, 'cover.png'), main_c, accent, rnd)
        draw_office(os.path.join(out, 'office.png'), main_c, accent, rnd)
        draw_training(os.path.join(out, 'training.png'), main_c, accent, rnd)
        draw_event(os.path.join(out, 'event.png'), main_c, accent, rnd)
        print('✓', cid, text)


if __name__ == '__main__':
    main()
