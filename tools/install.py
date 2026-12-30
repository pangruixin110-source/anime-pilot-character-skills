"""Install the registered suite, saving replaced directories outside skills/."""
import argparse, json, os, shutil, tempfile
from pathlib import Path

src=Path(__file__).resolve().parents[1]/"skills"
master="anime-pilot-control"
registry=json.loads((src/master/"registry.json").read_text(encoding="utf8"))
names=[master,*registry.values()]
if len(set(names))!=len(names) or set(names)!={p.name for p in src.glob("anime-pilot-*")}:
    raise SystemExit("Registry mismatch")
for name in names:
    if "name: "+name not in (src/name/"SKILL.md").read_text(encoding="utf-8-sig").splitlines()[:6]:
        raise SystemExit("Invalid skill: "+name)
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--home",type=Path,default=Path(os.getenv("CODEX_HOME") or Path.home()/".codex"))
p.add_argument("--upgrade",action="store_true",help="Back up and replace matching skill folders")
p.add_argument("--check",action="store_true",help="Inspect only")
args=p.parse_args()
home=args.home.expanduser().resolve()
dest=home/"skills"
if dest.resolve()==src or src in dest.resolve().parents or dest.is_symlink():
    raise SystemExit("Choose a separate Codex home")
existing=[]
for name in names:
    folder=dest/name
    if folder.is_symlink() or (folder.exists() and (not folder.is_dir() or folder.resolve()!=folder)):
        raise SystemExit("Unexpected path: "+str(folder))
    if folder.exists(): existing.append(name)
print("Target",dest,"Existing",existing)
if args.check: raise SystemExit(0)
if existing and not args.upgrade: raise SystemExit("Use --upgrade after reviewing existing skills")
dest.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory(dir=home) as tmp:
    for name in names:
        shutil.copytree(src/name,Path(tmp)/name,ignore=shutil.ignore_patterns("__pycache__","*.pyc","node_modules"))
    backup=Path(tempfile.mkdtemp(prefix="pilot-backup-",dir=home)) if existing else None
    if backup: print("Backup",backup)
    moved=[]
    installed=[]
    try:
        for name in existing:
            (dest/name).rename(backup/name)
            moved.append(name)
        for name in names:
            (Path(tmp)/name).rename(dest/name)
            installed.append(name)
    except BaseException:
        for name in reversed(installed): (dest/name).rename(Path(tmp)/name)
        for name in reversed(moved): (backup/name).rename(dest/name)
        raise
print("Installed",len(names),"skills")
