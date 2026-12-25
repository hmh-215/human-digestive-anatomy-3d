"""Nén texture PNG gốc sang WebP cho web và cập nhật bảng màu trung bình.

Chạy lại sau khi thêm hoặc sửa file trong assets/textures/*.png:
    python scripts/build_webp_textures.py
Cần: Pillow, numpy (pip install pillow numpy). PNG gốc được giữ nguyên; các chỉnh màu trong ADJUST
chỉ áp lên bản WebP.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "textures"
OUT = SRC / "webp"
MANIFEST = ROOT / "data" / "textureManifest.js"


def wrap_blur(img, radius):
    """Làm mờ một ảnh lặp mà không để lộ đường nối ở mép."""
    margin = int(radius * 3)
    padded = Image.fromarray(np.pad(np.asarray(img), ((margin, margin), (margin, margin), (0, 0)), mode="wrap"))
    w, h = img.size
    return padded.filter(ImageFilter.GaussianBlur(radius)).crop((margin, margin, margin + w, margin + h))


def flatten(img, amount, radius=70):
    """Bớt các mảng đậm nhạt lớn, thứ làm lộ ô lặp trên tạng rộng; giữ chi tiết nhỏ."""
    a = np.asarray(img, dtype=np.float32)
    low = np.asarray(wrap_blur(img, radius), dtype=np.float32)
    return Image.fromarray(np.clip(a - amount * (low - a.mean((0, 1))), 0, 255).astype(np.uint8))


def soften(img, contrast, radius=0):
    """Giảm tương phản quanh màu trung bình, có thể làm mờ nhẹ trước."""
    a = np.asarray(wrap_blur(img, radius) if radius else img, dtype=np.float32)
    mean = a.mean((0, 1))
    return Image.fromarray(np.clip(mean + (a - mean) * contrast, 0, 255).astype(np.uint8))


def recolor(img, dark, light, spread=2.2):
    """Giữ vân sáng tối của ảnh nhưng đổi sang dải màu từ `dark` tới `light`."""
    lum = np.asarray(img.convert("L"), dtype=np.float32)
    t = np.clip((lum - lum.mean()) / (lum.std() * 2 * spread) + 0.5, 0, 1)[..., None]
    dark, light = np.array(dark, np.float32), np.array(light, np.float32)
    return Image.fromarray((dark + (light - dark) * t).astype(np.uint8))


ADJUST = {
    # Vân mô vi thể được làm dịu vì ứng dụng nói về giải phẫu đại thể
    "liver_parenchyma": lambda img: soften(img, 0.45, 2),
    "pancreas_lobular": lambda img: soften(img, 0.8, 3),
    "salivary_gland": lambda img: soften(img, 0.75, 2),
    # Vân xương gốc giống vân gỗ
    "bone": lambda img: soften(flatten(img, 0.7), 0.5, 1),
    "serosa": lambda img: soften(flatten(img, 0.95, 28), 0.7),
    "duodenum_kerckring": lambda img: soften(img, 0.7),
    "greater_omentum": lambda img: soften(img, 0.8),
    # Niêm mạc ruột non hồng đỏ, không phải nâu cam
    "small_intestine_villi": lambda img: recolor(img, (196, 104, 94), (232, 156, 141)),
    # Niêm mạc túi mật nâu vàng do thấm mật, các ô là nếp nông chứ không phải lỗ
    "gallbladder_honeycomb": lambda img: recolor(img, (168, 118, 66), (216, 168, 104), 1.2),
}

# Lớp cơ dọc dùng chung thớ với lớp cơ vòng, xoay 90 độ và sáng hơn một chút
DERIVED = {
    "longitudinal_muscle": ("circular_muscle", lambda img: recolor(
        img.transpose(Image.Transpose.ROTATE_90), (166, 74, 62), (222, 142, 122))),
}


def load(name):
    source, change = DERIVED.get(name, (name, ADJUST.get(name, lambda img: img)))
    return change(Image.open(SRC / f"{source}_diffuse.png").convert("RGB"))


def main():
    OUT.mkdir(exist_ok=True)
    entries, before, after = [], 0, 0
    for png in sorted(SRC.glob("*_diffuse.png")):
        img = load(png.stem.removesuffix("_diffuse"))
        target = OUT / f"{png.stem}.webp"
        img.save(target, "WEBP", quality=88, method=6)
        r, g, b = img.resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
        entries.append(f"  {png.stem.removesuffix('_diffuse')}: '#{r:02x}{g:02x}{b:02x}'")
        before += png.stat().st_size
        after += target.stat().st_size
    MANIFEST.write_text(
        "// Sinh tự động bởi scripts/build_webp_textures.py: màu trung bình của từng texture,\n"
        "// dùng làm màu tạm trong lúc ảnh thật đang tải.\n"
        "export const TEXTURE_AVERAGE_COLORS = {\n" + ",\n".join(entries) + "\n};\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"{len(entries)} texture: {before / 1e6:.1f} MB PNG -> {after / 1e6:.1f} MB WebP")


if __name__ == "__main__":
    main()
