"""Nén texture PNG gốc sang WebP cho web và cập nhật bảng màu trung bình.

Chạy lại sau khi thêm hoặc sửa file trong assets/textures/*.png:
    python scripts/build_webp_textures.py
Cần: Pillow (pip install pillow). PNG gốc được giữ nguyên.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "textures"
OUT = SRC / "webp"
MANIFEST = ROOT / "data" / "textureManifest.js"


def main():
    OUT.mkdir(exist_ok=True)
    entries, before, after = [], 0, 0
    for png in sorted(SRC.glob("*_diffuse.png")):
        img = Image.open(png).convert("RGB")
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
