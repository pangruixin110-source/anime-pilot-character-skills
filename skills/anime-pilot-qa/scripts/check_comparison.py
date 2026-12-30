"""Read-only verification of PilotRooms comparison artifacts. Requires Pillow."""
import argparse
import hashlib
import json
import math
import statistics
from pathlib import Path



def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def positive(x):
    return type(x) in (int, float) and math.isfinite(x) and x > 0


def check_render(data, version):
    require(str(data["v"]) == str(version) and data["gl"] == 0 and
            data["errors"] == [] and positive(data["frames"]) and
            positive(data["mem"]["textures"]), f"V{version}: invalid WebGL capture")


def check_runs(data):
    require(data["errors"] == [] and data["gpu"], "benchmark errors or missing GPU")
    runs = data["runs"]
    expected = {(w, h, t) for w, h in [(2560, 1440), (3840, 2160)]
                for t in ("白天", "黄昏", "夜间")}
    keys = {(r["width"], r["height"], r["period"]) for r in runs}
    require(len(runs) == 6 and keys == expected, "missing or duplicate test case")
    for r in runs:
        require(all(positive(r[k]) for k in ("fps", "p95", "interval")), "invalid timing")
    return {"fps": round(statistics.mean(r["fps"] for r in runs), 2),
            "reflection_ms": round(statistics.mean(r["interval"] for r in runs), 2),
            "above_60_observed": any(r["fps"] > 61 for r in runs)}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def audit(root, base, candidate):
    require(base != candidate and min(base, candidate) > 0, "invalid version pair")
    from PIL import Image, ImageStat
    folder = root / f"stage{candidate}"
    views = read(folder / "views.json")
    require(views and views == read(root / f"stage{base}" / "views.json"), "camera mismatch")
    report = {}
    devices = set()
    for v in (base, candidate):
        q = folder / f"q{v}"
        check_render(read(q / "result.json"), v)
        for key in views:
            require(key.isidentifier(), "invalid camera key")
            for suffix in ("", "dusk", "night"):
                path = q / f"{key}{suffix}.jpg"
                with Image.open(path) as im:
                    require(im.size == (1200, 675) and ImageStat.Stat(im.convert("L")).stddev[0] > 1,
                            f"invalid or blank image: {path}")
        cold = read(folder / f"cold{v}.json")
        require(cold["errors"] == [] and positive(cold["result"]["start"]), "cold start failed")
        item = {"cold_ms": round(cold["result"]["start"], 1)}
        for mode in ("result", "court"):
            data = read(folder / f"{mode}{v}.json")
            item[mode] = check_runs(data)
            devices.add(data["gpu"])
        bundle = root / f"stage{v}" / "app.js"
        public = root / "public" / "bedroom-r0014" / f"preview{v}.js"
        require(bundle.stat().st_size > 0 and digest(bundle) == digest(public), "bundle mismatch")
        item["sha256"] = digest(bundle)
        report[v] = item
    require(len(devices) == 1, "different GPUs")
    return {"gpu": devices.pop(), "pairs": len(views)*3, "versions": report}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("base", type=int)
    parser.add_argument("candidate", type=int)
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.project, args.base, args.candidate), indent=2))
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"FAIL: {error}\n")
