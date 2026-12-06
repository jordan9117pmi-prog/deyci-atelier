import json, struct, sys, math
B='/tmp/mh/'
V=[]; faces=[]; groups={}
cur=None
for line in open(B+'base.obj'):
    if line.startswith('v '):
        V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '):
        cur=line.split()[1]
    elif line.startswith('f '):
        idx=[int(p.split('/')[0])-1 for p in line.split()[1:]]
        groups.setdefault(cur,[]).append(idx)
print('verts',len(V),'groups',len(groups))
def apply(path,w):
    n=0
    for line in open(path):
        if line.startswith('#') or not line.strip(): continue
        p=line.split(); i=int(p[0]); V[i][0]+=w*float(p[1]); V[i][1]+=w*float(p[2]); V[i][2]+=w*float(p[3]); n+=1
    return n
for e in ['caucasian','african','asian']:
    print(e, apply(B+f'macrodetails/{e}-female-young.target',1/3))
bw=float(sys.argv[1]) if len(sys.argv)>1 else 0.0
if bw: print('breast', apply(B+'breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target', bw))
# joints (before posing)
J={}
for g,fs in groups.items():
    if g.startswith('joint-'):
        vs={i for f in fs for i in f}
        J[g[6:]]=[sum(V[i][k] for i in vs)/len(vs) for k in range(3)]
import importlib.util,sys as _s; _s.path.insert(0,'/tmp/mh'); from repose import repose
th=float(_s.argv[2]) if len(_s.argv)>2 else 28
repose(V,J,th)
for g,fs in groups.items():
    if g.startswith('joint-'):
        vs={i for f in fs for i in f}
        J[g[6:]]=[sum(V[i][k] for i in vs)/len(vs) for k in range(3)]
body=groups['body']
used=sorted({i for f in body for i in f})
remap={o:n for n,o in enumerate(used)}
pos=[V[i] for i in used]
ys=[p[1] for p in pos]; y0=min(ys); y1=max(ys)
s=1/(y1-y0)  # normalise to height 1
cx=sum(p[0] for p in pos)/len(pos); cz=sum(p[2] for p in pos)/len(pos)
N=lambda p:[(p[0]-cx)*s,(p[1]-y0)*s,(p[2]-cz)*s]
pos=[N(p) for p in pos]
J={k:N(v) for k,v in J.items()}
tris=[]
for f in body:
    a=[remap[i] for i in f]
    if len(a)==4: tris+= [a[0],a[1],a[2],a[0],a[2],a[3]]
    else: tris+=a[:3]
print('body verts',len(pos),'tris',len(tris)//3,'height units',y1-y0)
for k in ['l-shoulder','l-elbow','l-hand','l-upper-leg','l-knee','l-ankle','pelvis','neck','head','l-clavicle']:
    if k in J: print(k,[round(x,3) for x in J[k]])
json.dump({'pos':[round(x,5) for p in pos for x in p],'idx':tris,'joints':{k:[round(x,5) for x in v] for k,v in J.items()}},open(B+'body.json','w'))
