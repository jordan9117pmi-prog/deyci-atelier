# Builds avatar/body.bin for Deyci Atelier from the MakeHuman base mesh (CC0).
# Current avatar/body.bin: STRAIGHT=0.85 CURL=15 TWIST=0 LEGIN=4 python3 export.py 0.3 30 <out>
import json, struct, math, sys
sys.path.insert(0, '/tmp/mh')
exec(open('/tmp/mh/build.py').read().split("json.dump(")[0])  # reuse: V, groups, J, used, remap, pos, tris (normalised)
W = json.load(open('/tmp/mh/w.mhw'))['weights']
def wsum(bones, side):
    d = {}
    for b in bones:
        for i, w in W.get(f'{b}.{side}', []): d[i] = d.get(i, 0) + w
    return d
armb = ['upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','metacarpal1','metacarpal2','metacarpal3','metacarpal4'] + [f'finger{a}-{b}' for a in range(1,6) for b in range(1,4)]
legb = ['upperleg01','upperleg02','lowerleg01','lowerleg02','foot'] + [f'toe{a}-{b}' for a in range(1,6) for b in range(1,4)]
part = [0] * len(pos); aw = [0] * len(pos)
for side, (pa, pl) in (('L', (1, 3)), ('R', (2, 4))):
    wa, wl = wsum(armb, side), wsum(legb, side)
    for o, n in remap.items():
        if wa.get(o, 0) > 0: aw[n] = max(aw[n], min(255, round(wa[o] * 255)))
        if wa.get(o, 0) >= 0.5: part[n] = pa
        elif wl.get(o, 0) >= 0.5: part[n] = pl
print('parts', [part.count(k) for k in range(5)])
def hull(pts):
    pts = sorted(pts)
    if len(pts) < 3: return pts
    cr = lambda o, a, b: (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]
def per(h): return sum(math.dist(h[i], h[(i+1) % len(h)]) for i in range(len(h)))
def slice_pts(y, ok):
    out = []
    for t in range(0, len(tris), 3):
        a, b, c = tris[t], tris[t+1], tris[t+2]
        if not (ok(part[a]) and ok(part[b]) and ok(part[c])): continue
        P = [pos[a], pos[b], pos[c]]
        for i in range(3):
            p, q = P[i], P[(i+1) % 3]
            if (p[1] - y) * (q[1] - y) < 0:
                f = (y - p[1]) / (q[1] - p[1]); out.append((p[0] + (q[0]-p[0])*f, p[2] + (q[2]-p[2])*f))
    return out
def torso_c(y): return per(hull(slice_pts(y, lambda k: k in (0, 3, 4))))
crotch = min(p[1] for k, p in enumerate(pos) if abs(p[0]) < 0.006 and 0.35 < p[1] < 0.6)
ys = [crotch + 0.005 * i for i in range(60)]
waist = min((torso_c(y), y) for y in ys if 0.58 < y < 0.70)[1]
hip = max((torso_c(y), y) for y in ys if crotch + 0.01 < y < waist - 0.03)[1]
bust = max((p[2], p[1]) for k, p in enumerate(pos) if part[k] == 0 and 0.66 < p[1] < 0.78 and abs(p[0]) > 0.02)[1]
L = { 'crotch': crotch, 'waist': waist, 'hip': hip, 'bust': bust, 'neck': J['neck'][1], 'knee': J['l-knee'][1], 'ankle': J['l-ankle'][1], 'shoulder': J['l-shoulder'][1] }
print({k: round(v, 3) for k, v in L.items()})
hdr = json.dumps({ 'n': len(pos), 't': len(tris) // 3, 'L': L, 'joints': {k: J[k] for k in ['l-shoulder','r-shoulder','l-elbow','l-hand','l-knee','r-knee','l-ankle','l-upper-leg','r-upper-leg','neck','head']},
  'aw': True, 'license': 'Base mesh, targets and weights: MakeHuman (makehumancommunity.org), CC0 1.0' }).encode()
hdr += b' ' * ((4 - len(hdr) % 4) % 4)
out = open(sys.argv[3] if len(sys.argv) > 3 else '/tmp/mh/body.bin', 'wb')
out.write(struct.pack('<I', len(hdr))); out.write(hdr)
out.write(struct.pack(f'<{len(pos)*3}f', *[x for p in pos for x in p]))
out.write(struct.pack(f'<{len(tris)}H', *tris))
out.write(bytes(part)); out.write(bytes(aw))
out.close()
