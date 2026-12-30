"""Export a standalone ES module directory without modifying the target project manifest."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
target = parser.parse_args().output
root = Path(__file__).resolve().parents[2]
control = root / "anime-pilot-control"
entry = (control / "examples/interaction.mjs").read_text(encoding="utf8")
files = {}
for skill, names in {"action-ik": ["actions"], "cloth-contact": ["cloth", "quilt"], "qa": ["contact"]}.items():
    for name in names:
        rel = f"anime-pilot-{skill}/runtime-templates/{name}.mjs"
        files[name + ".mjs"] = (root / rel).read_text(encoding="utf8")
        entry = entry.replace("../../" + rel, "./" + name + ".mjs")
if "../../" in entry:
    parser.error("Unexpected relative dependency in interaction.mjs")
files["interaction.mjs"] = entry
files["LICENSE"] = (control / "LICENSE").read_text(encoding="utf8")
if target.exists():
    parser.error("Choose a new output directory to preserve any local changes")
target.mkdir(parents=True)
for name, content in files.items():
    (target / name).write_text(content, encoding="utf8")
print("Exported", target.resolve())
print("In the target project: npm install three@0.174.0 three-mesh-bvh@0.9.2")
