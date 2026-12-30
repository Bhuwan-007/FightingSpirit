"""Joins small renders into one strip, and removes the originals."""
import bpy, os, numpy as np


def contact(paths, out):
    row = []
    for p in paths:
        im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'
        w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)
        bg = np.array([.80, .86, .90], np.float32)
        c = np.ones((h, w, 4), np.float32); c[..., :3] = a[..., :3] * a[..., 3:] + bg * (1 - a[..., 3:]); c[:, :2, :3] = .4
        row.append(c); bpy.data.images.remove(im); os.remove(p)
    c = np.concatenate(row, 1)
    im = bpy.data.images.new('strip', c.shape[1], c.shape[0]); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(c.ravel()); im.filepath_raw = out; im.file_format = 'PNG'; im.save()
