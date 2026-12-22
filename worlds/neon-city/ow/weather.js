/* =====================================================================================
   NEON CITY · weather: rain that never stops, just changes its mind.
   Rain streaks are one LineSegments draw animated entirely on the GPU (wrapping box around the
   camera, stretched by wind and by how fast you move). Splashes are GPU points. Lightning
   flashes the sky, the fog and the windows, then thunder rolls in at the speed of sound.
   States drift between DRIZZLE, RAIN and STORM. EXPAND: add a state to STATES.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, NC = window.NC;
  var STATES = {
    drizzle: { rain: 0.35, wind: 0.6, fog: 0.0036, flashEvery: 0, amb: 0.35 },
    rain: { rain: 0.75, wind: 1.4, fog: 0.0042, flashEvery: 40, amb: 0.65 },
    storm: { rain: 1.0, wind: 3.2, fog: 0.005, flashEvery: 11, amb: 1.0 }
  };
  NC.Weather = function (scene, stage) {
    var tier = stage.tier, N = tier === 'high' ? 9000 : tier === 'balanced' ? 5500 : 2600, B = 46, H = 30;
    var pos = new Float32Array(N * 2 * 3), seed = new Float32Array(N * 2 * 4);
    for (var i = 0; i < N; i++) {
      var a = Math.random(), b = Math.random(), c = Math.random(), s = Math.random();
      for (var e = 0; e < 2; e++) { var k = i * 2 + e; seed[k * 4] = a; seed[k * 4 + 1] = b; seed[k * 4 + 2] = c; seed[k * 4 + 3] = e + s * 0.5; }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    var U = { uTime: NC.U.time, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(0.6, 0.2) }, uAmt: NC.U.rain, uTint: NC.U.fogLow, uFlash: NC.U.flash };
    var mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: [
        'attribute vec4 aSeed; uniform float uTime, uAmt; uniform vec3 uCam, uVel; uniform vec2 uWind; varying float vA;',
        'void main(){ float B = ' + B.toFixed(1) + ', H = ' + H.toFixed(1) + '; float sp = 22.0 + aSeed.w*8.0;',
        ' vec3 p; p.x = uCam.x + mod(aSeed.x*B - uCam.x + uWind.x*uTime*0.0, B) - B*0.5; p.z = uCam.z + mod(aSeed.z*B - uCam.z, B) - B*0.5;',
        ' p.y = uCam.y - 8.0 + mod(aSeed.y*H - uTime*sp, H);',
        ' vec3 v = vec3(uWind.x, -sp, uWind.y) - uVel; float len = 0.045 + 0.02*aSeed.w; float e = floor(aSeed.w);',
        ' vec3 wp = p + v * len * e;',
        ' float d = length(wp - uCam); vA = smoothstep(0.6, 2.5, d) * smoothstep(B*0.5, 6.0, d) * step(aSeed.x, uAmt) * (0.5 + 0.5*e);',
        ' gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }'
      ].join('\n'),
      fragmentShader: 'uniform vec3 uTint; uniform float uFlash; varying float vA; void main(){ gl_FragColor = vec4((vec3(0.45,0.55,0.75) + uTint*0.6) * vA * (0.1 + uFlash*1.5), 1.0); }'
    });
    var rain = new THREE.LineSegments(g, mat); rain.frustumCulled = false; rain.renderOrder = 8; scene.add(rain);
    NC.hideInReflection(rain);

    // splashes
    var SN = tier === 'low' ? 300 : 900, sp = new Float32Array(SN * 3), ss = new Float32Array(SN * 2);
    for (var j = 0; j < SN; j++) { ss[j * 2] = Math.random(); ss[j * 2 + 1] = Math.random(); }
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(ss, 2));
    var smat = new THREE.ShaderMaterial({
      uniforms: { uTime: NC.U.time, uCam: U.uCam, uAmt: NC.U.rain, map: { value: K.glowTex() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: [
        'attribute vec2 aS; uniform float uTime, uAmt; uniform vec3 uCam; varying float vA;',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }',
        'void main(){ float t = uTime*2.2 + aS.x*10.0; float cyc = floor(t); float ph = fract(t);',
        ' vec2 r = vec2(h(vec2(cyc, aS.y)), h(vec2(aS.y, cyc+3.0))) - 0.5; vec3 p = vec3(uCam.x + r.x*36.0, 0.0, uCam.z + r.y*36.0);',
        ' vec2 lp = mod(p.xz + ' + NC.C.ORIG.toFixed(1) + ', 80.0); vec2 dr = min(lp, 80.0-lp); p.y = (dr.x > 8.0 && dr.y > 8.0) ? 0.26 : 0.06;',
        ' vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = min(22.0, (0.4 + ph*2.2) * 40.0 / max(1.0, -mv.z)); vA = (1.0 - ph) * step(aS.y, uAmt);',
        ' gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: 'uniform sampler2D map; varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float ring = smoothstep(0.5, 0.35, length(c))*smoothstep(0.2, 0.38, length(c)); gl_FragColor = vec4(vec3(0.5,0.6,0.85)*ring*vA*0.16, 1.0); }'
    });
    var spl = new THREE.Points(sg, smat); spl.frustumCulled = false; scene.add(spl); NC.hideInReflection(spl);

    // steam from manholes and the noodle stall
    var steam = K.Particles(scene, 400, { normal: true });
    var vents = [];
    for (var v = 0; v < 26; v++) { var kx = Math.floor(Math.random() * (NC.C.N + 1)), z = NC.blockCenter(Math.floor(Math.random() * NC.C.N)) + (Math.random() - 0.5) * 30; vents.push(Math.random() < 0.5 ? new THREE.Vector3(NC.roadLine(kx) + 3, 0, z) : new THREE.Vector3(z, 0, NC.roadLine(kx) - 3)); }
    NC.vents = vents;

    // sound beds
    var rainLoop = K.audio.loop({ type: 'highpass', freq: 1800, vol: 0.32, q: 0.3 });
    var rumble = K.audio.loop({ type: 'lowpass', freq: 180, vol: 0.4 });
    var windLoop = K.audio.loop({ type: 'bandpass', freq: 500, vol: 0.18, q: 0.8, lfo: 0.13 });

    var state = 'rain', target = STATES.rain, cur = { rain: 0.75, wind: 1.4, fog: 0.0042 }, nextChange = 60, nextFlash = 15, flashT = -1, steamT = 0, camPrev = new THREE.Vector3(), lastVel = new THREE.Vector3();
    var W = {
      get state() { return state; },
      set: function (s) { if (STATES[s]) { state = s; target = STATES[s]; nextChange = 90 + Math.random() * 120; if (W.onChange) W.onChange(s); } },
      update: function (dt, t, cam, shelter) {
        nextChange -= dt; if (nextChange < 0) W.set(['drizzle', 'rain', 'rain', 'storm'][Math.floor(Math.random() * 4)]);
        cur.rain = K.damp(cur.rain, target.rain * (shelter ? 0.15 : 1), 0.4, dt); cur.wind = K.damp(cur.wind, target.wind, 0.3, dt); cur.fog = K.damp(cur.fog, target.fog, 0.2, dt);
        NC.U.rain.value = cur.rain; NC.U.fogDen.value = cur.fog;
        U.uCam.value.copy(cam.position);
        lastVel.subVectors(cam.position, camPrev).divideScalar(Math.max(dt, 1e-3)); camPrev.copy(cam.position);
        if (lastVel.lengthSq() > 900) lastVel.set(0, 0, 0);
        U.uVel.value.lerp(lastVel, Math.min(1, dt * 6));
        U.uWind.value.set(Math.cos(t * 0.05) * cur.wind * 2.5, Math.sin(t * 0.04) * cur.wind * 1.5);
        // lightning: double flash, thunder delayed by distance
        if (target.flashEvery) { nextFlash -= dt; if (nextFlash < 0) { flashT = 0; nextFlash = target.flashEvery * (0.5 + Math.random()); var dist = 300 + Math.random() * 1500; setTimeout(function () { K.audio.noise(3.2, { vol: 0.55 * (1 - dist / 2200), freq: 260, slide: 40, bus: 'amb' }); K.audio.tone(42, 2.6, { vol: 0.25, slide: 28, bus: 'amb' }); }, dist / 343 * 1000); } }
        if (flashT >= 0) { flashT += dt; var f = Math.max(0, Math.exp(-flashT * 9) + (flashT > 0.18 ? Math.exp(-(flashT - 0.18) * 7) * 0.7 : 0)); NC.U.flash.value = f; if (flashT > 1.5) { flashT = -1; NC.U.flash.value = 0; } }
        // steam
        steamT += dt; if (steamT > 0.06) { steamT = 0; vents.forEach(function (p) { if (p.distanceToSquared(cam.position) < 8000 && Math.random() < 0.5) steam.spawn(p.x + (Math.random() - 0.5), 0.1, p.z + (Math.random() - 0.5), U.uWind.value.x * 0.3, 1.2 + Math.random(), U.uWind.value.y * 0.3, 0x2a2a3a, 3.5, 1.4 + Math.random(), -0.15, 0.4); }); if (NC.stallPos && Math.random() < 0.6) steam.spawn(NC.stallPos.x, 2.4, NC.stallPos.z, 0, 0.8, 0, 0x332a30, 3, 0.9, -0.1, 0.5); }
        steam.update(dt, stage.height * 0.9);
        rainLoop.set(0.3 + cur.rain * (shelter ? 0.4 : 1), shelter ? 900 : 1800); rumble.set(0.6); windLoop.set(cur.wind * 0.35, 400 + cur.wind * 120);
        return cur;
      }
    };
    return W;
  };
})();
