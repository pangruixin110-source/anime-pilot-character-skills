"""Summarize V42-format saved records only. No browser execution."""
import argparse,json,statistics
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--root',type=Path,required=True)
p.add_argument('--versions',nargs='+',type=int,default=[41,42])
a=p.parse_args()
for v in a.versions:
 f=a.root/f'v{v}'/'audit.json'
 data=json.loads(f.read_text('utf-8-sig'))
 if not data or any(not g or any(len(r)!=7 or r[0]!=i or 'contacts' not in r[2] for i,r in enumerate(g)) for g in data.values()):p.error(f'incomplete or incompatible records in {f}')
 rows=sum(data.values(),[])
 trans=[r for r in rows if 0<r[5]<1]
 shoes=[r for r in rows if 0<r[3]<1]
 depths=[max((x[3] for x in r[2]['contacts'].values()),default=None) for r in trans]
 errors=[e*1000 for r in shoes for h,e in r[4] if h==1 and e is not None]
 print(json.dumps(dict(source=str(f),segments=len(data),frames=len(rows),fullSamples=sum(bool(r[6]) for r in rows),shoeFrames=len(shoes),handFrontFrames=sum('hands-front' in r[2] for r in shoes) if shoes else None,transitionFrames=len(trans),noContactSamples=depths.count(None),bedPenetrationFrames=sum(x>0 for x in depths if x is not None) if any(x is not None for x in depths) else None,peakMM=max((x for x in depths if x is not None),default=None),gripMM=round(statistics.mean(errors),2) if errors else None),ensure_ascii=False))
