"""
Safety signs (ISO 7010 style) and small diagrams for the worker safety briefing, drawn as SVG and
rendered to PNG with PyMuPDF. Original drawings — no downloaded artwork.

    python -I scripts/briefing-docs/icons.py <out_dir>
"""
import os
import sys

import fitz  # PyMuPDF

BLUE, YELLOW, RED, GREEN, BLACK, WHITE = '#1f5aa6', '#f7c600', '#d32027', '#16924a', '#111111', '#ffffff'
AMBER, GREY = '#f2a516', '#6b7280'


def svg(body, w=100, h=100):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w * 6}" height="{h * 6}">{body}</svg>'


def mandatory(p):
    return svg(f'<circle cx="50" cy="50" r="48" fill="{BLUE}"/><g fill="{WHITE}" stroke="none">{p}</g>')


def warning(p):
    return svg(f'<path d="M50 5 L96 88 Q97 92 93 92 H7 Q3 92 4 88 Z" fill="{YELLOW}" stroke="{BLACK}" stroke-width="5" stroke-linejoin="round"/>'
               f'<g fill="{BLACK}">{p}</g>')


def prohibition(p):
    return svg(f'<circle cx="50" cy="50" r="44" fill="{WHITE}"/><g fill="{BLACK}">{p}</g>'
               f'<circle cx="50" cy="50" r="44" fill="none" stroke="{RED}" stroke-width="9"/>'
               f'<line x1="19" y1="19" x2="81" y2="81" stroke="{RED}" stroke-width="9"/>')


def safe(p, color=GREEN):
    return svg(f'<rect x="3" y="3" width="94" height="94" rx="8" fill="{color}"/><g fill="{WHITE}">{p}</g>')


PERSON_HEAD = '<circle cx="{x}" cy="{y}" r="6"/>'

ICONS = {
    # ── mandatory (blue) ──────────────────────────────────────────────────
    'helmet': mandatory(
        '<path d="M24 60 Q24 30 50 28 Q76 30 76 60 Z"/>'
        '<rect x="15" y="58" width="70" height="9" rx="4"/>'
        f'<rect x="46" y="28" width="8" height="30" fill="{BLUE}" opacity="0.35"/>'),
    'boots': mandatory(
        '<path d="M30 22 H54 V56 L72 62 Q82 65 82 74 V78 H30 Z"/>'
        f'<rect x="30" y="72" width="52" height="3" fill="{BLUE}"/>'),
    'vest': mandatory(
        '<path d="M33 22 H42 L50 36 L58 22 H67 L79 33 V80 H21 V33 Z"/>'
        f'<rect x="21" y="52" width="58" height="5" fill="{BLUE}"/><rect x="21" y="64" width="58" height="5" fill="{BLUE}"/>'
        f'<rect x="48.5" y="38" width="3" height="42" fill="{BLUE}"/>'),
    'goggles': mandatory(
        '<rect x="16" y="38" width="68" height="8" rx="4"/>'
        '<rect x="20" y="36" width="27" height="24" rx="10"/><rect x="53" y="36" width="27" height="24" rx="10"/>'
        f'<rect x="24" y="40" width="19" height="15" rx="6" fill="{BLUE}"/><rect x="57" y="40" width="19" height="15" rx="6" fill="{BLUE}"/>'
        '<rect x="45" y="44" width="10" height="6"/>'),
    'gloves': mandatory(
        '<rect x="30" y="20" width="8" height="30" rx="4"/><rect x="40" y="16" width="8" height="34" rx="4"/>'
        '<rect x="50" y="17" width="8" height="33" rx="4"/><rect x="60" y="22" width="8" height="28" rx="4"/>'
        '<path d="M30 44 H68 V64 Q68 72 60 74 H38 Q30 72 30 64 Z"/>'
        '<path d="M30 52 L20 40 Q17 36 21 34 Q24 33 27 37 L34 46 Z"/>'
        f'<rect x="34" y="74" width="30" height="10" rx="2"/><rect x="34" y="77" width="30" height="2" fill="{BLUE}"/>'),
    'ear': mandatory(
        '<path d="M28 50 Q28 18 50 18 Q72 18 72 50" fill="none" stroke="#fff" stroke-width="6"/>'
        '<rect x="18" y="44" width="18" height="30" rx="8"/><rect x="64" y="44" width="18" height="30" rx="8"/>'),
    'respirator': mandatory(
        '<path d="M50 14 Q74 14 76 40 Q78 64 66 76 Q58 84 50 84 Q42 84 34 76 Q22 64 24 40 Q26 14 50 14 Z" fill="none" stroke="#fff" stroke-width="4"/>'
        '<rect x="35" y="34" width="11" height="5" rx="2"/><rect x="54" y="34" width="11" height="5" rx="2"/>'
        '<path d="M34 52 Q50 44 66 52 L64 70 Q50 80 36 70 Z"/>'
        f'<circle cx="33" cy="64" r="8" fill="{WHITE}" stroke="{BLUE}" stroke-width="2.5"/>'
        f'<circle cx="67" cy="64" r="8" fill="{WHITE}" stroke="{BLUE}" stroke-width="2.5"/>'
        f'<circle cx="50" cy="66" r="3" fill="{BLUE}"/>'),
    'harness': mandatory(
        '<circle cx="50" cy="24" r="7"/>'
        '<path d="M40 34 H60 L62 58 H38 Z"/><rect x="39" y="58" width="8" height="24" rx="3"/><rect x="53" y="58" width="8" height="24" rx="3"/>'
        '<rect x="30" y="35" width="7" height="22" rx="3"/><rect x="63" y="35" width="7" height="22" rx="3"/>'
        f'<path d="M42 34 L58 56 M58 34 L42 56" stroke="{BLUE}" stroke-width="3"/>'
        '<path d="M50 34 Q72 22 74 10" fill="none" stroke="#fff" stroke-width="3"/>'),
    'wash': mandatory(
        '<path d="M22 60 Q22 46 34 46 H58 Q64 46 64 52 Q64 58 58 58 H46 L70 58 Q76 58 76 64 Q76 70 70 70 H40 Q22 70 22 60 Z"/>'
        '<path d="M48 16 Q54 26 54 30 Q54 36 48 36 Q42 36 42 30 Q42 26 48 16 Z"/>'
        '<path d="M64 24 Q68 31 68 33 Q68 37 64 37 Q60 37 60 33 Q60 31 64 24 Z"/>'),
    # ── warning (yellow) ──────────────────────────────────────────────────
    'w_electric': warning('<path d="M54 30 L36 62 H50 L44 84 L66 50 H52 L60 30 Z"/>'),
    'w_fall': warning(
        '<rect x="22" y="78" width="30" height="5"/><circle cx="62" cy="40" r="5"/>'
        '<path d="M58 46 L50 62 L56 66 L64 52 Z"/><path d="M52 60 L44 72 L48 75 L56 64 Z"/>'
        '<path d="M54 62 L64 70 L61 74 L52 67 Z"/><path d="M59 48 L72 44 L73 48 L61 53 Z"/>'),
    'w_vehicle': warning(
        '<rect x="26" y="56" width="34" height="16" rx="2"/><path d="M60 56 H70 L76 64 V72 H60 Z"/>'
        '<path d="M28 56 L42 38 L46 41 L34 56 Z"/><path d="M40 36 L52 32 L54 40 L44 42 Z"/>'
        f'<circle cx="34" cy="76" r="6"/><circle cx="66" cy="76" r="6"/><circle cx="34" cy="76" r="2.5" fill="{YELLOW}"/><circle cx="66" cy="76" r="2.5" fill="{YELLOW}"/>'),
    'w_load': warning(
        '<rect x="48" y="26" width="4" height="22"/><path d="M50 48 Q42 48 42 55 Q42 60 47 60" fill="none" stroke="#111" stroke-width="4"/>'
        '<path d="M44 60 L32 70 M56 60 L68 70" stroke="#111" stroke-width="3"/><rect x="28" y="68" width="44" height="16" rx="1"/>'),
    'w_flame': warning(
        '<path d="M50 32 Q66 48 62 64 Q60 76 50 78 Q38 78 36 66 Q34 56 44 48 Q44 58 50 60 Q54 50 50 32 Z"/>'
        '<rect x="32" y="80" width="36" height="4"/>'),
    'w_toxic': warning(
        '<circle cx="50" cy="50" r="13"/><rect x="43" y="58" width="14" height="8" rx="2"/>'
        f'<circle cx="45" cy="49" r="3.5" fill="{YELLOW}"/><circle cx="55" cy="49" r="3.5" fill="{YELLOW}"/>'
        '<path d="M32 70 L68 82 M68 70 L32 82" stroke="#111" stroke-width="5" stroke-linecap="round"/>'),
    'w_general': warning('<rect x="45" y="34" width="10" height="30" rx="4"/><circle cx="50" cy="75" r="6"/>'),
    'w_trip': warning(
        '<circle cx="46" cy="38" r="5"/><path d="M44 44 L52 60 L46 64 L40 50 Z"/><path d="M50 58 L64 70 L60 74 L46 64 Z"/>'
        '<path d="M46 62 L36 74 L32 71 L42 59 Z"/><path d="M47 47 L60 42 L61 46 L49 51 Z"/><rect x="60" y="74" width="16" height="9"/>'
        '<rect x="20" y="83" width="60" height="3"/>'),
    'w_hot': warning(
        '<rect x="28" y="72" width="44" height="8"/>'
        '<path d="M36 66 Q30 58 36 50 Q42 42 36 34" fill="none" stroke="#111" stroke-width="4"/>'
        '<path d="M50 66 Q44 58 50 50 Q56 42 50 34" fill="none" stroke="#111" stroke-width="4"/>'
        '<path d="M64 66 Q58 58 64 50 Q70 42 64 34" fill="none" stroke="#111" stroke-width="4"/>'),
    'w_excavation': warning(
        '<path d="M14 60 H38 L44 84 H56 L62 60 H86 V64 H65 L59 88 H41 L35 64 H14 Z"/>'
        '<circle cx="50" cy="40" r="5"/><path d="M47 46 L53 46 L55 62 L45 62 Z"/><path d="M45 62 L42 74 M55 62 L58 74" stroke="#111" stroke-width="4"/>'),
    # traffic cone — work next to a public road
    'w_traffic': warning(
        '<path d="M45 34 H55 L68 80 H32 Z"/>'
        f'<path d="M42 46 H58 L60.5 55 H39.5 Z" fill="{YELLOW}"/><path d="M37.5 62 H62.5 L65 71 H35 Z" fill="{YELLOW}"/>'
        '<rect x="26" y="79" width="48" height="6" rx="1"/>'),
    # slab on props, one prop broken — formwork / shoring collapse
    'w_collapse': warning(
        '<path d="M26 54 L74 49 L74 55 L26 60 Z"/>'
        '<rect x="32" y="59" width="4" height="24"/><rect x="47" y="57" width="4" height="26"/>'
        '<path d="M62 55 L67 54 L65 66 Z"/><path d="M61 71 L66 71 L64 83 Z"/>'
        '<rect x="20" y="82" width="60" height="4"/>'),
    # grinding disc breaking apart
    'w_disc': warning(
        '<circle cx="43" cy="66" r="15"/>'
        f'<circle cx="43" cy="66" r="4" fill="{YELLOW}"/>'
        f'<path d="M43 66 L57 59" stroke="{YELLOW}" stroke-width="3"/>'
        '<path d="M58 50 L66 45 L65 53 Z"/><path d="M62 62 L71 62 L66 68 Z"/><path d="M60 75 L69 79 L61 82 Z"/>'),
    # spade over a buried pipe — existing utilities
    'w_pipe': warning(
        '<rect x="26" y="52" width="48" height="3"/>'
        '<rect x="22" y="68" width="56" height="11" rx="5.5"/>'
        '<rect x="48" y="26" width="4" height="22"/><path d="M42 46 H58 L56 60 Q50 65 44 60 Z"/>'),
    # person going down a manhole, gas rising — confined space
    'w_confined': warning(
        '<circle cx="50" cy="44" r="6"/><path d="M43 52 H57 L58 68 H42 Z"/>'
        '<ellipse cx="50" cy="70" rx="26" ry="8"/>'
        '<path d="M35 62 Q39 56 35 50 Q31 44 35 38 M65 62 Q69 56 65 50 Q61 44 65 38" fill="none" stroke="#111" stroke-width="3"/>'),
    # ── prohibition (red) ─────────────────────────────────────────────────
    'p_flame': prohibition(
        '<path d="M50 22 Q70 42 64 62 Q60 76 50 78 Q36 78 34 64 Q32 52 44 42 Q44 54 50 56 Q56 44 50 22 Z"/>'),
    'p_under_load': prohibition(
        '<rect x="48" y="12" width="4" height="12"/><rect x="34" y="24" width="32" height="14"/>'
        '<circle cx="50" cy="50" r="5"/><path d="M45 57 H55 L56 74 H44 Z"/><rect x="44" y="74" width="4" height="12"/><rect x="52" y="74" width="4" height="12"/>'),
    'p_throw': prohibition(
        '<rect x="14" y="40" width="26" height="6"/><rect x="14" y="46" width="6" height="40"/>'
        '<rect x="46" y="44" width="14" height="14" transform="rotate(20 53 51)"/>'
        '<path d="M60 60 L60 80 L54 74 M60 80 L66 74" fill="none" stroke="#111" stroke-width="4"/>'),
    'p_phone': prohibition(
        '<rect x="38" y="20" width="24" height="44" rx="4"/>'
        f'<rect x="41" y="25" width="18" height="30" fill="{WHITE}"/><circle cx="50" cy="59" r="2.5" fill="{WHITE}"/>'
        '<circle cx="50" cy="70" r="0"/>'),
    'p_alcohol': prohibition(
        '<path d="M38 24 H62 L58 56 Q56 62 50 62 Q44 62 42 56 Z"/><rect x="48" y="62" width="4" height="14"/><rect x="40" y="76" width="20" height="4"/>'),
    # ── safe condition (green) / fire (red square) ───────────────────────
    'first_aid': safe('<rect x="40" y="18" width="20" height="64"/><rect x="18" y="40" width="64" height="20"/>'),
    'water': safe(
        '<rect x="20" y="22" width="34" height="9" rx="3"/><rect x="44" y="22" width="10" height="20" rx="3"/>'
        '<rect x="33" y="16" width="8" height="8"/>'
        '<path d="M49 46 Q53 52 53 55 Q53 59 49 59 Q45 59 45 55 Q45 52 49 46 Z"/>'
        '<path d="M38 64 H62 L59 86 H41 Z"/>'),
    'waste': safe(
        '<rect x="30" y="28" width="40" height="6" rx="2"/><rect x="44" y="22" width="12" height="6" rx="2"/>'
        '<path d="M33 37 H67 L63 84 H37 Z"/>'
        f'<rect x="42" y="43" width="4" height="34" fill="{GREEN}"/><rect x="54" y="43" width="4" height="34" fill="{GREEN}"/>'),
    'assembly': safe(
        '<circle cx="50" cy="50" r="6"/>'
        '<path d="M50 12 L58 24 H53 V34 H47 V24 H42 Z"/><path d="M50 88 L58 76 H53 V66 H47 V76 H42 Z"/>'
        '<path d="M12 50 L24 42 V47 H34 V53 H24 V58 Z"/><path d="M88 50 L76 42 V47 H66 V53 H76 V58 Z"/>'),
    'phone': safe(
        '<path d="M28 30 Q28 22 36 22 L42 34 L36 40 Q42 54 58 62 L64 56 L76 62 Q76 72 68 72 Q38 70 28 30 Z"/>'),
    'extinguisher': safe(
        '<rect x="40" y="34" width="22" height="50" rx="8"/><rect x="46" y="24" width="10" height="10"/>'
        '<path d="M56 26 H70 L76 34" fill="none" stroke="#fff" stroke-width="4"/>'
        '<path d="M44 30 Q32 32 30 46" fill="none" stroke="#fff" stroke-width="4"/>', color=RED),
}


def diagram(body, w=180, h=120):
    style = '<style>text{font-family:Arial;font-size:11px;font-weight:bold;fill:#111}</style>'
    return svg(style + f'<rect x="0" y="0" width="{w}" height="{h}" rx="8" fill="#ffffff"/>' + body, w, h)


ARROW = 'fill="none" stroke="#d32027" stroke-width="2"'

DIAGRAMS = {
    # Ladder: 1 m above the landing, 65-76 degrees
    'd_ladder': diagram(
        '<rect x="120" y="22" width="40" height="86" fill="#d1d5db"/><rect x="110" y="20" width="58" height="5" fill="#6b7280"/>'
        '<rect x="20" y="106" width="148" height="4" fill="#6b7280"/>'
        '<line x1="78" y1="106" x2="116" y2="8" stroke="#f2a516" stroke-width="4"/><line x1="90" y1="106" x2="128" y2="8" stroke="#f2a516" stroke-width="4"/>'
        + ''.join(f'<line x1="{78 + i * 3.8}" y1="{106 - i * 9.8}" x2="{90 + i * 3.8}" y2="{106 - i * 9.8}" stroke="#f2a516" stroke-width="2.5"/>' for i in range(1, 10))
        + f'<path d="M150 22 V8" {ARROW}/><path d="M146 8 H154 M146 22 H154" {ARROW}/><text x="134" y="17" font-size="10">1 m</text>'
        '<path d="M96 106 A18 18 0 0 0 84.5 89.2" fill="none" stroke="#111" stroke-width="1.5"/><text x="98" y="101">65-76°</text>'),
    # Excavation: shoring or slope from 1.2 m, spoil at least 0.5 m from the edge
    'd_excavation': diagram(
        '<path d="M8 40 H60 L74 104 H106 L120 40 H172 V112 H8 Z" fill="#c8a27a"/>'
        '<path d="M8 40 H60 L74 104 H106 L120 40 H172" fill="none" stroke="#6b4f2e" stroke-width="2"/>'
        '<path d="M136 40 Q150 18 166 40 Z" fill="#a17a52"/>'
        f'<path d="M120 32 H136" {ARROW}/><path d="M120 28 V36 M136 28 V36" {ARROW}/><text x="114" y="24">≥0.5 m</text>'
        f'<path d="M90 40 V104" {ARROW}/><path d="M86 40 H94 M86 104 H94" {ARROW}/><text x="52" y="76" fill="#111">1.2 m</text>'
        ),
    # Overhead power line: keep people and equipment away (3.25 m up to 33 kV, 5 m above — reg 164(a))
    'd_powerline': diagram(
        '<rect x="20" y="20" width="5" height="90" fill="#6b7280"/><rect x="155" y="20" width="5" height="90" fill="#6b7280"/>'
        '<path d="M22 24 Q90 40 158 24" fill="none" stroke="#111" stroke-width="2"/>'
        '<rect x="60" y="92" width="44" height="14" rx="2" fill="#f2a516"/><circle cx="68" cy="108" r="5" fill="#111"/><circle cx="96" cy="108" r="5" fill="#111"/>'
        '<line x1="96" y1="92" x2="130" y2="66" stroke="#f2a516" stroke-width="5"/>'
        f'<path d="M130 62 V36" {ARROW}/><path d="M126 62 H134 M126 36 H134" {ARROW}/><text x="96" y="20">3.25-5 m</text>'
        '<path d="M108 40 L116 30 L112 30 L118 20" fill="none" stroke="#d32027" stroke-width="2"/>'),
    # Manual handling: bend the knees, back straight, load close — not over 15 kg alone
    'd_lifting': diagram(
        '<g><circle cx="45" cy="34" r="7" fill="#111"/><path d="M45 42 L46 66" stroke="#111" stroke-width="6" stroke-linecap="round"/>'
        '<path d="M46 66 L60 72 L58 96" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/>'
        '<path d="M46 66 L34 80 L40 96" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/>'
        '<path d="M45 48 L56 70" stroke="#111" stroke-width="5" stroke-linecap="round"/><rect x="52" y="66" width="22" height="18" fill="#f2a516"/>'
        '<path d="M14 54 L22 62 L36 44" fill="none" stroke="#16924a" stroke-width="5"/></g>'
        '<g><circle cx="122" cy="52" r="7" fill="#111"/><path d="M128 56 L150 70" stroke="#111" stroke-width="6" stroke-linecap="round"/>'
        '<path d="M150 70 L150 96 M150 70 L146 96" stroke="#111" stroke-width="6" stroke-linecap="round"/>'
        '<path d="M132 60 L128 82" stroke="#111" stroke-width="5" stroke-linecap="round"/><rect x="116" y="82" width="22" height="16" fill="#f2a516"/>'
        '<path d="M156 30 L172 46 M172 30 L156 46" stroke="#d32027" stroke-width="5"/></g>'
        '<rect x="10" y="104" width="160" height="3" fill="#6b7280"/><text x="62" y="20">≤15 kg</text>'),
    # Waste from height: never thrown — a closed chute into the waste container
    'd_chute': diagram(
        '<rect x="12" y="10" width="44" height="98" fill="#d1d5db"/><rect x="56" y="30" width="6" height="4" fill="#6b7280"/>'
        '<path d="M60 30 L72 34 L82 92 L70 92 Z" fill="#f2a516"/>'
        '<path d="M62 92 H126 L120 110 H68 Z" fill="#16924a"/><rect x="10" y="108" width="160" height="3" fill="#6b7280"/>'
        f'<path d="M140 30 V108" {ARROW}/><path d="M136 30 H144 M136 108 H144" {ARROW}/><text x="146" y="74">&gt;2 m</text>'),
    # Noise: above 85 dB(A) — hearing protection
    'd_noise': diagram(
        '<circle cx="34" cy="64" r="20" fill="#9ca3af" stroke="#111" stroke-width="2"/>'
        + ''.join(f'<rect x="32" y="40" width="4" height="7" fill="#111" transform="rotate({k * 30} 34 64)"/>' for k in range(12))
        + '<circle cx="34" cy="64" r="5" fill="#111"/>'
        '<path d="M62 50 Q70 64 62 78 M72 42 Q84 64 72 86 M82 34 Q98 64 82 94" fill="none" stroke="#d32027" stroke-width="3"/>'
        '<circle cx="138" cy="60" r="22" fill="#f1c9a5" stroke="#111" stroke-width="2"/>'
        '<path d="M116 52 Q118 30 138 30 Q158 30 160 52" fill="none" stroke="#1f5aa6" stroke-width="5"/>'
        '<rect x="108" y="48" width="12" height="24" rx="5" fill="#1f5aa6"/><rect x="156" y="48" width="12" height="24" rx="5" fill="#1f5aa6"/>'
        '<path d="M124 100 L132 108 L150 88" fill="none" stroke="#16924a" stroke-width="5"/>'
        '<text x="52" y="112" font-size="14">&gt; 85 dB(A)</text>'),
}


def render(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for name, code in {**ICONS, **DIAGRAMS}.items():
        path = os.path.join(out_dir, f'{name}.svg')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(code)
        doc = fitz.open(path)
        pix = doc[0].get_pixmap(alpha=True)
        pix.save(os.path.join(out_dir, f'{name}.png'))
    return out_dir


if __name__ == '__main__':
    render(sys.argv[1])
