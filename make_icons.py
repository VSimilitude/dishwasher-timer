#!/usr/bin/env python3
"""Generate the PWA / apple-touch icons for Dishwasher Timer.
Draws a dishwasher (control strip, handle, window with plates in the rack)
on the app's green background. Rendered at 4x and downsampled with LANCZOS
for smooth edges. No external assets."""
from PIL import Image, ImageDraw

GREEN = (47, 122, 91, 255)    # --ok    #2F7A5B
CREAM = (255, 253, 248, 255)  # --card  #FFFDF8
LINE = (214, 204, 186, 255)   # darker --line, for the control strip
BLUE = (59, 91, 138, 255)     # window glass
PLATE = (223, 231, 243, 255)  # --blue-soft
SS = 4  # supersample factor


def draw_icon(size):
    C = size * SS
    img = Image.new("RGBA", (C, C), GREEN)
    d = ImageDraw.Draw(img)
    # machine body (kept inside the maskable safe zone, ~80% centre)
    x0, y0, x1, y1 = 0.24 * C, 0.20 * C, 0.76 * C, 0.80 * C
    d.rounded_rectangle([x0, y0, x1, y1], radius=0.06 * C, fill=CREAM)
    # control strip with two knobs and a little display
    strip = y0 + 0.11 * C
    d.line([x0, strip, x1, strip], fill=LINE, width=int(0.012 * C))
    ky = (y0 + strip) / 2
    for kx in (x0 + 0.07 * C, x0 + 0.14 * C):
        r = 0.022 * C
        d.ellipse([kx - r, ky - r, kx + r, ky + r], fill=GREEN)
    d.rounded_rectangle([x1 - 0.17 * C, ky - 0.022 * C, x1 - 0.06 * C, ky + 0.022 * C],
                        radius=0.01 * C, fill=BLUE)
    # door handle, then a window showing three plates standing in the rack
    hy = strip + 0.05 * C
    d.rounded_rectangle([C / 2 - 0.10 * C, hy - 0.012 * C, C / 2 + 0.10 * C, hy + 0.012 * C],
                        radius=0.012 * C, fill=LINE)
    wx0, wy0, wx1, wy1 = x0 + 0.06 * C, hy + 0.05 * C, x1 - 0.06 * C, y1 - 0.06 * C
    d.rounded_rectangle([wx0, wy0, wx1, wy1], radius=0.035 * C, fill=BLUE)
    ph, pw = (wy1 - wy0) * 0.64, 0.075 * C
    py = wy1 - 0.035 * C - ph
    for i in range(3):
        px = wx0 + (wx1 - wx0) * (i + 1) / 4
        d.ellipse([px - pw / 2, py, px + pw / 2, py + ph], fill=PLATE)
    d.line([wx0 + 0.02 * C, wy1 - 0.03 * C, wx1 - 0.02 * C, wy1 - 0.03 * C], fill=LINE, width=int(0.012 * C))
    return img.resize((size, size), Image.LANCZOS)


for size, name in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    draw_icon(size).save(name)
    print("wrote", name, f"({size}x{size})")
