# Third-Party Notices & Source Attributions

This repository (`anime-pilot-character-skills`) is licensed under the **MIT License** (see [`LICENSE`](./LICENSE)).
It builds upon and references the following open-source projects, whose original licenses and copyright notices are preserved below.

---

## 1. `andrewtdiz/anime-pilot`
- **Repository**: https://github.com/andrewtdiz/anime-pilot
- **License**: MIT License
- **Copyright**: Copyright (c) 2026 Andrew DiZenzo
- **How it is used / adapted**:
  - `skills/anime-pilot-character-viewer/runtime-templates/player/springs.ts` is directly adapted from `anime-pilot/src/player/springs.ts` (MIT), extended with:
    - `explicitChains?: string[][]` to bind arbitrary model bone naming conventions without renaming.
    - Multi-mesh `Relief` (`Mesh | Mesh[]`) with expanded torso bounds for full collarbone-to-waist heightmap coverage.
    - `avoid?: Limb[]` + `dodge()` live dynamic capsule collision with forward bias for front hair braids over moving shoulders/clavicles/upper arms/bust.
  - `skills/anime-pilot-character-viewer/runtime-templates/world/light.ts` is directly derived from `anime-pilot/src/world/light.ts` (MIT).
  - The 9 baked IK gait clips (`Idle`, `Stroll`, `Walk`, `Trot`, `Jog`, `Run`, `Sprint`, `Jump`, `Idle_Look`), 28mm seamless horizon-fog stage setup, and `NoToneMapping` cel-shading pipeline follow `anime-pilot`'s architecture.

```text
MIT License

Copyright (c) 2026 Andrew DiZenzo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Other Referenced Open-Source Ecosystem Tools (External Dependencies)

These tools are referenced as runtime/CLI dependencies and are not vendored in this repository:

- **Three.js** (https://github.com/mrdoob/three.js) — **MIT License**
- **esbuild** (https://github.com/evanw/esbuild) — **MIT License**
- **Puppeteer / `puppeteer-core`** (https://github.com/puppeteer/puppeteer) — **Apache-2.0 License**
- **FFmpeg** (https://ffmpeg.org/) — **LGPL / GPL** (invoked externally as a system CLI)
- **Blender** (https://www.blender.org/) — **GPL** (invoked externally as a CLI for `.blend`/`.pmx`/`.fbx` model conversion)

## Runtime dependency added in v1.2.0

[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT) provides BVH construction and intersection tests. Install separately via npm. No dependency source or binary is bundled.
