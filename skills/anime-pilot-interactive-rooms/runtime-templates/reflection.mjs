import * as T from "three";
export function createReflections(
  scene,
  ren,
  {
    size = 128,
    near = 0.09,
    far = 38,
    skip = (m) => m.userData.skipReflection,
    activeMs = 10,
    idleMs = 28,
  } = {},
) {
  const make = () =>
    new T.WebGLCubeRenderTarget(size, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  let front = make(),
    back = make(),
    face = 0,
    last = -1e6;
  const cube = new T.CubeCamera(near, far, back);
  cube.coordinateSystem = ren.coordinateSystem;
  cube.updateCoordinateSystem();
  const sampler = { value: front.texture },
    visible = { value: 0 },
    center = { value: new T.Vector3() };
  const stats = {
    faces: 0,
    cycles: 0,
    glass: 0,
    metal: 0,
    leather: 0,
    floor: 0,
  };
  function bind(a, kind) {
    if (!["glass", "metal", "floor", "leather"].includes(kind))
      throw Error("Unknown reflection type");
    stats[kind]++;
    a.envMap = null;
    const previous = a.onBeforeCompile.bind(a),
      key = a.customProgramCacheKey();
    a.customProgramCacheKey = () => key + "dyn55" + kind;
    a.onBeforeCompile = (s, r) => {
      previous(s, r);
      Object.assign(s.uniforms, {
        live55: sampler,
        reflection55: visible,
        origin55: center,
      });
      s.fragmentShader =
        "uniform samplerCube live55;uniform float reflection55;uniform vec3 origin55;\n" +
        s.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
    if(reflection55>0.){
      vec3 d55=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      vec3 hit55=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      float edge55=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      float blur55=clamp(roughnessFactor*5.1,0.5,5.5);
      vec3 env55=textureLod(live55,d55+clamp((hit55-origin55)*.18,vec3(-.48),vec3(.48)),blur55).rgb;
      env55=min(env55,vec3(3.));
      ${kind === "glass" ? "float f55=.24+.56*edge55;outgoingLight=mix(outgoingLight,env55,f55);diffuseColor.a+=.27*edge55;" : kind === "metal" ? "outgoingLight+=env55*mix(vec3(.17),diffuseColor.rgb,.78)*(.78+.22*edge55);" : kind === "leather" ? "outgoingLight+=env55*(.056+.29*edge55)*(1.-.52*roughnessFactor);" : "outgoingLight+=env55*(.065+.39*edge55)*(1.-.6*roughnessFactor);"}
    }
    #include <opaque_fragment>`,
        );
    };
    a.needsUpdate = true;
  }
  const forward = new T.Vector3(),
    target = new T.Vector3(),
    previous = new T.Vector3();
  const ignored = [];
  function hidden() {
    scene.traverseVisible((m) => {
      if (m.isMesh && skip(m, cube.position)) {
        ignored.push(m);
        m.visible = false;
      }
    });
  }
  let activeUntil = 0;

  function update(cam, force = false, changing = false) {
    const now = performance.now();
    cam
      .getWorldPosition(target)
      .addScaledVector(cam.getWorldDirection(forward), 0.32);
    const move = previous.distanceToSquared(target);
    if (move > 0.000004 || changing) activeUntil = now + 125;
    previous.copy(target);
    if (!force && now - last < (now < activeUntil ? activeMs : idleMs)) return;
    if (move > 1.44) face = 0;
    last = now;
    const layer = ren.getActiveCubeFace(),
      level = ren.getActiveMipmapLevel(),
      prev = ren.getRenderTarget(),
      shadow = ren.shadowMap.autoUpdate;
    ren.shadowMap.autoUpdate = false;
    visible.value = 0;
    if (force) face = 0;
    try {
      const count =
        force || stats.cycles === 0
          ? 6
          : Math.min(6 - face, move > 0.1 || changing ? 2 : 1);
      for (let i = 0; i < count; i++) {
        if (face === 0) {
          cam
            .getWorldPosition(cube.position)
            .addScaledVector(cam.getWorldDirection(forward), 0.32);
          cube.updateMatrixWorld(true);
        }
        if (i === 0) hidden();
        back.texture.generateMipmaps = face === 5;
        ren.setRenderTarget(back, face);
        ren.render(scene, cube.children[face]);
        stats.faces++;
        if (++face === 6) {
          face = 0;
          stats.cycles++;
          center.value.copy(cube.position);
          const t = front;
          front = back;
          back = t;
          sampler.value = front.texture;
        }
      }
    } finally {
      for (const m of ignored) m.visible = true;
      ignored.length = 0;
      ren.setRenderTarget(prev, layer, level);
      ren.shadowMap.autoUpdate = shadow;
      visible.value = 1;
    }
  }
  return {
    bind,
    update,
    stats,
    dispose() {
      front.dispose();
      back.dispose();
    },
  };
}
