#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""공유 카드(og.png 1200×630)와 아이콘을 만든다.

화면과 같은 팔레트(종이·청록·구리)를 쓰고, 외부 이미지 없이 Pillow 로만 그린다.
실행: python3 scripts/make_og.py
"""
from __future__ import annotations

import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)

FONT_SANS = [
    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf",
    "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
]
FONT_SANS_B = [
    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.otf",
    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf",
    "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf",
]
FONT_SERIF_B = [
    "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Bold.otf",
    "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf",
    "/usr/share/fonts/truetype/nanum/NanumMyeongjoBold.ttf",
]
FONT_MONO = ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"]

PAPER = (245, 243, 238)
CARD = (255, 253, 248)
INK = (23, 21, 18)
INK2 = (48, 43, 36)
MUT = (77, 70, 58)
FAINT = (106, 97, 82)
RULE = (216, 208, 191)
TEAL = (18, 60, 58)
COPPER = (162, 78, 38)
AMBER = (232, 190, 120)


def _font(paths, size):
    for p in paths:
        if pathlib.Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                continue
    return ImageFont.load_default()


def sans(size): return _font(FONT_SANS, size)
def sans_b(size): return _font(FONT_SANS_B, size)
def serif_b(size): return _font(FONT_SERIF_B, size)
def mono(size): return _font(FONT_MONO, size)


def og_card() -> None:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    d.rectangle([0, 0, W, 10], fill=TEAL)
    d.ellipse([-200, -260, 430, 270], fill=(233, 236, 229))
    d.ellipse([980, 470, 1360, 800], fill=(246, 236, 226))

    d.rounded_rectangle([64, 54, 118, 108], radius=12, fill=TEAL)
    d.text((74, 70), "DB", font=mono(26), fill=(240, 246, 244))
    d.text((132, 62), "Databrief", font=sans_b(30), fill=INK)
    d.text((132, 96), "표에서 보고서까지", font=sans(20), fill=MUT)

    d.text((64, 160), "표 한 장,", font=serif_b(60), fill=INK)
    d.text((64, 232), "보고서 한 장", font=serif_b(54), fill=TEAL)
    d.line([64, 312, 210, 312], fill=COPPER, width=5)
    d.text((64, 332), "프로파일 · 이상치 · 집단 통계 · 상관 · 4개 모형 비교", font=sans(22), fill=INK2)
    d.text((64, 370), "붙여넣은 표는 브라우저 안에서만 처리합니다 (전송 0 · seed 고정)", font=sans(21), fill=MUT)

    x, y, w = 668, 152, 468
    d.rounded_rectangle([x, y, x + w, y + 336], radius=16, fill=CARD, outline=RULE, width=2)
    d.line([x, y + 56, x + w, y + 56], fill=RULE, width=1)
    d.text((x + 22, y + 16), "모형 비교", font=sans_b(21), fill=INK)
    d.text((x + w - 210, y + 21), "합성 예시 · KPI", font=mono(15), fill=FAINT)
    d.text((x + 22, y + 74), "0.895", font=serif_b(66), fill=TEAL)
    d.text((x + 218, y + 96), "시험 R²", font=mono(19), fill=MUT)
    d.text((x + 218, y + 126), "최적 Ridge", font=sans_b(18), fill=COPPER)

    rows = [("Linear", "0.894", "5.62"), ("Ridge", "0.895", "5.61"), ("Tree", "0.805", "7.34"), ("Forest", "0.851", "6.42")]
    yy = y + 178
    d.text((x + 24, yy), "모형", font=mono(14), fill=FAINT)
    d.text((x + 268, yy), "R²", font=mono(14), fill=FAINT)
    d.text((x + 366, yy), "MAE", font=mono(14), fill=FAINT)
    d.line([x + 22, yy + 22, x + w - 22, yy + 22], fill=RULE, width=1)
    yy += 32
    for name, r2, mae in rows:
        col = COPPER if name == "Ridge" else INK2
        d.text((x + 24, yy), name, font=sans_b(19) if name == "Ridge" else sans(19), fill=col)
        d.text((x + 262, yy), r2, font=mono(18), fill=col)
        d.text((x + 362, yy), mae, font=mono(18), fill=col)
        yy += 34

    img.save(ROOT / "og.png", optimize=True)
    print("og.png", img.size)


def icons() -> None:
    im = Image.new("RGB", (180, 180), TEAL)
    d = ImageDraw.Draw(im)
    # 세 줄의 표 + 상승선
    d.rounded_rectangle([40, 50, 118, 58], radius=4, fill=(226, 238, 234))
    d.rounded_rectangle([40, 82, 136, 90], radius=4, fill=(158, 195, 186))
    d.rounded_rectangle([40, 114, 104, 122], radius=4, fill=(158, 195, 186))
    d.line([88, 148, 106, 128, 124, 140, 148, 100], fill=AMBER, width=9, joint="curve")
    im.save(ASSETS / "apple-touch-icon.png", optimize=True)
    im.resize((32, 32), Image.LANCZOS).save(ASSETS / "favicon-32.png", optimize=True)
    im.resize((192, 192), Image.LANCZOS).save(ASSETS / "icon-192.png", optimize=True)
    print("icons ok")


def favicon_svg() -> None:
    (ASSETS / "favicon.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Databrief">'
        '<rect width="64" height="64" rx="12" fill="#123c3a"/>'
        '<rect x="14" y="17" width="28" height="4" rx="2" fill="#e2eeea"/>'
        '<rect x="14" y="28" width="36" height="4" rx="2" fill="#9ec3ba"/>'
        '<rect x="14" y="39" width="22" height="4" rx="2" fill="#9ec3ba"/>'
        '<path d="M30 50 L38 42 L45 47 L54 34" fill="none" stroke="#e8be78" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
        "</svg>\n",
        encoding="utf-8",
    )
    print("favicon.svg ok")


if __name__ == "__main__":
    og_card()
    icons()
    favicon_svg()
