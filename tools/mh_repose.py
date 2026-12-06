import json, math, os
# Lower the arms from MakeHuman's A-pose, turn the palms towards the thighs and bring the legs a little closer.
def rot_axis(p, o, axis, a):
    x, y, z = p[0]-o[0], p[1]-o[1], p[2]-o[2]
    kx, ky, kz = axis; c, s = math.cos(a), math.sin(a)
    d = kx*x + ky*y + kz*z
    cx, cy, cz = ky*z - kz*y, kz*x - kx*z, kx*y - ky*x
    return [o[0] + x*c + cx*s + kx*d*(1-c), o[1] + y*c + cy*s + ky*d*(1-c), o[2] + z*c + cz*s + kz*d*(1-c)]
def blend(V, i, target, w):
    for k in range(3): V[i][k] += w * (target[k] - V[i][k])
def repose(V, J, theta_deg=28):
    W = json.load(open('/tmp/mh/w.mhw'))['weights']
    tw = math.radians(float(os.environ.get('TWIST', '0')))
    leg = math.radians(float(os.environ.get('LEGIN', '0')))
    fing = ['metacarpal1','metacarpal2','metacarpal3','metacarpal4'] + [f'finger{a}-{b}' for a in range(1,6) for b in range(1,4)]
    armb = ['upperarm01','upperarm02','lowerarm01','lowerarm02','wrist'] + fing
    def ws(bones, side, scale=1.0):
        d = {}
        for b in bones:
            for i, w in W.get(f'{b}.{side}', []): d[i] = d.get(i, 0) + w * scale
        return d
    curl = math.radians(float(os.environ.get('CURL', '0')))
    for side, sgn, js in (('L', 1, 'l'), ('R', -1, 'r')):
        sh, el, hd = J[f'{js}-shoulder'], J[f'{js}-elbow'], J[f'{js}-hand']
        if curl:  # soften the hands: bend each finger a little at every knuckle, tip first
            a2, a5 = J[f'{js}-finger-2-1'], J[f'{js}-finger-5-1']
            ax = [a5[k]-a2[k] for k in range(3)]; n = math.sqrt(sum(a*a for a in ax)); ax = [a/n for a in ax]
            for f in (2, 3, 4, 5):
                for b in (3, 2, 1):
                    wt = ws([f'finger{f}-{c}' for c in range(b, 4)], side)
                    o = J[f'{js}-finger-{f}-{b}']
                    for i, w in wt.items(): blend(V, i, rot_axis(V[i], o, ax, sgn * curl * (1.0 if b > 1 else 0.6) * float(os.environ.get('CSIGN', '1'))), min(1, w))
        st = float(os.environ.get('STRAIGHT', '0'))
        if st:  # straighten the elbow: the forearm hangs in line with the upper arm, keeping a slight natural bend
            u = [el[k]-sh[k] for k in range(3)]; f = [hd[k]-el[k] for k in range(3)]
            nu = math.sqrt(sum(a*a for a in u)); nf = math.sqrt(sum(a*a for a in f)); u = [a/nu for a in u]; f = [a/nf for a in f]
            k_ = [f[1]*u[2]-f[2]*u[1], f[2]*u[0]-f[0]*u[2], f[0]*u[1]-f[1]*u[0]]; nk = math.sqrt(sum(a*a for a in k_))
            if nk > 1e-6:
                k_ = [a/nk for a in k_]; ang = math.acos(max(-1, min(1, sum(f[i]*u[i] for i in range(3))))) * st
                wt = ws(['lowerarm01', 'lowerarm02', 'wrist'] + fing, side)
                for i, w in wt.items(): blend(V, i, rot_axis(V[i], el, k_, ang), min(1, w))
                hd = rot_axis(hd, el, k_, ang)
        if tw:  # forearm twist (palms towards the body)
            ax = [hd[k]-el[k] for k in range(3)]; n = math.sqrt(sum(a*a for a in ax)); ax = [a/n for a in ax]
            wt = ws(['lowerarm02','wrist'] + fing, side)
            for i, w in ws(['lowerarm01'], side, 0.5).items(): wt[i] = wt.get(i, 0) + w
            for i, w in wt.items(): blend(V, i, rot_axis(V[i], el, ax, -sgn * tw), min(1, w))
        wa = ws(armb, side); wsh = ws(['shoulder01'], side)
        a = -sgn * math.radians(theta_deg)
        for i in set(wa) | set(wsh):  # swing the whole arm down around the shoulder
            for wt, frac in ((wa.get(i, 0), 1.0), (wsh.get(i, 0), 0.35)):
                if wt > 0: blend(V, i, rot_axis(V[i], sh, (0, 0, 1), a * frac), wt)
        if leg:  # legs a little closer together
            hp = J[f'{js}-upper-leg']
            wl = ws(['upperleg01','upperleg02','lowerleg01','lowerleg02','foot'] + [f'toe{a}-{b}' for a in range(1,6) for b in range(1,4)], side)
            for i, w in wl.items(): blend(V, i, rot_axis(V[i], hp, (0, 0, 1), -sgn * leg), w)
