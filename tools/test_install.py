"""Run an isolated first install and upgrade, including the old-version backup."""
import subprocess,sys,tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    target=Path(tmp)
    install=[sys.executable,"-X","utf8",str(root/"tools/install.py"),"--home",tmp]
    subprocess.run(install,check=True)
    control=target/"skills/anime-pilot-control"
    marker=control/"local.txt"
    marker.write_text("custom")
    assert subprocess.run(install,capture_output=True).returncode!=0 and marker.exists()
    subprocess.run(install+["--upgrade"],check=True)
    old=next(target.glob("pilot-backup-*/anime-pilot-control"))
    assert (old/"local.txt").read_text()=="custom" and not marker.exists()
    subprocess.run([sys.executable,str(control/"scripts/control.py"),"--project",tmp,"action","cloth","qa"],check=True)
    control.rename(target/"new-control")
    old.rename(control)
    assert marker.read_text()=="custom"
    export=[sys.executable,str(control/"scripts/export_runtime.py"),str(target/"runtime")]
    subprocess.run(export,check=True)
    assert subprocess.run(export,capture_output=True).returncode!=0
    assert len(list((target/"runtime").glob("*.mjs")))==14
    assert (target/"runtime/render.mjs").exists()
