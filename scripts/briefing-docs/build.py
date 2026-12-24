"""
Builds the worker safety briefing (all languages) from one content source:
    scripts/briefing-docs/content/<language>.json   — the text, one file per language
    scripts/briefing-docs/icons.py                  — safety signs and diagrams (original drawings)

Output, for each brand and language:
    an editable PowerPoint (.pptx) and the PDF the app serves as the briefing template.

Needs Windows with PowerPoint (drives it over COM, which shapes Hebrew, Arabic, Thai, Sinhala and
Devanagari correctly and measures the text for the page flow) and pywin32 + PyMuPDF.

    python -I scripts/briefing-docs/build.py [--lang hebrew,english] [--brand safedoc,natan-valdman]
                                             [--pptx-dir <folder>] [--no-pdf]

A4 pages. Every page but the last ends with a signature strip ("I have read and understood this page") and the
last page with a "briefing details" table; the boxes stay blank and lib/briefings/system-briefing.ts
fills them (the worker's signature on every page; name, ID, date, validity, instructor and signature
in the table). The geometry is shared: lib/briefings/briefing-layout.json. The PDF carries the
layout marker in its keywords. Afterwards run:
    python -I scripts/render-template-pages.py
    python -I scripts/check-briefing-signature-zone.py
"""
import argparse
import importlib.util
import fitz  # PyMuPDF
import json
import os
import shutil
import tempfile

import pythoncom
import win32com.client

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

LANGS = ['hebrew', 'arabic', 'english', 'russian', 'thai', 'sinhala', 'nepali']
RTL = {'hebrew', 'arabic'}
FONTS = {'thai': 'Leelawadee UI', 'sinhala': 'Nirmala UI', 'nepali': 'Nirmala UI'}
LINE_SPACING = {'thai': 1.1, 'sinhala': 1.12, 'nepali': 1.15}  # tall vowel marks need air
BRANDS = {
    'safedoc': {'logo': os.path.join(ROOT, 'public', 'branding', 'safedoc-logo-full.png'),
                'pdf_dir': os.path.join(ROOT, 'public', 'briefing-templates'),
                'copy_dir': os.path.join(ROOT, 'public', 'briefing-copies')},
    'natan-valdman': {'logo': os.path.join(HERE, 'assets', 'natan-valdman-logo.jpeg'),
                      'pdf_dir': os.path.join(ROOT, 'public', 'briefing-templates', 'overrides', 'natan-valdman'),
                      'copy_dir': os.path.join(ROOT, 'public', 'briefing-copies', 'overrides', 'natan-valdman')},
}

# Hebrew copy (regulation 7(b), owner decision 2026-12-16): every briefing in another language also
# carries the Hebrew text. public/briefing-copies/<brand path>/hebrew.pdf — the Hebrew topics with a
# banner, no signature boxes; lib/briefings/hebrew-copy.ts appends it to the signed PDF.
COPY_MARKER = 'safedoc-briefing-hebrew-copy-v1'

# Signs and diagram for each topic (icons.py names).
VISUALS = {
    'ppe': (['helmet', 'boots', 'vest', 'goggles', 'gloves', 'ear'], None),
    'plant': (['w_vehicle', 'vest'], None),
    'road': (['w_traffic', 'vest'], None),
    'formwork': (['w_collapse', 'helmet', 'gloves', 'goggles'], None),
    'tools': (['w_disc', 'goggles', 'ear', 'gloves'], None),
    'utilities': (['w_pipe', 'w_electric'], None),
    'confined': (['w_confined', 'w_toxic'], None),
    'height': (['harness', 'w_fall'], 'd_ladder'),
    'electric': (['w_electric'], 'd_powerline'),
    'excavation': (['w_excavation', 'helmet'], 'd_excavation'),
    'hot_work': (['w_flame', 'extinguisher', 'p_flame', 'goggles'], None),
    'lifting': (['w_load', 'p_under_load'], None),
    'hazmat': (['w_toxic', 'gloves', 'goggles', 'respirator'], None),
    'noise': (['ear'], 'd_noise'),
    'dust': (['respirator', 'goggles'], None),
    'hygiene': (['water', 'wash', 'w_hot'], 'd_lifting'),
    'waste': (['waste', 'p_throw'], 'd_chute'),
    'emergency': (['first_aid', 'extinguisher', 'assembly', 'phone'], None),
    'general': (['p_alcohol', 'p_phone', 'w_general'], None),
}

# ── page geometry (points, A4) — lib/briefings/briefing-layout.json ──────────
with open(os.path.join(ROOT, 'lib', 'briefings', 'briefing-layout.json'), encoding='utf-8') as _fh:
    LAYOUT = json.load(_fh)
W, H = LAYOUT['page']['width'], LAYOUT['page']['height']
M = LAYOUT['margin']         # side margin
CW = W - 2 * M               # content width
VIS_W = 116                  # visuals column
SIGN = 54                    # sign size
GAP = 6
BODY_PAD = 7
STRIP = LAYOUT['strip']
FOOTER_TOP = STRIP['bottom'] + 5
PAGE_BOTTOM = LAYOUT['contentBottom']           # cards end above this
DETAILS = LAYOUT['details']
DECLARATION_BOTTOM = DETAILS['top'] - 10        # last page: the details table sits below

NAVY, AMBER, RED, GREEN, INK, GREY, LIGHT, LINE = (
    '#1f2f4a', '#f2a516', '#c81e1e', '#15803d', '#1f2937', '#6b7280', '#f6f8fb', '#d7dde6')

# MSO / PowerPoint constants
MSO_TRUE, MSO_FALSE = -1, 0
RECT, ROUNDED, OVAL = 1, 5, 9
AUTOSIZE_SHAPE = 1
ALIGN_LEFT, ALIGN_CENTER, ALIGN_RIGHT = 1, 2, 3
DIR_LTR, DIR_RTL = 1, 2
ANCHOR_MIDDLE = 3
SEND_TO_BACK = 1
PP_SAVE_PPTX, PP_SAVE_PDF = 24, 32


def bgr(hex_color):
    h = hex_color.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return r + (g << 8) + (b << 16)


def load_icons():
    spec = importlib.util.spec_from_file_location('briefing_icons', os.path.join(HERE, 'icons.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    out = os.path.join(tempfile.gettempdir(), 'safedoc-briefing-icons')
    mod.render(out)
    return out


class Deck:
    def __init__(self, app, lang, text, brand, icons_dir, copy=False):
        self.lang, self.t, self.brand, self.icons, self.copy = lang, text, brand, icons_dir, copy
        self.rtl = lang in RTL
        with open(os.path.join(HERE, 'content', 'hebrew.json'), encoding='utf-8') as fh:
            self.he = json.load(fh)
        self.he_fields = self.he['fields']
        self.font = FONTS.get(lang, 'Arial')
        self.pres = app.Presentations.Add(MSO_FALSE)
        self.pres.PageSetup.SlideWidth = W
        self.pres.PageSetup.SlideHeight = H
        self.slides = []

    # ── primitives ────────────────────────────────────────────────────────────
    def new_slide(self):
        slide = self.pres.Slides.Add(len(self.slides) + 1, 12)  # ppLayoutBlank
        self.slides.append(slide)
        return slide

    def x_start(self, x, w):
        """Mirror a left-based x for right-to-left pages."""
        return W - x - w if self.rtl else x

    def rect(self, slide, x, y, w, h, fill, shape=RECT, line=None):
        s = slide.Shapes.AddShape(shape, x, y, w, h)
        s.Fill.ForeColor.RGB = bgr(fill)
        if line:
            s.Line.ForeColor.RGB = bgr(line)
            s.Line.Weight = 0.75
        else:
            s.Line.Visible = MSO_FALSE
        if shape == ROUNDED:
            s.Adjustments.SetItem(1, 0.08)
        return s

    def picture(self, slide, path, x, y, w, h):
        return slide.Shapes.AddPicture(path, MSO_FALSE, MSO_TRUE, x, y, w, h)

    def textbox(self, slide, x, y, w, paragraphs, size=10.5, color=INK, bold=False, align=None, margin=2):
        """paragraphs: list of dicts {text, bold?, color?, size?, bullet?: 'do'|'dont', label?: str}."""
        box = slide.Shapes.AddTextbox(1, x, y, w, 20)
        tf = box.TextFrame2
        tf.WordWrap = MSO_TRUE
        tf.AutoSize = AUTOSIZE_SHAPE
        tf.MarginLeft = tf.MarginRight = margin
        tf.MarginTop = tf.MarginBottom = 1
        tf.TextRange.Text = '\r'.join(p['text'] for p in paragraphs)
        rng = tf.TextRange
        rng.Font.Name = self.font
        rng.Font.NameComplexScript = self.font
        rng.Font.NameOther = self.font
        rng.Font.Size = size
        rng.Font.Bold = MSO_TRUE if bold else MSO_FALSE
        rng.Font.Fill.ForeColor.RGB = bgr(color)
        for i, p in enumerate(paragraphs, start=1):
            para = rng.GetParagraphs(i, 1)
            pf = para.ParagraphFormat
            pf.TextDirection = DIR_RTL if self.rtl else DIR_LTR
            pf.Alignment = align or (ALIGN_RIGHT if self.rtl else ALIGN_LEFT)
            pf.SpaceWithin = LINE_SPACING.get(self.lang, 1.0)
            pf.LineRuleBefore = MSO_FALSE
            pf.SpaceBefore = p.get('space', 0)
            if 'size' in p:
                para.Font.Size = p['size']
            if 'color' in p:
                para.Font.Fill.ForeColor.RGB = bgr(p['color'])
            if p.get('bold'):
                para.Font.Bold = MSO_TRUE
            if p.get('label'):
                lab = para.GetCharacters(1, len(p['label']))
                lab.Font.Bold = MSO_TRUE
                lab.Font.Fill.ForeColor.RGB = bgr(RED)
            if p.get('bullet'):
                ok = p['bullet'] == 'do'
                pf.LeftIndent = 15
                pf.FirstLineIndent = -15
                b = pf.Bullet
                b.Visible = MSO_TRUE
                b.Type = 1
                b.UseTextFont = MSO_FALSE
                b.UseTextColor = MSO_FALSE
                b.Font.Name = 'Wingdings'
                b.Character = 252 if ok else 251
                b.Font.Fill.ForeColor.RGB = bgr(GREEN if ok else RED)
                b.RelativeSize = 1.15
        return box

    # ── blocks ────────────────────────────────────────────────────────────────
    def page_header(self, slide):
        logo_h = 62
        from PIL import Image
        iw, ih = Image.open(self.brand['logo']).size
        logo_w = logo_h * iw / ih
        # logo on the end side (left for RTL, right for LTR); title on the start side
        lx = M if self.rtl else W - M - logo_w
        self.picture(slide, self.brand['logo'], lx, 16, logo_w, logo_h)
        tw = CW - logo_w - 14
        tx = self.x_start(M, tw)
        title = self.textbox(slide, tx, 16, tw, [{'text': self.t['title']}], size=21, color=NAVY, bold=True)
        sub = self.textbox(slide, tx, 16 + title.Height + 2, tw, [
            {'text': self.t['subtitle'], 'size': 10.5, 'color': INK},
            {'text': self.t['basis'], 'size': 8.5, 'color': GREY, 'space': 2},
        ])
        y = max(16 + logo_h, sub.Top + sub.Height) + 8
        self.rect(slide, M, y, CW, 3, AMBER)
        y += 10
        # emergency strip
        em = self.rect(slide, M, y, CW, 30, '#fdecec', shape=ROUNDED, line='#f3b4b4')
        icon = os.path.join(self.icons, 'phone.png')
        self.picture(slide, icon, self.x_start(M + 6, 22), y + 4, 22, 22)
        txt = self.textbox(slide, self.x_start(M + 34, CW - 44), y, CW - 44, [
            {'text': f"{self.t['emergency_title']}: {self.t['emergency']}"}], size=11.5, color=RED, bold=True)
        txt.Top = y + (30 - txt.Height) / 2
        em.Height = 30
        return y + 30 + 10

    def small_header(self, slide):
        t = self.textbox(slide, M, 12, CW, [{'text': self.t['title']}], size=9, color=GREY, bold=True)
        self.rect(slide, M, 12 + t.Height + 3, CW, 1.5, AMBER)
        return 12 + t.Height + 12

    def page_strip(self, slide):
        """Every page: "I have read and understood this page" + a blank box for the worker's signature."""
        top, bottom = STRIP['top'], STRIP['bottom']
        self.rect(slide, M, top, CW, bottom - top, '#ffffff', line=LINE)
        sig = LAYOUT['pageSignature']['rtl' if self.rtl else 'ltr']
        box = slide.Shapes.AddShape(RECT, sig['x'] - 2, sig['top'] - 2, sig['w'] + 4, sig['h'] + 4)
        box.Fill.Visible = MSO_FALSE
        box.Line.ForeColor.RGB = bgr('#94a3b8')
        box.Line.Weight = 0.75
        box.Line.DashStyle = 4  # msoLineDash
        lw = CW - sig['w'] - 30
        lab = self.textbox(slide, self.x_start(M + 10, lw), top, lw, [{'text': self.t['page_sign']}], size=9,
                           color=NAVY, bold=True)
        lab.Top = top + (bottom - top - lab.Height) / 2

    def details_table(self, slide):
        """Last page: the briefing details the app fills in (value cells stay blank)."""
        top = DETAILS['top']
        bar = self.rect(slide, M, top, CW, DETAILS['titleHeight'], NAVY)
        title = self.textbox(slide, self.x_start(M + 8, CW - 16), top, CW - 16, [{'text': self.t['details_title']}],
                             size=11, color='#ffffff', bold=True)
        title.Top = top + (DETAILS['titleHeight'] - title.Height) / 2
        lw = DETAILS['labelWidth']
        val = DETAILS['value']['rtl' if self.rtl else 'ltr']
        lx = W - M - lw if self.rtl else M
        hebrew = self.he_fields
        for f in DETAILS['fields']:
            self.rect(slide, lx, f['top'], lw, f['h'], LIGHT, line=LINE)
            self.rect(slide, val['x'], f['top'], val['w'], f['h'], '#ffffff', line=LINE)
            paras = [{'text': self.t['fields'][f['key']], 'size': 9, 'bold': True, 'color': NAVY}]
            if self.lang != 'hebrew':
                paras.append({'text': hebrew[f['key']], 'size': 7.5, 'color': GREY})
            box = self.textbox(slide, lx + 4, f['top'], lw - 8, paras, margin=2)
            if self.lang != 'hebrew' and not self.rtl:
                # the Hebrew line reads right-to-left, kept on the page's start side
                hp = box.TextFrame2.TextRange.GetParagraphs(2, 1).ParagraphFormat
                hp.TextDirection = DIR_RTL
                hp.Alignment = ALIGN_LEFT
            shrink = 1.0
            while box.Height > f['h'] - 2 and shrink > 0.7:  # long labels (Sinhala, Thai) shrink to fit
                shrink -= 0.05
                for i, p in enumerate(paras, start=1):
                    box.TextFrame2.TextRange.GetParagraphs(i, 1).Font.Size = p['size'] * shrink
            box.Top = f['top'] + (f['h'] - box.Height) / 2
        return bar

    def footer(self, slide, n, total):
        text = self.t['copy_footer' if self.copy else 'footer'].replace('{n}', str(n)).replace('{N}', str(total))
        self.textbox(slide, M, FOOTER_TOP, CW, [{'text': text}], size=8, color=GREY, align=ALIGN_CENTER)

    def topic_card(self, slide, y, number, topic):
        made = []
        bar_h = 24
        bar = self.rect(slide, M, y, CW, bar_h, NAVY)
        made.append(bar)
        badge = self.rect(slide, self.x_start(M + 5, 18), y + 3, 18, 18, AMBER, shape=OVAL)
        made.append(badge)
        num = self.textbox(slide, self.x_start(M + 3, 22), y + 3, 22, [{'text': str(number)}], size=10, color=NAVY,
                           bold=True, align=ALIGN_CENTER, margin=0)
        num.Top = y + 3 + (18 - num.Height) / 2
        made.append(num)
        title = self.textbox(slide, self.x_start(M + 28, CW - 36), y, CW - 36, [{'text': topic['title']}], size=13,
                             color='#ffffff', bold=True)
        if title.Height > bar_h + 6:  # a long title takes two lines: the bar grows with it
            bar_h = title.Height
            bar.Height = bar_h
        title.Top = y + (bar_h - title.Height) / 2
        made.append(title)

        body_y = y + bar_h
        text_w = CW - VIS_W - 3 * BODY_PAD
        paras = [{'text': f"{self.t['risk_label']} {topic['risks']}", 'label': self.t['risk_label'], 'space': 0}]
        paras += [{'text': s, 'bullet': 'do', 'space': 3} for s in topic['do']]
        paras += [{'text': s, 'bullet': 'dont', 'space': 3} for s in topic['dont']]
        body = self.textbox(slide, self.x_start(M + BODY_PAD, text_w), body_y + BODY_PAD, text_w, paras)
        made.append(body)

        signs, diagram = VISUALS[topic['key']]
        vx = M + CW - BODY_PAD - VIS_W  # visuals column on the end side
        vx = W - vx - VIS_W if self.rtl else vx
        vy = body_y + BODY_PAD
        for i, name in enumerate(signs):
            col, row = i % 2, i // 2
            sx = vx + col * (SIGN + (VIS_W - 2 * SIGN))
            made.append(self.picture(slide, os.path.join(self.icons, f'{name}.png'), sx, vy + row * (SIGN + GAP), SIGN, SIGN))
        vis_h = ((len(signs) + 1) // 2) * (SIGN + GAP) - GAP if signs else 0
        if diagram:
            dh = VIS_W * 2 / 3
            dy = vy + vis_h + (GAP if signs else 0)
            pic = self.picture(slide, os.path.join(self.icons, f'{diagram}.png'), vx, dy, VIS_W, dh)
            pic.Line.Visible = MSO_TRUE
            pic.Line.ForeColor.RGB = bgr(LINE)
            pic.Line.Weight = 0.75
            made.append(pic)
            vis_h = dy + dh - vy
        body_h = max(body.Height, vis_h) + 2 * BODY_PAD
        bg = self.rect(slide, M, body_y, CW, body_h, LIGHT, line=LINE)
        bg.ZOrder(SEND_TO_BACK)
        made.append(bg)
        return made, bar_h + body_h

    def declaration(self, slide, y):
        made = []
        box_w = CW
        head = self.textbox(slide, self.x_start(M + 10, box_w - 20), y + 8, box_w - 20,
                            [{'text': self.t['declaration_title']}], size=13, color=NAVY, bold=True)
        declaration = self.t['declaration']
        if self.t.get('hebrew_copy'):  # other languages: the worker also received the Hebrew text
            declaration += ' ' + self.t['hebrew_copy']
        paras = [{'text': declaration, 'size': 10.5},
                 {'text': self.t['instructor_confirmation'], 'size': 9.5, 'bold': True, 'color': NAVY, 'space': 5}]
        hebrew_line = None
        if self.lang != 'hebrew':  # the instructor's line also in Hebrew
            paras.append({'text': self.he['instructor_confirmation'], 'size': 8.5, 'color': NAVY, 'space': 1})
            hebrew_line = len(paras)
        paras.append({'text': self.t['validity'], 'size': 9, 'color': GREY, 'space': 5})
        body = self.textbox(slide, self.x_start(M + 10, box_w - 20), head.Top + head.Height + 2, box_w - 20, paras)
        if hebrew_line and not self.rtl:
            hp = body.TextFrame2.TextRange.GetParagraphs(hebrew_line, 1).ParagraphFormat
            hp.TextDirection = DIR_RTL
            hp.Alignment = ALIGN_LEFT
        h = body.Top + body.Height + 8 - y
        frame = self.rect(slide, M, y, box_w, h, '#fff8e6', shape=ROUNDED, line=AMBER)
        frame.ZOrder(SEND_TO_BACK)
        made += [head, body, frame]
        return made, h

    # ── document ──────────────────────────────────────────────────────────────
    @staticmethod
    def shift(shapes, dy):
        for s in shapes:
            s.Top = s.Top + dy

    def copy_banner(self, slide, y):
        txt = self.textbox(slide, self.x_start(M + 10, CW - 20), y + 5, CW - 20, [{'text': self.t['copy_banner']}],
                           size=10.5, color=NAVY, bold=True)
        h = txt.Height + 10
        frame = self.rect(slide, M, y, CW, h, '#eef4ff', shape=ROUNDED, line='#9db8e8')
        frame.ZOrder(SEND_TO_BACK)
        return y + h + 10

    def build(self):
        slide = self.new_slide()
        y = self.page_header(slide)
        if self.copy:
            y = self.copy_banner(slide, y)
        cards = [[]]  # per slide: (shapes, bottom)
        for i, topic in enumerate(self.t['topics'], start=1):
            made, h = self.topic_card(slide, y, i, topic)
            if y + h > PAGE_BOTTOM:
                for s in made:
                    s.Delete()
                slide = self.new_slide()
                cards.append([])
                y = self.small_header(slide)
                made, h = self.topic_card(slide, y, i, topic)
            cards[-1].append((made, y + h))
            y += h + 9
        # full pages: spread the cards over the page instead of one gap at the bottom
        for page in cards[:-1]:
            if len(page) > 1:
                step = min((PAGE_BOTTOM - page[-1][1]) / (len(page) - 1), 22)
                for k, (made, _) in enumerate(page):
                    self.shift(made, k * step)
        if self.copy:  # the Hebrew copy: topics only — the signed document is the worker's language
            total = len(self.slides)
            for n, s in enumerate(self.slides, start=1):
                self.footer(s, n, total)
            return total
        made, h = self.declaration(slide, y)
        if y + h > DECLARATION_BOTTOM:
            for s in made:
                s.Delete()
            slide = self.new_slide()
            y = self.small_header(slide)
            made, h = self.declaration(slide, y)
        # the declaration sits right above the details table, as one signing block
        self.shift(made, DECLARATION_BOTTOM - (y + h))
        self.details_table(slide)
        total = len(self.slides)
        for n, s in enumerate(self.slides, start=1):
            if n < total:  # the last page is signed in the details table (owner, 2026-12-16: one signature there)
                self.page_strip(s)
            self.footer(s, n, total)
        return total

    def save(self, app, pptx_path=None, pdf_path=None):
        """PowerPoint refuses to export an unsaved, window-less presentation: save it, reopen, export."""
        target = os.path.normpath(pptx_path) if pptx_path else os.path.join(tempfile.mkdtemp(), 'briefing.pptx')
        self.pres.SaveCopyAs(target, PP_SAVE_PPTX)
        self.pres.Close()
        if pdf_path:
            copy = app.Presentations.Open(target, MSO_TRUE, MSO_FALSE, MSO_FALSE)
            try:
                copy.SaveAs(os.path.normpath(pdf_path), PP_SAVE_PDF)
            finally:
                copy.Close()
            mark_layout(pdf_path, COPY_MARKER if self.copy else LAYOUT['marker'])
        if not pptx_path:
            shutil.rmtree(os.path.dirname(target), ignore_errors=True)


def mark_layout(pdf_path, marker):
    """The app fills the signature boxes only in templates that carry the layout marker."""
    doc = fitz.open(pdf_path)
    meta = dict(doc.metadata or {})
    meta['keywords'] = marker
    doc.set_metadata({k: v for k, v in meta.items() if k in (
        'author', 'producer', 'creator', 'title', 'subject', 'keywords', 'creationDate', 'modDate') and v is not None})
    tmp = pdf_path + '.tmp'
    doc.save(tmp, deflate=True)
    doc.close()
    os.replace(tmp, pdf_path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lang', default=','.join(LANGS))
    ap.add_argument('--brand', default=','.join(BRANDS))
    ap.add_argument('--pptx-dir')
    ap.add_argument('--pptx-name', default='{brand}-{lang}.pptx')
    ap.add_argument('--no-pdf', action='store_true')
    ap.add_argument('--pdf-dir', help='write the PDFs here instead of public/briefing-templates')
    ap.add_argument('--no-copy', action='store_true', help='skip the Hebrew copy (public/briefing-copies)')
    args = ap.parse_args()

    icons = load_icons()
    pythoncom.CoInitialize()
    # Early binding for the Office library too (TextRange2.Paragraphs / Characters take arguments).
    win32com.client.gencache.EnsureModule('{2DF8D04C-5BFA-101B-BDE5-00AA0044DE52}', 0, 2, 8)
    app = win32com.client.gencache.EnsureDispatch('PowerPoint.Application')
    try:
        for brand_name in args.brand.split(','):
            brand = BRANDS[brand_name]
            for lang in args.lang.split(','):
                with open(os.path.join(HERE, 'content', f'{lang}.json'), encoding='utf-8') as fh:
                    text = json.load(fh)
                deck = Deck(app, lang, text, brand, icons)
                pages = deck.build()
                pptx = None
                if args.pptx_dir:
                    os.makedirs(args.pptx_dir, exist_ok=True)
                    pptx = os.path.join(args.pptx_dir, args.pptx_name.format(brand=brand_name, lang=lang))
                pdf = None
                if not args.no_pdf:
                    out_dir = args.pdf_dir or brand['pdf_dir']
                    os.makedirs(out_dir, exist_ok=True)
                    pdf = os.path.join(out_dir, f'{lang}.pdf')
                deck.save(app, pptx, pdf)
                print(f'{brand_name:14s} {lang:8s} {pages} pages', pdf or '', pptx or '')
            if not args.no_copy and not args.no_pdf and not args.pdf_dir:
                with open(os.path.join(HERE, 'content', 'hebrew.json'), encoding='utf-8') as fh:
                    text = json.load(fh)
                deck = Deck(app, 'hebrew', text, brand, icons, copy=True)
                pages = deck.build()
                os.makedirs(brand['copy_dir'], exist_ok=True)
                pdf = os.path.join(brand['copy_dir'], 'hebrew.pdf')
                deck.save(app, None, pdf)
                print(f'{brand_name:14s} copy     {pages} pages', pdf)
    finally:
        if app.Presentations.Count == 0:
            app.Quit()


if __name__ == '__main__':
    main()
