"""Shrinks the rendered pictures to small opaque palette PNGs for the app (the PDF embeds them as they
are, lib/documents/indexed-png.ts) and adds the protective-equipment signs.

    python scripts/info-summary-art/pack.py <rendered dir>   ->  public/info-summary/
"""
import io
import sys
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'briefing-docs'))
from icons import BLUE, ICONS, mandatory  # noqa: E402

out = HERE.parents[1] / 'public' / 'info-summary'
out.mkdir(parents=True, exist_ok=True)

FACE = '<path d="M50 14 Q74 14 76 40 Q78 64 66 76 Q58 84 50 84 Q42 84 34 76 Q22 64 24 40 Q26 14 50 14 Z" fill="none" stroke="#fff" stroke-width="4"/>'
EYES = '<rect x="35" y="36" width="11" height="5" rx="2"/><rect x="54" y="36" width="11" height="5" rx="2"/>'
SIGNS = {
    'helmet': ICONS['helmet'], 'shoes': ICONS['boots'], 'vest': ICONS['vest'], 'gloves': ICONS['gloves'],
    'eyes': ICONS['goggles'], 'ears': ICONS['ear'], 'chem_mask': ICONS['respirator'], 'harness': ICONS['harness'],
    'boots': mandatory('<path d="M34 14 H58 V58 L76 65 Q84 68 84 77 V82 H34 Z"/>'
                       f'<rect x="34" y="75" width="50" height="3" fill="{BLUE}"/><rect x="34" y="22" width="24" height="3" fill="{BLUE}"/>'),
    'dust_mask': mandatory(FACE + EYES + '<path d="M33 54 Q50 42 67 54 Q68 74 50 78 Q32 74 33 54 Z"/>'
                           '<path d="M33 56 L23 48 M67 56 L77 48" stroke="#fff" stroke-width="3"/>'
                           f'<circle cx="50" cy="63" r="5.5" fill="{BLUE}"/>'),
    'welding': mandatory('<path d="M28 18 H72 Q77 18 77 26 V56 Q74 80 50 86 Q26 80 23 56 V26 Q23 18 28 18 Z"/>'
                         f'<rect x="33" y="34" width="34" height="15" rx="2" fill="{BLUE}"/>'),
    'gas_meter': mandatory('<rect x="42" y="10" width="16" height="12" rx="3"/><rect x="28" y="20" width="44" height="66" rx="8"/>'
                           f'<rect x="35" y="29" width="30" height="20" rx="2" fill="{BLUE}"/><path d="M38 41 L44 41 L48 33 L53 45 L56 39 L62 39" fill="none" stroke="#fff" stroke-width="2.6"/>'
                           f'<circle cx="41" cy="60" r="4" fill="{BLUE}"/><circle cx="59" cy="60" r="4" fill="{BLUE}"/><circle cx="41" cy="74" r="4" fill="{BLUE}"/><circle cx="59" cy="74" r="4" fill="{BLUE}"/>'),
    'rescue': mandatory('<path d="M50 10 L22 84 M50 10 L78 84" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M50 10 V46" stroke="#fff" stroke-width="3"/>'
                        '<circle cx="50" cy="48" r="6.5"/><path d="M42 56 H58 Q61 56 61 60 V72 H56 V90 H44 V72 H39 V60 Q39 56 42 56 Z"/>'),
    'face': mandatory('<path d="M22 30 Q50 10 78 30 L76 38 Q50 24 24 38 Z"/><path d="M27 42 Q50 30 73 42 V68 Q66 86 50 88 Q34 86 27 68 Z" fill="none" stroke="#fff" stroke-width="5"/>'
                      '<path d="M37 72 L55 48 M50 77 L64 58" stroke="#fff" stroke-width="3.5"/>'),
    'breath': mandatory('<path d="M36 24 Q50 14 64 24 L68 46 Q62 60 50 62 Q38 60 32 46 Z"/>'
                        f'<rect x="38" y="28" width="24" height="12" rx="4" fill="{BLUE}"/><circle cx="50" cy="51" r="5" fill="{BLUE}"/>'
                        '<path d="M50 60 Q48 76 62 74" fill="none" stroke="#fff" stroke-width="4.5"/><rect x="62" y="58" width="14" height="30" rx="6"/><rect x="66" y="52" width="6" height="6"/>'),
    'insulated': mandatory('<path d="M30 88 V50 L24 40 Q22 33 28 34 L36 44 V20 Q36 15 40 15 Q44 15 44 20 V38 V14 Q44 9 48.5 9 Q53 9 53 14 V38 V18 Q53 13 57 13 Q61 13 61 18 V42 V26 Q61 21 65 21 Q69 21 69 26 V60 Q69 70 64 76 V88 Z"/>'
                           f'<path d="M54 46 L42 64 H50 L46 80 L60 60 H51 Z" fill="{BLUE}"/>'),
    'knees': mandatory('<path d="M36 12 H60 L64 40 Q66 50 60 58 V88 H40 V60 Q32 50 33 40 Z" fill="none" stroke="#fff" stroke-width="4"/>'
                       '<rect x="30" y="35" width="38" height="28" rx="11"/>'
                       f'<rect x="38" y="42" width="22" height="14" rx="6" fill="{BLUE}"/>'),
}


def save(im: Image.Image, name: str, width: int, colors: int, background: str) -> None:
    im = im.convert('RGBA')
    if name.startswith('hero-'):  # closer to the worker, unless something is drawn up there
        x, y = round(im.width * 0.09), round(im.height * 0.09)
        empty = lambda box: all(lo == hi for lo, hi in im.crop(box).getextrema())  # noqa: E731
        if empty((0, 0, im.width, y)) and empty((0, 0, x, round(im.height * 0.8))):
            im = im.crop((x, y, im.width, im.height))
    im = im.resize((width, round(width * im.height / im.width)), Image.LANCZOS)
    flat = Image.new('RGBA', im.size, background)
    flat.alpha_composite(im)
    flat.convert('RGB').quantize(colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(out / name, optimize=True)


for old in out.glob('*.png'):
    old.unlink()
for f in sorted(Path(sys.argv[1]).glob('*.png')):
    save(Image.open(f), f.name, 480, 64, '#e8eef6' if f.name.startswith('hero-') else '#ffffff')
for key, svg in SIGNS.items():
    png = fitz.open(stream=svg.encode(), filetype='svg')[0].get_pixmap(alpha=True).tobytes('png')
    save(Image.open(io.BytesIO(png)), f'ppe-{key}.png', 160, 16, '#ffffff')

files = list(out.glob('*.png'))
print(len(files), 'pictures', sum(f.stat().st_size for f in files) // 1024, 'KB')
