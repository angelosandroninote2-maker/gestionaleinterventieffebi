# Babbo Natale beve la birra: anima babbo-natale-3d.blend e salva i fotogrammi PNG.
# Uso: blender -b babbo-natale-3d.blend -P babbo_beve.py -- <cartella> [larghezza] [campioni] [fotogrammi separati da virgola]
# Poi i fotogrammi si uniscono in babbo-natale-birra.webp (il primo resta fermo alcuni secondi).
import bpy, bmesh, sys, math, os
import numpy as np
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--')+1:]
OUT = a[0]; W = int(a[1]) if len(a) > 1 else 288; SAMPLES = int(a[2]) if len(a) > 2 else 48
FPS = 18; N = 82
FRAMES = [int(x) for x in a[3].split(',')] if len(a) > 3 else range(N)
D = bpy.data.objects; sc = bpy.context.scene

def ss(x): x = min(1, max(0, x)); return x*x*x*(x*(6*x-15)+10)
def track(t, keys):                      # chiavi (secondi, valore) con curva morbida
    if t <= keys[0][0]: return keys[0][1]
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1: return v0+(v1-v0)*ss((t-t0)/(t1-t0))
    return keys[-1][1]

HEAD = [o for o in D if o.name.split('.')[0] in ('Asta','Baffo','Barba','Barra','Bocca','Bordo cappello','Cappello','Cerchio','Lente','Lingua','Naso','Pon pon','Testa')]
BOLLE = [o for o in D if o.name.startswith('Bolla')]
HAND = [D[n] for n in ('Fondo','Manico','Orlo','Mano','Polsino')]
REST = {o.name: o.matrix_world.copy() for o in D}
AX = Vector((2.38, -.62, 0)); MUG_C = Vector((2.38, -.62, 2.6)); RIM = 3.42
WRIST = Vector((3.42, -.58, 1.45)); SHO = Vector((1.45, -.35, 1.0)); ELB = Vector((3.05, -.6, .5))
MOUTH = Vector((0, -1.66, 2.0)); NECK = Vector((0, .2, 1.5))

# vetro del boccale (prima la birra era un cilindro pieno, senza vetro)
g = bpy.data.materials.new('Vetro boccale'); g.use_nodes = True; nt = g.node_tree; nt.nodes.clear()
o_ = nt.nodes.new('ShaderNodeOutputMaterial'); mx = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent')
gl = nt.nodes.new('ShaderNodeBsdfPrincipled'); lw = nt.nodes.new('ShaderNodeLayerWeight'); mr = nt.nodes.new('ShaderNodeMapRange')
gl.inputs['Base Color'].default_value = (.62, .74, .84, 1); gl.inputs['Roughness'].default_value = .08
lw.inputs['Blend'].default_value = .35; mr.inputs['To Min'].default_value = .035; mr.inputs['To Max'].default_value = .5
nt.links.new(lw.outputs['Facing'], mr.inputs['Value']); nt.links.new(mr.outputs[0], mx.inputs[0])
nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o_.inputs[0])
def cyl(name, r, z0, z1, caps, mat):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=72, radius1=r, radius2=r, depth=z1-z0)
    bmesh.ops.translate(bm, vec=(AX.x, AX.y, (z0+z1)/2), verts=bm.verts)
    for f in bm.faces: f.smooth = len(f.verts) == 4
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
glass = cyl('Bicchiere', .632, 1.83, 3.45, False, g)
beer = D['Birra']; R0, Z0, Z1 = .605, 1.84, 3.44
liquid = cyl('Liquido', R0, Z0, Z1, True, beer.data.materials[0]); BASE = liquid.data.copy()
foam = cyl('Strato schiuma', R0, Z0, Z1, True, D['Schiuma'].data.materials[0])
VOL = math.pi*R0*R0*(Z1-Z0)

def cut(M, hi, lo=None):                 # parte del boccale sotto il piano orizzontale hi (e sopra lo)
    bm = bmesh.new(); bm.from_mesh(BASE); bm.transform(M)
    for h, up in ((hi, True), (lo, False)):
        if h is None: continue
        r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, h), plane_no=(0, 0, 1), clear_outer=up, clear_inner=not up)
        ed = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if ed: bmesh.ops.contextual_create(bm, geom=ed)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm
def vol(M, h): b = cut(M, h); v = abs(b.calc_volume()) if b.faces else 0; b.free(); return v
def level(M, v):
    zs = [(M@x.co).z for x in BASE.vertices]; lo, hi = min(zs), max(zs)
    if v >= VOL*.999: return hi+.01
    for _ in range(14):
        m = (lo+hi)/2
        if vol(M, m) < v: lo = m
        else: hi = m
    return (lo+hi)/2

# braccio: pelle morbida su spalla, gomito, polso
arm = D['Braccio']; AV = np.array([v.co for v in arm.data.vertices])
pts = [SHO, ELB, WRIST]
def seg(P, A, B):
    A, B = np.array(A), np.array(B); d = B-A; L = np.linalg.norm(d); return ((P-A)@d)/L
LU, LF = (ELB-SHO).length, (WRIST-ELB).length
su = seg(AV, SHO, ELB); sf = seg(AV, ELB, WRIST)
sm = lambda x: np.clip(x, 0, 1)**2*(3-2*np.clip(x, 0, 1))
bis = (np.array((ELB-SHO).normalized())+np.array((WRIST-ELB).normalized())); bis /= np.linalg.norm(bis)
wf = sm(((AV-np.array(ELB))@bis+.55)/1.1)           # 0 braccio, 1 avambraccio
wh = sm((sf-(LF-.45))/.45)*wf                       # vicino al polsino segue la mano
wr = 1-sm((su+.25)/.8)                              # attacco al corpo: fermo
def bone(A, B, A2, B2):
    q = (B-A).rotation_difference(B2-A2); return Matrix.Translation(A2)@q.to_matrix().to_4x4()@Matrix.Translation(-A)
def ap(M): m = np.array(M); return AV@m[:3, :3].T+m[:3, 3]
def set_arm(MH):
    w = MH@WRIST; d = w-SHO; L = min(d.length, (LU+LF)*.995); u = d.normalized()
    x = (LU*LU-LF*LF+L*L)/(2*L); h = math.sqrt(max(0, LU*LU-x*x))
    pole = Vector((.75, -.15, -1)); pole = (pole-u*pole.dot(u)).normalized()
    rest = (ELB-SHO); ru = (WRIST-SHO).normalized(); rp = (rest-ru*rest.dot(ru)).normalized()
    k = min(1, (MH.translation-Matrix().translation).length*0+abs(MH.to_3x3().to_quaternion().angle)/.5)
    p = (rp.lerp(pole, k)); p = (p-u*p.dot(u)).normalized()
    e = SHO+u*x+p*h
    U = ap(bone(SHO, ELB, SHO, e)); F = ap(bone(ELB, WRIST, e, w)); H = ap(MH)
    V = U*(1-wf)[:, None]+F*wf[:, None]; V = V*(1-wh)[:, None]+H*wh[:, None]; V = V*(1-wr)[:, None]+AV*wr[:, None]
    arm.data.vertices.foreach_set('co', V.astype('f').ravel()); arm.data.update()

T_TOUCH, T_END, T_BACK = 1.05, 2.75, 3.4
def state(t):
    s = {}
    s['go'] = track(t, [(.35, 0), (T_TOUCH, 1), (T_END, 1), (T_BACK, 0)])
    s['tilt'] = track(t, [(0, 0), (.22, -7), (.4, -5), (T_TOUCH, 34), (1.55, 52), (2.05, 66), (T_END-.1, 80), (T_BACK, 0)])
    s['up'] = track(t, [(0, 0), (.25, .16), (.5, 0), (T_BACK, 0), (3.62, -.07), (3.85, 0)])
    s['turn'] = track(t, [(.35, 0), (T_TOUCH, 27), (T_END, 27), (T_BACK+.1, 0)])
    s['back'] = track(t, [(0, 0), (.3, -4), (T_TOUCH, 5), (T_END-.1, 20), (T_BACK, -3), (3.7, 5), (4.3, 0)])
    if T_TOUCH < t < T_END: s['back'] += 1.6*math.sin((t-T_TOUCH)/(T_END-T_TOUCH)*math.pi*8)*math.sin((t-T_TOUCH)/(T_END-T_TOUCH)*math.pi)
    s['mouth'] = track(t, [(.5, 1), (T_TOUCH, .72), (T_END, .72), (T_BACK+.05, .8), (3.65, 1.22), (4.0, 1.18), (4.4, 1)])
    s['crown'] = track(t, [(.3, 1), (T_TOUCH, .55), (1.6, 0), (3.72, 0), (4.22, 1.13), (4.45, 1)])
    s['refill'] = track(t, [(3.45, 0), (4.05, 1)])
    return s
def mats(s):
    r = math.radians
    MH = Matrix.Translation(NECK)@Matrix.Rotation(r(s['turn']), 4, 'Z')@Matrix.Rotation(r(-s['back']), 4, 'X')@Matrix.Translation(-NECK)
    Rm = Matrix.Rotation(-r(s['tilt']), 4, 'Y')
    lip = Vector((-.63, 0, RIM-MUG_C.z))                              # punto del bordo che tocca la bocca
    drink = MH@MOUTH+Vector((.02, -.16, -.02))-Rm@lip
    c = MUG_C.lerp(drink, s['go'])+Vector((0, -.55*math.sin(math.pi*min(1, s['go']))*(s['go'] < 1), s['up']))
    return MH, Matrix.Translation(c)@Rm@Matrix.Translation(-MUG_C)
def fill_at(i):                          # la birra scende man mano che il boccale si inclina
    f = 1.0
    for j in range(i+1):
        t = j/FPS; s = state(t)
        if t <= T_END and s['tilt'] > 5:
            th = math.radians(s['tilt']); M = Matrix.Rotation(-th, 4, 'Y')
            lipz = (M@Vector((AX.x-R0, AX.y, Z1))).z
            f = min(f, .985*vol(M, lipz)/VOL)
        if t > 3.45: return f+(1-f)*state(i/FPS)['refill']
    return f

def pose(i):
    t = i/FPS; s = state(t); MH, MM = mats(s)
    for o in HEAD: o.matrix_world = MH@REST[o.name]
    k = s['mouth']; piv = Vector((0, -1.5, 2.2))
    for n in ('Bocca', 'Lingua'): D[n].matrix_world = MH@Matrix.Translation(piv)@Matrix.Diagonal((.6+.4*k, 1, k, 1))@Matrix.Translation(-piv)@REST[n]
    for o in HAND: o.matrix_world = MM@REST[o.name]
    glass.matrix_world = MM; set_arm(MM)
    c = s['crown']; p = Vector((AX.x, AX.y, 3.3)); D['Schiuma'].hide_render = c < .03
    D['Schiuma'].matrix_world = MM@Matrix.Translation(p)@Matrix.Diagonal((.55+.45*c, .55+.45*c, max(c, .02), 1))@Matrix.Translation(-p)
    f = fill_at(i); full = f > .995
    beer.hide_render = not full; liquid.hide_render = full; foam.hide_render = full
    beer.matrix_world = MM@REST['Birra']; h = 99
    if not full:
        h = level(MM, f*VOL); thick = .06+.2*min(1, f*1.6)
        b = cut(MM, h-thick*.5); b.to_mesh(liquid.data); b.free()
        b = cut(MM, h+thick*.5, h-thick*.5); b.to_mesh(foam.data); b.free()
    for o in BOLLE:
        q = sum((Vector(x) for x in o.bound_box), Vector())/8; v = max(0, min(1, (h-.2-(MM@q).z)/.12)) if not full else 1
        o.hide_render = v < .05; o.matrix_world = MM@Matrix.Translation(q)@Matrix.Scale(max(v, .01), 4)@Matrix.Translation(-q)
    return f

r = sc.render; r.resolution_x = W; r.resolution_y = round(W*354/384); r.resolution_percentage = 100
sc.cycles.samples = SAMPLES; sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.cycles.seed = 3; sc.cycles.use_animated_seed = False
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.use_persistent_data = True
os.makedirs(OUT, exist_ok=True)
for i in FRAMES:
    f = pose(i); r.filepath = os.path.join(OUT, f'{i:03d}.png'); bpy.ops.render.render(write_still=True); print('FOTOGRAMMA', i, round(f, 2), flush=True)
