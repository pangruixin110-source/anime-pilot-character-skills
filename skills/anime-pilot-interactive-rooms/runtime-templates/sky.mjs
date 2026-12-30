import * as T from "three";
export function skyDome(env, phase, rotation, sunDirection) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      pano: { value: env },
      phase,
      sunDirection,
      rotation: { value: rotation },
    },
    vertexShader:
      "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform sampler2D pano;uniform vec3 sunDirection;uniform float rotation;uniform float phase;varying vec3 dir;
 void main(){vec3 v=normalize(dir);vec2 st=vec2(fract(atan(v.z,v.x)*.15915494+.5-rotation*.15915494),.5+asin(clamp(v.y,-1.,1.))*.31831);
 vec3 c=texture2D(pano,st).rgb;float t=min(phase,1.);float n=max(phase-1.,0.);
 c*=mix(vec3(.52,.57,.62),vec3(.46,.21,.092),t);
 c=mix(c,min(c,vec3(1.))*vec3(.033,.066,.15),n);
 float sun72=pow(max(dot(v,normalize(sunDirection)),0.),12.);
 float layer72=.13*exp(-abs(v.y)*7.);
 c=mix(c,mix(vec3(.39,.5,.6),vec3(.48,.28,.16),t)+sun72*vec3(.52,.33,.14),layer72*(1.-n));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(1, 48, 24), material);
  sky.name = "PilotSky";
  sky.renderOrder = -8;
  sky.frustumCulled = false;
  sky.raycast = () => {};
  sky.onBeforeRender = (_, s, c) => {
    c.getWorldPosition(sky.position);
    sky.scale.setScalar(c.far * 0.85);
    sky.updateMatrixWorld(true);
  };
  return sky;
}
