"""Read-only consistency check for PilotRooms stage21+ layouts."""
import argparse, json, re, math, urllib.request
from pathlib import Path
from collections import deque

p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path.cwd())
p.add_argument('--version',type=int)
p.add_argument('--port',type=int)
p.add_argument('--spawn',type=float,nargs=2,metavar=('X','Z'))
args=p.parse_args()
live=args.root/'public/bedroom-r0014'
html=(live/'index.html').read_text('utf8')
v=args.version or int(re.search(r'app\.js\?v=(\d+)',html)[1])
src=args.root/f'stage{v}'
js=(args.root/f'pilot{v}.ts').read_text('utf8')
spawn=args.spawn or list(map(float,re.search(r'pos\.set\(([-.\d]+),0,([-.\d]+)\)',js).groups()))
data=json.loads((src/'layout.json').read_text('utf8'))
g=data['grid']
errors=[]
def check(ok,msg):
 if not ok:errors.append(msg)
def cell(x,z):
 i,j=math.floor(10*x+20.5),math.floor(220.5+10*z)
 return i+j*320 if 0<=i<320 and 0<=j<len(g)//320 else -1
def valid(i):return 0<=i<len(g) and g[i]>-900
def flood(start):
 seen=set()
 if not valid(start):return seen
 q=deque([start]);seen.add(start)
 while q:
  a=q.popleft()
  for b in (a-1,a+1,a-320,a+320):
   if valid(b) and abs(a%320-b%320)<=1 and b not in seen and abs(g[a]-g[b])<=21:
    seen.add(b);q.append(b)
 return seen
seen=flood(cell(*spawn))
check(bool(seen),'blocked spawn')
edges=[]
for name,x,y,k,w,kind,minus,plus in data['doors']:
 ends=[]
 for s in (-1,1):
  side=[cell(x+(1-k)*s*d,-y-k*s*d) for d in (.46,.7,.9,1)]
  region=flood(side[1])
  check(all(a in region for a in side),f'{name} side {s} disconnected')
  ends.append(region)
 edges.append((name,*ends))
for _ in edges:
 for name,a,b in edges:
  if not seen.isdisjoint(a) or not seen.isdisjoint(b):seen.update(a,b)
for name,a,b in edges:check(not seen.isdisjoint(a) and not seen.isdisjoint(b),name+' unreachable')
for name in ['app.js','index.html','modern.glb','sandrone_original.glb']:
 f=live/name
 check(f.exists() and f.stat().st_size>0,name+' missing')
 if name.endswith('.glb'):continue
 expected=(src/name).read_bytes()
 check(f.read_bytes()==expected,name+' differs from stage')
 if args.port:
  url=f'http://127.0.0.1:{args.port}/'+('' if name=='index.html' else f'app.js?v={v}')
  with urllib.request.urlopen(url,timeout=8) as r:check(r.read()==expected,name+' HTTP mismatch')
print(json.dumps(dict(version=v,spawn=spawn,doors=len(edges),reachable_cells=len(seen),port=args.port,errors=errors),ensure_ascii=False))
raise SystemExit(bool(errors))
