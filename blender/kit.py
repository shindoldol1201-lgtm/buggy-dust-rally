"""Small modelling kit shared by build_buggy.py and build_props.py.
Helpers take game coordinates: x sideways, y up, z forward."""
import bpy, bmesh, sys, os, math, base64, json, random
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
B = lambda p: Vector((p[0], -p[2], p[1]))            # game -> Blender
MATS = {  # name: colour, metallic, roughness
 'paint': ((1, .195, 0), .1, .25), 'trim': ((.9, .9, .9), .05, .3), 'frame': ((.022, .02, .019), .7, .38), 'plastic': ((.018, .017, .017), 0, .62),
 'rubber': ((.02, .018, .017), 0, .92), 'chrome': ((.75, .73, .7), 1, .16), 'alu': ((.42, .41, .39), .95, .36), 'lens': ((.95, .9, .7), .1, .06),
 'tail': ((.9, .02, .01), 0, .18), 'suit': ((.75, .72, .68), 0, .85), 'visor': ((.01, .01, .014), .4, .05), 'seat': ((.03, .028, .027), 0, .78), 'red': ((.8, .035, .01), .1, .35), 'rim': ((.045, .043, .042), .8, .35)}

bpy.ops.wm.read_factory_settings(use_empty=True)
def material(n, c, m, r):
    M = bpy.data.materials.new(n); M.use_nodes = True; b = next(x for x in M.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r
    if n in ('paint', 'trim'): b.inputs['Coat Weight'].default_value = .6
for n, v in MATS.items(): material(n, *v)
part = None; GROUPS = {}; EXTRA = {}; OUT = {}
def setpart(n):
    global part; part = n

def add(me, mats, bevel=0, sub=0, bs=2, solid=0, mirror=False):
    o = bpy.data.objects.new(part, me); bpy.context.collection.objects.link(o); GROUPS.setdefault(part, []).append(o)
    for m in mats: me.materials.append(bpy.data.materials[m])
    if mirror: o.modifiers.new('mirror', 'MIRROR')
    if solid: s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = solid; s.offset = 0
    if sub: s = o.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = sub
    if bevel: s = o.modifiers.new('bevel', 'BEVEL'); s.width = bevel; s.segments = bs; s.limit_method = 'ANGLE'; s.angle_limit = math.radians(38)
    return o
def mesh(vs, fs, mats, idx=None, **k):
    me = bpy.data.meshes.new(part); me.from_pydata([B(v) for v in vs], [], fs); bm = bmesh.new(); bm.from_mesh(me); 
    if idx:
        for f, i in zip(bm.faces, idx): f.material_index = i
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return add(me, mats, **k)
def box(c, s, mat, bevel=.014, rot=(0, 0, 0), taper=1, **k):
    R = Euler(rot).to_matrix(); vs = []
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1): t = taper if z > 0 else 1; vs.append(R @ Vector((x * s[0] / 2 * t, y * s[1] / 2 * t, z * s[2] / 2)) + Vector(c))
    return mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], [mat], bevel=bevel, **k)
def tube(pts, r, mat='frame', bend=.12, res=2, mirror=False, cyc=False):
    P = [Vector(p) for p in pts]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):                     # round every corner
        u, w = a - b, c - b; d = min(bend, u.length * .45, w.length * .45); p, q = b + u.normalized() * d, b + w.normalized() * d
        out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (0, .25, .5, .75, 1)]
    out.append(P[-1]); cu = bpy.data.curves.new(part, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True
    s = cu.splines.new('POLY'); s.points.add(len(out) - 1)
    for i, p in enumerate(out): s.points[i].co = (*B(p), 1)
    s.use_cyclic_u = cyc; tmp = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(tmp); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tmp); me.materials.clear(); me.name = part
    return add(me, [mat], mirror=mirror)
def lathe(prof, c, axis, mat, seg=24, idx=None, cap=True, **k):
    """prof: (distance along axis, radius)."""
    A = Vector(axis).normalized(); U = A.orthogonal().normalized(); W = A.cross(U); vs, fs, mi = [], [], []; n = len(prof)
    for i in range(seg):
        t = i / seg * math.tau; d = U * math.cos(t) + W * math.sin(t); vs += [Vector(c) + A * a + d * r for a, r in prof]
    for i in range(seg):
        for j in range(n - 1): a, b = i * n + j, (i + 1) % seg * n + j; fs.append((a, b, b + 1, a + 1)); mi.append(idx[j] if idx else 0)
    if cap and prof[0][1] > 1e-4: fs.append(tuple(i * n for i in range(seg))); mi.append(idx[0] if idx else 0)
    if cap and prof[-1][1] > 1e-4: fs.append(tuple(i * n + n - 1 for i in range(seg))); mi.append(idx[-1] if idx else 0)
    o = mesh(vs, fs, mat if isinstance(mat, list) else [mat], mi, **k); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); return o
def loft(secs, mats, pick=None, n=24, caps=(0, 0), sub=1, **k):
    """secs: (z, centre x, centre y, half width, half height, squareness). pick(k, j, n) gives a face's material."""
    vs, fs, mi = [], [], []
    for z, cx, cy, w, h, p in secs:
        for i in range(n):
            t = (i + .5) / n * math.tau; c, s = math.cos(t), math.sin(t); f = lambda v: math.copysign(abs(v) ** (2 / p), v); vs.append((cx + w * f(c), cy + h * f(s), z))
    for j in range(len(secs) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; fs.append((a, b, b + n, a + n)); mi.append(pick(i, j, n) if pick else 0)
    fs += [tuple(range(n)), tuple((len(secs) - 1) * n + i for i in range(n))]; mi += list(caps); return mesh(vs, fs, mats, mi, sub=sub, **k)
def sheet(rows, mat, t=.022, sub=1, mirror=False):
    n = len(rows[0]); return mesh([p for r in rows for p in r], [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n - 1)], mat if isinstance(mat, list) else [mat], solid=t, sub=sub, mirror=mirror, bevel=0)

# ================================================================ join, smooth, occlusion, levels of detail, export
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
def joined(name):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new()
    for p, M in EXTRA.get(name, []): e = joined(p); e.transform(C @ M @ C.inverted()); bm.from_mesh(e)
    for o in GROUPS[name]:
        e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e); k = len(bm.faces); ids = [list(MATS).index(m.name) for m in me.materials]
        bm.from_mesh(me); bm.faces.ensure_lookup_table()
        for f in bm.faces[k:]: f.material_index = ids[min(f.material_index, len(ids) - 1)]
    me = bpy.data.meshes.new(name + '_joined'); bm.to_mesh(me); bm.free()
    for m in MATS: me.materials.append(bpy.data.materials[m])
    return me
RAYS = 40; rs = np.random.RandomState(1)
def occlusion(P, N, tree, reach):
    d = rs.normal(size=(RAYS, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; out = np.empty(len(P))
    for i in range(len(P)):
        n = Vector(N[i]); o = Vector(P[i]) + n * .006; h = w = 0
        for v in d:
            c = n.x * v[0] + n.y * v[1] + n.z * v[2]; v = v if c > 0 else -v; c = abs(c) + .05; w += c; r = tree.ray_cast(o, v, reach)
            if r[0] is not None: h += c * (1 - (r[3] / reach) ** 1.5)
        out[i] = 1 - h / w
    return out
def export(name, me, reach, angle=36):
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.calc_loop_triangles(); L = len(me.loops)
    co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); vi = np.empty(L, 'i'); me.loops.foreach_get('vertex_index', vi); no = np.empty(L * 3, 'f'); me.corner_normals.foreach_get('vector', no)
    T = len(me.loop_triangles); lt = np.empty(T * 3, 'i'); me.loop_triangles.foreach_get('loops', lt); tm = np.empty(T, 'i'); me.loop_triangles.foreach_get('material_index', tm)
    P = co.reshape(-1, 3)[vi[lt]]; K = min(8000, int(32000 / np.abs(P).max())); N = no.reshape(-1, 3)[lt]; key = np.column_stack([np.round(P * K), np.round(N * 40), np.repeat(tm, 3)]).astype('i')
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P, N, mt = P[first], N[first], np.repeat(tm, 3)[first]
    bm = bmesh.new(); bm.from_mesh(me); tree = BVHTree.FromBMesh(bm); bm.free(); ao = occlusion(P, N, tree, reach)
    G = lambda a: np.column_stack([a[:, 0], a[:, 2], -a[:, 1]]); assert len(P) < 65536
    raw = np.round(G(P) * K).astype('<i2').tobytes() + np.round(G(N) * 127).clip(-127, 127).astype('i1').tobytes() + mt.astype('u1').tobytes() + np.round(ao * 255).clip(0, 255).astype('u1').tobytes()
    if len(raw) % 2: raw += b'\0'
    OUT[name] = {'s': K, 'v': len(P), 't': T, 'd': base64.b64encode(raw + inv.astype('<u2').tobytes()).decode()}; print(name, 'verts', len(P), 'tris', T)
def simpler(me, ratio):
    o = bpy.data.objects.new('lod', me.copy()); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bpy.context.view_layer.update(); r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return r
def write(path, var, by, extra=''):
    with open(os.path.join(HERE, '..', path), 'w') as f: f.write(f'// Generated by blender/{by}. Per part: int16 positions, int8 normals, material ids, occlusion, uint16 indices.\nconst {var} = ' + json.dumps({'mats': list(MATS), 'parts': OUT}) + ';\n' + extra)
def stage(floor=-.70):
    S = bpy.context.scene; bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, floor)); g = bpy.data.materials.new('ground'); g.use_nodes = True; next(x for x in g.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.42, .24, .13, 1); bpy.context.object.data.materials.append(g)
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .74, .9, 1); bg.inputs[1].default_value = .8
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4; l.angle = .05; o = bpy.data.objects.new('sun', l); o.rotation_euler = (.75, .15, -.7); S.collection.objects.link(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 58; return cam
def shoot(cam, path, p, t=(0, .3, 0), size=(800, 520), samples=16):
    S = bpy.context.scene; cam.location = B(p); cam.rotation_euler = (B(t) - B(p)).to_track_quat('-Z', 'Y').to_euler(); S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = False; S.render.resolution_x, S.render.resolution_y = size; S.view_settings.view_transform = 'AgX'; S.render.filepath = path; bpy.ops.render.render(write_still=True)
