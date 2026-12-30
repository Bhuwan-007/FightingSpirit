"""Lays redesign renders side by side on a plain ground. Run: blender -b --python art/redesign_strip.py -- out.png a.png b.png …"""
import bpy, sys, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]


def load(p):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'
    w, h = im.size
    c = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(c)
    return c.reshape(h, w, 4)


ims = [load(p) for p in a[1:]]
h = max(i.shape[0] for i in ims)
out = []
for i in ims:
    c = np.ones((h, i.shape[1], 3), np.float32) * np.array([.765, .827, .863], np.float32)
    c[:i.shape[0]] = c[:i.shape[0]] * (1 - i[..., 3:]) + i[..., :3] * i[..., 3:]; out.append(c)
c = np.concatenate(out, 1); h, w = c.shape[:2]
im = bpy.data.images.new('s', w, h); im.colorspace_settings.name = 'Non-Color'
im.pixels.foreach_set(np.dstack([c, np.ones((h, w, 1), np.float32)]).astype(np.float32).ravel())
im.filepath_raw = a[0]; im.file_format = 'PNG'; im.save()
