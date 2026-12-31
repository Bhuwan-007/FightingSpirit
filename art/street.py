"""Cars and street objects for the cursed city, in the game's painted look.
Run: blender -b --python art/street.py -- pics [name…]   (pictures into art/renders/street)
     blender -b --python art/street.py -- export         (writes public/models/street.glb)"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from street_kit import *
import street_cars as cars
try: import street_things as things
except ImportError: things = None
HERE = os.path.dirname(os.path.abspath(__file__)); mode, *names = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
WRECKS = [('sedan', 'sedanwreck', 3, -1, .55), ('van', 'vanwreck', 8, 1, .5), ('kei', 'keiwreck', 15, -1, .45)]
obs = {}
for f in cars.CARS + (things.THINGS if things else []):
    before = set(bpy.data.objects)
    k = f(); obs[k.name] = k.done()
for a, b, seed, end, much in WRECKS: obs[b] = cars.wreck(obs[a], b, seed, end, much)
for n, o in obs.items():
    o.data.calc_loop_triangles(); print('MODEL', n, len(o.data.loop_triangles), 'tris', [round(d, 2) for d in o.dimensions])
if mode == 'export':
    # A plainer copy of whatever is heavy, for when it is far away.
    from mathutils.kdtree import KDTree
    for n, o in list(obs.items()):
        tris = len(o.data.loop_triangles)
        if tris < 3000: continue
        c = o.copy(); c.data = o.data.copy(); c.name = c.data.name = n + '-far'; bpy.context.scene.collection.objects.link(c)
        m = c.modifiers.new('fewer', 'DECIMATE'); m.ratio = max(.12, 1200 / tris) if tris < 12000 else .14
        plain = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); c.modifiers.clear(); c.data = plain
        # Colours and kinds must not be blended: each point takes them from the nearest old one.
        tree = KDTree(len(o.data.vertices)); [tree.insert(v.co, v.index) for v in o.data.vertices]; tree.balance()
        near = [tree.find(v.co)[1] for v in plain.vertices]
        for name in ('Color', '_KIND'):
            a, b = o.data.attributes[name], plain.attributes[name]; assert a.domain == b.domain == 'POINT', (name, a.domain)
            for i, k in enumerate(near):
                if name == 'Color': b.data[i].color = a.data[k].color
                else: b.data[i].value = a.data[k].value
        plain.calc_loop_triangles(); obs[c.name] = c; print('FAR', c.name, len(plain.loop_triangles))
    mat = bpy.data.materials.new('street')
    for o in obs.values(): o.data.materials.clear(); o.data.materials.append(mat); o.select_set(True)
    path = os.path.join(HERE, '..', 'public', 'models', 'street.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_yup=True, export_animations=False, export_texcoords=False, export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='NONE')
    from pack_street import pack
    pack(path); print('EXPORTED', os.path.getsize(path))
else:
    s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in s.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_WORKBENCH'
    mat = bpy.data.materials.new('look'); mat.use_nodes = True; t = mat.node_tree; bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Color'; oi = t.nodes.new('ShaderNodeObjectInfo'); kd = t.nodes.new('ShaderNodeAttribute'); kd.attribute_name = '_KIND'
    eq = t.nodes.new('ShaderNodeMath'); eq.operation = 'COMPARE'; eq.inputs[1].default_value = 1; eq.inputs[2].default_value = .1; t.links.new(kd.outputs['Fac'], eq.inputs[0])
    mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; t.links.new(eq.outputs[0], mx.inputs[0]); t.links.new(at.outputs['Color'], mx.inputs[6]); t.links.new(oi.outputs['Color'], mx.inputs[7]); t.links.new(mx.outputs[2], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .35
    show = [n for n in obs if not names or n in names]; hues = [(.35, .36, .40, 1), (.55, .42, .06, 1), (.36, .50, .52, 1), (.55, .55, .52, 1), (.55, .56, .55, 1), (.10, .16, .30, 1), (.52, .47, .36, 1)]
    for i, (n, o) in enumerate(obs.items()): o.data.materials.clear(); o.data.materials.append(mat); o.color = hues[i % 7]; o.hide_render = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .45, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.7, .2, .5); s.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.lens = 60; s.render.resolution_x, s.render.resolution_y = 640, 400; s.view_settings.view_transform = 'Standard'
    out = os.path.join(HERE, 'renders', 'street'); os.makedirs(out, exist_ok=True)
    for n in show:
        o = obs[n]; o.hide_render = False; d = o.dimensions; c = V([sum(b[i] for b in o.bound_box) / 8 for i in range(3)]); R = max(d.length * 2.15, .8)
        for tag, a in (('f', -.62), ('b', pi - .62)):
            cam.location = c + V((sin(a + .02) * R, -cos(a) * R, R * .30)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = os.path.join(out, f'{n}-{tag}.png'); bpy.ops.render.render(write_still=True)
        o.hide_render = True
print('OK')
