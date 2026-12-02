"""Genera build/icon.ico e build/icon.png: un «hub» con quattro nodi (i quattro strumenti unificati)."""
import math
from PIL import Image, ImageDraw, ImageFilter

S = 2048  # supersampling, poi ridotto
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

# sfondo: quadrato arrotondato con sfumatura verticale
grad = Image.new("RGBA", (S, S))
gd = ImageDraw.Draw(grad)
top, bottom = (17, 32, 56), (8, 13, 24)
for y in range(S):
    t = y / (S - 1)
    gd.line([(0, y), (S, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,))
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([64, 64, S - 64, S - 64], radius=440, fill=255)
img.paste(grad, (0, 0), mask)

cx = cy = S // 2
R = 590
colors = [(51, 140, 237), (231, 102, 36), (0, 168, 136), (210, 142, 5)]  # blu, arancio, acqua, giallo
angles = [-135, -45, 45, 135]
pts = [(cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))) for a in angles]

# bagliore dietro al nodo centrale
glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([cx - 330, cy - 330, cx + 330, cy + 330], fill=(0, 168, 136, 150))
glow = glow.filter(ImageFilter.GaussianBlur(120))
img = Image.alpha_composite(img, glow)

d = ImageDraw.Draw(img)
# collegamenti centro -> nodi, colorati come il nodo
for (x, y), c in zip(pts, colors):
    d.line([(cx, cy), (x, y)], fill=c + (255,), width=64)
# anello tra i nodi (suggerisce l'integrazione)
for i in range(4):
    (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % 4]
    d.line([(x1, y1), (x2, y2)], fill=(156, 156, 156, 90), width=22)
# nodi satellite con bordo scuro
for (x, y), c in zip(pts, colors):
    d.ellipse([x - 170, y - 170, x + 170, y + 170], fill=(8, 13, 24, 255))
    d.ellipse([x - 140, y - 140, x + 140, y + 140], fill=c + (255,))
# nodo centrale
d.ellipse([cx - 250, cy - 250, cx + 250, cy + 250], fill=(8, 13, 24, 255))
d.ellipse([cx - 215, cy - 215, cx + 215, cy + 215], fill=(236, 244, 250, 255))
d.ellipse([cx - 95, cy - 95, cx + 95, cy + 95], fill=(8, 13, 24, 255))

img = img.resize((1024, 1024), Image.LANCZOS)
img.resize((512, 512), Image.LANCZOS).save("build/icon.png")
img.save("build/icon.ico", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)])
print("ok")
