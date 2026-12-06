import json, math
def repose(V, J, theta_deg=28):
    W = json.load(open('/tmp/mh/w.mhw'))['weights']
    armb = ['upperarm01','upperarm02','lowerarm01','lowerarm02','wrist','metacarpal1','metacarpal2','metacarpal3','metacarpal4'] + [f'finger{a}-{b}' for a in range(1,6) for b in range(1,4)]
    for side, sgn in (('L', 1), ('R', -1)):
        sh = J['l-shoulder' if side == 'L' else 'r-shoulder']
        wa = {}
        for b in armb:
            for i, w in W.get(f'{b}.{side}', []): wa[i] = wa.get(i, 0) + w
        ws = {}
        for i, w in W.get(f'shoulder01.{side}', []): ws[i] = w
        for i in set(wa) | set(ws):
            for wt, frac in ((wa.get(i, 0), 1.0), (ws.get(i, 0), 0.35)):
                if wt <= 0: continue
                a = -sgn * math.radians(theta_deg) * frac
                x, y = V[i][0] - sh[0], V[i][1] - sh[1]
                rx, ry = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
                V[i][0] += wt * (rx - x); V[i][1] += wt * (ry - y)
