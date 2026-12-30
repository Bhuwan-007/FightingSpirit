"""Lays out Toll's design sheet. Run: python art/toll_sheet.py lookout-background.jpg"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'toll')
G = lambda n: Image.open(f'{D}/{n}.png').convert('RGBA')
def tight(im): return im.crop(im.split()[3].point(lambda a: 255 if a > 12 else 0).getbbox())
def fit(im, h): return im.resize((round(im.width * h / im.height), round(h)), Image.LANCZOS)
def font(s, b=False): return ImageFont.truetype(r'C:\Windows\Fonts\georgia' + ('b' if b else '') + '.ttf', s)
W, H, T = 2600, 2560, 1230
c = Image.new('RGBA', (W, H), '#c3bfd2'); d = ImageDraw.Draw(c)
d.rectangle((1760, 0, W, T), fill='#2c3163'); d.rectangle((0, T, W, H), fill='#e3dacb'); d.rectangle((0, T, W, T + 7), fill='#22264f')
for n, cx in (('front', 325), ('side', 860), ('back', 1412)):
    im = tight(G(n)); im = im.resize((round(im.width * 1.2), round(im.height * 1.2)), Image.LANCZOS); c.alpha_composite(im, (cx - im.width // 2, 1180 - im.height))
f = G('face').resize((840, 840), Image.LANCZOS); c.alpha_composite(f.crop((0, 60, 840, 760)), (1760, 0))
d.rectangle((1760, 700, W, 707), fill='#22264f'); d.rectangle((1760, 708, W, T - 1), fill='#d8a94e')
q = G('face-shout').resize((840, 840), Image.LANCZOS); c.alpha_composite(q.crop((0, 130, 840, 652)), (1760, 708))
ink, red = '#22264f', '#a8324a'
def label(x, y, t, s): d.text((x, y), t, font=font(34, True), fill=red); d.text((x, y + 44), s, font=font(23), fill=ink)
label(40, T + 30, 'Heavy walk', 'The heel lands, the whole weight drops, then the other leg is hauled past. The bell swings late.')
for n, x in (('walk-0', -40), ('walk-1', 480), ('walk-2', 1010)):
    im = G(n); im = im.resize((round(im.width * .56), 560), Image.LANCZOS); c.alpha_composite(im.crop((60, 0, im.width, 560)), (x + 60, T + 100))
label(1690, T + 30, 'Shoulder through', 'No rolling. The broken bell goes first.')
c.alpha_composite(fit(tight(G('shoulder-other')), 500), (1740, T + 130))
label(40, T + 720, 'Bell swing', 'The whole body turns behind it.')
c.alpha_composite(fit(tight(G('swing-other')), 560), (440, T + 735))
label(1400, T + 720, 'Heavy landing', 'Comes down like dropped iron.')
c.alpha_composite(fit(tight(G('land')), 510), (1780, T + 775))
c.convert('RGB').save(f'{D}/toll-redesign-sheet.png')
if len(sys.argv) > 1:
    p = Image.open(sys.argv[1]).convert('RGBA'); two = []
    for n in ('lookout-stand', 'lookout-walk'):
        a = p.copy(); sh = Image.new('RGBA', a.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((450, 682, 790, 768), fill=(50, 40, 60, 110)); a.alpha_composite(sh); a.alpha_composite(G(n)); two.append(a.crop((200, 0, 1011, a.height)))
    o = Image.new('RGB', (811 * 2 + 8, p.height), 'white'); o.paste(two[0].convert('RGB'), (0, 0)); o.paste(two[1].convert('RGB'), (819, 0)); o.save(f'{D}/on-the-lookout.png')
