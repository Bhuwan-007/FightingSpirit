"""Rewrites street.glb with small numbers: half-millimetre places, byte normals, byte colours with the kind in the fourth.
The colours are stored as square roots, so dark ones keep their steps; the game squares them again."""
import json, struct
import numpy as np


def pack(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]
    size = {5126: ('<f4', 4), 5123: ('<u2', 2), 5125: ('<u4', 4), 5121: ('u1', 1)}; wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t, _ = size[a['componentType']]
        r = np.frombuffer(data, t, a['count'] * wide[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, wide[a['type']])
        return r.astype('f4') / {5121: 255, 5123: 65535}.get(a['componentType'], 1) if a.get('normalized') else r
    out, views, accs = b'', [], []
    def put(arr, ctype, kind, target, norm=False, bounds=False):
        nonlocal out
        raw = arr.tobytes(); v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw), target=target)
        if target == 34962: v['byteStride'] = arr.itemsize * arr.shape[1]
        views.append(v); out += raw + b'\0' * (-len(raw) % 4)
        a = dict(bufferView=len(views) - 1, componentType=ctype, count=len(arr), type=kind)
        if norm: a['normalized'] = True
        if bounds: a['min'], a['max'] = arr[:, :3].min(0).tolist(), arr[:, :3].max(0).tolist()
        accs.append(a); return len(accs) - 1
    four = lambda a, t: np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1).astype(t)
    for m in j['meshes']:
        for p in m['primitives']:
            A = p['attributes']; c = read(A['COLOR_0']); k = read(A['_KIND']); idx = read(p['indices']).ravel()
            # Positions keep a fourth, empty number so that each point starts on a round address.
            pos = four(np.round(read(A['POSITION']) * 2000), '<i2'); nor = four(np.round(np.clip(read(A['NORMAL']), -1, 1) * 127), 'i1')
            col = np.concatenate([np.round(np.sqrt(np.clip(c[:, :3], 0, 1)) * 255), np.round(k)], 1).astype('u1')
            def three(arr, ctype, norm, bounds=False): i = put(arr, ctype, 'VEC3', 34962, norm, bounds); return i
            p['attributes'] = dict(POSITION=three(pos, 5122, False, True), NORMAL=three(nor, 5120, True), COLOR_0=put(col, 5121, 'VEC4', 34962, True))
            t = ('<u2', 5123) if len(pos) < 65535 else ('<u4', 5125); p['indices'] = put(idx.astype(t[0]).reshape(-1, 1), t[1], 'SCALAR', 34963)
    for q in j['nodes']: q['scale'] = [.0005] * 3
    j.update(bufferViews=views, accessors=accs, buffers=[dict(byteLength=len(out))], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + out)
