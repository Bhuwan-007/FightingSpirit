"""Lays out Quill's design sheet. Run: python art/quill_sheet.py lookout-background.jpg"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'quill')
G = lambda n: Image.open(f'{D}/{n}.png').convert('RGBA')
def tight(im): return im.crop(im.split()[3].point(lambda a: 255 if a > 12 else 0).getbbox())
def fit(im, h): return im.resize((round(im.width * h / im.height), round(h)), Image.LANCZOS)
def font(s, b=False): return ImageFont.truetype(r'C:\Windows\Fonts\georgia' + ('b' if b else '') + '.ttf', s)
W, H, T = 2600, 2490, 1230
c = Image.new('RGBA', (W, H), '#b9c4c6'); d = ImageDraw.Draw(c)
d.rectangle((1760, 0, W, T), fill='#8c2f33'); d.rectangle((0, T, W, H), fill='#e3dacb'); d.rectangle((0, T, W, T + 7), fill='#2b2839')
for n, cx in (('front', 330), ('side', 900), ('back', 1410)):
    im = G(n); b = im.split()[3].point(lambda a: 255 if a > 12 else 0).getbbox(); im = im.crop(b).resize((round((b[2] - b[0]) * 1.08), round((b[3] - b[1]) * 1.08)), Image.LANCZOS)
    c.alpha_composite(im, (cx - im.width // 2, 1175 - im.height))
f = G('face').resize((840, 840), Image.LANCZOS); c.alpha_composite(f.crop((0, 0, 840, 700)), (1760, 0))
d.rectangle((1760, 700, W, 707), fill='#2b2839'); d.rectangle((1760, 708, W, T - 1), fill='#cbbfae')
q = G('face-strike').resize((840, 840), Image.LANCZOS); c.alpha_composite(q.crop((0, 130, 840, 652)), (1760, 708))
ink, red = '#2b2839', '#b93a2b'
def label(x, y, t, s): d.text((x, y), t, font=font(34, True), fill=red); d.text((x, y + 44), s, font=font(23), fill=ink)
# top strip: the glide as three moments. Lower strip: spin, vault, long stroke
label(40, T + 30, 'Glide', 'Long, low, level steps. The brush paints the path.')
for n, x, cut in (('glide-0', 10, 230), ('glide-1', 480, 330), ('glide', 960, 330)):
    im = G(n).crop((cut, 0, 1500, 1000)); im = im.resize((round(im.width * .50), 500), Image.LANCZOS); c.alpha_composite(im, (x, T + 100))
label(1650, T + 30, 'Spin away', 'Dodges by turning on one foot.')
c.alpha_composite(fit(tight(G('spin')), 520), (1740, T + 95))
label(40, T + 680, 'Staff vault', 'Plants the staff and floats over.')
c.alpha_composite(fit(tight(G('vault')), 580), (430, T + 640))
label(1180, T + 680, 'Long stroke', "Fights at the brush's full reach.")
c.alpha_composite(fit(tight(G('strike')), 580), (1600, T + 645))
c.convert('RGB').save(f'{D}/quill-redesign-sheet.png')
if len(sys.argv) > 1:
    p = Image.open(sys.argv[1]).convert('RGBA'); two = []
    for n in ('lookout-stand', 'lookout-glide'):
        a = p.copy(); sh = Image.new('RGBA', a.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((470, 682, 770, 762), fill=(50, 40, 60, 110)); a.alpha_composite(sh); a.alpha_composite(G(n)); two.append(a.crop((200, 0, 1011, a.height)))
    o = Image.new('RGB', (811 * 2 + 8, p.height), 'white'); o.paste(two[0].convert('RGB'), (0, 0)); o.paste(two[1].convert('RGB'), (819, 0)); o.save(f'{D}/on-the-lookout.png')
