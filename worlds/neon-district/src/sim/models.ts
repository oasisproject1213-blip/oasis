/* Instanced NPC vehicles share one material: paint tinted per instance, glass,
   baked head/tail lamps whose brake glow is a per-instance attribute, city-lit. */
namespace ND {
  export function npcMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G } as any,
      vertexShader: `
attribute vec3 aAlb; attribute float aPaint; attribute vec3 aEm; attribute float aTail;
attribute vec3 aTint; attribute float aBrake; attribute float aBlink;
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
uniform float uTime;
void main(){
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.);
  vWP = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vAlb = mix(aAlb, aTint, aPaint);
  float tail = aTail * (1. + aBrake*2.6);
  float bl = aBlink > .5 ? step(.5, fract(uTime*1.1 + aBlink)) : 1.;
  vEm = aEm * mix(1., tail, step(.5, aTail)) * bl;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + GLSL_LIGHT + `
varying vec3 vN; varying vec3 vWP; varying vec3 vAlb; varying vec3 vEm;
void main(){
  vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vWP);
  vec3 cl = cityLight(vWP.xz) * exp(-max(vWP.y - 1., 0.)/20.);
  vec3 amb = mix(vec3(.05,.05,.09), vec3(.55,.58,.64), uDay) + vec3(.03,.02,.05)*max(n.y,0.);
  vec3 diff = vAlb * (amb + cl*1.3 + headLight(vWP, n) + mix(vec3(.12,.14,.24)*max(dot(n,uMoonDir),0.), vec3(1.4,1.3,1.1)*max(dot(n,uSunDir),0.), uDay));
  vec3 R = reflect(-V, n);
  float fr = .04 + .96*pow(1. - max(dot(n, V), 0.), 5.);
  vec3 env = mix(uHorizon*1.6 + cl*.8, uSkyTop*3., smoothstep(-.2, .7, R.y));
  vec3 col = diff + env * fr * .9 + vEm;
  gl_FragColor = vec4(applyFog(col, vWP, cameraPosition), 1.);
}`
    });
  }

  /** lofted NPC car body + glass + baked lamps; kind 0 sedan, 1 van, 2 cab, 3 flying spinner */
  export function npcGeometry(kind: number): THREE.BufferGeometry {
    const parts: { g: THREE.BufferGeometry; alb: number[]; paint: number; em: number[]; tail: number; blink?: number }[] = [];
    const L = kind === 1 ? 4.8 : kind === 3 ? 5.2 : 4.5;
    const body: LoftSpec = kind === 1
      ? { z0: -L / 2, z1: L / 2, n: 4.5, tumble: 0.08, sections: 18, ring: 16, hw: [[0, 0.9], [0.1, 0.95], [0.9, 0.95], [1, 0.85]], top: [[0, 1.9], [0.15, 2.0], [0.75, 2.0], [0.9, 1.5], [1, 1.0]], bot: [[0, 0.35], [0.5, 0.3], [1, 0.35]], arches: [{ z: 1.5, y: 0.34, r: 0.42 }, { z: -1.5, y: 0.34, r: 0.42 }] }
      : kind === 3
      ? { z0: -L / 2, z1: L / 2, n: 2.6, tumble: 0.25, sections: 20, ring: 16, hw: [[0, 0.6], [0.2, 1.05], [0.6, 1.1], [0.9, 0.8], [1, 0.4]], top: [[0, 0.9], [0.3, 1.2], [0.6, 1.4], [0.85, 1.0], [1, 0.6]], bot: [[0, 0.5], [0.5, 0.2], [1, 0.45]] }
      : { z0: -L / 2, z1: L / 2, n: 3.0, tumble: 0.15, sections: 20, ring: 16, hw: [[0, 0.82], [0.1, 0.9], [0.5, 0.92], [0.9, 0.88], [1, 0.7]], top: [[0, 0.85], [0.1, 0.95], [0.7, 0.9], [0.92, 0.72], [1, 0.55]], bot: [[0, 0.32], [0.5, 0.25], [1, 0.32]], arches: [{ z: 1.35, y: 0.33, r: 0.42 }, { z: -1.35, y: 0.33, r: 0.42 }] };
    parts.push({ g: loft(body), alb: [1, 1, 1], paint: 1, em: [0, 0, 0], tail: 0 });
    if (kind !== 1) {
      const cab: LoftSpec = { z0: kind === 3 ? -1.2 : -1.3, z1: kind === 3 ? 1.6 : 0.9, n: 2.6, tumble: 0.3, sections: 12, ring: 14, hw: [[0, 0.6], [0.5, 0.75], [1, 0.6]], top: [[0, 0.95], [0.3, 1.38], [0.7, 1.38], [1, 0.9]], bot: [[0, 0.8], [1, 0.8]] };
      if (kind === 3) { cab.top = [[0, 1.2], [0.4, 1.75], [0.8, 1.6], [1, 1.2]]; cab.bot = [[0, 1.0], [1, 1.0]]; }
      parts.push({ g: loft(cab), alb: [0.02, 0.025, 0.04], paint: 0, em: [0, 0, 0], tail: 0 });
    } else {
      const win = new THREE.BoxGeometry(1.86, 0.5, 0.05); win.translate(0, 1.55, L / 2 - 0.62); win.rotateX(0); parts.push({ g: win, alb: [0.02, 0.025, 0.04], paint: 0, em: [0.05, 0.08, 0.12], tail: 0 });
    }
    // lamps
    const lamp = (w: number, h: number, x: number, y: number, z: number, em: number[], tail: number, blink = 0) => { const b = new THREE.BoxGeometry(w, h, 0.06); b.translate(x, y, z); parts.push({ g: b, alb: [0, 0, 0], paint: 0, em, tail, blink }); };
    if (kind === 3) {
      lamp(1.4, 0.06, 0, 0.6, L / 2 - 0.05, [3, 3, 3.3], 0); lamp(1.6, 0.1, 0, 0.75, -L / 2 + 0.05, [2.2, 0.1, 0.2], 1);
      const under = new THREE.BoxGeometry(1.4, 0.04, 3.2); under.translate(0, 0.18, 0); parts.push({ g: under, alb: [0, 0, 0], paint: 0, em: [0.3, 1.6, 2.6], tail: 0 });
      lamp(0.1, 0.1, 1.05, 0.9, 0, [3, 0.2, 0.2], 0, 0.3); lamp(0.1, 0.1, -1.05, 0.9, 0, [0.2, 3, 0.6], 0, 0.8);
    } else {
      const fy = kind === 1 ? 0.75 : 0.62, ry = kind === 1 ? 0.9 : 0.78;
      for (const s of [-1, 1]) { lamp(0.34, 0.09, s * 0.62, fy, L / 2 + 0.01, [3, 3, 3.2], 0); lamp(0.36, 0.1, s * 0.6, ry, -L / 2 - 0.01, [1.6, 0.06, 0.1], 1); }
      if (kind === 2) { const sign = new THREE.BoxGeometry(0.8, 0.22, 0.3); sign.translate(0, 1.52, -0.2); parts.push({ g: sign, alb: [0, 0, 0], paint: 0, em: [2.6, 1.6, 0.1], tail: 0 }); }
    }
    // wheels (dark discs)
    if (kind !== 3) for (const z of kind === 1 ? [1.5, -1.5] : [1.35, -1.35]) for (const s of [-1, 1]) { const w = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12); w.rotateZ(Math.PI / 2); w.translate(s * 0.8, 0.33, z); parts.push({ g: w, alb: [0.02, 0.02, 0.02], paint: 0, em: [0, 0, 0], tail: 0 }); }
    // merge (non-indexed)
    const gb = new GeoBuilder().attr('aAlb', 3).attr('aPaint', 1).attr('aEm', 3).attr('aTail', 1).attr('aBlink', 1);
    for (const p of parts) {
      const g = p.g.index ? p.g.toNonIndexed() : p.g;
      const pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
      gb.set('aAlb', ...p.alb).set('aPaint', p.paint).set('aEm', ...p.em).set('aTail', p.tail).set('aBlink', p.blink || 0);
      for (let i = 0; i < pos.count; i++) gb.vert(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), 0, 0);
      p.g.dispose(); if (g !== p.g) g.dispose();
    }
    return gb.build();
  }
}
