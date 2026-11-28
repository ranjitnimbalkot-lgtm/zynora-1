"""Generate original Zynora brand assets (icons + Android launcher/splash art).

Uses Pillow only. Run after the Capacitor Android project exists:
    .venv/bin/python scripts/generate_assets.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BG = (13, 12, 28)
VIOLET = (139, 92, 246)
CYAN = (34, 211, 238)
WHITE = (245, 245, 255)


def mark(size: int, *, background: tuple | None = BG, maskable: bool = False) -> Image.Image:
    img = Image.new("RGBA", (size, size), background or (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = int(size * (0.18 if maskable else 0.08))
    box = (pad, pad, size - pad, size - pad)
    # Orbit ring — a distinctive Zynora mark (not copied from any platform).
    d.ellipse(box, outline=VIOLET, width=max(2, size // 28))
    d.arc((pad + size // 14, pad + size // 14, size - pad - size // 14, size - pad - size // 14),
          200, 330, fill=CYAN, width=max(2, size // 22))
    cx, cy = size / 2, size / 2
    s = size * (0.24 if maskable else 0.30)
    # Stylised Z / bolt.
    d.polygon([
        (cx - s, cy - s), (cx + s, cy - s), (cx + s * 0.15, cy - s * 0.15),
        (cx - s * 0.45, cy - s * 0.15), (cx - s * 0.55, cy + s),
        (cx - s * 1.05, cy + s), (cx - s * 0.75, cy - s * 0.05),
    ], fill=WHITE)
    d.polygon([(cx + s * 0.2, cy + s * 0.05), (cx + s, cy + s * 0.05),
               (cx + s * 0.7, cy + s)], fill=CYAN)
    return img


def save_png(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(path, format="PNG")


def main() -> None:
    public = ROOT / "frontend" / "public"
    for size in (192, 512):
        save_png(mark(size), public / f"icon-{size}.png")
    save_png(mark(180), public / "apple-touch-icon.png")
    save_png(mark(512, maskable=True), public / "maskable-icon.png")
    save_png(mark(64), public / "favicon.png")

    res = ROOT / "frontend" / "android" / "app" / "src" / "main" / "res"
    if res.exists():
        for density, size in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96),
                              ("xxhdpi", 144), ("xxxhdpi", 192)):
            folder = res / f"mipmap-{density}"
            save_png(mark(size), folder / "ic_launcher.png")
            save_png(mark(size, maskable=True), folder / "ic_launcher_round.png")
        splash = res / "drawable"
        splash.mkdir(parents=True, exist_ok=True)
        save_png(mark(512, background=BG), splash / "splash.png")
        print("Web and Android launcher/splash assets generated.")
    else:
        print("Web icons generated. Android assets will be created after `npx cap add android`.")


if __name__ == "__main__":
    main()
