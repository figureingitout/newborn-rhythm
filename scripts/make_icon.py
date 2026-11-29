import struct, zlib, math, os
N = 1024
os.makedirs("assets", exist_ok=True)
def mix(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
TOP, BOT = (247, 205, 216), (190, 200, 245)
def cov(x, y, cx, cy, r):
    d = math.hypot(x - cx, y - cy)
    return max(0.0, min(1.0, r - d + 0.5))
rows = []
for y in range(N):
    row = bytearray([0])
    for x in range(N):
        t = (x * 0.35 + y * 0.65) / N
        c = mix(TOP, BOT, t)
        glow = max(0.0, 1 - math.hypot(x - 512, y - 512) / 520) * 0.22
        c = mix(c, (255, 255, 255), glow)
        moon = cov(x, y, 512, 512, 250) * (1 - cov(x, y, 610, 440, 215))
        star = cov(x, y, 700, 330, 26)
        star2 = cov(x, y, 770, 430, 14)
        star3 = cov(x, y, 650, 250, 10)
        a = max(moon, star, star2, star3)
        c = mix(c, (255, 255, 255), a)
        row += bytes(c)
    rows.append(bytes(row))
raw = b"".join(rows)
def chunk(k, d):
    c = struct.pack(">I", len(d)) + k + d
    return c + struct.pack(">I", zlib.crc32(k + d) & 0xffffffff)
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
open("assets/icon.png", "wb").write(png)
