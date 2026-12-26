# 80s bedroom behind the game's monitor. Builds the whole scene and renders assets/room/.
#   blender -b --python tools/room.py -- [--views wide,tall,close] [--scale .5] [--samples 48] [--out DIR] [--png]
# Units are metres. x right, y away from the camera, z up; desk top z=0, monitor front y=0.
import bpy, bmesh, sys, os, math, json, random
import numpy as np
from mathutils import Vector, Matrix, noise as mnoise
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, d):
    return args[args.index(name) + 1] if name in args else d
VIEWS = arg('--views', 'wide,tall,close').split(',')
SCALE = float(arg('--scale', '1'))
SAMPLES = int(arg('--samples', '220'))
OUT = arg('--out', os.path.join(ROOT, 'assets', 'room'))
EXT = 'png' if '--png' in args else 'webp'
rnd = random.Random(1984)
nrg = np.random.default_rng(1984)
pi = math.pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

MATS = {}
def mat(color, rough=.5, metal=0., bump=0., bumpscale=400., var=.12, emit=0., emitcolor=None, spec=.5, coat=0., sheen=0.):
    key = (color, rough, metal, bump, bumpscale, var, emit, emitcolor, spec, coat, sheen)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(color)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Sheen Weight'].default_value = sheen
    if emit:
        b.inputs['Emission Color'].default_value = lin(emitcolor or color)
        b.inputs['Emission Strength'].default_value = emit
    tc = nt.nodes.new('ShaderNodeTexCoord')
    if var:  # smudged, uneven gloss
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 14
        n.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        r = nt.nodes.new('ShaderNodeMapRange')
        r.inputs['From Min'].default_value = .3
        r.inputs['From Max'].default_value = .7
        r.inputs['To Min'].default_value = max(0, rough - var)
        r.inputs['To Max'].default_value = min(1, rough + var)
        nt.links.new(n.outputs['Fac'], r.inputs['Value'])
        nt.links.new(r.outputs['Result'], b.inputs['Roughness'])
    if bump:
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = bumpscale
        n.inputs['Detail'].default_value = 3
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = .002
        nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    MATS[key] = m
    return m

def image(name, rgba):
    """numpy (h,w,3 or 4) sRGB 0..1, row 0 = top."""
    h, w = rgba.shape[:2]
    if rgba.shape[2] == 3:
        rgba = np.dstack([rgba, np.ones((h, w))])
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.pixels.foreach_set(np.clip(rgba[::-1], 0, 1).astype(np.float32).ravel())
    im.pack()
    return im

def imat(im, rough=.6, emit=0., alpha=False, bump=0.):
    m = bpy.data.materials.new(im.name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = im
    t.extension = 'REPEAT'
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    if emit:
        nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    if alpha:
        nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if bump:
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = .002
        nt.links.new(t.outputs['Color'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

# ---------------------------------------------------------------- geometry
def obj(name, verts, faces, m, bevel=0., seg=3, smooth=True, uvs=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if uvs:
        layer = me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(m)
    o.location = loc
    o.rotation_euler = rot
    if smooth:
        me.shade_auto_smooth() if hasattr(me, 'shade_auto_smooth') else None
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(40))
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = seg
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(40)
        b.harden_normals = False
    return o

def box(sx, sy, sz, loc, m, bevel=.002, rot=(0, 0, 0), top=None, name='box'):
    """loc is the centre. top=(sx,sy,dy) tapers the upper face."""
    x, y, z = sx / 2, sy / 2, sz / 2
    tx, ty, dy = (top[0] / 2, top[1] / 2, top[2]) if top else (x, y, 0)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-tx, -ty + dy, z), (tx, -ty + dy, z), (tx, ty + dy, z), (-tx, ty + dy, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return obj(name, v, f, m, bevel=min(bevel, min(sx, sy, sz) * .45), loc=loc, rot=rot)

def rrect(cx, cz, w, h, rx, rz=None, n=10):
    """rounded rectangle outline (x,z), corners may differ: rx can be (top, bottom)."""
    rz = rx if rz is None else rz
    pts = []
    for i, (sx, sz, a0) in enumerate([(1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)]):
        a = rx[0 if sz > 0 else 1] if isinstance(rx, tuple) else rx
        b = rz[0 if sz > 0 else 1] if isinstance(rz, tuple) else rz
        for k in range(n + 1):
            t = math.radians(a0 + 90 * k / n)
            pts.append((cx + sx * (w / 2 - a) + a * math.cos(t), cz + sz * (h / 2 - b) + b * math.sin(t)))
    return pts

def prism(outline, y0, y1, m, bevel=.001, hole=None, name='prism', seg=3):
    """outline in (x,z), extruded from y0 to y1; hole = same point count makes a ring."""
    n = len(outline)
    v = [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline]
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    if hole:
        k = len(v)
        v += [(x, y0, z) for x, z in hole] + [(x, y1, z) for x, z in hole]
        for i in range(n):
            j = (i + 1) % n
            f += [(k + i, k + j, k + j + n, k + i + n), (i, j, k + j, k + i), (n + i, n + j, k + n + j, k + n + i)]
    else:
        f += [tuple(range(n)), tuple(range(n, 2 * n))]
    return obj(name, v, f, m, bevel=bevel, seg=seg)

def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), n=48, bevel=0.):
    """profile [(r,z)...] revolved about z."""
    v, f = [], []
    for r, z in profile:
        v += [(r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n), z) for i in range(n)]
    for k in range(len(profile) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    return obj('lathe', v, f, m, loc=loc, rot=rot, bevel=bevel)

def cyl(r, h, loc, m, rot=(0, 0, 0), bevel=.001, n=32):
    """loc = centre of the base."""
    return lathe([(0, 0), (r - bevel, 0), (r, bevel), (r, h - bevel), (r - bevel, h), (0, h)], m, loc=loc, rot=rot, n=n)

def rod(a, b, r, m):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(r, d.length, a, m, bevel=r * .3, n=16)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o

def cable(pts, r, m, name='cable'):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    P_ = [Vector(p) for p in pts]
    ext = [P_[0] * 2 - P_[1]] + P_ + [P_[-1] * 2 - P_[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        a, b, c, d = ext[i - 1:i + 3]
        for k in range(14):
            t = k / 14
            q = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
            lin_ = b.z + (c.z - b.z) * t
            q.z = max(min(q.z, max(b.z, c.z) + .004), min(b.z, c.z), min(lin_, q.z))
            out.append(q)
    out.append(P_[-1])
    sp = cu.splines.new('POLY')
    sp.points.add(len(out) - 1)
    for p, co in zip(sp.points, out):
        p.co = (co.x, co.y, co.z, 1)
    o = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(o)
    cu.materials.append(m)
    return o

def quad(w, h, loc, m, rot=(0, 0, 0), uv=1.):
    """picture facing the camera (-y)."""
    x, z = w / 2, h / 2
    u, v = uv if isinstance(uv, tuple) else (uv, uv)
    return obj('quad', [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)], [(0, 1, 2, 3)], m, loc=loc, rot=rot,
               uvs=[(0, 0), (u, 0), (u, v), (0, v)], smooth=False)

def flat(w, d, loc, m, rz=0.):
    """picture lying face up."""
    x, y = w / 2, d / 2
    return obj('flat', [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)], m, loc=loc, rot=(0, 0, rz),
               uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], smooth=False)

FONTS = {}
def text(s, size, loc, m, font='arialbd.ttf', align='CENTER', flat_=False, rz=0., spacing=1., squeeze=None):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = s
    cu.size = size
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.space_character = spacing
    cu.extrude = .0001
    p = os.path.join('C:/Windows/Fonts', font)
    if os.path.exists(p):
        if p not in FONTS: FONTS[p] = bpy.data.fonts.load(p)
        cu.font = FONTS[p]
    o = bpy.data.objects.new('t', cu)
    scene.collection.objects.link(o)
    cu.materials.append(m)
    o.location = loc
    o.rotation_euler = (0, 0, rz) if flat_ else (pi / 2, 0, rz)
    if squeeze:
        bpy.context.view_layer.update()
        w = o.dimensions.x
        if w > squeeze: o.scale.x = squeeze / w
    return o

def turned(objs, pivot, rz):
    """rotate a finished group about a vertical axis."""
    bpy.context.view_layer.update()
    M = Matrix.Translation(pivot) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Translation(-Vector(pivot))
    for o in objs:
        o.matrix_world = M @ o.matrix_world
    bpy.context.view_layer.update()

class group:
    """with group((x,y,0), angle): everything made inside is turned."""
    def __init__(self, pivot, rz): self.p, self.r = pivot, rz
    def __enter__(self): self.before = set(scene.collection.objects)
    def __exit__(self, *a): turned([o for o in scene.collection.objects if o not in self.before], self.p, self.r)

def light(kind, energy, loc, color, size=.1, aim=None, camera=False, **kw):
    l = bpy.data.lights.new(kind, kind)
    l.energy = energy
    l.color = lin(color)[:3]
    if kind == 'AREA':
        l.shape = 'RECTANGLE'
        l.size, l.size_y = size if isinstance(size, tuple) else (size, size)
    elif kind in ('POINT', 'SPOT'):
        l.shadow_soft_size = size
    for k, v in kw.items(): setattr(l, k, v)
    o = bpy.data.objects.new(kind, l)
    scene.collection.objects.link(o)
    o.location = loc
    if aim: o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = camera
    return o

# ---------------------------------------------------------------- generated pictures
def grid(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return x / w, y / h

def col(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])

def paint(img, mask, color, a=1.):
    img[mask] = img[mask] * (1 - a) + col(color) * a

def vgrad(h, w, stops):
    t = np.linspace(0, 1, h)
    out = np.stack([np.interp(t, [s[0] for s in stops], [col(s[1])[i] for s in stops]) for i in range(3)], 1)
    return np.repeat(out[:, None], w, 1)

def noise(h, w, cell):
    small = nrg.random((h // cell + 2, w // cell + 2))
    yy, xx = np.mgrid[0:h, 0:w] / cell
    y0, x0 = yy.astype(int), xx.astype(int)
    fy, fx = yy - y0, xx - x0
    a = small[y0, x0] * (1 - fx) + small[y0, x0 + 1] * fx
    b = small[y0 + 1, x0] * (1 - fx) + small[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy

def paper(img, border=.04, cream='#e9e0cc'):
    h, w = img.shape[:2]
    b = int(w * border)
    out = np.tile(col(cream), (h, w, 1))
    out[b:h - b, b:w - b] = img[b:h - b, b:w - b]
    out *= (.93 + .1 * noise(h, w, 90))[..., None]
    return out

def poster_sunset():
    w, h = 600, 840
    u, v = grid(w, h)
    img = vgrad(h, w, [(0, '#150b38'), (.35, '#5a1c6e'), (.56, '#d9487a'), (.66, '#ff9a55'), (.67, '#1a0d33'), (1, '#07061a')])
    stars = (nrg.random((h, w)) > .9975) & (v < .3)
    paint(img, stars, '#fff2e0', .9)
    d = np.hypot(u - .5, (v - .47) * h / w)
    sun = (d < .29) & (v < .67)
    for i in range(7):  # bands cut out of the sun, widening downwards
        y0 = .49 + i * .027
        sun &= ~((v > y0) & (v < y0 + .003 + i * .0017))
    g = vgrad(h, w, [(0, '#ffe066'), (.3, '#ffe066'), (.62, '#ff3d7f'), (1, '#ff3d7f')])
    img[sun] = g[sun]
    ridge = .67 - .14 * np.clip(np.abs(u - .5) * 2.4 - .35, 0, 1) * (.55 + .45 * np.abs(np.sin(u * 23) + .5 * np.sin(u * 57)) / 1.5)
    paint(img, (v > ridge) & (v < .67), '#24104a')
    low = v > .675
    p = np.clip(v - .67, .002, 1)
    lines = low & ((np.abs((1 / p * .55) % 1 - .5) > .5 - .012 / p * .55 / 6) | (np.abs(((u - .5) / p * .32) % 1 - .5) > .5 - .006 / p))
    paint(img, lines, '#35e0e8', .9)
    paint(img, np.abs(v - .672) < .004, '#ff7ab0')
    return paper(img)

def poster_shapes():
    w, h = 600, 780
    u, v = grid(w, h)
    img = np.tile(col('#1d5560'), (h, w, 1))
    a = h / w
    paint(img, np.hypot(u - .62, (v - .34) * a) < .27, '#f2a541')
    paint(img, (v > .42) & (v < .82) & (np.abs(u - .36) < (v - .42) * .62), '#e8e0c8')
    paint(img, (np.abs((u + v * a) % .07 - .035) < .012) & (v > .66) & (u > .42) & (u < .9) & (v < .86), '#e4572e')
    paint(img, (np.abs(v - .2 - .03 * np.sin(u * 28)) < .012) & (u > .1) & (u < .55), '#7fd6cf')
    for i in range(3):
        paint(img, (np.abs(v - .9 - i * .022) < .006) & (u > .12) & (u < .88 - i * .2), '#e8e0c8')
    return paper(img, .05)

def paneling():
    """cheap printed 70s ply: matte, straight vertical grain, narrow grooves at uneven spacing."""
    w, h = 1024, 1024
    u, v = grid(w, h)
    fine = stretched(w, h, 2, 90).T
    soft = stretched(w, h, 13, 120).T
    edges = [0, .17, .46, .63, .87, 1]
    img = np.zeros((h, w, 3))
    for i, tone in enumerate((1., .93, 1.05, .9, .98)):
        m = (u >= edges[i]) & (u < edges[i + 1])
        k = tone * (1 + .26 * (fine - .5) + .34 * (soft - .5) + .05 * (noise(h, w, 2) - .5))
        img[m] = (col('#5c4432') * k[..., None])[m]
    for e in edges:
        d = np.abs(u - e)
        img[d < .0045] *= .42
    return img

def stretched(h, w, cell, k=24):
    """noise drawn out k times along x."""
    small = noise(h, w // k + 2, cell)
    xp = np.arange(w // k + 2) * k
    return np.stack([np.interp(np.arange(w), xp, row) for row in small])

def woodtop():
    w, h = 2048, 1024
    u, v = grid(w, h)
    fine, band = stretched(h, w, 2), stretched(h, w, 11, 48)
    k = 1 + .17 * (fine - .5) + .22 * (band - .5) + .08 * (stretched(h, w, 40, 8) - .5) + .05 * (noise(h, w, 2) - .5)
    img = col('#73533a') * k[..., None]
    for _ in range(90):  # scuffs and old scratches
        x0, y0 = nrg.random() * w, nrg.random() * h
        ang, ln = nrg.normal(0, .6), 8 + nrg.random() * 60
        t = np.linspace(0, 1, 160)
        xs = (x0 + np.cos(ang) * ln * t).astype(int) % w
        ys = (y0 + np.sin(ang) * ln * t).astype(int) % h
        img[ys, xs] = img[ys, xs] * 1.13 + .012
    for _ in range(14):  # a few fine long scratches
        x0, y0, ang, ln = nrg.random() * w, nrg.random() * h, nrg.normal(.15, .35), 80 + nrg.random() * 220
        t = np.linspace(0, 1, 700)
        xs = (x0 + np.cos(ang) * ln * t).astype(int) % w
        ys = (y0 + np.sin(ang) * ln * t + 3 * np.sin(t * 3)).astype(int) % h
        img[ys, xs] = img[ys, xs] * 1.09 + .008
    return img

def fabric():
    """the duvet: chunky 80s diagonal stripes."""
    w = 512
    u, v = grid(w, w)
    img = np.tile(col('#2f4f6f'), (w, w, 1))
    s = (u + v) * 4 % 1
    paint(img, s < .18, '#c9503f')
    paint(img, (s > .24) & (s < .3), '#e2b55a')
    paint(img, (s > .36) & (s < .39), '#e8dfc8')
    return img * (.88 + .24 * noise(w, w, 3))[..., None]

def rug():
    w = 1024
    img = col('#7a4a30') * (.55 + .5 * noise(w, w, 3) + .4 * noise(w, w, 40))[..., None]
    return img

def doodle():
    w, h = 420, 560
    img = np.tile(col('#e7e2d2'), (h, w, 1))
    u, v = grid(w, h)
    paint(img, (np.abs(v * 24 % 1 - .5) < .035) & (v > .1), '#7fa6c4')
    paint(img, np.abs(u - .16) < .003, '#c96a6a')
    for row in range(3, 18):  # handwriting
        x = .2
        while x < .25 + nrg.random() * .65:
            ln = .03 + nrg.random() * .08
            m = (u > x) & (u < x + ln) & (np.abs(v - (row + .25) / 24 - .006 * np.sin(u * 420 + row) * np.sin(u * 137)) < .003)
            paint(img, m, '#2c2f55', .85)
            x += ln + .025
    d = np.hypot(u - .7, (v - .84) * h / w)
    paint(img, np.abs(d - .11) < .006, '#2c2f55')
    paint(img, (np.abs(d - .06) < .006) | ((np.abs(u - .7) < .004) & (d < .19)), '#2c2f55')
    return img

def dusk():
    """what is outside the window: evening sky, rooftops, a lit window or two."""
    w, h = 512, 640
    u, v = grid(w, h)
    img = vgrad(h, w, [(0, '#1c2f6b'), (.45, '#4a66ab'), (.68, '#b57b96'), (.8, '#f0a267'), (1, '#c96f55')])
    paint(img, (nrg.random((h, w)) > .9985) & (v < .35), '#ffffff', .8)
    roof = .8 + .05 * np.sign(np.sin(u * 13 + 1)) - .05 * np.clip(1 - np.abs((u * 3.1) % 1 - .5) * 2.2, 0, 1)
    paint(img, v > roof, '#141a33')
    paint(img, np.hypot(u - .14, (v - .72) * h / w) < .12 * (.8 + .4 * noise(h, w, 14)), '#10152b')
    for x, y in [(.3, .87), (.36, .87), (.72, .9), (.9, .84)]:
        paint(img, (np.abs(u - x) < .014) & (np.abs(v - y) < .016), '#ffd27a')
    return img

# ---------------------------------------------------------------- monitor (dimensions copied from index.html, CSS px)
S = .0004
def P(px, py):
    return ((px - 430) * S, (754 - py) * S)

def rr(px, py, w, h, rx, ry=None):
    cx, cz = P(px + w / 2, py + h / 2)
    s = lambda a: tuple(q * S for q in a) if isinstance(a, tuple) else a * S
    return rrect(cx, cz, w * S, h * S, s(rx), None if ry is None else s(ry))

BEIGE = mat('#d4ccb6', .42, bump=.12, bumpscale=900, var=.08)
BEIGE_D = mat('#b6af9b', .48, bump=.15, bumpscale=900, var=.08)
SLOT = mat('#3a362d', .8, var=0)
BLACK = mat('#141414', .35, var=.1)

def monitor():
    hole = rr(30, 34, 800, 616, 14)
    prism(rr(0, 0, 860, 738, (18, 8)), 0, .075, BEIGE, bevel=.004, hole=hole, name='case')
    prism(rr(12, 12, 836, 714, 14), .0745, .10, BEIGE_D, bevel=.003)  # seam, then the tube housing
    cx, cz = P(430, 380)
    z0, z1 = .016, .278
    box(.318, .15, z1 - z0, (0, .172, (z0 + z1) / 2), BEIGE, bevel=.012, top=(.318, .15, 0))
    box(.318, .12, z1 - z0, (0, .30, (z0 + z1) / 2 - .008), BEIGE, bevel=.012, rot=(0, 0, 0), top=(.24, .08, -.02))
    for i in range(37):  # vents on top of the housing
        box(.0022, .07, .001, (-.126 + i * .007, .16, z1 - .0001), mat('#8b8371', .7, var=0), bevel=.0003)
    for i in range(int((1136 - 304) / 9) // 1):
        px = 60 + i * 9
        if px + 3 > 800: break
        x, z = P(px + 1.5, 14)
        box(3 * S, .0012, 8 * S, (x, 0, z), SLOT, bevel=.0004)
    prism(rr(30, 34, 800, 616, 14), .0085, .03, BEIGE_D, bevel=.0015, hole=rr(58, 60, 744, 564, (46, 46), (40, 40)))
    prism(rr(57, 59, 746, 566, 47, 41), .0062, .03, mat('#7d7766', .45), bevel=.0008, hole=rr(61, 63, 738, 558, 43, 37))
    prism(rr(60, 62, 740, 560, 44, 38), .0052, .03, BLACK, bevel=.0022, hole=rr(70, 72, 720, 540, 34, 30))
    # glass: a slightly domed sheet whose rim sits exactly on the opening
    outline = rr(70, 72, 720, 540, 34, 30)
    cx, cz = P(430, 342)
    n, rings = len(outline), 14
    v, f = [], []
    for k in range(rings):
        t = 1 - k / rings
        for x, z in outline:
            v.append((cx + (x - cx) * t, .0095 - .0055 * (1 - t ** 4), cz + (z - cz) * t))
    v.append((cx, .004, cz))
    for k in range(rings - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f += [((rings - 1) * n + i, (rings - 1) * n + (i + 1) % n, len(v) - 1) for i in range(n)]
    u, w = grid(512, 384)
    g = np.clip(1 - np.hypot((u - .22) / .34, (w - .17) / .26), 0, 1) ** 2 * .9 + np.clip(1 - (u + w) / .75, 0, 1) * .5
    g += .25 * np.clip(1 - np.hypot(u - .5, (w - .5) * .75) * 1.9, 0, 1)  # dark grey tube face
    gm = imat(image('sheen', np.repeat((.035 + .17 * g)[..., None], 3, 2) * np.array([.9, 1, 1.12])), .08)
    nt = gm.node_tree
    b = nt.nodes['Principled BSDF']
    t = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    nt.links.remove(b.inputs['Base Color'].links[0])
    b.inputs['Base Color'].default_value = lin('#0b0e10')
    nt.links.new(t.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = .3
    t.extension = 'EXTEND'
    x0, z0 = P(70, 612)
    glass = obj('glass', v, f, gm, uvs=[((x - x0) / (720 * S), (z - z0) / (540 * S)) for x, y, z in v])
    glass.data.set_sharp_from_angle(angle=math.radians(80))
    # model plate
    prism(rr(56, 678, 224, 32, 3), -.0009, .001, mat('#c6c0ac', .35, var=.08), bevel=.0006)
    ink = mat('#46587a', .5, var=0)
    x, z = P(168, 694.5)
    text('GM-2064  COLOR MONITOR', 16 * S, (x, -.0012, z), ink, squeeze=200 * S, spacing=1.08)
    # logo
    im = bpy.data.images.load(os.path.join(ROOT, 'assets', 'gammolore-full-logo.png'))
    h = 40 * S
    x, z = P(430, 694)
    quad(h * im.size[0] / im.size[1], h, (x, -.0004, z), imat(im, .35, alpha=True, emit=.04))
    # led + power
    x, z = P(734, 695)
    cyl(6 * S, .001, (x, .0002, z), BEIGE_D, rot=(pi / 2, 0, 0), bevel=.0003)
    lathe([(4.5 * S, 0), (4 * S, .0012), (2.4 * S, .0022), (0, .0025)], mat('#ff2a1a', .25, emit=6, var=0), loc=(x, -.0006, z), rot=(pi / 2, 0, 0))
    light('POINT', .004, (x, -.006, z), '#ff3018', size=.002)
    prism(rr(749, 671, 56, 46, 5), -.0004, .002, SLOT, bevel=.0003)
    prism(rr(751, 673, 52, 42, 4), -.0045, .001, mat('#cbc4b0', .38, var=.08), bevel=.0012)
    x, z = P(777, 694.5)
    text('POWER', 9.5 * S, (x, -.0047, z), mat('#5f5a4b', .6, var=0), spacing=1.05)
    # tilt foot
    prism(rr(40, 736, 780, 18, (2, 12)), .012, .2, mat('#a59e8b', .5), bevel=.002)

# ---------------------------------------------------------------- computer, drive, joystick
# ---------------------------------------------------------------- computer (breadbin keyboard)
# Drop-in: paste over keyboard() in tools/room.py (needs bpy, math, random, Vector, lin, mat, obj, rrect, FONTS).
# Real size 404 x 216 mm. Front edge stays at y=-.345 and x is centred; back edge is y=-.129 (was -.165).
KB_W, KB_D, KB_Y0 = .404, .216, -.345
KB_U = .01905                     # key pitch
KB_X0 = -KB_W / 2 + .0260 + .25 * KB_U   # left edge of the number row
KB_FX = KB_W / 2 - .0220 - .75 * KB_U    # centre of the function keys
KB_ROWV = [.1315, .11245, .0934, .07435, .0553]   # row centres, measured from the front edge
KB_SLOPE = .0295 / .192
KB_TH = math.atan(KB_SLOPE)
KB_WELL = .0060

def kb_top(v):
    return .0385 + (v - .016) * KB_SLOPE

def kb_plastic(name, color, color2, rough, bump=.12, scale=2600, var=.08):
    """plastic with patchy yellowing / wear: two tints mixed by slow noise, fine moulded grain."""
    m = mat(color, rough, bump=bump, bumpscale=scale, var=var, spec=.45 + 1e-6 * len(name))
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    if b.inputs['Base Color'].links: return m
    tc = next(n for n in nt.nodes if n.type == 'TEX_COORD')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 17
    n.inputs['Detail'].default_value = 9
    n.inputs['Roughness'].default_value = .65
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = .4
    r.inputs['From Max'].default_value = .68
    x = nt.nodes.new('ShaderNodeMix')
    x.data_type = 'RGBA'
    x.inputs[6].default_value = lin(color)
    x.inputs[7].default_value = lin(color2)
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    nt.links.new(n.outputs['Fac'], r.inputs['Value'])
    nt.links.new(r.outputs['Result'], x.inputs[0])
    nt.links.new(x.outputs[2], b.inputs['Base Color'])
    return m

# ----- case
def kb_offset(prof, d):
    """closed (v,z) polygon moved inwards by d."""
    n = len(prof)
    area = sum(prof[i][0] * prof[(i + 1) % n][1] - prof[(i + 1) % n][0] * prof[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    out = []
    for i, p in enumerate(prof):
        a, b, p = Vector(prof[i - 1]), Vector(prof[(i + 1) % n]), Vector(p)
        e0, e1 = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((-e0.y, e0.x)) * s, Vector((-e1.y, e1.x)) * s
        m = (n0 + n1).normalized()
        out.append(p + m * (d / max(.5, m.dot(n0))))
    return out

def kb_shell(name, prof, m, r=.0062):
    """side profile swept across the width, both ends rounded over with radius r."""
    n = len(prof)
    steps = [(-KB_W / 2 + r - r * math.sin(a), r * (1 - math.cos(a))) for a in [math.pi / 2 * k / 6 for k in range(6, -1, -1)]]
    steps += [(-x, d) for x, d in reversed(steps)]
    v = []
    for x, d in steps:
        v += [(x, KB_Y0 + p[0], p[1]) for p in kb_offset(prof, d)]
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
         for k in range(len(steps) - 1) for i in range(n)]
    f += [tuple(range(n)), tuple(range((len(steps) - 1) * n, len(steps) * n))]
    return obj(name, v, f, m)

def kb_cutter(plan, depth, m):
    """plan outline [(x,v)] cut into the sloped deck."""
    n = len(plan)
    v = [(x, KB_Y0 + y, kb_top(y) - depth) for x, y in plan] + [(x, KB_Y0 + y, kb_top(y) + .03) for x, y in plan]
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    return obj('cut', v, f, m, smooth=False)

def kb_cut(target, cutters):
    for c in cutters:
        md = target.modifiers.new('b', 'BOOLEAN')
        md.operation, md.solver, md.object = 'DIFFERENCE', 'EXACT', c
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(target.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    target.modifiers.clear()
    target.data = me
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(40))

def kb_bevel(o, w):
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = w, 2, 'ANGLE', math.radians(50)

# ----- legends: every mark is flat 2D triangles mapped onto a surface
class kb_ink:
    def __init__(self): self.v, self.f = [], []
    def add(self, pts, faces, mapping):
        k = len(self.v)
        self.v += [mapping(x, y) for x, y in pts]
        self.f += [tuple(k + i for i in fc) for fc in faces]
    def make(self, m):
        return obj('legends', self.v, self.f, m, smooth=False)

KB_GLYPHS = {}
def kb_glyph(s, size, font='arialbd.ttf', spacing=1., bold=0.):
    key = (s, size, font, spacing, bold)
    if key not in KB_GLYPHS:
        cu = bpy.data.curves.new('g', 'FONT')
        cu.body, cu.size, cu.align_x, cu.align_y = s, size, 'CENTER', 'CENTER'
        cu.space_character, cu.offset, cu.resolution_u, cu.space_line = spacing, size * bold, 4, .9
        p = 'C:/Windows/Fonts/' + font
        if os.path.exists(p):
            if p not in FONTS: FONTS[p] = bpy.data.fonts.load(p)
            cu.font = FONTS[p]
        o = bpy.data.objects.new('g', cu)
        scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        pts = [(q.co.x, q.co.y) for q in me.vertices]
        if pts:  # centre on the ink, not the baseline box
            cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
            cy = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
            pts = [(x - cx, y - cy) for x, y in pts]
        KB_GLYPHS[key] = (pts, [tuple(q.vertices) for q in me.polygons])
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    return KB_GLYPHS[key]

def kb_line(a, b, t):
    ax, ay, bx, by = *a, *b
    d = math.hypot(bx - ax, by - ay) or 1
    nx, ny = -(by - ay) / d * t / 2, (bx - ax) / d * t / 2
    return [(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)]

def kb_symbol(code):
    """one front-face graphic, as polygons in a unit square (0..1, y up)."""
    t = .10
    L = lambda a, b, w=t: kb_line(a, b, w)
    R = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    P = [R(0, 0, 1, t), R(0, 1 - t, 1, 1), R(0, t, t, 1 - t), R(1 - t, t, 1, 1 - t)]  # frame
    def arc(cx, cy, a0):
        q = [(cx + .72 * math.cos(math.radians(a0 + 15 * i)), cy + .72 * math.sin(math.radians(a0 + 15 * i))) for i in range(7)]
        return [L(q[i], q[i + 1]) for i in range(6)]
    def disc(cx, cy, r, n=14): return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    c = code
    if c == 'T_r': P += [L((.5, .5), (.5, 1)), L((.5, .5), (1, .5)), L((.5, .5), (.5, 0))]        # |-
    elif c == 'T_l': P += [L((.5, 0), (.5, 1)), L((0, .5), (.5, .5))]                             # -|
    elif c == 'T_d': P += [L((0, .5), (1, .5)), L((.5, .5), (.5, 0))]                             # T
    elif c == 'T_u': P += [L((0, .5), (1, .5)), L((.5, .5), (.5, 1))]                             # upside T
    elif c.startswith('q'):   # quadrant blocks
        for q in c[1:]:
            P.append({'1': R(0, .5, .5, 1), '2': R(.5, .5, 1, 1), '3': R(0, 0, .5, .5), '4': R(.5, 0, 1, .5)}[q])
    elif c.startswith('cr_'):  # corner lines
        P += {'cr_br': [L((.5, 0), (.5, .5)), L((.5, .5), (1, .5))], 'cr_bl': [L((.5, 0), (.5, .5)), L((0, .5), (.5, .5))],
              'cr_tr': [L((.5, .5), (.5, 1)), L((.5, .5), (1, .5))], 'cr_tl': [L((.5, .5), (.5, 1)), L((0, .5), (.5, .5))]}[c]
    elif c == 'spade': P += [[(.5, .86), (.8, .42), (.2, .42)], disc(.33, .42, .17), disc(.67, .42, .17), [(.5, .45), (.63, .14), (.37, .14)]]
    elif c == 'heart': P += [disc(.34, .62, .18), disc(.66, .62, .18), [(.18, .55), (.82, .55), (.5, .14)]]
    elif c == 'club': P += [disc(.5, .68, .17), disc(.32, .42, .17), disc(.68, .42, .17), [(.5, .55), (.63, .12), (.37, .12)]]
    elif c == 'diamond': P += [[(.5, .9), (.82, .5), (.5, .1), (.18, .5)]]
    elif c == 'dot': P += [disc(.5, .5, .32)]
    elif c == 'ring':
        q = disc(.5, .5, .29, 18)
        P += [L(q[i], q[(i + 1) % 18], .1) for i in range(18)]
    elif c[0] == 'h': P.append(R(0, float(c[1:]) - t / 2, 1, float(c[1:]) + t / 2))               # horizontal line
    elif c[0] == 'v': P.append(R(float(c[1:]) - t / 2, 0, float(c[1:]) + t / 2, 1))               # vertical line
    elif c[0] == 'B': P.append(R(0, 0, 1, float(c[1:])))                                          # block from bottom
    elif c[0] == 'U': P.append(R(0, 1 - float(c[1:]), 1, 1))
    elif c[0] == 'F': P.append(R(0, 0, float(c[1:]), 1))                                          # from left
    elif c[0] == 'G': P.append(R(1 - float(c[1:]), 0, 1, 1))
    elif c == 'arc_br': P += arc(1, 0, 90)[:6]
    elif c == 'arc_bl': P += arc(0, 0, 0)
    elif c == 'arc_tr': P += arc(1, 1, 180)
    elif c == 'arc_tl': P += arc(0, 1, 270)
    elif c == 'x': P += [L((0, 0), (1, 1)), L((0, 1), (1, 0))]
    elif c == 'cross': P += [L((0, .5), (1, .5)), L((.5, 0), (.5, 1))]
    elif c == 'slash': P += [L((0, 0), (1, 1))]
    elif c == 'back': P += [L((0, 1), (1, 0))]
    elif c == 'tri_ll': P += [[(0, 0), (1, 0), (0, 1)]]
    elif c == 'tri_ul': P += [[(0, 0), (0, 1), (1, 1)]]
    elif c.startswith('chk'):
        x1, y1 = {'chk': (1, 1), 'chkL': (.5, 1), 'chkB': (1, .5)}[c]
        for i in range(6):
            for j in range(6):
                if (i + j) % 2 == 0 and (i + .5) / 6 < x1 and (j + .5) / 6 < y1:
                    P.append(R(i / 6, j / 6, (i + 1) / 6, (j + 1) / 6))
    return P

# (commodore-key graphic, shift graphic) per key, read off photos of the real caps
KB_GFX = {'Q': ('T_r', 'dot'), 'W': ('T_l', 'ring'), 'E': ('T_u', 'h.7'), 'R': ('T_d', 'h.28'), 'T': ('h.8', 'v.25'),
          'Y': ('U.28', 'v.75'), 'U': ('U.42', 'arc_br'), 'I': ('B.5', 'arc_bl'), 'O': ('B.36', 'cr_o'), 'P': ('B.22', 'cr_p'),
          '@': ('B.12', 'U.12'), '*': ('tri_ll', 'h.5'),
          'A': ('cr_br', 'spade'), 'S': ('cr_bl', 'heart'), 'D': ('q4', 'h.72'), 'F': ('q3', 'h.3'), 'G': ('v.14', 'v.36'),
          'H': ('F.25', 'v.66'), 'J': ('F.4', 'arc_tr'), 'K': ('F.5', 'arc_tl'), 'L': ('G.38', 'cr_l'),
          'Z': ('cr_tr', 'diamond'), 'X': ('cr_tl', 'club'), 'C': ('q2', 'h.5'), 'V': ('q1', 'x'), 'B': ('q14', 'v.5'),
          'N': ('G.25', 'slash'), 'M': ('none', 'back'),
          '+': ('chk', 'cross'), '-': ('chkL', 'v.5'), '£': ('chkB', 'tri_ul')}

def kb_corner(code):
    t = .10
    R = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    frame = [R(0, 0, 1, t), R(0, 1 - t, 1, 1), R(0, t, t, 1 - t), R(1 - t, t, 1, 1 - t)]
    extra = {'cr_o': [R(0, .8, 1, 1), R(0, 0, .2, 1)], 'cr_p': [R(0, .8, 1, 1), R(.8, 0, 1, 1)], 'cr_l': [R(0, 0, 1, .2), R(0, 0, .2, 1)]}
    return frame + extra[code]

def kb_logo(r):
    """our own mark: a ring of four curved sparks."""
    out = []
    for q in range(4):
        a = q * math.pi / 2 + .5
        arc = [(r * math.cos(a + t * .2), r * math.sin(a + t * .2)) for t in range(7)]
        inn = [(r * (.55 - .02 * t) * math.cos(a + t * .2), r * (.55 - .02 * t) * math.sin(a + t * .2)) for t in range(6, -1, -1)]
        out.append(arc + inn[2:])
    return out

# ----- keys
def kb_key(x, v, wu, h, m, ink, top=(), front=(), gfx=None):
    """one sculpted cap. top: [(kind, text, dx, dy, size, spacing)], front: [(text, dx, size)], gfx: two graphics."""
    bw, bd = wu * KB_U - .0011, KB_U - .0012
    si, fi, bi = .0022, .0048, .0012            # how far the top is inset: sides, front, back
    dish = .00065
    c, s = math.cos(KB_TH), math.sin(KB_TH)
    z0 = kb_top(v) - KB_WELL
    def W(px, py, pz):
        return (x + px, KB_Y0 + v + py * c - pz * s, z0 + py * s + pz * c)
    def ring(z, k, extra=0., rad=.0014):
        w = bw - 2 * (si * k + extra)
        yf, yb = -bd / 2 + fi * k + extra, bd / 2 - bi * k - extra
        return [(px, py, z) for px, py in rrect(0, (yf + yb) / 2, w, yb - yf, rad, n=4)]
    z_a, z_b = .0030, h - .0009
    rings = [ring(0, 0), ring(z_a, .04, rad=.0015), ring(z_b, .93, rad=.0022), ring(h - .00025, 1, .0001, .0024)]
    tw, yf, yb = bw - 2 * si - .0009, -bd / 2 + fi + .00045, bd / 2 - bi - .00045
    yc = (yf + yb) / 2
    def topz(px): return h - dish * max(0, 1 - (px / (tw / 2)) ** 2)
    base = [(px, py) for px, py in rrect(0, yc, tw, yb - yf, .0022, n=4)]
    for t in (1, .8, .6, .4, .2):
        rings.append([(px * t, yc + (py - yc) * t, topz(px * t)) for px, py in base])
    n = len(rings[0])
    verts = [W(*p) for rg in rings for p in rg]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
             for k in range(len(rings) - 1) for i in range(n)]
    verts.append(W(0, yc, topz(0)))
    last = (len(rings) - 1) * n
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    o = obj('key', verts, faces, m, smooth=False)
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(48))

    on_top = lambda ox, oy: (lambda px, py: W(px + ox, py + oy, topz(px + ox) + .00018))
    for s_, dx, dy, size, sp in top:
        if s_ in ('<-', 'up'):
            r = math.radians(0 if s_ == '<-' else -90)
            polys = [kb_line((-.0014, 0), (.0031, 0), .0008), [(-.0033, 0), (-.0008, .0019), (-.0008, -.0019)]]
            for pl in polys:
                pl = [(px * math.cos(r) - py * math.sin(r), px * math.sin(r) + py * math.cos(r)) for px, py in pl]
                ink.add(pl, [tuple(range(len(pl)))], on_top(dx, dy + yc))
        elif s_ in ('dU', 'dD', 'dL', 'dR'):     # small outlined cursor arrows
            r = math.radians({'dR': 0, 'dU': 90, 'dL': 180, 'dD': 270}[s_])
            polys = [kb_line((-.0017, .00045), (.0004, .00045), .00035), kb_line((-.0017, -.00045), (.0004, -.00045), .00035),
                     [(.0022, 0), (.0002, .00125), (.0002, -.00125)]]
            for pl in polys:
                pl = [(px * math.cos(r) - py * math.sin(r), px * math.sin(r) + py * math.cos(r)) for px, py in pl]
                ink.add(pl, [tuple(range(len(pl)))], on_top(dx, dy + yc))
        elif s_ == 'logo':                        # our own mark: a split diamond with a bar
            for pl in kb_logo(.0046):
                ink.add(pl, [tuple(range(len(pl)))], on_top(dx, dy + yc))
        else:
            pts, fc = kb_glyph(s_, size, spacing=sp)
            ink.add(pts, fc, on_top(dx, dy + yc))

    # front face is flat between z_a and z_b: (x, height) -> surface
    ya, yz = -bd / 2 + fi * .04, -bd / 2 + fi * .93
    run = math.hypot(yz - ya, z_b - z_a)
    ny, nz = -(z_b - z_a) / run, (yz - ya) / run
    def on_front(ox, zc, lift=.00018):
        def f(px, py):
            z = zc + py * (z_b - z_a) / run
            y = ya + (yz - ya) * (z - z_a) / (z_b - z_a)
            return W(px + ox, y + ny * lift, z + nz * lift)
        return f
    zc = h - .0040
    for s_, dx, size in front:
        pts, fc = kb_glyph(s_, size)
        ink.add(pts, fc, on_front(dx, zc))
    if gfx:
        for code, dx in zip(gfx, (-.00275, .00275)):
            polys = kb_corner(code) if code.startswith('cr_') and code[3] in 'opl' else kb_symbol(code)
            for i, pl in enumerate(polys):
                ink.add([((px - .5) * .0044, (py - .5) * .0044) for px, py in pl], [tuple(range(len(pl)))],
                        on_front(dx, zc - .0002, .00018 + i * .000004))

def kb_keys(dark, worn, tan, ink, fink):
    big, mid, small, word = .0066, .0053, .0037, .0043
    H = [.0140, .0132, .0128, .0132, .0124]
    def T(s, dx=0., dy=0., size=big, sp=1.): return (s, dx, dy, size, sp)
    def two(a, b, size=mid): return [T(a, 0, .0027, size), T(b, 0, -.0027, size)]
    shiny = {'A', 'D', 'W', 'S', 'E', 'L', 'O', 'N', 'RET', 'SPACE', 'RUN', 'Y'}
    def row(r, x_units, keys):
        x = x_units
        for name, w, top, front in keys:
            kb_key(KB_X0 + (x + w / 2) * KB_U, KB_ROWV[r], w, H[r], worn if name in shiny else dark, ink,
                   top=top, front=front, gfx=KB_GFX.get(name))
            x += w
    k = lambda name, top=None, front=(), w=1: (name, w, [T(name)] if top is None else top, front)
    F = lambda s, size=.0036: [(s, 0, size)]
    nums = [k('<-', [T('<-')])]
    cols = ['BLK', 'WHT', 'RED', 'CYN', 'PUR', 'GRN', 'BLU', 'YEL']
    for d, sym, col in zip('12345678', '!"#$%&\'(', cols):
        nums.append(k(d, two(sym, d, .0054), F(col, .0042)))
    nums.append(k('9', two(')', '9', .0054), [('RVS\nON', 0, .0029)]))
    nums.append(k('0', [T('0')], [('RVS\nOFF', 0, .0029)]))
    nums += [k('+'), k('-', [T('–', size=.0075)]), k('£'),
             k('CLR', two('CLR', 'HOME', word)), k('INST', two('INST', 'DEL', word))]
    row(0, 0, nums)
    row(1, 0, [k('CTRL', [T('CTRL', size=word, sp=1.45)], w=1.5)] + [k(c) for c in 'QWERTYUIOP@'] +
        [k('*', [T('*', size=.0085)]), k('UP', [T('up')], F('π', .0072)), k('RESTORE', [T('RESTORE', size=word)], w=1.5)])
    row(2, -.25, [k('RUN', [T('RUN', -.0012, .0026, word), T('STOP', .0009, -.0026, word)]),
                  k('LOCK', [T('SHIFT', -.0005, .0026, .0035), T('LOCK', .0007, -.0026, .0035)])] +
        [k(c) for c in 'ASDFGHJKL'] +
        [k(':', two('[', ':')), k(';', two(']', ';')), k('='), k('RET', [T('RETURN', size=word, sp=1.1)], w=2)])
    row(3, -.25, [k('LOGO', [T('logo')]), k('SHIFTL', [T('SHIFT', size=word, sp=1.5)], w=1.5)] + [k(c) for c in 'ZXCVBNM'] +
        [k(',', two('<', ',')), k('.', two('>', '.')), k('/', two('?', '/')),
         k('SHIFTR', [T('SHIFT', size=word, sp=1.5)], w=1.5),
         k('CRSRV', [T('dU', 0, .0036), T('CRSR', size=.0034), T('dD', 0, -.0036)]),
         k('CRSRH', [T('dL', 0, .0036), T('CRSR', size=.0034), T('dR', 0, -.0036)])])
    row(4, 2.5, [k('SPACE', [], w=9)])
    for i in range(4):
        kb_key(KB_FX, KB_ROWV[i], 1.5, H[i], tan, fink,
               top=[T('f %d' % (2 * i + 1), 0, 0, .0072, 1.25)], front=[('f %d' % (2 * i + 2), 0, .0056)])

# ----- the whole machine
def keyboard():
    KB_GLYPHS.clear()
    case = kb_plastic('kbcase', '#8f8269', '#94825b', .52, bump=.22)
    low = kb_plastic('kblow', '#877b63', '#8a7854', .52, bump=.22)
    wellm = kb_plastic('kbwell', '#73674f', '#685c45', .62)
    dark = kb_plastic('kbdark', '#3b2d24', '#46362a', .46, bump=.10)
    worn = kb_plastic('kbworn', '#3d2f25', '#49382b', .33, bump=.03)
    tan = kb_plastic('kbfkey', '#7e735f', '#86775c', .45, bump=.10)
    legend = mat('#e6dfcb', .55, var=0)
    flegend = mat('#eee8d6', .55, var=0)
    black = mat('#17140f', .45, var=0)
    line = mat('#8d806a', .6, var=0)

    # shell: one solid (rounded front lip, sloped top, near vertical back), parted by a groove
    t = kb_top
    prof = [(.0100, .0016), (.0052, .0036), (.0024, .0072), (.0012, .0120), (.0009, .0212), (.0003, .0255), (.0011, .0305),
            (.0034, .0345), (.0072, .0372), (.0115, .0383), (.016, t(.016)), (.070, t(.070)), (.140, t(.140)), (.208, t(.208)),
            (.2122, t(.2122) - .0012), (.2150, t(.215) - .0042), (.2160, t(.216) - .0085), (.2160, .040), (.2160, .013),
            (.2145, .0062), (.2110, .0029), (.2055, .0016)]
    shell = kb_shell('kbShell', prof, case)
    seam = obj('cut', [(x, KB_Y0 + y, z) for z in (.02085, .02140) for o in (rrect(0, .11, .46, .26, .008, n=8),
               rrect(0, (.0019 + .2150) / 2, KB_W - .0018, .2150 - .0019, .0056, n=8)) for x, y in o], [], black)
    n = 36
    bm = bmesh.new(); bm.from_mesh(seam.data); vs = list(bm.verts)
    bm.verts.ensure_lookup_table()
    A, B, C, D = (vs[i * n:(i + 1) * n] for i in range(4))     # outer/inner low, outer/inner high
    for i in range(n):
        j = (i + 1) % n
        for q in ((A[i], A[j], B[j], B[i]), (C[i], D[i], D[j], C[j]), (A[i], C[i], C[j], A[j]), (B[i], B[j], D[j], D[i])):
            bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(seam.data); bm.free()

    cl = .0009
    xa, xb = KB_X0, KB_X0 + 16 * KB_U
    xc = KB_X0 - .25 * KB_U
    xd = KB_X0 + 15.75 * KB_U
    h = KB_U / 2
    v12, v34, v45 = KB_ROWV[1] - h, KB_ROWV[0] + h, KB_ROWV[3] - h
    sl, sr = KB_X0 + 2.5 * KB_U, KB_X0 + 11.5 * KB_U
    well = [(sl - cl, KB_ROWV[4] - h - cl), (sr + cl, KB_ROWV[4] - h - cl), (sr + cl, v45 - cl), (xd + cl, v45 - cl),
            (xd + cl, v12 - cl), (xb + cl, v12 - cl), (xb + cl, v34 + cl), (xa - cl, v34 + cl), (xa - cl, v12 + cl),
            (xc - cl, v12 + cl), (xc - cl, v45 - cl), (sl - cl, v45 - cl)]
    fw = .75 * KB_U + cl
    fwell = [(KB_FX - fw, v45 - cl), (KB_FX + fw, v45 - cl), (KB_FX + fw, v34 + cl), (KB_FX - fw, v34 + cl)]
    cuts = [kb_cutter(well, KB_WELL, wellm), kb_cutter(fwell, KB_WELL, wellm)]
    for i in range(9):                       # the ribbed vent lines along the back
        vv = .1575 + i * .0060
        cuts.append(kb_cutter([(-.21, vv), (.21, vv), (.21, vv + .0017), (-.21, vv + .0017)], .0013, wellm))
    # port bay in the right hand side
    def block(x0, x1, v0, v1, z0, z1, m, name='kbbit', bev=.0005):
        pts = [(x, KB_Y0 + y, z) for z in (z0, z1) for x, y in ((x0, v0), (x1, v0), (x1, v1), (x0, v1))]
        return obj(name, pts, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, bevel=bev)
    bay = block(.1965, .215, .072, .196, .0140, .0385, black, bev=0)
    kb_cut(shell, cuts + [seam, bay])
    for o in cuts + [seam, bay]: bpy.data.objects.remove(o)
    shell.data.materials.clear()
    for m in (case, low, wellm, black): shell.data.materials.append(m)
    for p in shell.data.polygons:                      # colour by where the face ended up
        x, y, z = p.center
        inside = abs(x) < KB_W / 2 - .012 and .04 < y - KB_Y0 < .212 and z < kb_top(y - KB_Y0) - .0011 and z > .022
        p.material_index = 2 if inside else 1 if z < .0211 else 0
    kb_bevel(shell, .0006)

    steel = mat('#8d8b84', .35, metal=.8, var=0)
    for v0, w in ((.080, .030), (.116, .030)):          # two 9-pin joystick ports
        block(.1962, .2004, v0, v0 + w, .020, .0325, steel)
        block(.1968, .2008, v0 + .0025, v0 + w - .0025, .0225, .030, black)
        for j in range(9):
            py = v0 + .006 + (j % 5) * .0045 + (.0022 if j > 4 else 0)
            block(.2006, .2011, py, py + .0012, .0275 if j < 5 else .0242, (.0275 if j < 5 else .0242) + .0012, steel, bev=0)
    block(.1962, .2015, .154, .164, .020, .032, black)  # power switch
    block(.2010, .2028, .1555, .1625, .025, .0315, black)
    cyl(.0085, .005, (.1962, KB_Y0 + .181, .0262), steel, rot=(0, math.pi / 2, 0))
    cyl(.0068, .0006, (.2010, KB_Y0 + .181, .0262), black, rot=(0, math.pi / 2, 0), bevel=.0002)
    for a in range(6):
        block(.2012, .2019, .1806 + .0042 * math.cos(a), .1814 + .0042 * math.cos(a),
              .0258 + .0042 * math.sin(a), .0266 + .0042 * math.sin(a), steel, bev=0)
    block(-.19, -.15, .030, .060, .0001, .0017, black); block(.15, .19, .030, .060, .0001, .0017, black)   # feet
    block(-.19, -.15, .175, .200, .0001, .0017, black); block(.15, .19, .175, .200, .0001, .0017, black)

    # pressed line that frames the deck
    def strip(out, inn, m, lift=.00006):
        n = len(out)
        pts = [(x, KB_Y0 + y, kb_top(y) + lift) for x, y in out + inn]
        obj('kbline', pts, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, smooth=False)
    cv, hv = .0855, .129
    strip(rrect(0, cv, .385, hv, .006), rrect(0, cv, .385 - .0017, hv - .0017, .0052), line)

    # badge and power lamp sit on top of the ribs
    ink, fink, silver, dk = kb_ink(), kb_ink(), kb_ink(), kb_ink()
    def plate(x0, x1, vc, hh, m, lift):
        o = rrect((x0 + x1) / 2, vc, x1 - x0, hh, hh / 2 - .0001, n=8)
        n = len(o)
        pts = [(x, KB_Y0 + y, kb_top(y) + l) for l in (-.0008, lift) for x, y in o]
        obj('kbplate', pts, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))],
            m, bevel=.0003)
    def lay(x, y, lift): return lambda px, py: (x + px, KB_Y0 + y + py, kb_top(y + py) + lift)
    def word(s, x, y, size, lift, target, font='arialbd.ttf'):
        pts, fc = kb_glyph(s, size, font=font)
        target.add(pts, fc, lay(x, y, lift))
    bv = .1845
    plate(-.1755, -.0485, bv, .0150, mat('#8f8c84', .32, metal=.75, var=.05), .0009)
    plate(-.1742, -.0498, bv, .0126, mat('#4a4640', .38, metal=.3, var=.05), .0011)
    for pl in kb_logo(.0051):
        silver.add(pl, [tuple(range(len(pl)))], lay(-.1655, bv, .00125))
    word('gammolore', -.1315, bv, .0108, .00125, silver)
    for i, col in enumerate(('#d5392c', '#ea7b27', '#efc430', '#4e9d55', '#2f6fc0')):
        y = bv + .0042 - i * .0021
        a, b = -.1050, -.0690
        pts = [(a - i * .0004, y - .00075), (b, y - .00075), (b, y + .00075), (a - i * .0004, y + .00075)]
        obj('kbstripe', [(x, KB_Y0 + yy, kb_top(yy) + .00128) for x, yy in pts], [(0, 1, 2, 3)], mat(col, .35, var=0), smooth=False)
    word('64', -.0595, bv, .0118, .00125, silver, font='ariblk.ttf')
    plate(.126, .170, bv, .0118, mat('#6f6b62', .35, metal=.55, var=.05), .0009)
    word('POWER', .1435, bv, .0058, .0011, silver)
    led = (.1625, KB_Y0 + bv, kb_top(bv))
    cyl(.0042, .0022, led, black, rot=(KB_TH, 0, 0), bevel=.0005)
    lathe([(.0027, 0), (.0026, .0016), (.0018, .0027), (0, .0031)], mat('#ff2416', .18, emit=2.6, var=0),
          loc=(led[0], led[1] - .0022 * math.sin(KB_TH), led[2] + .0019), rot=(KB_TH, 0, 0), n=20)
    silver.make(mat('#dcdad2', .28, metal=.35, var=0))

    kb_keys(dark, worn, tan, ink, fink)
    ink.make(legend)
    fink.make(flegend)

    # dust and crumbs caught between the keys
    r = random.Random(64)
    v, f = [], []
    for i in range(520):
        x, y = r.uniform(xc, xd), r.uniform(v45 - cl, v34 + cl)
        if i % 3 == 0:  # hug the back and front walls of the well
            y = r.choice((v45 - cl + r.random() * .0015, v34 + cl - r.random() * .0015))
        s = r.uniform(.00012, .00035)
        z = kb_top(y) - KB_WELL + .0001
        k = len(v)
        v += [(x - s, KB_Y0 + y, z), (x, KB_Y0 + y - s * r.uniform(.5, 3), z), (x + s, KB_Y0 + y, z), (x, KB_Y0 + y + s, z + s)]
        f += [(k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3), (k, k + 2, k + 1)]
    obj('kbdust', v, f, mat('#a2937a', .9, var=0), smooth=False)

def drive():
    body = kb_plastic('drivecase', '#958870', '#98855f', .5, bump=.22)
    x, w, h = .292, .175, .086
    box(w, .27, h, (x, .14, h / 2 + .006), body, bevel=.008)
    for sx in (-1, 1):
        for y in (.03, .25):
            cyl(.008, .006, (x + sx * .065, y, 0), BLACK)
    face = .005
    box(w - .016, .004, h - .018, (x, face - .001, h / 2 + .006), mat('#4a4438', .5), bevel=.001)
    box(.142, .004, .006, (x, face - .0035, .055), BLACK, bevel=.0008)          # slot
    box(.026, .006, .032, (x, face - .0045, .052), mat('#2a2824', .4), bevel=.0012)  # latch
    cyl(.0028, .003, (x - .062, face - .002, .026), mat('#35d04a', .3, emit=3, var=0), rot=(pi / 2, 0, 0))
    silver = mat('#cfccc2', .3, metal=.5, var=0)
    box(.074, .0012, .014, (x + .030, face - .0035, .027), mat('#2b2925', .38, metal=.3), bevel=.0004)
    text('gammolore  DISK', .0062, (x + .021, face - .0043, .027), silver)
    for i, c_ in enumerate(('#d5392c', '#ea7b27', '#efc430', '#4e9d55', '#2f6fc0')):
        box(.011, .0006, .0018, (x + .058, face - .0042, .0318 - i * .0024), mat(c_, .35, var=0), bevel=0)
    text('POWER', .0042, (x - .050, face - .0034, .026), silver)
    box(.012, .0004, .0008, (x, face - .0078, .06), silver, bevel=0)
    seam = mat('#4f4636', .7, var=0)
    box(w + .0008, .255, .0009, (x, .14, h * .5 + .006), seam, bevel=0)
    for sx in (-1, 1):
        for i in range(8):
            box(.0007, .0036, .03, (x + sx * (w / 2 + .0001), .12 + i * .009, .032), seam, bevel=0)
    for i in range(23):
        box(.0021, .14, .001, (x - .066 + i * .006, .15, h + .0061), mat('#8b8371', .7, var=0), bevel=.0003)

def floppy(x, y, z, rz, color, label):
    d = .13
    with group((x, y, 0), rz):
        box(d, d, .0022, (x, y, z), mat(color, .38), bevel=.0008)
        cyl(.019, .0004, (x, y - .006, z + .001), mat('#77736a', .35, metal=.6))
        cyl(.012, .0005, (x, y - .006, z + .0011), BLACK)
        box(.012, .032, .0004, (x, y - .044, z + .0012), mat('#4b3a2c', .25))
        box(.1, .038, .0004, (x, y + .038, z + .0012), mat('#e8e2cf', .7), bevel=0)
        box(.1, .007, .0004, (x, y + .0535, z + .0015), mat('#c9503f', .6), bevel=0)
        text(label, .0125, (x, y + .034, z + .0019), mat('#1f2a55', .6, var=0), font='segoeprb.ttf', flat_=True, squeeze=.09)

def joystick(x, y):
    base = mat('#1c1b1a', .32, var=.12)
    with group((x, y, 0), -.3):
        box(.088, .098, .028, (x, y, .016), base, bevel=.008, top=(.078, .088, 0))
        cyl(.027, .006, (x, y + .006, .029), mat('#2a2826', .5))
        lathe([(.022, 0), (.0205, .0022), (.0215, .0042), (.0165, .0062), (.0175, .0082), (.0125, .0105), (.0135, .0125), (.009, .016), (0, .018)], mat('#121212', .5, bump=.08, bumpscale=2500), loc=(x, y + .006, .034))
        rod((x, y + .006, .04), (x - .004, y + .006, .095), .0065, base)
        lathe([(.008, 0), (.012, .008), (.0125, .034), (.010, .044), (0, .046)], base, loc=(x - .004, y + .006, .092))
        cyl(.0075, .006, (x - .004, y + .006, .137), mat('#d2342a', .25))
        cyl(.012, .007, (x - .026, y - .027, .03), mat('#d2342a', .25), bevel=.002)
        white = mat('#d9d6cc', .45, var=0)
        text('FIRE', .0052, (x - .026, y - .0435, .0305), white, flat_=True)
        text('COMPETITION  STICK', .0048, (x + .012, y - .0405, .0305), white, flat_=True)
        box(.06, .0016, .0005, (x + .008, y - .0335, .0302), mat('#d2342a', .3), bevel=0)

# ---------------------------------------------------------------- desk things
def pencils(x, y):
    lathe([(0, 0), (.036, 0), (.038, .004), (.038, .095), (.0355, .095), (.035, .008), (0, .008)], mat('#1f6a70', .35), loc=(x, y, .001))
    for i, c in enumerate(['#d9a62a', '#d9a62a', '#b03a30', '#2c548c', '#2f6e45', '#d9a62a', '#232323']):
        a = i * 2.4
        base_ = Vector((x + .014 * math.cos(a), y + .014 * math.sin(a), .012))
        aim_ = Vector((x + .042 * math.cos(a), y + .032 * math.sin(a), .13)) - base_
        d = aim_.normalized()
        top_ = base_ + d * (.12 + .06 * rnd.random())
        rod(tuple(base_), tuple(top_), .0037, mat(c, .3, var=.15))
        q = d.to_track_quat('Z', 'Y').to_euler()
        if i % 3 == 1:   # rubber end up, dented
            lathe([(.0039, 0), (.0042, .001), (.0039, .002), (.0042, .003), (.0039, .004), (.0042, .006), (.0039, .012)], mat('#b7b2a4', .28, metal=1), loc=top_, rot=q, n=16)
            lathe([(.0038, .012), (.0038, .017), (.0028, .019), (0, .0195)], mat('#b96a6e', .8, bump=1), loc=top_, rot=q, n=16)
        else:
            lathe([(.0037, 0), (.0011, .014), (0, .014)], mat('#c9a27a', .75, bump=1, bumpscale=900), loc=top_, rot=q, n=6)
            lathe([(.0011, .014), (0, .019)], mat('#2c2c30', .35, metal=.6), loc=top_, rot=q, n=8)

def cassette(x, y, z, rz, shell, label, title):
    with group((x, y, 0), rz):
        box(.102, .064, .012, (x, y, z + .006), mat(shell, .25), bevel=.002)
        box(.088, .042, .0005, (x, y + .006, z + .0123), mat(label, .65), bevel=0)
        box(.05, .016, .0006, (x, y + .001, z + .0126), mat('#242220', .2), bevel=0)
        for s in (-1, 1):
            cyl(.0062, .0008, (x + s * .02, y + .001, z + .0126), mat('#e8e4da', .4))
            cyl(.003, .001, (x + s * .02, y + .001, z + .0127), BLACK)
        text(title, .0082, (x, y + .019, z + .0134), mat('#23264f', .6, var=0), font='segoeprb.ttf', flat_=True, squeeze=.08)

def cassette_case(x, y, z, rz, spine):
    with group((x, y, 0), rz):
        box(.109, .07, .017, (x, y, z + .0085), mat(spine, .12, coat=.6, var=.05), bevel=.0016)
        box(.098, .001, .011, (x, y - .035, z + .0085), mat('#e8e2cc', .6), bevel=0)

def book(x, y, z, w, d, h, color, rz=0., title=''):
    with group((x, y, 0), rz):
        c = kb_plastic('bk' + color, color, '#%02x%02x%02x' % tuple(min(255, int(int(color[i:i + 2], 16) * .8) + 34) for i in (1, 3, 5)), .45, bump=.45, scale=800)
        ink = mat('#efe3bd', .4, var=0)
        leaf = mat('#8d8266', .9, var=0)
        box(w, d, .0026, (x, y, z + .0013), c, bevel=.0008)
        box(w, d, .0026, (x, y, z + h - .0013), c, bevel=.0008)
        box(w - .008, d - .009, h - .0052, (x, y + .0005, z + h / 2), mat('#d9ceac', .85, bump=.6, bumpscale=900, var=.2), bevel=.0006)
        for i in range(1, int((h - .006) / .0022)):   # leaves along the two visible edges
            zl = z + .003 + i * .0022
            box(.0003, d - .012, .00035, (x - w / 2 + .0039, y, zl), leaf, bevel=0)
            box(.0003, d - .012, .00035, (x + w / 2 - .0039, y, zl), leaf, bevel=0)
        box(w, .011, h, (x, y - d / 2 + .0055, z + h / 2), c, bevel=.0052)
        for sx in (-1, 1):
            box(.0035, .0004, h - .005, (x + sx * w * .43, y - d / 2 - .0001, z + h / 2), ink, bevel=0)
        if title:
            text(title, min(h * .5, .014), (x, y - d / 2 - .0004, z + h / 2), ink, squeeze=w * .74)
        else:           # printed front cover on the top book
            top = z + h + .0002
            flat(w * .86, d * .34, (x, y + d * .2, top), mat('#2c3f5c', .4))
            text('LEARN BASIC', .0165, (x, y + d * .24, top + .0003), ink, flat_=True, squeeze=w * .74)
            text('in 30 afternoons', .0085, (x, y + d * .1, top + .0003), ink, flat_=True, squeeze=w * .7)
            for i, c_ in enumerate(('#c23b2e', '#e07b2c', '#2f7d5a')):
                box(w * .86, .006, .0003, (x, y - d * .08 - i * .012, top), mat(c_, .4), bevel=0)

def cube(x, y, rz):
    cols = ['#d8d8d4', '#c23b2e', '#2c5aa0', '#e08a1f', '#2f8a4a', '#e8c51f']
    s = .019
    with group((x, y, 0), rz):
        box(s * 3, s * 3, s * 3, (x, y, s * 1.5 + .001), mat('#121212', .35), bevel=.003)
        for i in range(3):
            for j in range(3):
                a, b = (i - 1) * s, (j - 1) * s
                box(s * .86, s * .86, .0008, (x + a, y + b, s * 3 + .0012), mat(rnd.choice(cols[:3]), .25), bevel=.0006)
                box(s * .86, .0008, s * .86, (x + a, y - s * 1.5 - .0002, s * 1.5 + .001 + b), mat(rnd.choice(cols), .25), bevel=.0006)
                for sx in (-1, 1):
                    box(.0008, s * .86, s * .86, (x + sx * (s * 1.5 + .0002), y + a, s * 1.5 + .001 + b), mat(rnd.choice(cols[1:]), .25), bevel=.0006)

def handset(x, y, z, m):
    """lofted along x: flat round ear and mouth cups joined by a slim arched grip."""
    keys = [(-.108, .006, .006, 0), (-.104, .022, .014, 0), (-.088, .029, .019, 0), (-.068, .027, .02, .002), (-.05, .016, .013, .012),
            (-.025, .0135, .01, .019), (0, .013, .0095, .021)]
    keys += [(-a, b, c, d) for a, b, c, d in keys[-2::-1]]
    n, v, f = 32, [], []
    for px, wy, hz, up in keys:
        for i in range(n):
            a = 2 * pi * i / n
            c, sn = math.cos(a), math.sin(a)
            v.append((x + px, y + wy * math.copysign(abs(c) ** .7, c), z + up + hz * math.copysign(abs(sn) ** .7, sn)))
    for k in range(len(keys) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f += [tuple(range(n)), tuple(range((len(keys) - 1) * n, len(keys) * n))]
    o = obj('handset', v, f, m)
    sub = o.modifiers.new('s', 'SUBSURF')
    sub.levels = sub.render_levels = 2
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(80))

def telephone(x, y):
    body = kb_plastic('phonecase', '#a8946d', '#a1875a', .34, bump=.18)
    dark = mat('#2a2622', .4)
    with group((x, y, 0), .28):
        box(.17, .19, .05, (x, y, .026), body, bevel=.016, top=(.155, .13, .025))
        for s in (-1, 1):  # cradle horns
            for f in (-1, 1):
                box(.03, .012, .03, (x + s * .066, y + .058 + f * .026, .058), body, bevel=.005)
        handset(x, y + .058, .082, body)
        tilt = math.atan(.19)
        def zz_(yy): return .056 + max(0, (yy - (y - .067)) * .19)
        box(.096, .083, .002, (x, y - .0335, zz_(y - .0335) - .0058), mat('#3b352b', .55), bevel=.0006, rot=(.19, 0, 0))
        box(.096, .022, .0016, (x, y + .024, zz_(y + .024) - .0043), mat('#e9e2c8', .25, spec=.8), bevel=.0006, rot=(.19, 0, 0))
        text('HOME  555-0184', .0062, (x, y + .027, zz_(y + .027) - .0028), dark, flat_=True)
        text('MUM WORK  555-0122', .0047, (x, y + .019, zz_(y + .019) - .0028), mat('#2b3a78', .6, var=0), flat_=True)
        for i, t_ in enumerate(('', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PRS', 'TUV', 'WXY')):
            if t_:
                yy = y - .062 + (3 - i // 3) * .019
                text(t_, .003, (x + (i % 3 - 1) * .027, yy - .0034, zz_(yy - .0034) + .0027), dark, flat_=True)
        for sx in (-1, 1):
            box(.0012, .15, .001, (x + sx * .068, y - .008, .0508), mat('#6e6046', .6), bevel=.0002)
        for i in range(3):
            for j in range(4):
                yy = y - .062 + j * .019
                zz = .056 + max(0, (yy - (y - .067)) * .19)
                box(.02, .014, .008, (x + (i - 1) * .027, yy, zz - .0025), mat('#efe9d8', .35), bevel=.003, rot=(.19, 0, 0))
                text('123456789*0#'[(3 - j) * 3 + i], .0062, (x + (i - 1) * .027, yy + .0016, zz + .0024), dark, flat_=True)
    pts = []  # coiled cord
    a, b, c = Vector((x - .09, y + .06, .07)), Vector((x - .16, y - .07, -.012)), Vector((x - .05, y - .075, .02))
    for i in range(241):
        t = i / 240
        p = a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t
        ph = i * 2 * pi / 8
        r = .0075
        pts.append((p.x + r * math.cos(ph), p.y + r * .7 * math.sin(ph), max(.003, p.z + r * math.sin(ph))))
    cable(pts, .0019, body)

# ---------------------------------------------------------------- audio gear, drink
def ribbon(pts, w, t, m, name='ribbon'):
    """flat strip along a path: w is the vertical width, t the thickness."""
    v, f = [], []
    n = len(pts)
    for i, p in enumerate(pts):
        d = (Vector(pts[min(i + 1, n - 1)]) - Vector(pts[max(i - 1, 0)])).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(d).normalized()
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            v.append(tuple(Vector(p) + side * a * t / 2 + up * b * w / 2))
    for i in range(n - 1):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            f.append((a, b, b + 4, a + 4))
    f += [(0, 1, 2, 3), tuple(range((n - 1) * 4, n * 4))]
    return obj(name, v, f, m, bevel=t * .3, seg=2)

def oriented(o, origin, axis):
    o.location = origin
    o.rotation_euler = Vector(axis).to_track_quat('Z', 'Y').to_euler()
    return o

def foam(color):
    m = mat(color, .97, var=0, spec=.15)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vo = nt.nodes.new('ShaderNodeTexVoronoi')
    vo.inputs['Scale'].default_value = 1100
    nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 1
    bp.inputs['Distance'].default_value = .0007
    nt.links.new(vo.outputs['Distance'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    ramp = nt.nodes.new('ShaderNodeMapRange')  # dark pores
    ramp.inputs['From Max'].default_value = .7
    ramp.inputs['To Min'].default_value = 1.08
    ramp.inputs['To Max'].default_value = .72
    nt.links.new(vo.outputs['Distance'], ramp.inputs['Value'])
    mix = nt.nodes.new('ShaderNodeHueSaturation')
    mix.inputs['Color'].default_value = lin(color)
    nt.links.new(ramp.outputs['Result'], mix.inputs['Value'])
    nt.links.new(mix.outputs['Color'], b.inputs['Base Color'])
    return m

def headphones(cx, cy, rz=0.):
    """light on-ear pair lying on the desk, pads facing each other. Returns where the two cables leave."""
    steel = mat('#c4c6c9', .28, metal=1, var=.08)
    black = mat('#17171a', .38, var=.1)
    grey = mat('#8d8f93', .34, metal=.7)
    orange = foam('#e8701c')
    white = mat('#d8d8d4', .5, var=0)
    ends = []
    R, H = .069, .068                                  # half spread, depth of the arc
    with group((cx, cy, 0), rz):
        arc = []
        for i in range(49):
            a = pi * i / 48
            c, s = math.cos(a), math.sin(a)
            x = cx + R * math.copysign(abs(c) ** .85, c)
            y = cy + .012 + H * s ** .85
            z = .031 - .025 * s                        # the band sags until its crown touches the desk
            arc.append((x, y, z))
        ribbon(arc, .0062, .0009, steel, 'band')
        for side, k in ((1, 9), (-1, 39)):              # sliding adjusters with a rivet each
            a, b = Vector(arc[k - 3]), Vector(arc[k + 3])
            mid = (a + b) / 2
            d = (b - a).normalized()
            o = box(.026, .0052, .0105, (0, 0, 0), black, bevel=.0014)
            o.location = mid
            o.rotation_euler = d.to_track_quat('X', 'Z').to_euler()
            cyl(.0017, .0012, (mid.x, mid.y, mid.z + .0052), steel, bevel=.0003)
            text('R' if side > 0 else 'L', .0045, (mid.x + side * .0004, mid.y - .007, mid.z + .0052), white, flat_=True)
        for side in (1, -1):
            axis = Vector((-side, 0, .42)).normalized()           # pad faces inward and up
            c = Vector((cx + side * .067, cy - .007, .0262))
            # housing behind the pad
            oriented(lathe([(0, -.0135), (.012, -.0135), (.0185, -.0105), (.0205, -.004), (.0205, 0), (0, 0)], black), c, axis)
            oriented(lathe([(.0085, -.0148), (.0125, -.0142), (.0132, -.0136), (.0085, -.0136)], grey), c, axis)
            # flat foam disc, slightly soft at the rim
            prof = [(0, .0002), (.0195, .0003), (.0228, .0022), (.0236, .0055), (.0228, .0088), (.0198, .0108), (.0105, .0113), (0, .0108)]
            oriented(lathe(prof, orange, n=64), c, axis)
            # yoke: a thin fork from the band end down to the pivots
            end = Vector(arc[0 if side > 0 else -1])
            back = c - axis * .0085
            rod(end + Vector((0, .006, 0)), end + Vector((0, -.006, -.001)), .0028, black)
            for off in (-1, 1):
                piv = back + Vector((0, off * .0212, 0))
                cable([tuple(end + Vector((0, -.004, 0))), tuple((end + piv) / 2 + Vector((side * .006, 0, .002))), tuple(piv)], .0016, black)
                oriented(lathe([(0, -.0018), (.003, -.001), (.003, .001), (0, .0018)], grey, n=16), piv, (0, off, 0))
            e = c - axis * .025 + Vector((0, -.012, -.002))
            rod(tuple(c - axis * .0125 + Vector((0, -.006, -.006))), tuple(e), .0022, black).name = 'stub'
            ends.append(tuple(Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Translation((-cx, -cy, 0)) @ e))
    return ends  # [right, left]

def panel_text(s, size, x, y, z, m, **kw):
    return text(s, size, (x, y, z), m, **kw)

def stereo(cx, cy, rz):
    """1981-style personal stereo lying on its back. Returns the headphone jack position."""
    W, H, T = .088, .134, .029
    blue = mat('#1e3566', .34, metal=.55, bump=.08, bumpscale=1500, var=.1)
    silver = mat('#b9bcc1', .34, metal=1, bump=.05, bumpscale=2500, var=.1)
    black = mat('#101012', .35)
    white = mat('#e4e6e8', .4, metal=.3, var=0)
    orange = mat('#e8821c', .35)
    zt = T + .001
    with group((cx, cy, 0), rz):
        box(W, H, T - .002, (cx, cy, .001 + (T - .002) / 2), blue, bevel=.0035)
        box(.017, H + .0016, T + .0006, (cx + W / 2 - .008, cy, .0012 + (T + .0006) / 2), silver, bevel=.002)
        lx = cx - .0085
        box(.066, .102, .0016, (lx, cy - .013, zt - .0004), blue, bevel=.0006)          # cassette door
        box(.066, .0007, .0004, (lx, cy + .0395, zt - .0006), black, bevel=0)
        # window: reels and label behind smoked plastic
        box(.031, .066, .0006, (lx - .006, cy - .016, zt + .0006), black, bevel=.0002)
        for s in (-1, 1):
            yy = cy - .016 + s * .021
            lathe([(.0035, 0), (.0085, 0), (.0085, .0007), (.0035, .0007)], mat('#4a3a2c', .3), loc=(lx - .006, yy, zt + .0008))
            cyl(.0036, .0012, (lx - .006, yy, zt + .0008), mat('#cfc9bb', .5), bevel=.0002)
            for k in range(6):
                a = k * pi / 3 + s * .4
                box(.0016, .0007, .0004, (lx - .006 + .0028 * math.cos(a), yy + .0028 * math.sin(a), zt + .0021), black, bevel=0, rot=(0, 0, a))
        box(.02, .024, .0004, (lx - .006, cy - .016, zt + .0011), mat('#d9d4c4', .6), bevel=0)
        box(.0012, .022, .0002, (lx - .012, cy - .016, zt + .0014), mat('#b63a2c', .6), bevel=0)
        for s in (-1, 1):  # chrome edge round the window
            box(.0012, .0685, .0014, (lx - .006 + s * .0163, cy - .016, zt + .0008), silver, bevel=.0004)
            box(.0338, .0012, .0014, (lx - .006, cy - .016 + s * .0338, zt + .0008), silver, bevel=.0004)
        # outline arrow
        ax, ay = lx + .019, cy - .02
        pts = [(-.0022, -.012), (.0022, -.012), (.0022, .002), (.0052, .002), (0, .012), (-.0052, .002), (-.0022, .002)]
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            rod((ax + a[0], ay + a[1], zt + .0006), (ax + b[0], ay + b[1], zt + .0006), .00042, white)
        t = text('STEREO', .0128, (lx, cy + .0285, zt + .0006), white, font='ariblk.ttf', flat_=True, squeeze=.054)
        text('GAMMOSONIC', .0072, (lx - .006, cy + .058, T + .0001), white, font='ariblk.ttf', flat_=True, squeeze=.056)
        text('STEREO CASSETTE PLAYER  SA-2', .0028, (lx - .004, cy + .0502, T + .0001), white, flat_=True, squeeze=.062)
        # top edge: orange talk button and two jacks
        box(.014, .006, .011, (cx - .024, cy + H / 2 + .0028, .017), orange, bevel=.0018)
        for jx in (-.001, .016):
            cyl(.0042, .0022, (cx + jx, cy + H / 2 - .0002, .016), silver, rot=(-pi / 2, 0, 0), bevel=.0005)
            cyl(.0022, .0005, (cx + jx, cy + H / 2 + .0019, .016), black, rot=(-pi / 2, 0, 0), bevel=.0001)
        # piano keys and volume on the right edge
        for i, h in enumerate((.014, .014, .022)):
            yy = cy + .048 - i * .019 - (.004 if i == 2 else 0)
            box(.0055, h, .013, (cx + W / 2 + .0032, yy, .018), silver, bevel=.0014)
            for k in range(3):
                box(.0006, h - .004, .0006, (cx + W / 2 + .0036 + (k - 1) * .0014, yy, .0249), mat('#77797d', .3, metal=1), bevel=0)
        box(.0022, .05, .007, (cx + W / 2 + .0015, cy - .035, .017), black, bevel=.0006)
        box(.006, .007, .011, (cx + W / 2 + .0038, cy - .028, .017), silver, bevel=.0012)
        # speaker-dot grille and screw on the silver strip
        for i in range(5):
            for j in range(8):
                cyl(.0007, .0004, (cx + W / 2 - .0124 + i * .0022, cy + .061 - j * .0022, T + .0016), black, bevel=.0001, n=8)
        cyl(.0022, .0006, (cx + W / 2 - .008, cy - .008, T + .0016), white, bevel=.0002)
        text('STOP/EJECT', .0026, (cx + W / 2 - .005, cy + .02, T + .0019), mat('#26282c', .5, var=0), flat_=True, rz=pi / 2)
        text('VOLUME', .0026, (cx + W / 2 - .005, cy - .045, T + .0019), mat('#26282c', .5, var=0), flat_=True, rz=pi / 2)
        # the plug, pushed home in the second jack
        j = Vector((cx + .016, cy + H / 2 + .0022, .016))
        cyl(.0048, .016, tuple(j), black, rot=(-pi / 2, 0, 0), bevel=.001)
        for k in range(4):
            cyl(.0036 - k * .0004, .0022, (j.x, j.y + .016 + k * .0026, j.z), black, rot=(-pi / 2, 0, 0), bevel=.0006)
        jack = Vector((j.x, j.y + .027, j.z))
    return tuple(Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Translation((-cx, -cy, 0)) @ jack)

def dial_art():
    w, h = 1024, 200
    u, v = grid(w, h)
    img = np.tile(col('#cfd3d6'), (h, w, 1))
    paint(img, (v > .08) & (v < .34), '#1c3f8c')
    paint(img, (v > .66) & (v < .9), '#14161a')
    for i in range(61):
        x = .05 + i * .015
        paint(img, (np.abs(u - x) < .0016) & (v > (.38 if i % 5 == 0 else .46)) & (v < .6), '#14161a')
        paint(img, (np.abs(u - x) < .0016) & (v > .71) & (v < .8), '#e9e9e4')
    paint(img, (np.abs(v - .61) < .007) & (u > .04) & (u < .96), '#14161a')
    return img

def brushed():
    w = 1024
    s = stretched(w, w, 2, 64)
    return col('#b6b9bd') * (.86 + .28 * s)[..., None]

def speaker(x, y, z, r, chrome, dome=False, grille=False):
    face = (pi / 2, 0, 0)
    black = mat('#121213', .6)
    cone = mat('#3a3734', .75, bump=.3, bumpscale=900)
    lathe([(r * 1.02, 0), (r * 1.14, .001), (r * 1.14, .006), (r * 1.08, .009), (r * .98, .004), (r * .98, 0)], chrome, loc=(x, y, z), rot=face, n=64)
    lathe([(r * .98, .003), (r * .9, .006), (r * .84, .002), (r * .34, -.0005), (r * .3, .001), (0, .001)], cone, loc=(x, y - .001, z), rot=face, n=64)
    lathe([(r * .9, .0062), (r * .87, .0075), (r * .84, .0035)], black, loc=(x, y - .001, z), rot=face, n=64)
    lathe([(r * .3, 0), (r * .27, .006), (r * .17, .0105), (0, .012)], chrome if dome else black, loc=(x, y - .002, z), rot=face)
    if grille:  # pressed-metal guard: rings and two bars, so the cone stays visible
        for k in (.62, .98):
            lathe([(r * k - .0016, 0), (r * k, .0016), (r * k + .0016, 0)], chrome, loc=(x, y - .0145, z), rot=face, n=64)
        for dz in (-.012, 0, .012):
            box(r * 2.14, .0022, .0045, (x, y - .016, z + dz), chrome, bevel=.0009)
    for a in range(4):
        t = pi / 4 + a * pi / 2
        cyl(.0028, .002, (x + math.cos(t) * r * 1.25, y, z + math.sin(t) * r * 1.25), chrome, rot=face, bevel=.0006)

def boombox(x, y):
    """twin-deck silver stereo of about 1983."""
    W, H, D = .50, .262, .11
    body = imat(image('alu', brushed()), .36)
    body.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .85
    chrome = mat('#e6e8ea', .12, metal=1, var=.05)
    silver = mat('#c3c6ca', .3, metal=1, var=.08)
    black = mat('#151517', .34, var=.1)
    ink = mat('#15181f', .5, var=0)
    red = mat('#c3271f', .35, var=0)
    f = y - D / 2                               # front face
    lab = lambda s, size, px, pz, m=ink, **kw: text(s, size, (x + px, f - .0022, pz), m, **kw)
    with group((x, y, 0), .2):
        for s in (-1, 1):
            box(.04, D * .7, .008, (x + s * .2, y, .005), black, bevel=.002)
        z0 = .009
        o = box(W, D, H, (x, y, z0 + H / 2), body, bevel=.006)
        quadlay = o.data.uv_layers.new()
        for li, loop in enumerate(o.data.loops):
            co = o.data.vertices[loop.vertex_index].co
            quadlay.data[li].uv = (co.x * 2, (co.z + co.y) * 3)
        box(W - .012, .003, H - .012, (x, f - .0008, z0 + H / 2), body, bevel=.001)
        # tape decks, top left
        for i, dx in enumerate((-.183, -.072)):
            cz = z0 + .212
            box(.104, .004, .068, (x + dx, f - .003, cz), chrome, bevel=.0012)
            box(.096, .0016, .058, (x + dx, f - .0052, cz + .002), black, bevel=.0006)
            box(.078, .0006, .038, (x + dx, f - .0064, cz + .004), mat('#d8d2bd' if i == 0 else '#c9a24a', .55), bevel=0)
            box(.048, .0006, .014, (x + dx, f - .0069, cz + .002), mat('#2b231d', .2, coat=1), bevel=0)
            for s in (-1, 1):
                cyl(.0058, .0008, (x + dx + s * .017, f - .0068, cz + .002), mat('#e9e6dc', .4), rot=(pi / 2, 0, 0), bevel=.0002)
                cyl(.0025, .001, (x + dx + s * .017, f - .0072, cz + .002), black, rot=(pi / 2, 0, 0), bevel=.0001)
            lab('TAPE %d' % (i + 1), .0062, dx - .028, cz - .024, mat('#d8dadc', .4, var=0))
            lab('METAL  CrO2' if i else 'AUTO STOP', .0048, dx + .022, cz - .024, mat('#d8dadc', .4, var=0))
            # piano keys
            for k in range(6):
                px = dx - .043 + k * .0172
                box(.0158, .014, .0105, (x + px, f - .0062, z0 + .165), red if (k == 0 and i == 1) else silver, bevel=.0016)
                lab(['REC', 'PLAY', 'REW', 'FF', 'STOP', 'PAUSE'][k], .0036, px, z0 + .1555)
        # tuning dial, top right
        dm = imat(image('dial', dial_art()), .2)
        quad(.224, .046, (x + .118, f - .0028, z0 + .226), dm)
        for i, s in enumerate(['88', '92', '96', '100', '104', '108']):
            text(s, .0072, (x + .032 + i * .031, f - .0034, z0 + .229), ink)
        for i, s in enumerate(['530', '700', '900', '1200', '1600']):
            text(s, .0062, (x + .036 + i * .037, f - .0034, z0 + .213), mat('#e9e9e4', .5, var=0))
        text('FM', .0065, (x + .014, f - .0034, z0 + .229), ink)
        text('AM', .0062, (x + .014, f - .0034, z0 + .213), mat('#e9e9e4', .5, var=0))
        box(.0012, .001, .042, (x + .092, f - .0042, z0 + .226), red, bevel=0)
        for s in (-1, 1):
            box(.23, .005, .0028, (x + .118, f - .003, z0 + .226 + s * .0245), chrome, bevel=.0009)
        cyl(.016, .013, (x + .2365, f, z0 + .198), silver, rot=(pi / 2, 0, 0), bevel=.0025)
        cyl(.0105, .001, (x + .2365, f - .0131, z0 + .198), chrome, rot=(pi / 2, 0, 0), bevel=.0003)
        # knobs, switches, LED level meter
        for i, s in enumerate(['VOLUME', 'BALANCE', 'TREBLE', 'BASS', 'MIC']):
            px = .02 + i * .034
            r = .0105 if i == 0 else .008
            cyl(r, .011, (x + px, f, z0 + .179), silver, rot=(pi / 2, 0, 0), bevel=.0018)
            for k in range(18):
                a = k * pi / 9
                box(.0006, .0085, .0006, (x + px + r * math.cos(a), f - .0054, z0 + .179 + r * math.sin(a)), chrome, bevel=0)
            box(.0011, .0008, r * .8, (x + px, f - .0114, z0 + .179 + r * .45), ink, bevel=0)
            lab(s, .0043, px, z0 + .1635)
        for i in range(12):
            cyl(.0025, .0018, (x + .03 + i * .0085, f - .0005, z0 + .152),
                mat('#ff4830' if i > 8 else '#69d66a', .3, emit=1.6 if i < 7 else .05, var=0), rot=(pi / 2, 0, 0), bevel=.0006)
        lab('LEVEL', .0045, .012, z0 + .152)
        for i, s in enumerate(['FUNCTION', 'MODE', 'DUBBING']):
            px = .15 + i * .033
            box(.022, .002, .006, (x + px, f - .002, z0 + .1525), black, bevel=.0006)
            box(.007, .007, .008, (x + px - .005 + i * .004, f - .0042, z0 + .1525), chrome, bevel=.001)
            lab(s, .0038, px, z0 + .1605)
        # four speakers
        for dx, r, dome, gr in ((-.180, .056, False, True), (-.060, .040, True, False), (.060, .040, True, False), (.180, .056, False, True)):
            cz = z0 + .078
            box(.112 if r > .05 else .10, .003, .118, (x + dx, f - .0022, cz + .005), silver, bevel=.0012)
            speaker(x + dx, f - .0045, cz, r if r > .05 else r, chrome, dome, gr)
        for dx in (-.060, .060):   # slotted tweeters
            for i in range(6):
                box(.05, .0014, .0022, (x + dx, f - .0042, z0 + .1245 + i * .0036), black, bevel=.0005)
        lab('STEREO RADIO CASSETTE RECORDER', .0052, 0, z0 + .014)
        lab('SUPER WOOFER', .0058, -.18, z0 + .0135)
        lab('4 SPEAKER SYSTEM', .0048, .18, z0 + .014)
        lab('GAMMOSONIC', .0105, -.022, z0 + .1475, font='ariblk.ttf')
        lab('GX-840', .006, -.022, z0 + .139, red)
        for k in (.0055, -.0055):
            box(W, .002, .0022, (x, f - .002, z0 + .1345 + k * 0), chrome, bevel=.0008)
        for s in (-1, 1):
            box(.006, D + .006, H + .006, (x + s * (W / 2 + .001), y, z0 + H / 2), chrome, bevel=.0022)
        # square folding handle
        top = z0 + H
        for s in (-1, 1):
            box(.026, .026, .008, (x + s * .15, y, top + .004), black, bevel=.002)
            box(.011, .014, .056, (x + s * .15, y, top + .032), chrome, bevel=.0022)
        box(.314, .016, .012, (x, y, top + .064), chrome, bevel=.003)
        box(.17, .021, .017, (x, y, top + .064), black, bevel=.005)
        for i in range(14):
            box(.0016, .022, .018, (x - .072 + i * .011, y, top + .064), mat('#232326', .6), bevel=.0006)
        for s in (-1, 1):  # telescopic antennae
            a = Vector((x + s * .205, y + .03, top))
            d = Vector((s * .34, .1, .93)).normalized()
            cyl(.006, .008, tuple(a), black, bevel=.0015)
            segs = ((0, .07, .0028), (.068, .13, .0021), (.128, .185, .0015)) if s < 0 else ((0, .045, .0028),)
            for k, (l0, l1, r) in enumerate(segs):
                rod(a + d * l0, a + d * l1, r, chrome)
            lathe([(0, -.003), (.0032, 0), (0, .003)], chrome, loc=a + d * (segs[-1][1] + .002))
        for i in range(2):  # stickers from a cereal box
            cyl(.014 - i * .004, .0004, (x + .222 - i * .03, f - .0028, z0 + .03 + i * .006), mat('#e8c33c' if i == 0 else '#d0443a', .4), rot=(pi / 2, 0, 0), bevel=0)

def wrapped_text(s, size, r, x, y, z, m, ang=0., font='ariblk.ttf', lift=.00025):
    """lettering bent round a can; ang=0 faces the camera."""
    cu = bpy.data.curves.new('wt', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y = s, size, 'CENTER', 'CENTER'
    p = os.path.join('C:/Windows/Fonts', font)
    if os.path.exists(p):
        if p not in FONTS: FONTS[p] = bpy.data.fonts.load(p)
        cu.font = FONTS[p]
    o = bpy.data.objects.new('wt', cu)
    scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(2):
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > size * .12], cuts=2)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        a = v.co.x / r + ang
        v.co = Vector((x + (r + lift) * math.sin(a), y - (r + lift) * math.cos(a), z + v.co.y))
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(m)
    o = bpy.data.objects.new('wt', me)
    scene.collection.objects.link(o)
    return o

def can_art():
    w, h = 1024, 512
    u, v = grid(w, h)
    img = np.tile(col('#b51f2a'), (h, w, 1))
    paint(img, v > .76 + .05 * np.sin(u * 4 * pi), '#e9e4d6')
    paint(img, np.abs(v - .715 - .05 * np.sin(u * 4 * pi)) < .018, '#e8b23a')
    paint(img, (v < .1), '#7d1119')
    for i in range(70):  # fizz
        a, b, r = nrg.random(), .12 + .5 * nrg.random(), .006 + .014 * nrg.random()
        paint(img, np.abs(np.hypot(u - a, (v - b) * .5) - r) < .0022, '#f29a94', .7)
    return img

def soda(x, y, rz=.35):
    r, h = .033, .122
    alu = mat('#c9ccd0', .26, metal=1, var=.08)
    base = .0012
    lathe([(0, .006), (.022, .002), (.027, 0), (.0325, .008), (r, .012)], alu, loc=(x, y, base), n=64)
    n = 96
    v, f, uv = [], [], []
    for k, z in enumerate((.012, h - .014)):
        for i in range(n + 1):
            a = 2 * pi * i / n - pi + rz
            v.append((x + r * math.sin(a), y - r * math.cos(a), base + z))
            uv.append((i / n, k))
    for i in range(n):
        f.append((i, i + 1, i + n + 2, i + n + 1))
    label = imat(image('can', can_art()), .26)
    b = label.node_tree.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value = .55
    obj('canlabel', v, f, label, uvs=uv)
    lathe([(r, h - .014), (.0315, h - .009), (.0277, h - .002), (.0282, h), (.0268, h + .001), (.0255, h - .0028), (.024, h - .0046), (0, h - .0042)], alu, loc=(x, y, base), n=64)
    top = base + h - .0042
    # stay-on tab: ring, rivet and the open mouth
    with group((x, y, 0), rz + .5):
        cable([(x - .005, y - .002, top + .0012), (x, y - .004, top + .0012), (x + .005, y - .002, top + .0012),
               (x + .0045, y + .012, top + .0022), (x, y + .015, top + .0024), (x - .0045, y + .012, top + .0022), (x - .005, y - .002, top + .0012)], .0013, alu)
        cyl(.0026, .0012, (x, y - .001, top + .0004), alu, bevel=.0004)
        o = cyl(.0062, .0003, (x, y - .0125, top + .0001), mat('#0b0505', .8, var=0, spec=.1), bevel=.0001)
        o.scale = (1.15, .8, 1)
    white = mat('#f1ece0', .3, var=0)
    wrapped_text('ZING!', .026, r, x, y, base + .068, white, rz)
    wrapped_text('CHERRY COLA', .0082, r, x, y, base + .046, white, rz)
    wrapped_text('THE FIZZ THAT BITES', .0048, r, x, y, base + .085, mat('#e8b23a', .3, var=0), rz)
    wrapped_text('12 FL OZ (355 mL)', .0048, r, x, y, base + .0155, mat('#7d1119', .4, var=0), rz)
    # condensation: flattened beads, denser near the bottom
    water = mat('#ffffff', .04, var=0)
    wb = water.node_tree.nodes['Principled BSDF']
    wb.inputs['Transmission Weight'].default_value = 1
    wb.inputs['IOR'].default_value = 1.33
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    me = bpy.data.meshes.new('drop')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(water)
    for p in me.polygons: p.use_smooth = True
    for i in range(190):
        a = rnd.uniform(-pi, pi)
        z = .013 + (h - .03) * rnd.random() ** 1.4
        s = .0003 + .0009 * rnd.random() ** 3
        o = bpy.data.objects.new('drop', me)
        scene.collection.objects.link(o)
        o.location = (x + (r + s * .25) * math.sin(a), y - (r + s * .25) * math.cos(a), base + z)
        o.rotation_euler = (0, 0, a)
        o.scale = (s, s * .45, s * 1.3)

def can_ring(x, y):
    """one faint soft water mark."""
    n = 256
    u, v = grid(n, n)
    d = np.hypot(u - .5, v - .5) / .5 * .036
    a = np.exp(-((d - .0285) / .0022) ** 2) * .2 * (.45 + .8 * noise(n, n, 40)) + .035 * (d < .0285)
    rgba = np.zeros((n, n, 4))
    rgba[..., :3], rgba[..., 3] = col('#1c0f07'), np.clip(a, 0, 1)
    flat(.072, .072, (x, y, .00012), imat(image('water', rgba), .08, alpha=True))

def snack(x, y):
    """two cookies on a folded paper napkin."""
    paperm = mat('#e6e1d6', .9, bump=.5, bumpscale=900)
    c_, s_ = math.cos(.25), math.sin(.25)
    def napkin(lift, scale, shift):
        def f(u, v):
            a, b = (u - .5) * .105 * scale + shift, (v - .5) * .105 * scale
            edge = min(u, 1 - u, v, 1 - v)
            z = lift + .0006 * abs(mnoise.noise(Vector((a * 40, b * 40, 3)))) - .0005 * max(0, 1 - edge * 14) ** 2
            z += .0022 * max(0, (u - .8) * 5) * max(0, (v - .7) * 3) + .0007 * math.exp(-((u - .5) * 40) ** 2)
            return (x + a * c_ - b * s_, y + a * s_ + b * c_, max(.0005, z))
        return f
    sheet(48, 48, napkin(.0012, 1., 0.), paperm, thick=.0006)
    sheet(48, 48, napkin(.0023, .965, -.0022), paperm, thick=.0005)
    dough = kb_plastic('dough', '#b07c46', '#8a5528', .82, bump=1., scale=520)
    choc = mat('#3a1c0e', .38, bump=.4, bumpscale=600)
    for k, (dx, dy, z0, tilt) in enumerate(((-.016, -.006, .0031, 0), (.015, .011, .0118, .13))):
        rings, n = 44, 160
        R = .029 - .001 * k
        def surf(t, a, top):
            rad = R * t * (1 + .07 * mnoise.noise(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, k * 5))) + .025 * mnoise.noise(Vector((math.cos(a) * 7, math.sin(a) * 7, k))))
            px, py = rad * math.cos(a), rad * math.sin(a)
            h = .0038 + .0072 * max(0, 1 - t ** 2) ** .55 if top else .0038 - .0036 * max(0, 1 - t ** 6) ** .5
            if top:
                w = 1 - max(0, t - .85) / .15
                d_ = mnoise.voronoi(Vector((px * 95 + .25 * mnoise.noise(Vector((px * 300, py * 300, 1))), py * 95, k)))[0]
                h -= .0017 * max(0, 1 - (d_[1] - d_[0]) * 6) * w                       # cracks
                h += (.0009 * mnoise.noise(Vector((px * 190, py * 190, k))) + .00035 * mnoise.noise(Vector((px * 620, py * 620, k)))) * w
            return (px, py, h)
        V, F = [], []
        prof = [(i / rings, True) for i in range(1, rings + 1)] + [(i / rings, False) for i in range(rings - 1, 0, -1)]
        for t, top in prof:
            V += [surf(t, 2 * pi * i / n, top) for i in range(n)]
        for j in range(len(prof) - 1):
            F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
        V += [surf(0, 0, True), surf(0, 0, False)]
        F += [(len(V) - 2, (i + 1) % n, i) for i in range(n)]
        F += [(len(V) - 1, (len(prof) - 1) * n + i, (len(prof) - 1) * n + (i + 1) % n) for i in range(n)]
        o = obj('cookie', V, F, dough, loc=(x + dx, y + dy, z0), rot=(0, tilt, k * 2.1))
        o.data.set_sharp_from_angle(angle=pi)
        M = Matrix.Translation(o.location) @ o.rotation_euler.to_matrix().to_4x4()
        for i in range(11):
            a, t = rnd.uniform(0, 2 * pi), math.sqrt(rnd.random()) * .78
            p = Vector(surf(t, a, True))
            cr = rnd.uniform(.0022, .0038)
            cv, cf = [], []
            for j in range(9):
                th = pi * j / 8
                for q in range(12):
                    ph = 2 * pi * q / 12
                    d = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th) * .62))
                    d *= cr * (1 + .45 * mnoise.noise(d * 2.3 + Vector((i * 3.1, k * 9, 0))))
                    cv.append(tuple(d))
            for j in range(8):
                cf += [(j * 12 + q, (j + 1) * 12 + q, (j + 1) * 12 + (q + 1) % 12, j * 12 + (q + 1) % 12) for q in range(12)]
            ch = obj('chip', cv, cf, choc)
            ch.location = M @ (p - Vector((0, 0, cr * .22)))
            ch.rotation_euler = (rnd.uniform(-.3, .3), tilt + rnd.uniform(-.3, .3), a)
    for i in range(34):
        r_ = rnd.uniform(.00025, .0011) * (1 if i % 7 else 2)
        px, py = x + rnd.uniform(-.042, .045), y + rnd.uniform(-.046, -.022)
        vs = [(Vector(v_) * r_ * rnd.uniform(.6, 1.4)) for v_ in ((1, 0, 0), (-.5, .87, 0), (-.5, -.87, 0), (0, 0, 1.1))]
        o = obj('crumb', [tuple(v_) for v_ in vs], [(0, 2, 1), (0, 1, 3), (1, 2, 3), (2, 0, 3)], dough, bevel=r_ * .3,
                loc=(px, py, .0034), rot=(0, 0, rnd.random() * 6))

REFLECTOR, LAMPLIGHTS = [], []   # the lamp's own lights must not flatten its inside
def lamp():
    paintm = mat('#a83a2a', .34, coat=.3, var=.1)
    steel = mat('#8d9094', .3, metal=1)
    bx, by = .535, .17
    lathe([(0, 0), (.085, 0), (.088, .008), (.075, .022), (.03, .03), (0, .031)], paintm, loc=(bx, by, .001))
    j0, j1, j2 = Vector((bx, by, .035)), Vector((bx + .085, by + .05, .27)), Vector((.445, .03, .41))
    for a, b in ((j0, j1), (j1, j2)):
        for off in (-.011, .011):
            rod(a + Vector((0, off, 0)), b + Vector((0, off, 0)), .0048, steel)
    for j in (j0, j1, j2):
        cyl(.012, .036, (j.x, j.y + .018, j.z), BLACK, rot=(pi / 2, 0, 0), bevel=.003)
    for a, b in ((j0, j1), (j1, j2)):  # tension springs with their hooks
        u, w_ = a.lerp(b, .12) + Vector((-.028, 0, .004)), a.lerp(b, .46) + Vector((-.014, 0, 0))
        d = w_ - u
        e1 = d.orthogonal().normalized()
        e2 = d.normalized().cross(e1)
        sp = [u + d * (i / 220) + (e1 * math.cos(i * .9) + e2 * math.sin(i * .9)) * .0048 for i in range(221)]
        cu = bpy.data.curves.new('spring', 'CURVE')
        cu.dimensions, cu.bevel_depth = '3D', .0007
        pl = cu.splines.new('POLY')
        pl.points.add(len(sp) - 1)
        for q, co in zip(pl.points, sp): q.co = (co.x, co.y, co.z, 1)
        o = bpy.data.objects.new('spring', cu)
        scene.collection.objects.link(o)
        cu.materials.append(steel)
        rod(tuple(w_), tuple(a.lerp(b, .62)), .0011, steel)
        rod(tuple(u), tuple(a.lerp(b, .06)), .0011, steel)
    aim = Vector((.22, -.16, 0))
    d = (aim - j2).normalized()
    q = d.to_track_quat('Z', 'Y').to_euler()
    head = j2 + d * .02
    lathe([(0, -.022), (.022, -.02), (.03, .002), (.036, .025), (.07, .085), (.075, .098), (.071, .099), (.033, .03), (0, .016)],
          paintm, loc=head, rot=q)
    rm = mat('#9b8a6c', .5, var=0, emit=1., emitcolor='#ffc274')   # reflector glow fades from the socket to the lip
    nt = rm.node_tree
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(next(n for n in nt.nodes if n.type == 'TEX_COORD').outputs['Object'], sep.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    for i, val in ((1, .03), (2, .098), (3, 1.25), (4, .06)): mr.inputs[i].default_value = val
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], nt.nodes['Principled BSDF'].inputs['Emission Strength'])
    REFLECTOR.append(lathe([(0, .0165), (.0305, .0295), (.0662, .0934), (.0712, .0992)], rm, loc=head, rot=q))
    cyl(.0125, .026, head + d * .019, mat('#cfc8b8', .35, metal=.6), rot=q)
    REFLECTOR.append(lathe([(0, .043), (.009, .046), (.012, .052)] + [(.023 * math.sin(t), .072 - .023 * math.cos(t)) for t in [.55 + (pi - .55) * k / 20 for k in range(21)]],
                           mat('#fff4e0', .25, emit=9, var=0, emitcolor='#ffe2b0'), loc=head, rot=q))
    LAMPLIGHTS.extend((light('SPOT', 9, head + d * .1, '#ffc488', size=.035, aim=tuple(head + d), spot_size=math.radians(135), spot_blend=.7),
                       light('POINT', 1.1, head + d * .12, '#ffc488', size=.04)))
    cable([(bx + .03, by + .07, .012), (bx + .02, .34, .0042), (bx + .08, .41, .0042), (bx + .09, .437, .004), (bx + .095, .442, -.04), (bx + .1, .442, -.2)], .0035, BLACK)

# ---------------------------------------------------------------- room
DXL, DXR, DY0, DY1 = -.80, .66, -.485, .43
WALL = .45

def room():
    top = imat(image('desk', woodtop()), .36, bump=.04)
    xl, xr, y0, y1 = DXL, DXR, DY0, DY1
    obj('desktop', [(xl, y0, -.032), (xr, y0, -.032), (xr, y1, -.032), (xl, y1, -.032), (xl, y0, -.0002), (xr, y0, -.0002), (xr, y1, -.0002), (xl, y1, -.0002)],
        [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], top, bevel=.007,
        uvs=[(0, 0), (1, 0), (1, 1), (0, 1), (0, .03), (1, .03), (1, .99), (0, .99)])
    side = mat('#574030', .42, bump=.12, bumpscale=300)
    front = mat('#6c4b34', .36, bump=.08, bumpscale=200)
    brass = mat('#c9a25a', .26, metal=1)
    for x in (xl + .04, xr - .04):
        box(.035, DY1 - DY0 - .07, .72, (x, 0, -.392), side, bevel=.004)
    box(xr - xl - .08, .03, .15, ((xl + xr) / 2, -.385, -.107), side, bevel=.003)   # drawer carcass
    for cx in (-.57, -.215, .14, .495):
        w = .34
        box(w, .022, .118, (cx, -.408, -.101), front, bevel=.007)
        box(w - .05, .004, .074, (cx, -.42, -.101), side, bevel=.0015)
        box(w - .066, .004, .06, (cx, -.4225, -.101), front, bevel=.0015)
        for sx in (-1, 1):
            cyl(.009, .006, (cx + sx * .052, -.423, -.088), brass, rot=(pi / 2, 0, 0), bevel=.002)
        cable([(cx - .052, -.428, -.088), (cx - .045, -.446, -.093), (cx, -.449, -.096), (cx + .045, -.446, -.093), (cx + .052, -.428, -.088)], .0058, brass)
    box(.33, .42, .46, (.45, -.14, -.415), side, bevel=.004)                          # pedestal
    for i in range(2):
        z = -.27 - i * .17
        box(.31, .018, .155, (.45, -.358, z), front, bevel=.006)
        cable([(.405, -.368, z), (.41, -.39, z), (.49, -.39, z), (.495, -.368, z)], .006, brass)
    # wall
    wm = imat(image('panel', paneling()), .7, bump=.05)
    quad(4.2, 2.4, (0, WALL, .3), wm, uv=(4.2 / .62, 2.4 / 1.2))
    # carpet
    flat(5, 4, (0, -1, -.75), imat(image('rug', rug()), .95, bump=.8))
    # skirting
    box(4.2, .016, .09, (0, WALL - .008, -.70), side, bevel=.004)
def window():
    cx, cz, w, h = -.63, .345, .46, .50
    frame = mat('#ded6c2', .4)
    quad(w, h, (cx, WALL - .006, cz), imat(image('dusk', dusk()), .25, emit=1.15))
    for s in (-1, 1):
        box(.035, .05, h + .07, (cx + s * (w / 2 + .017), WALL - .03, cz), frame, bevel=.005)
        box(w + .07, .05, .035, (cx, WALL - .031, cz + s * (h / 2 + .017)), frame, bevel=.005)
    box(w + .12, .08, .025, (cx, WALL - .045, cz - h / 2 - .045), frame, bevel=.005)
    box(.012, .012, h, (cx, WALL - .013, cz), frame, bevel=.003)
    slat = mat('#e4dcc6', .45, var=.1)
    n = 15
    for i in range(n):
        z = cz + h / 2 - .045 - i * (h - .09) / n
        box(w - .012, .033, .0016, (cx + rnd.uniform(-.002, .002), WALL - .036, z), slat, bevel=.0005, rot=(.2 + rnd.uniform(-.04, .04), rnd.uniform(-.006, .006), 0))
    box(w - .006, .045, .036, (cx, WALL - .045, cz + h / 2 - .014), slat, bevel=.004)
    box(w - .012, .035, .016, (cx, WALL - .036, cz - h / 2 + .04), slat, bevel=.004)
    for sx in (-.15, .15):
        rod((cx + sx, WALL - .054, cz - h / 2 + .04), (cx + sx, WALL - .054, cz + h / 2), .0014, slat)
    cable([(cx + w / 2 - .04, WALL - .072, cz + h / 2 - .03), (cx + w / 2 - .035, WALL - .074, cz - .05), (cx + w / 2 - .045, WALL - .074, cz - .17)], .0018, slat)
    light('AREA', 2.2, (cx, WALL - .09, cz), '#5f86e6', size=(w, h), aim=(cx + .25, -.3, cz - .2))

def poster(x, z, w, h, img, tilt):
    y = WALL - .003
    quad(w, h, (x, y, z), imat(image('p%d' % rnd.randrange(10 ** 8), img), .55), rot=(0, tilt, 0))
    with_tape = mat('#d9cf9e', .3, var=.05)
    for sx in (-1, 1):
        px, pz = sx * (w / 2 - .012), h / 2 - .008
        c, s = math.cos(tilt), math.sin(tilt)
        box(.05, .0006, .02, (x + px * c + pz * s, y - .0012, z - px * s + pz * c), with_tape, bevel=0, rot=(0, tilt + sx * .75, 0))

def plant(x, y, z):
    lathe([(0, 0), (.032, 0), (.045, .065), (.048, .07), (.04, .07), (0, .062)], mat('#b7663f', .8, bump=.3), loc=(x, y, z))
    u, v = grid(128, 192)
    mid = np.abs(u - .5)
    img = col('#35602c') * (.8 + .4 * noise(192, 128, 30))[..., None]
    paint(img, (mid < .018) | (((np.abs((v - mid * .9) * 7 % 1 - .5) < .05)) & (mid < .38)), '#8fae5c', .65)
    im = image('leaf', img)
    leaves = [imat(im, rr, bump=.3) for rr in (.24, .3, .38)]
    stem = mat('#4c6b2e', .5)
    base = Vector((x, y, z + .066))
    for i in range(40):
        a = rnd.uniform(0, 2 * pi)
        droop = i < 13
        rad = rnd.uniform(.02, .07)
        p = Vector((x + rad * math.cos(a), y + rad * .55 * math.sin(a) - (.035 if droop else 0), z + (.06 - rnd.uniform(.0, .095) if droop else .08 + rnd.uniform(0, .055))))
        L, W = rnd.uniform(.028, .048), rnd.uniform(.011, .019)
        axis = Vector((math.cos(a), math.sin(a) * .5 - .45, rnd.uniform(-1.1, -.4) if droop else rnd.uniform(-.4, .5))).normalized()
        side = axis.cross(Vector((0, -.4, 1))).normalized()
        up = side.cross(axis).normalized()
        V, F, uvs = [], [], []
        for j in range(11):
            t = j / 10
            wd = W * math.sin(pi * t ** .75) ** .8 * (1 if t < 1 else 0)
            for k in range(5):
                q = k / 2 - 1
                V.append(tuple(p + axis * (t * L) + side * (q * wd) + up * (abs(q) * wd * .45 - L * .28 * t * t)))
                uvs.append((k / 4, t))
        for j in range(10):
            F += [(j * 5 + k, j * 5 + k + 1, j * 5 + k + 6, j * 5 + k + 5) for k in range(4)]
        obj('leafb', V, F, rnd.choice(leaves), uvs=uvs)
        m_ = base.lerp(p, .55) + Vector((0, 0, .022))
        if droop: m_ = Vector((p.x, y - .08, z + .072))
        cable([tuple(base), tuple(m_), tuple(p)], .0009, stem)

def shelf():
    z, y = .375, WALL - .0765
    wood = mat('#72513a', .4, bump=.1, bumpscale=200)
    box(.78, .15, .022, (.0, y, z), wood, bevel=.004)
    for x in (-.33, .33):
        box(.016, .13, .016, (x, y + .005, z - .019), BLACK, bevel=.002)
        rod((x, y - .055, z - .02), (x, WALL - .006, z - .1), .006, BLACK)
    top = z + .011
    x = -.365
    gold_ink, dark_ink = mat('#e9d9a6', .4, var=0), mat('#262420', .5, var=0)
    for i, (w, h, c, c2, t) in enumerate([(.024, .165, '#8e2c28', '#a4493a', 'WORLD ATLAS'), (.018, .146, '#2c5470', '#456c84', 'ROBOTS'), (.031, .184, '#c29232', '#d5ad5a', 'BASIC'),
                       (.022, .153, '#d9d0b6', '#bfae8a', 'SPACE FACTS'), (.02, .172, '#33503a', '#4d6a4e', 'COMETS'), (.027, .139, '#553258', '#715074', 'MYSTERIES'), (.018, .161, '#b25a2a', '#c87c4a', 'PUZZLES')]):
        bm = kb_plastic('cover%d' % i, c, c2, .55, bump=.45, scale=700)
        yf = y - .055 - rnd.uniform(0, .005)
        ink_ = dark_ink if c == '#d9d0b6' else gold_ink
        cx_ = x + w / 2
        for s_ in (-1, 1):                                       # boards
            box(.0022, .108, h, (cx_ + s_ * (w / 2 - .0018), yf + .056, top + h / 2), bm, bevel=.0009)
        box(w - .005, .100, h - .007, (cx_, yf + .057, top + (h - .007) / 2), mat('#d6caa6', .85, bump=.6, bumpscale=900), bevel=.0006)
        half = w / 2 - .0008                                     # rounded spine
        out = [(cx_ + half * math.sin(a_), yf + .007 - .007 * math.cos(a_)) for a_ in [-pi / 2 + pi * k / 16 for k in range(17)]]
        n_ = len(out)
        obj('spine', [(px, py, top + .0004) for px, py in out] + [(px, py, top + h) for px, py in out],
            [(k, k + 1, k + 1 + n_, k + n_) for k in range(n_ - 1)] + [tuple(range(n_)), tuple(range(n_, 2 * n_)), (n_ - 1, 0, n_, 2 * n_ - 1)], bm, bevel=.0012)
        for zz in (.86, .12):
            cable([(px, py - .0002, top + h * zz) for px, py in out[2:-2]], .0006, ink_)
        o = text(t, min(w * .42, h * .62 / (len(t) * .68)), (cx_, yf - .0004, top + h * .49), ink_)
        o.rotation_euler = (pi / 2, pi / 2, 0)
        x += w
    box(.02, .11, .165, (x + .037, y, top + .0795), kb_plastic('coverL', '#2f6a73', '#477e84', .55, bump=.4, scale=700), bevel=.008, rot=(0, -.36, 0))
    # tapes standing in a row
    x = -.10
    for i, c in enumerate(['#c9503f', '#20242c', '#2f8a9a', '#e2b55a', '#20242c', '#7a3f7a', '#20242c', '#d8d0ba']):
        box(.016, .068, .108, (x + i * .0172, y, top + .054), mat(c, .14, coat=.6, var=.05), bevel=.0016)
        box(.01, .001, .08, (x + i * .0172, y - .0345, top + .048), mat('#e8e2cc', .6), bevel=0)
    # trophy
    gold = mat('#d9a93f', .24, metal=1, var=.08)
    box(.055, .055, .026, (.11, y, top + .013), mat('#2a1a12', .25), bevel=.003)
    lathe([(0, 0), (.02, 0), (.007, .012), (.006, .034), (.028, .058), (.034, .098), (.031, .1), (.026, .064), (0, .05)], gold, loc=(.11, y, top + .026))
    for s in (-1, 1):
        cable([(.11 + s * .028, y, top + .115), (.11 + s * .05, y, top + .103), (.11 + s * .026, y, top + .083)], .0032, gold)
    plant(.30, y, top)

def corkboard():
    x, z, y = -.285, .225, WALL - .008
    box(.20, .012, .15, (x, y, z), mat('#7a4a28', .4), bevel=.003)
    box(.18, .004, .13, (x, y - .006, z), mat('#b58a55', .9, bump=1, bumpscale=500), bevel=0)
    u, v = grid(200, 200)
    def snap(a, b, sky, hill, tilt):
        img = vgrad(200, 200, [(0, sky), (1, '#e8c9a0')])
        paint(img, v > .66 + .1 * np.sin(u * 7 + a * 90), hill)
        paint(img, np.hypot(u - .68, v - .3) < .11, '#fbe6a8')
        paint(img, (v > .8) | (u < .07) | (u > .93) | (v < .07), '#eee8da')
        quad(.058, .062, (x + a, y - .0095, z + b), imat(image('snap', img), .3), rot=(0, tilt, 0))
        cyl(.0045, .006, (x + a, y - .0095, z + b + .025), mat('#c23b2e', .25), rot=(pi / 2, 0, 0))
    snap(-.052, .022, '#5b8fc4', '#3f6b45', -.09)
    snap(.012, -.026, '#d9825f', '#4a2f4f', .07)
    for a, b, c, t, tilt in [(.056, .03, '#f2dc6b', 'FRIDAY\nmall 4pm', .08), (-.055, -.038, '#a8d8c0', 'feed the\nfish!', -.05)]:
        quad(.052, .05, (x + a, y - .0092, z + b), mat(c, .7), rot=(0, tilt, 0))
        text(t, .0085, (x + a, y - .0096, z + b), mat('#27304f', .6, var=0), font='segoeprb.ttf', rz=0, squeeze=.046)
        cyl(.004, .006, (x + a, y - .0095, z + b + .019), mat('#2c5aa0', .25), rot=(pi / 2, 0, 0))

def clock():
    x, y, z = .205, WALL - .085, .3864
    box(.12, .08, .062, (x, y, z + .032), mat('#2b231e', .3), bevel=.012)
    box(.098, .002, .038, (x, y - .041, z + .034), mat('#120505', .08), bevel=.001)
    text('6:40', .03, (x, y - .0425, z + .034), mat('#ff3a24', .5, emit=3.5, var=0), font='ariblk.ttf', spacing=1.1)
    for i in range(3):
        box(.02, .016, .006, (x - .026 + i * .026, y, z + .064), mat('#a9abae', .3, metal=.8), bevel=.002)

def sheet(nu, nv, point, m, thick=0., sub=1):
    """a soft surface: point(u, v) -> (x, y, z), u and v in 0..1."""
    v, uvs, f = [], [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            v.append(point(i / nu, j / nv))
            uvs.append((i / nu * 1.6, j / nv * 1.9))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            f.append((a, a + 1, a + nu + 2, a + nu + 1))
    o = obj('sheet', v, f, m, uvs=uvs)
    o.data.set_sharp_from_angle(angle=math.radians(85))
    if thick:
        s = o.modifiers.new('s', 'SOLIDIFY')
        s.thickness, s.offset = thick, 0
    return o

def fbm(x, y, s):
    return mnoise.fractal(Vector((x, y, s)), 1., 2., 3)

def bed():
    """right of the desk: headboard to the wall, a rumpled duvet hanging over the near side."""
    cloth = imat(image('duvet', fabric()), .9, bump=.35)
    linen = mat('#e8e0d0', .85, bump=.3, bumpscale=700, sheen=.4)
    wood = mat('#664731', .38, bump=.1, bumpscale=250)
    x0, x1 = .73, 1.48
    top = -.10
    def duvet(u, v):
        # u: across (0 = hanging edge beside the desk), v: from the foot up to the pillow
        y = -.75 + v * .99
        a = u * .93 - .20                       # distance in from the mattress edge
        r = .06
        if a >= r: x, z = x0 + a, top
        elif a > r - r * pi / 2:
            t = (r - a) / r
            x, z = x0 + r - r * math.sin(t), top - r + r * math.cos(t)
        else:
            x, z = x0, top - r + (a - (r - r * pi / 2))
        hang = max(0, min(1, (r - a) / .12))
        crease = 1 - abs(fbm(x * 3.2 + y * 2.2, y * 6.5 - a * 2, 3))
        lump = fbm(a * 4.5, y * 4.5, 7)
        z += (1 - hang) * (.04 * crease ** 4 + .035 * lump) * max(0, min(1, (.16 - y) / .1))   # flat under the turned-back sheet
        x -= hang * (.035 * math.sin(y * 21 + 2.5 * fbm(y * 3, a * 3, 1)) + .02 * lump)
        
        return (x, y, max(z, -.6))
    o = sheet(120, 130, duvet, cloth, thick=.022)
    sub = o.modifiers.new('s', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    def fold(u, v):
        y = .17 + v * .09
        x = x0 - .012 + u * .75
        return (x, y, top + .022 + .026 * math.sin(v * pi) + .012 * fbm(x * 9, y * 9, 2) - .10 * max(0, 1 - u * 9) ** 2)
    sheet(60, 16, fold, linen, thick=.012)
    # pillow: puffed in the middle, pinched at the seams, a few soft creases pulled from the corners
    def pillow(side):
        def p(u, v):
            a, b = u * 2 - 1, v * 2 - 1
            puff = (max(0, 1 - abs(a) ** 3) * max(0, 1 - abs(b) ** 3)) ** .45
            x = 1.0 + a * .22 * (1 - .09 * b * b)
            y = .31 + b * .10 * (1 - .14 * a * a)
            z = -.012 + side * (.072 * puff) + .009 * mnoise.noise(Vector((x * 9, y * 11, 5))) * puff
            z -= .022 * math.exp(-((a - .15) ** 2 * 5 + (b + .1) ** 2 * 3)) * (side > 0)        # where a head was
            for ca, cb, ang in ((-1, -1, .5), (-1, -1, .9), (1, -1, 2.5), (1, 1, -2.4), (-1, 1, -.55)):
                da, db = (a - ca) * 1.6, b - cb
                along = da * math.cos(ang) + db * math.sin(ang)
                across = db * math.cos(ang) - da * math.sin(ang)
                z -= .014 * puff * math.exp(-(across / .11) ** 2 - ((along - .55) / .5) ** 2) * (side > 0)
            return (x, y, z)
        return p
    for side in (1, -1):
        o = sheet(96, 72, pillow(side), linen)
        o.data.set_sharp_from_angle(angle=pi)
        sub = o.modifiers.new('s', 'SUBSURF')
        sub.levels = sub.render_levels = 2
    box(x1 - x0, .99, .2, ((x0 + x1) / 2 + .03, -.255, top - .15), linen, bevel=.05)   # mattress
    box(x1 - x0 + .03, 1.2, .1, ((x0 + x1) / 2 + .02, -.17, top - .31), wood, bevel=.012)
    box(x1 - x0 + .03, .045, .62, ((x0 + x1) / 2 + .02, .425, -.26), wood, bevel=.015)  # headboard
    cable([(x0 + .02, .42, .05), ((x0 + x1) / 2, .42, .10), (x1, .42, .05)], .022, wood)
    for x in (x0 + .012, x1):
        lathe([(.02, 0), (.026, .012), (.019, .033), (0, .04)], wood, loc=(x, .42, .045))

def curtain():
    m = mat('#8a4636', .93, bump=.5, bumpscale=800, sheen=.6)
    def fold(u, v):
        z = .66 - v * 1.4
        gather = 1 - .3 * math.exp(-((v - .42) / .13) ** 2)           # tied back
        x = -1.06 + (u - .5) * .25 * gather - .05 * (1 - gather)
        y = WALL - .085 + .032 * math.sin(u * 2 * pi * 4.5 + fbm(u * 3, v * 2, 9)) * (.7 + .3 * gather)
        return (x, y, z)
    sheet(110, 70, fold, m, thick=.004)
    cable([(-1.17, WALL - .09, .095), (-1.14, WALL - .128, .08), (-1.08, WALL - .137, .07), (-1.02, WALL - .128, .064), (-.99, WALL - .085, .07)], .016, mat('#7d2f20', .9, bump=.5, bumpscale=900))
    rod((-1.22, WALL - .08, .668), (-.33, WALL - .08, .668), .011, mat('#c9a25a', .26, metal=1))
    for x in (-1.22, -.33):
        lathe([(0, -.022), (.022, 0), (0, .022)], mat('#c9a25a', .26, metal=1), loc=(x, WALL - .08, .668))

def deskfront():
    """personal stereo and headphones along the front edge."""
    black = mat('#17171a', .5)
    jx, jy, jz = prop('stereo', stereo, -.11, -.405, -pi / 2 + .14)
    ends = prop('headphones', headphones, .093, -.428, -.06)
    # one lead from each ear, meeting at a Y, then one run to the plug
    split = (.018, -.463, .0045)
    def leads():
        right, left = ends
        cable([right, (right[0] + .004, right[1] - .012, .0016), (.16, -.468, .0016), (.09, -.47, .0016), (.05, -.466, .0016), split], .0012, black, 'lead')
        cable([left, (left[0] - .004, left[1] - .012, .0016), (.03, -.454, .0016), split], .0012, black, 'lead')
        cyl(.0028, .012, (split[0] + .004, split[1], split[2]), black, rot=(0, -pi / 2, 0), bevel=.001)
        cable([(split[0] - .008, split[1], split[2]), (-.001, -.456, .0016), (-.001, -.432, .0016), (.003, -.41, .0016),
               (-.002, -.396, .004), (jx + .008, jy - .001, jz - .004), (jx, jy, jz)], .0013, black)
    prop('leads', leads)

def composition_book(x, y, rz):
    w, h = 300, 390
    u, v = grid(w, h)
    blot = noise(h, w, 9) * .65 + noise(h, w, 4) * .35
    img = np.where((blot > .53)[..., None], col('#d9d5c8'), col('#1b1b1d'))
    paint(img, (u > .2) & (u < .82) & (v > .13) & (v < .34), '#e6e1d0')
    for k in (.22, .28):
        paint(img, (np.abs(v - k) < .004) & (u > .25) & (u < .77), '#3a3a40')
    paint(img, u < .09, '#151517')
    W, H = .135, .175
    box(W, H, .008, (x, y, .0048), mat('#d8d2c0', .8, bump=.8, bumpscale=1200), bevel=.0012, rot=(0, 0, rz))
    flat(W + .002, H + .002, (x, y, .0091), imat(image('comp', img), .45), rz=rz)
    with group((x, y, 0), rz):
        text('MATH  -  RM 12', .0085, (x + .002, y + .054, .0094), mat('#23264f', .6, var=0), font='segoeprb.ttf', flat_=True, squeeze=.07)

def magazine():
    """a computer magazine."""
    u, v = grid(420, 560)
    img = np.tile(col('#e9e1cd'), (560, 420, 1))
    paint(img, v < .2, '#c9402f')
    paint(img, (v > .24) & (v < .8) & (u > .06) & (u < .94), '#22305a')
    paint(img, np.hypot(u - .5, (v - .52) * 1.33) < .26, '#f0b042')
    for i in range(6):
        paint(img, (np.abs(v - .52 - i * .045) < .004 + i * .0012) & (np.hypot(u - .5, (v - .52) * 1.33) < .27), '#22305a')
    for i in range(3):
        paint(img, (np.abs(v - .85 - i * .04) < .009) & (u > .1) & (u < .85 - i * .15), '#3a3630')
    flat(.15, .2, (.575, -.35, .0042), imat(image('mag', img), .35), rz=-.07)
    box(.15, .2, .003, (.575, -.35, .0019), mat('#d8d0bc', .6), bevel=.0006, rot=(0, 0, -.07))
    text('BITS & BYTES', .0185, (.580, -.2815, .0049), mat('#fff4dc', .5, var=0), font='ariblk.ttf', flat_=True, rz=-.07, squeeze=.135)
PROPS = {}
def prop(name, fn, *args, **kw):
    """run a builder and remember what it made, for the intersection check."""
    before = set(scene.collection.objects)
    out = fn(*args, **kw)
    PROPS.setdefault(name, set()).update(set(scene.collection.objects) - before)
    return out

def shrunk(k, pivot, fn, *args):
    """build something, then scale it about a point on the desk."""
    before = set(scene.collection.objects)
    fn(*args)
    bpy.context.view_layer.update()
    M = Matrix.Translation(pivot) @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(pivot))
    for o in set(scene.collection.objects) - before:
        o.matrix_world = M @ o.matrix_world

def clutter():
    prop('keyboard', keyboard)
    prop('drive', drive)
    prop('drive', floppy, .292, .065, .094, .16, '#202023', 'homework')
    prop('joystick', joystick, .288, -.262)
    def disks():
        floppy(.42, -.235, .002, -.22, '#1d1d20', 'GAMES #2')
        floppy(.427, -.20, .0046, .1, '#232326', 'ZGEN')
    prop('disks', disks)
    prop('soda', soda, -.325, -.178)
    prop('ring', can_ring, -.27, -.142)
    prop('snack', snack, -.555, -.385)
    prop('pencils', pencils, -.255, .10)
    prop('telephone', telephone, -.47, -.10)
    prop('boombox', shrunk, .88, (-.548, .24, 0), boombox, -.548, .24)
    prop('lamp', lamp)
    def books():
        for i, (w, d, h, c, rz, t) in enumerate([(.20, .15, .028, '#2d5f6e', .1, 'PROGRAMMING FOR KIDS'), (.185, .14, .02, '#b4442f', -.07, 'BYTE SIZE'), (.17, .125, .016, '#d9b24a', .13, '')]):
            book(.545 - i * .004, -.02 + i * .004, sum([.028, .02, .016][:i]) + .001 + i * .0002, w, d, h, c, rz - .15, t)
    prop('books', books)
    prop('cube', cube, .398, -.095, .5)
    def notes():
        composition_book(-.41, -.288, .22)
        rod((-.415, -.335, .0128), (-.345, -.27, .0128), .0042, mat('#e3b02c', .3))
    prop('notes', notes)
    def tapes():
        cassette(-.248, -.372, .001, .34, '#24262b', '#e8e0cc', 'MIX TAPE vol.3')
        cassette_case(-.265, -.262, .001, -.2, '#8fb0bc')
        cassette(-.262, -.261, .019, -.05, '#c9c2ae', '#e2b55a', 'road trip')
    prop('tapes', tapes)
    prop('magazine', magazine)
    grey = mat('#6d675c', .5)
    def wires():
        cable([(.05, .372, .08), (.11, .40, .0046), (.30, .39, .0046), (.29, .283, .05)], .004, grey)
        cable([(.2045, -.164, .0262), (.214, -.160, .022), (.222, -.135, .0044), (.192, -.075, .0044), (.186, .12, .0044), (.20, .275, .05)], .0038, BLACK)
        box(.013, .02, .012, (.2085, -.25, .0262), BLACK, bevel=.003)
        cable([(.214, -.25, .0262), (.219, -.247, .022), (.226, -.228, .0038), (.224, -.19, .0038), (.25, -.172, .0038), (.285, -.18, .0038), (.295, -.21, .022)], .0032, BLACK)
        cable([(-.14, -.1235, .026), (-.15, -.11, .018), (-.172, -.085, .0048), (-.184, .02, .0048), (-.177, .13, .0048), (-.177, .29, .0048), (-.168, .385, .0048), (-.10, .40, .03)], .0042, grey)
        cable([(-.70, .34, .03), (-.62, .405, .0042), (-.3, .415, .0042), (-.22, .437, .004), (-.205, .442, -.04), (-.2, .442, -.2)], .0035, BLACK)
    prop('wires', wires)

def dust():
    """a few crumbs and specks on the desk."""
    m = mat('#b8946c', .9, var=0)
    for _ in range(45):
        x, y = rnd.uniform(DXL + .05, DXR - .05), rnd.uniform(DY0 + .02, .0)
        r = rnd.uniform(.00015, .0004)
        box(r * 2, r * rnd.uniform(1, 4), r, (x, y, r / 3), m, bevel=0, rot=(0, 0, rnd.uniform(0, 3)))

def lights():
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (.10, .085, .09, 1)
    bg.inputs['Strength'].default_value = 1
    light('AREA', 7, (.15, -1.5, 1.15), '#f4e8dc', size=(1.4, .8), aim=(0, 0, .1))       # soft room bounce from the front
    light('AREA', 4, (-1.4, -.5, .8), '#8ea6e8', size=(.6, .9), aim=(-.2, .1, .1))       # evening from the left
    light('AREA', 5, (.2, -.3, 1.35), '#ffdcb6', size=(.9, .6), aim=(0, .2, .1))         # ceiling lamp, off camera
    light('AREA', 1.0, (.4, -1.3, .0), '#ffd8b4', size=.5, aim=(.0, -.4, -.12)).visible_glossy = False   # on the drawers
    light('AREA', 1.6, (-.6, -1.25, -.1), '#ffdcc0', size=.4, aim=(0, -.4, -.15)).visible_glossy = False  # under the desk
    # what the curved glass reflects: a soft window shape up and to the left, behind the camera
    m = bpy.data.materials.new('soft')
    m.use_nodes = True
    nt = m.node_tree
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin('#a9c4ff')
    em.inputs['Strength'].default_value = .7
    nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0])
    for sx in (-.05, .09):
        o = quad(.12, .30, (-.62 + sx, -1.1, .60), m, rot=(0, .06, -.5))
        o.visible_camera = False
        o.visible_diffuse = False
    # the glow of the running screen on the desk and keyboard
    glow = light('AREA', 2.4, (0, -.03, P(430, 342)[1]), '#2f6cff', size=(.34, .24), aim=(0, -.32, -.04))
    glow.visible_glossy = False
    lit = bpy.data.collections.new('glowlit')
    for o in scene.collection.objects:
        if o not in MONITOR: lit.objects.link(o)
    glow.light_linking.receiver_collection = lit
    out = bpy.data.collections.new('notreflector')
    for o in scene.collection.objects:
        if o not in REFLECTOR: out.objects.link(o)
    for l in LAMPLIGHTS: l.light_linking.receiver_collection = out
    light('AREA', 4.5, (-.2, -.35, 1.1), '#ffe6cc', size=(1.6, .5), aim=(-.15, WALL, .3)).visible_glossy = False   # wall wash
    light('AREA', 2.4, (-1.55, -.35, .45), '#9db4f0', size=(.5, .8), aim=(-.8, .4, .2)).visible_glossy = False     # left wall and curtain
    light('AREA', 1.6, (1.5, -.7, .5), '#ffdebe', size=.5, aim=(1.0, .1, -.2)).visible_glossy = False              # bed

# ---------------------------------------------------------------- camera and render
CZ, D = .60, 1.38          # camera height above the desk, distance to the monitor's front
MID = P(430, 369)[1]       # vertical middle of the case
TALL_CASE = .70            # share of the tall frame's width taken by the case
CASE_W, CASE_H = 860 * S, 754 * S

def view(name):
    """(pixel size, width and height of the frame at y=0, centre z at y=0)"""
    if name == 'wide':
        W = 1.86
        H = W * 9 / 16
        return (2560, 1440), W, H, .626 - H / 2       # top just clears the window
    if name == 'tall':
        W = CASE_W / TALL_CASE
        H = W * 2532 / 1170
        return (1170, 2532), W, H, MID - H * (.5 - .40)
    H = CASE_H / .90
    return (2560, 1440), H * 16 / 9, H, MID

def camera(name):
    (px, py), W, H, zc = view(name)
    c = scene.camera
    if not c:
        c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        scene.collection.objects.link(c)
        scene.camera = c
    c.location = (0, -D, CZ)
    c.rotation_euler = (pi / 2, 0, 0)          # dead level; framing is done with lens shift only
    cam = c.data
    fit_w = px >= py
    cam.sensor_fit = 'HORIZONTAL' if fit_w else 'VERTICAL'
    cam.sensor_width = cam.sensor_height = 36
    size = W if fit_w else H
    cam.lens = 36 * D / size
    cam.shift_x = 0
    cam.shift_y = (zc - CZ) / size
    cam.dof.use_dof = True
    cam.dof.focus_distance = D if name == 'close' else 1.22   # playing: the glass; room views: keyboard to glass
    cam.dof.aperture_fstop = cam.lens / 4.5        # one 4.5 mm opening for every view
    scene.render.resolution_x, scene.render.resolution_y = px, py
    bpy.context.view_layer.update()

def project(pts):
    """pixel rect [x, y, w, h] of world points in the current camera."""
    r = scene.render
    c = [world_to_camera_view(scene, scene.camera, Vector(p)) for p in pts]
    xs = [q.x * r.resolution_x for q in c]
    ys = [(1 - q.y) * r.resolution_y for q in c]
    return [round(v, 2) for v in (min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys))]

def face(px, py, w, h, y):
    x0, z0 = P(px, py)
    x1, z1 = P(px + w, py + h)
    return [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]

def rects():
    info = {}
    for name in ('wide', 'tall'):
        camera(name)
        info[name] = {'size': list(view(name)[0]),
                      'screen': project(face(70, 72, 720, 540, .0095)),
                      'power': project(face(751, 673, 52, 42, -.0045)),
                      'led': project(face(729.5, 690.5, 9, 9, -.0031))}
    _, W, H, zc = view('close')
    camera('wide')
    info['close'] = {'size': list(view('close')[0]),
                     'rect': project([(sx * W / 2, 0, zc + sz * H / 2) for sx in (-1, 1) for sz in (-1, 1)])}
    return info

def check(info):
    for name in ('wide', 'tall'):
        w, h = info[name]['size']
        for k in ('screen', 'power', 'led'):
            x, y, rw, rh = info[name][k]
            assert 0 <= x and 0 <= y and x + rw <= w and y + rh <= h, (name, k, info[name][k])
        x, y, rw, rh = info[name]['screen']
        assert abs(rw / rh - 4 / 3) < .002, (name, rw / rh)
    cx, cy, cw, ch = info['close']['rect']
    w, h = info['wide']['size']
    assert 0 <= cx and 0 <= cy and cx + cw <= w and cy + ch <= h, info['close']
    assert abs(cw / ch - 16 / 9) < .002

MONITOR = set()
def build():
    prop('monitor', monitor)
    MONITOR.update(PROPS['monitor'])
    clutter()
    prop('desk', room)
    prop('wall', window)
    prop('wall', shelf)
    prop('wall', poster, .335, .25, .135, .185, poster_shapes(), -.035)
    prop('wall', corkboard)
    prop('wall', clock)
    prop('wall', poster, .90, .38, .33, .46, poster_sunset(), .025)
    prop('wall', curtain)
    deskfront()
    prop('bed', bed)
    prop('dust', dust)
    lights()

def bvh(o, dg):
    ev = o.evaluated_get(dg)
    try:
        me = ev.to_mesh()
    except RuntimeError:
        return None
    if me is None or not me.polygons: return None
    M = o.matrix_world
    vs = [M @ v.co for v in me.vertices]
    tree = BVHTree.FromPolygons(vs, [tuple(p.vertices) for p in me.polygons])
    lo = Vector(tuple(min(v[i] for v in vs) for i in range(3)))
    hi = Vector(tuple(max(v[i] for v in vs) for i in range(3)))
    ev.to_mesh_clear()
    return tree, lo, hi

def intersections():
    """every pair of meshes from different props whose surfaces cross."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    items = []
    for name, objs in PROPS.items():
        if name == 'dust': continue
        for o in objs:
            if o.type in ('MESH', 'CURVE', 'FONT'):
                t = bvh(o, dg)
                if t: items.append((name, o.name) + t)
    bad = {}
    for i, (na, oa, ta, la, ha) in enumerate(items):
        for nb, ob, tb, lb, hb in items[i + 1:]:
            if na == nb or any(la[k] > hb[k] or lb[k] > ha[k] for k in range(3)): continue
            if oa.startswith('stub') and ob.startswith('lead'): continue   # a lead leaves its own earpiece
            if ta.overlap(tb):
                bad.setdefault((na, nb), []).append((oa, ob, tuple(round(max(la[k], lb[k]), 3) for k in range(3))))
    return bad

def grain(src, dst):
    im = bpy.data.images.load(src)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)
    a[..., :3] = np.clip(a[..., :3] + np.random.default_rng(7).normal(0, 1.3 / 255, (h, w, 1)), 0, 1)
    out = bpy.data.images.new('grain', w, h, alpha=False)
    out.pixels.foreach_set(a.ravel())
    out.file_format = 'PNG' if EXT == 'png' else 'WEBP'
    out.save(filepath=dst, quality=92)
    bpy.data.images.remove(out)
    bpy.data.images.remove(im)

def render():
    build()
    info = rects()
    check(info)
    bad = intersections()
    for k, v in bad.items():
        print('ROOM intersect', k, len(v), v[:2])
    assert not bad, 'props intersect'
    r = scene.render
    r.engine = 'CYCLES'
    cy = scene.cycles
    cy.device = 'CPU'
    cy.samples = SAMPLES
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = .012
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.sample_clamp_indirect = 8
    cy.seed = 1984
    r.resolution_percentage = round(SCALE * 100)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = float(arg('--exposure', '0.55'))
    im = r.image_settings
    im.file_format = 'PNG'
    r.dither_intensity = 1.0
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'room.json'), 'w') as f:
        json.dump(info, f, indent=1)
    print('ROOM', json.dumps(info))
    for name in VIEWS:
        camera(name)
        r.filepath = os.path.join(OUT, name + '.tmp.png')
        bpy.ops.render.render(write_still=True)
        out = os.path.join(OUT, name + '.' + EXT)
        grain(r.filepath, out)
        os.remove(r.filepath)
        print('ROOM wrote', out, os.path.getsize(out))

render()
