"""Lays out the Rewind redesign. Run: blender -b --python art/redesign_sheet.py -- lookout-background.jpg"""
import bpy, os, sys, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(H, 'renders', 'redesign')


def load(p):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1]


def save(c, p):
    h, w = c.shape[:2]; im = bpy.data.images.new('s', w, h); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([c, np.ones((h, w, 1), np.float32)])[::-1].astype(np.float32).ravel())
    im.filepath_raw = p; im.file_format = 'PNG'; im.save()


def hexc(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def over(c, im, x, y):
    h, w = im.shape[:2]; a = im[..., 3:]; s = c[y:y + h, x:x + w]; s[:] = s * (1 - a) + im[..., :3] * a


def tight(im):
    ys, xs = np.where(im[..., 3] > .05); return im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


G = lambda n: load(f'{D}/{n}.png')
plate = load(sys.argv[-1])[..., :3]
yy, xx = np.mgrid[0:plate.shape[0], 0:plate.shape[1]]
two = []
for n in ('lookout-front', 'lookout-back'):
    c = plate.copy(); e = np.clip((1 - np.hypot((xx - 620) / 150, (yy - 722) / 42)) * 12, 0, 1)[..., None]
    c = c * (1 - e * np.array([.50, .46, .34], np.float32)); over(c, G(n), 0, 0); two.append(c[:, 200:1011])
save(np.concatenate([two[0], np.ones((plate.shape[0], 8, 3), np.float32), two[1]], 1), f'{D}/on-the-lookout.png')

W, HH = 2500, 1300
c = np.ones((HH, W, 3), np.float32) * hexc('#b9ccd1')
c[:, 1700:] = hexc('#123f49')
for n, cx in (('front', 330), ('side', 870), ('back', 1370)):
    im = tight(G(n)); x = max(0, cx - im.shape[1] // 2); over(c, im, x, 1230 - im.shape[0])
f = G('face')[110:860, 150:950]; over(c, f, 1700, 0); 
p = G('pose'); p = tight(p); p = p[:min(p.shape[0], 1300)]
k = 2; q = G('profile')[100:900, 100:950]; q = (q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4
c[750:758, 1700:] = hexc('#d49a3c'); c[758:, 1700:] = hexc('#1b1a28')
top = p[:542]; over(c, top[:, :min(800, top.shape[1])], 1700 + max(0, (800 - top.shape[1]) // 2), 758)
save(c, f'{D}/rewind-redesign-sheet.png')
print('SHEET OK')
