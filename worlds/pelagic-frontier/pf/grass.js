/* PELAGIC FRONTIER grass: real blades on every island, bending in the sea wind, dense around the eye and thinning into the
   painted turf. The method is the one CROWNLANDS uses (os/kit/grass.js), fed from this world's own ground.
     PF.buildGrass()   after everything is placed (it leaves bare ground under decks and houses)     PF.updateGrass(dt, camera)
   Blade shaping and view-thickening ideas from Quick_Grass, (c) 2023 simondevyoutube, MIT (lib/licenses/quick-grass.txt). */
(function () {
  'use strict';
  var K = OASIS.Kit, PF = window.PF, T = THREE, TIER = { low: 0.25, medium: 0.55, high: 1, ultra: 1.5 };
  var RINGS = [{ R: 14, per: 150, seg: 4, w: 0.026, from: 0 }, { R: 44, per: 15, seg: 2, w: 0.07, from: 10 }, { R: 130, per: 1.6, seg: 1, w: 0.22, from: 35 }], CELL = 0.8;
  function ss(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function blade(seg, n, seed) {
    var g = new T.InstancedBufferGeometry(), p = [], ix = [], i, r = K.rng(seed), o = new Float32Array(n * 4);
    for (i = 0; i <= seg; i++) { var t = i / seg; if (i === seg) p.push(0, 1, 0); else p.push(-1, t, 0, 1, t, 0); }
    for (i = 0; i < seg; i++) { var a = i * 2; if (i === seg - 1) ix.push(a, a + 1, a + 2); else ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    for (i = 0; i < o.length; i++) o[i] = r();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('aSeed', new T.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g;
  }
  var DECL = ['attribute vec4 aSeed; uniform highp sampler2D uGround; uniform vec4 uArea, uRing, uPush; uniform vec2 uCentre; uniform float uWindT, uGale; varying vec3 vGrass; varying float vGT;',
    'float gH(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y)*a.z); }',
    'float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(gH(i), gH(i + vec2(1,0)), f.x), mix(gH(i + vec2(0,1)), gH(i + vec2(1,1)), f.x), f.y); }'].join('\n');
  var MAIN = ['float S = uRing.x*1.5; vec2 gw = aSeed.xy*S; gw += S*floor((uCentre - gw)/S + .5); vec2 gc = floor(gw*6.); float h1 = gH(gc), h2 = gH(gc + 19.7), h3 = gH(gc + 71.3);',
    'vec2 sz = vec2(textureSize(uGround, 0)), gp2 = (gw - uArea.xy)/uArea.zw*sz - .5; ivec2 gi = ivec2(floor(gp2)); vec2 gf = gp2 - vec2(gi); vec2 A = texelFetch(uGround, gi, 0).rg, B = texelFetch(uGround, gi + ivec2(1,0), 0).rg, C = texelFetch(uGround, gi + ivec2(0,1), 0).rg, D = texelFetch(uGround, gi + ivec2(1,1), 0).rg;',
    'float inA = step(1., gp2.x)*step(1., gp2.y)*step(gp2.x, sz.x - 2.)*step(gp2.y, sz.y - 2.); vec2 g2 = mix(mix(A, B, gf.x), mix(C, D, gf.x), gf.y); float st = uArea.z/sz.x; vec2 sl = vec2(mix(B.x - A.x, D.x - C.x, gf.y), mix(C.x - A.x, D.x - B.x, gf.x))/st;',
    'float t = position.y, gd = distance(gw, cameraPosition.xz), tuft = smoothstep(.40, .72, gN(gw*.55 + 5.3)*.65 + gN(gw*1.6)*.35), big = gN(gw*.07);',
    'float dens = g2.y*mix(.55, 1., tuft), keep = step(h3*.98 + .02, dens)*inA;',
    'float fade = (1. - smoothstep(uRing.x*(.62 + .3*aSeed.z), uRing.x*(.7 + .3*aSeed.z), gd))*(uRing.y > 0. ? smoothstep(uRing.y*(.75 + .25*aSeed.z), uRing.y*(.95 + .25*aSeed.z), gd) : 1.);',
    'float tall = mix(.16, .52, tuft)*mix(.6, 1.25, h1)*mix(.7, 1.25, big)*mix(.55, 1., g2.y)*keep*fade; float ang = h2*6.2832; vec2 side = vec2(cos(ang), sin(ang)), face = vec2(-side.y, side.x), wd = vec2(.82, .57);',
    'float gust = gN(gw*.06 - wd*uWindT*.9); vec2 bend = face*mix(.15, .6, h3) + wd*(.22 + uGale*.7)*(.3 + gust*1.3 + sin(uWindT*(2.2 + h1*1.6) + h2*6.28 + gw.x*.4)*.14);',
    '{ vec2 d = gw - uPush.xy; float l = length(d) + 1e-4, k = 1. - smoothstep(.3, 1.1, l); bend += d/l*k*1.6*uPush.z; tall *= 1. - .5*k*uPush.z; }',
    'float bl = length(bend); vec2 bd = bend/max(bl, 1e-4); float a = min(bl, 1.35)*t, up = tall*t*cos(a*.8), ou = tall*t*sin(a*.8); vec3 gp = vec3(gw.x + bd.x*ou, g2.x + up - .03, gw.y + bd.y*ou);',
    'vec3 toC = normalize(cameraPosition - gp); vec2 cs = normalize(vec2(-toC.z, toC.x) + 1e-4); float edge = 1. - abs(dot(normalize(vec2(toC.x, toC.z) + 1e-4), face)); vec2 sd = normalize(mix(side, cs*sign(dot(cs, side) + 1e-4), edge*.6));',
    'gp.xz += sd*position.x*.5*uRing.z*mix(.7, 1.3, aSeed.w)*(1. - t*t*.85)*step(.001, tall);',
    'vec3 gn = normalize(vec3(-sl.x, 1., -sl.y)); vec3 objectNormal = normalize(gn + vec3(sd.x, 0., sd.y)*position.x*.3 + vec3(bd.x, 0., bd.y)*a*.25);',
    'vGT = t; vec3 tip = mix(vec3(.235,.290,.070), vec3(.420,.360,.150), clamp(step(h2, .22)*.8 + (big - .5)*.7, 0., 1.)); vGrass = mix(vec3(.045,.070,.018), tip, t*t*.7 + t*.3)*mix(.72, 1.18, h1);',
    '#ifdef USE_TANGENT\n vec3 objectTangent = vec3(1., 0., 0.);\n#endif'].join('\n');
  PF.buildGrass = function () {
    var N = Math.round(PF.SIZE / CELL), tiles = [], group = new T.Group(); group.name = 'grass';
    // one small ground picture per island, height and how much grass
    PF.ISLES.concat([{ x: PF.SITES.haven.x, z: PF.SITES.haven.z, r: 95 }]).forEach(function (I) {
      if (I.rock) return; var R = I.r * 1.9, x0 = I.x - R, z0 = I.z - R, n = Math.round(2 * R / CELL), d = new Float32Array(n * n * 2), any = 0;
      for (var j = 0, k = 0; j < n; j++) for (var i = 0; i < n; i++, k += 2) {
        var x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, h = PF.height(x, z), g = 0; d[k] = h;
        if (h > 1.0) { var hx = PF.height(x + 1.3, z) - h, hz = PF.height(x, z + 1.3) - h, sl = Math.hypot(hx, hz) / 1.3; g = ss(1.15, 2.4, h) * (1 - ss(0.5, 0.9, sl)) * Math.min(1, 0.55 + 0.7 * K.fbm2(x * 0.04, z * 0.04, 3)); if (g > 0.02) { var ps = PF.platforms; for (var p = 0; p < ps.length; p++) { var q = ps[p], dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.c - dz * q.s) < q.hw + 0.2 && Math.abs(dx * q.s + dz * q.c) < q.hd + 0.2) { g = 0; break; } } (PF.bare || []).forEach(function (b) { if (Math.hypot(x - b.x, z - b.z) < b.r) g = 0; }); } }
        d[k + 1] = g; if (g > 0.1) any++;
      }
      if (any < 60) return; var tx = new T.DataTexture(d, n, n, T.RGFormat, T.FloatType); tx.internalFormat = 'RG32F'; tx.minFilter = tx.magFilter = T.NearestFilter; tx.generateMipmaps = false; tx.needsUpdate = true;
      tiles.push({ x: I.x, z: I.z, R: R, tex: tx, area: new T.Vector4(x0, z0, n * CELL, n * CELL) });
    });
    if (!tiles.length) return; var q = TIER[(OASIS.settings && OASIS.settings.get && OASIS.settings.get('gfx')) || 'high'] || 1;
    var U = { uGround: { value: tiles[0].tex }, uArea: { value: tiles[0].area }, uPush: { value: new T.Vector4() }, uWindT: { value: 0 }, uGale: { value: 0 }, uSunV: { value: new T.Vector3(0, 1, 0) }, uSunK: { value: new T.Color() } };
    RINGS.forEach(function (R, k) {
      var n = Math.min(150000, Math.round(R.per * q * R.R * R.R * 2.25)), m = new T.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.6, fog: false }), c = { value: new T.Vector2() }, ring = { value: new T.Vector4(R.R, R.from, R.w / Math.sqrt(Math.min(1, Math.max(q, 0.3))), 0) }; m.userData.lin = true;
      m.onBeforeCompile = function (sh) {
        Object.assign(sh.uniforms, U, { uRing: ring, uCentre: c }); sh.vertexShader = DECL + '\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', MAIN).replace('#include <begin_vertex>', 'vec3 transformed = gp;');
        sh.fragmentShader = 'varying vec3 vGrass; varying float vGT; uniform vec3 uSunV, uSunK;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vGrass*mix(.5, 1., smoothstep(0., .6, vGT));').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 vd = normalize(vViewPosition), sd = normalize((viewMatrix*vec4(uSunV, 0.)).xyz); totalEmissiveRadiance += vGrass*uSunK*pow(clamp(dot(vd, -sd), 0., 1.), 4.)*vGT*.45; }');
      }; m.customProgramCacheKey = function () { return 'pf-grass'; };
      var mesh = new T.Mesh(blade(R.seg, n, 97 + k * 31), m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.noSurface = true; mesh.userData.c = c.value; mesh.renderOrder = 1; group.add(mesh);
    });
    PF.scene.add(group); var f = new T.Vector3();
    PF.updateGrass = function (dt, cam, foot) {
      var p = cam.position, best = null, bd = 1e9; tiles.forEach(function (t) { var d = Math.hypot(p.x - t.x, p.z - t.z) - t.R; if (d < bd) { bd = d; best = t; } });
      var on = bd < 90 && p.y > -1.5 && p.y < 120; group.children.forEach(function (m, k) { m.visible = on && bd < RINGS[k].R; }); if (!on) return;
      U.uGround.value = best.tex; U.uArea.value = best.area; U.uWindT.value += dt; U.uGale.value = PF.weather ? PF.weather.k : 0; if (foot) U.uPush.value.set(foot.x, foot.z, 1, 0); else U.uPush.value.z = 0;
      cam.getWorldDirection(f); f.y = 0; if (f.lengthSq() > 1e-6) f.normalize(); group.children.forEach(function (m, k) { m.userData.c.set(p.x + f.x * RINGS[k].R * 0.6, p.z + f.z * RINGS[k].R * 0.6); });
      if (PF.sun) { U.uSunV.value.copy(PF.sun.position).sub(PF.sun.target.position).normalize(); U.uSunK.value.copy(PF.sun.color).multiplyScalar(Math.min(1.4, PF.sun.intensity)); }
    };
    return group;
  };
})();
