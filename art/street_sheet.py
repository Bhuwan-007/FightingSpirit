"""Puts the pictures side by side. Run: python art/street_sheet.py out.jpg cols name…"""
import sys, os
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders', 'street'); out, cols, *names = sys.argv[1:]; cols = int(cols)
P = [(n, t) for n in names for t in 'fb']; im = Image.new('RGB', (640 * cols, 400 * -(-len(P) // cols)))
for i, (n, t) in enumerate(P): p = Image.open(os.path.join(D, f'{n}-{t}.png')).convert('RGB'); ImageDraw.Draw(p).text((8, 8), n, fill='white'); im.paste(p, (640 * (i % cols), 400 * (i // cols)))
im.save(out, quality=88)
