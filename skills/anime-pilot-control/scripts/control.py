"""Read-only Anime Pilot registry and local entry inspection."""
import argparse, json, hashlib, re
from pathlib import Path
home=Path(__file__).resolve().parents[1]
reg=json.loads((home/'registry.json').read_text('utf8'))
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('tasks',nargs='*',metavar='category')
p.add_argument('--project',type=Path,default=Path.cwd())
a=p.parse_args()
if set(a.tasks)-reg.keys():p.error('use '+', '.join(reg))
bad=len(set(reg.values()))!=len(reg)
for key,name in reg.items():
 f=home.parent/name/'SKILL.md'
 ok=f.is_file() and ('name: '+name) in f.read_text('utf-8-sig').splitlines()[:6]
 bad|=not ok
 print(key,name,'OK' if ok else 'MISSING/MISMATCH')
if a.tasks:print('Plan',' -> '.join(reg[k] for k in reg if k in a.tasks))
pub=a.project/'public/bedroom-r0014'
def sha(f):
 return hashlib.sha256(f.read_bytes()).hexdigest() if f.is_file() else None
def entry(f):
 if not f.exists():return 'missing'
 match=re.search(r"""src=["']((?:preview\d+|app)\.js)(?:\?[^"']*)?["']""",f.read_text('utf-8-sig'))
 return match.group(0) if match else 'inspect manually'
print('default',entry(pub/'index.html'))
for d in sorted(a.project.glob('stage[0-9]*')):
 if not re.fullmatch('stage[0-9]+',d.name):continue
 n=d.name[5:]
 page=pub/f'preview{n}.html'
 offline=d/'Modern-House-XR.html'
 if page.exists() or offline.exists():
  h=sha(d/'app.js')
  print(d.name,entry(page),'bundle-match',bool(h and h==sha(pub/f'preview{n}.js')),'offline-exists',offline.is_file())
raise SystemExit(int(bad))
