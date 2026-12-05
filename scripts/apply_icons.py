# Generates the sisi launcher icons + splash screen and writes them into the Capacitor Android project.
import glob
import os
from PIL import Image, ImageDraw

RES = "android/app/src/main/res"
V = (0x6C, 0x5C, 0xE7)
T = (0x00, 0xC2, 0xB8)
T2 = (0x00, 0xA8, 0xA0)
SPLASH_BG = (0xF7, 0xF6, 0xFB)


def lerp(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(n):
    g = Image.new("RGB", (256, 256))
    px = g.load()
    for y in range(256):
        for x in range(256):
            px[x, y] = lerp(V, T, (x + y) / 510)
    return g.resize((n, n), Image.BICUBIC)


def bez(p0, p1, p2, p3, n=80):
    out = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out


def art(size, f=1.0, ss=4):
    """White chat bubble with a gradient 's', transparent background."""
    N = size * ss
    k = N / 512
    img = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def P(p):
        return ((256 + (p[0] - 256) * f) * k, (256 + (p[1] - 258) * f) * k)

    x0, y0 = P((106, 96))
    x1, y1 = P((406, 356))
    d.rounded_rectangle([x0, y0, x1, y1], radius=80 * f * k, fill="white")
    d.polygon([P((160, 330)), P((232, 330)), P((232, 356)), P((160, 420))], fill="white")
    pts = (bez((322, 180), (322, 146), (190, 146), (190, 200))
           + bez((190, 200), (190, 252), (322, 228), (322, 280))
           + bez((322, 280), (322, 332), (190, 332), (190, 292)))
    r = 14 * f * k
    for (x, y) in pts:
        c = lerp(V, T2, ((x - 190) / 132 + (y - 146) / 186) / 2)
        cx, cy = P((x, y))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
    return img.resize((size, size), Image.LANCZOS)


def square_icon(size):
    ss = 4
    N = size * ss
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, N - 1, N - 1], radius=116 / 512 * N, fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(gradient(size), (0, 0), mask)
    out.alpha_composite(art(size, 1.0))
    return out


def round_icon(size):
    ss = 4
    N = size * ss
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, N - 1, N - 1], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(gradient(size), (0, 0), mask)
    out.alpha_composite(art(size, 0.78))
    return out


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ADAPTIVE = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

for dens, s in LEGACY.items():
    save(square_icon(s), f"{RES}/mipmap-{dens}/ic_launcher.png")
    save(round_icon(s), f"{RES}/mipmap-{dens}/ic_launcher_round.png")

for dens, s in ADAPTIVE.items():
    save(art(s, 0.78), f"{RES}/mipmap-{dens}/ic_launcher_fg.png")
    save(gradient(s).convert("RGBA"), f"{RES}/mipmap-{dens}/ic_launcher_bg.png")

XML = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_bg"/>
    <foreground android:drawable="@mipmap/ic_launcher_fg"/>
</adaptive-icon>
"""
os.makedirs(f"{RES}/mipmap-anydpi-v26", exist_ok=True)
for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
    with open(f"{RES}/mipmap-anydpi-v26/{name}", "w", encoding="utf-8") as fh:
        fh.write(XML)

# Splash screen: replace every default splash.png with a plain background and the sisi icon.
icon = square_icon(512)
count = 0
for f in glob.glob(f"{RES}/**/splash.png", recursive=True):
    w, h = Image.open(f).size
    canvas = Image.new("RGBA", (w, h), SPLASH_BG + (255,))
    s = int(min(w, h) * 0.30)
    small = icon.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(small, ((w - s) // 2, (h - s) // 2))
    canvas.convert("RGB").save(f)
    count += 1

# Notification small icon (white silhouette) + manifest entries for push notifications
def stat_icon(size, ss=4):
    N = size * ss; k = N / 512
    img = Image.new("RGBA", (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    P = lambda p: (p[0] * k, (p[1] - 2) * k)
    x0, y0 = P((106, 96)); x1, y1 = P((406, 356))
    d.rounded_rectangle([x0, y0, x1, y1], radius=80 * k, fill=(255, 255, 255, 255))
    d.polygon([P((160, 330)), P((232, 330)), P((232, 356)), P((160, 420))], fill=(255, 255, 255, 255))
    pts = (bez((322, 180), (322, 146), (190, 146), (190, 200)) + bez((190, 200), (190, 252), (322, 228), (322, 280)) + bez((322, 280), (322, 332), (190, 332), (190, 292)))
    r = 16 * k
    for (x, y) in pts:
        cx, cy = P((x, y)); d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(0, 0, 0, 0))
    return img.resize((size, size), Image.LANCZOS)

for dens, s_ in {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}.items():
    save(stat_icon(s_), f"{RES}/drawable-{dens}/ic_stat_sisi.png")

MAN = "android/app/src/main/AndroidManifest.xml"
if os.path.exists(MAN):
    m = open(MAN, encoding="utf-8").read()
    if "ic_stat_sisi" not in m and "</application>" in m:
        m = m.replace("</application>", '    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_sisi" />\n    </application>', 1)
        if "POST_NOTIFICATIONS" not in m:
            m = m.replace("<application", '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <application', 1)
        open(MAN, "w", encoding="utf-8").write(m)
        print("manifest patched for notifications")
print(f"icons written, {count} splash images replaced")
