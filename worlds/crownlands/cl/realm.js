/* =====================================================================================
   CROWNLANDS · the realm: ties the sky (sky.js), the land (land.js) and the places (town.js) together and runs
   the day / night cycle and the weather.
     CL.sky      { t, night 0..1, hour }      CL.weather { state, wet, cloud }      CL.setWeather('rain')
   One day lasts 12 minutes. All light is linear; the kit's grade pass does the display curve (uGamma 2.2).
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, CL = window.CL, ML = CL.ML, V3 = THREE.Vector3, ss = CL.ss, FOGX = CL.FOGX;

  CL.buildRealm = function (ctx) {
    var scene = ctx.scene, stage = ctx.stage, tier = stage.tier, realm = {}; CL.scene = scene;
    var hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a3a28, .25); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xffffff, 3); scene.add(sun); scene.add(sun.target); CL.sun = sun;
    if (stage.renderer.shadowMap.enabled) { sun.castShadow = true; var sm = tier === 'high' ? 4096 : tier === 'balanced' ? 2048 : 1024, sc = sun.shadow.camera, R = tier === 'high' ? 62 : 48; sun.shadow.mapSize.set(sm, sm); sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .045; realm.shadowR = R; }
    CL.openLand();
    scene.fog = new THREE.FogExp2(0xb8c8d8, .0004);
    var sky = CL.Sky(scene, stage.renderer), town = CL.Towns(scene); CL.wheat = town.wheat; var blocks = CL.blocks = CL.Blocks(scene); CL.designs(blocks); CL.Props.define(blocks); CL.City(scene, blocks); if (CL.Villages) CL.Villages(scene, blocks); if (CL.Wonders) CL.Wonders(scene, blocks); CL.Sites(scene); blocks.done(); CL.Glass.done(scene);
    var land = CL.Land(scene, stage.renderer, sky, sun), fires = CL.Fires(scene); realm.land = land; realm.ready = land.ready;
    // trees finish decoding while the loading screen is still up, so nothing pops in or hitches later
    var prep = stage.prepare; stage.prepare = function (a, b) { stage.busy = true; return Promise.all([land.ready, ML.packed.ready, CL.Props.packed.ready]).then(null, function (e) { console.error(e); }).then(function () { return prep(a, b); }); };
    CL.fx = K.Particles(scene, tier === 'low' ? 600 : 1600); CL.dust = K.Particles(scene, 700, { normal: true }); CL.birds = CL.Royal.birds(scene);

    var DAY = 720, skyS = CL.sky = { t: DAY * .1, night: 0, get hour() { return (skyS.t / DAY * 24 + 6) % 24; } };
    var sunDir = new V3(), real = new V3(), fogC = new THREE.Color(), WX = CL.weather = { state: 'clear', next: 150, wet: 0, cloud: .1, flash: 0, bolt: 0 }, air = null, airAt = -9;
    CL.weatherWet = 0; CL.windU = { value: 0 }; CL.gustU = { value: 0 };
    var RN = tier === 'low' ? 1400 : 3200, rpos = new Float32Array(RN * 6), rseed = new Float32Array(RN * 6);
    for (var ri = 0; ri < RN; ri++) { var sx = Math.random(), sy = Math.random(), sz = Math.random(); for (var e2 = 0; e2 < 2; e2++) { rseed[ri * 6 + e2 * 3] = sx; rseed[ri * 6 + e2 * 3 + 1] = sy; rseed[ri * 6 + e2 * 3 + 2] = sz; rpos[ri * 6 + e2 * 3 + 1] = e2; } }
    var rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rgeo.setAttribute('aSeed', new THREE.BufferAttribute(rseed, 3));
    var rainU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uWet: { value: 0 }, uCol: { value: new THREE.Vector3(0.7, 0.75, 0.85) } };
    var rain = new THREE.LineSegments(rgeo, new THREE.ShaderMaterial({
      uniforms: rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'attribute vec3 aSeed; uniform vec3 uCam; uniform float uTime; varying float vA;' +
        'void main(){ vec3 b = vec3(36.0, 24.0, 36.0); vec3 o = aSeed*b; o.y = mod(o.y - uTime*(17.0+aSeed.x*5.0), b.y);' +
        ' vec3 w = uCam + vec3(mod(o.x - uCam.x, b.x) - b.x*0.5, o.y - b.y*0.45, mod(o.z - uCam.z, b.z) - b.z*0.5);' +
        ' w += vec3(0.9, 0.55 + aSeed.z*0.25, 0.45)*position.y; vA = step(aSeed.y, 0.999)*(0.25 + position.y*0.75);' +
        ' gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); }',
      fragmentShader: 'uniform float uWet; uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA*uWet*0.33); }'
    }));
    rain.frustumCulled = false; rain.renderOrder = 5; rain.visible = false; scene.add(rain);
    function pickWeather() { var U = OASIS.universe, m = U && U.mods ? U.mods('crownlands') : null, r = Math.random(); WX.state = r < .5 ? 'clear' : r < .75 ? 'overcast' : 'rain'; if (m && m.weather) WX.state = /storm|rain/.test(m.weather) ? 'rain' : /fog|snow/.test(m.weather) ? 'overcast' : 'clear'; WX.next = 240 + Math.random() * 180; }
    CL.setWeather = function (st) { WX.state = st; WX.next = 300; };
    CL.setTime = function (h) { skyS.t = ((h - 6 + 24) % 24) / 24 * DAY; airAt = -9; };
    /* light colours from the same atmosphere the sky is painted with */
    function breathe(t, el, night, cloud, wet) {
      if (air && t - airAt < .4 && !WX.flash) return air; airAt = t; var d = real, mn = new V3(-d.x, Math.abs(d.y) + .2, d.z).normalize(), T = CL.sunTint(Math.max(d.y, -.02)), side = new V3(-d.z, .05, d.x).normalize(), to = new V3(d.x, .06, d.z).normalize(), away = new V3(-d.x, .08, -d.z).normalize(), up = new V3(0, 1, 0);
      function sk(v) { var a = CL.atmo(v, d), m = CL.atmo(v, mn, [.55, .72, 1]); return a.map(function (x, i) { return x + (m[i] * .034 + [.0022, .0034, .0075][i]) * night; }); }
      var z = sk(up), h = sk(side), s = sk(to), b = sk(away); air = { T: T, zen: z, hor: h.map(function (x, i) { return x * .6 + b[i] * .4; }), glow: s }; return air;
    }
    function lum(c) { return c[0] * .3 + c[1] * .55 + c[2] * .15; }
    realm.update = function (dt, t, focus, camera) {
      skyS.t = (skyS.t + dt) % DAY; WX.next -= dt; if (WX.next <= 0) pickWeather();
      var wT = WX.state === 'rain' ? 1 : 0, cT = WX.state === 'rain' ? 1 : WX.state === 'overcast' ? .62 : .12;
      WX.wet += (wT - WX.wet) * Math.min(1, dt * .07); WX.cloud += (cT - WX.cloud) * Math.min(1, dt * .09); var wet = CL.weatherWet = WX.wet, cloud = WX.cloud;
      ML.U.uWet.value = wet; ML.U.uTime.value = t; CL.windU.value = t; var gust = CL.gustU.value = .25 + Math.max(0, Math.sin(t * .31) * Math.sin(t * .13)) * .6 + wet * .9;
      if (K.Wind) { K.Wind.strength = .45 + wet * .9 + cloud * .2; K.Wind.gust = Math.min(1, gust); }
      WX.flash = Math.max(0, WX.flash - dt * 3.2); if (wet > .7 && Math.random() < dt * .035) { WX.flash = 1; WX.bolt = .6 + Math.random() * 2.2; }
      if (WX.bolt > 0) { WX.bolt -= dt; if (WX.bolt <= 0) { WX.bolt = 0; if (K.audio) { K.audio.noise(3.2, { vol: .32, type: 'lowpass', freq: 420, slide: 60, bus: 'amb' }); K.audio.tone(48, 2.4, { type: 'sine', vol: .12, slide: 30, bus: 'amb' }); } } }
      var ph = skyS.t / DAY * Math.PI * 2, el = Math.sin(ph); real.set(Math.cos(ph) * .86, el, -.42 - .12 * Math.cos(ph)).normalize(); var night = skyS.night = ss(.03, -.14, real.y), A = breathe(t, el, night, cloud, wet), lamp = ML.U.uLamp.value = ss(.16, -.02, real.y - cloud * .10);
      // by day the sun, after dusk the moon: one shadow-casting light that swaps while both are dim
      var moonUp = real.y < -.045, k = moonUp ? ss(-.045, -.16, real.y) : ss(-.045, .05, real.y); if (moonUp) sunDir.set(-real.x, Math.abs(real.y) + .2, real.z).normalize(); else sunDir.set(real.x, Math.max(real.y, .035), real.z).normalize();
      var shade = 1 - cloud * .50 - wet * .30, I = moonUp ? .27 : 3.1; if (moonUp) sun.color.setRGB(.56, .72, 1); else sun.color.setRGB(A.T[0], A.T[1], A.T[2]); sun.intensity = I * k * shade;
      var tw = Math.max(night, ss(.10, -.03, real.y)), dayK = .95 - night * .45, amb = A.zen.map(function (z, i) { return z * .55 + A.hor[i] * .45; }), g = lum(amb), dk = cloud > .3 ? (cloud - .3) / .7 : 0; hemi.color.setRGB(amb[0] * dayK * 1.08 + .022 + tw * .026 + WX.flash, amb[1] * dayK * .95 + .025 + tw * .034 + WX.flash, amb[2] * dayK + .034 + tw * .055 + WX.flash); hemi.groundColor.setRGB(g * .64 * dayK + .010 + tw * .010, g * .50 * dayK + .010 + tw * .011, g * .40 * dayK + .010 + tw * .014); hemi.intensity = .95;  CL.embU.value = 1 - night * .5;
      var R2 = realm.shadowR || 60, f2 = 14, fx = focus.x, fz = focus.z; { camera.getWorldDirection(tmp); fx += tmp.x * R2 * .42; fz += tmp.z * R2 * .42; } sun.target.position.set(fx, focus.y, fz); if (sun.shadow) { var tx = 2 * R2 / sun.shadow.mapSize.x; lk.lookAt(sunDir, zero, upV); v1.set(fx, focus.y, fz).applyMatrix4(li.copy(lk).invert()); v1.x = Math.round(v1.x / tx) * tx; v1.y = Math.round(v1.y / tx) * tx; sun.target.position.copy(v1.applyMatrix4(lk)); } sun.position.copy(sun.target.position).addScaledVector(sunDir, 220); sun.target.updateMatrixWorld(); CL.shade.set(sun.target.position, sunDir, R2);
      var hz = A.hor.map(function (h, i) { return h + (g * [.95, 1, 1.06][i] * .95 - h) * dk * .75 + WX.flash * .25; }), gl = A.glow; fogC.setRGB(hz[0], hz[1], hz[2]); scene.fog.color.copy(fogC); scene.fog.density = .00030 + cloud * .00016 + wet * .0011;
      FOGX.sun.x = sunDir.x; FOGX.sun.y = sunDir.y; FOGX.sun.z = sunDir.z; var gk = 1 - dk * .8; FOGX.sunCol.x = Math.min(2.2, hz[0] + (gl[0] - hz[0]) * gk); FOGX.sunCol.y = Math.min(2.2, hz[1] + (gl[1] - hz[1]) * gk); FOGX.sunCol.z = Math.min(2.2, hz[2] + (gl[2] - hz[2]) * gk);
      FOGX.sunCol.w = .00035 + ss(.30, .02, Math.abs(real.y)) * .0016 + night * .0006 + wet * .0022; FOGX.cloud.z = cloud * .8 + .1; FOGX.cloud.w = .62 * (1 - dk * .8) * (1 - night * .5);
      var lit = moonUp ? [.55 * .13 * k, .72 * .13 * k, .13 * k] : A.T.map(function (x) { return x * 2.6 * ss(-.09, .06, real.y); }); if (!moonUp && real.y < .05) lit = CL.sunTint(Math.max(.012, real.y + .05)).map(function (x) { return x * 2.2 * ss(-.10, .02, real.y); });
      sky.set({ sun: real, moon: night, cover: .30 + cloud * .5, dark: dk * .9, light: lit, amb: amb.map(function (a) { return a * 1.15 + .003; }), flash: WX.flash, disc: A.T.map(function (x) { return x * ss(-.02, .02, real.y); }), ground: [g * .20 + sun.intensity * .035, g * .20 + sun.intensity * .036, g * .12 + sun.intensity * .016] }); sky.update(dt, t, camera);
      var W = land.water; W.uSunL.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity); W.uSunV.value.copy(sunDir); W.uAmbW.value.set(amb[0], amb[1], amb[2]); W.fogColor.value.copy(fogC); W.fogDensity.value = scene.fog.density;
      CL.Glass.near(camera.position); CL.Glass.update(sunDir, [sun.color.r * sun.intensity, sun.color.g * sun.intensity, sun.color.b * sun.intensity], amb, lamp); land.update(dt, t, camera, focus); blocks.update(camera); fires.update(dt, t, focus, camera); if (CL.wonders) CL.wonders.update(dt, t, camera); if (CL.birds) CL.birds.update(dt, t, camera, focus); if (town.sail) town.sail.rotation.z = -t * (.32 + wet * .3); for (var si = 0; si < CL.sails.length; si++) { var sl = CL.sails[si]; sl.o.rotation[sl.ax] = -t * sl.k * (1 + wet); sl.o.visible = Math.hypot(sl.o.position.x - camera.position.x, sl.o.position.z - camera.position.z) < 900; }
      rain.visible = wet > .02; rainU.uWet.value = ss(.15, .85, wet); rainU.uTime.value = t; rainU.uCam.value.copy(camera.position); rainU.uCol.value.set(hz[0] * .8 + .03, hz[1] * .8 + .03, hz[2] * .8 + .035);
      if (Math.random() < dt * 5) CL.fx.spawn(CL.PLACES.crypt.x + (Math.random() - .5) * 26, CL.height(CL.PLACES.crypt.x, CL.PLACES.crypt.z) + Math.random() * 2, CL.PLACES.crypt.z + (Math.random() - .5) * 26, 0, .3, 0, 0x6a4aff, 3, .12, -.05, .2);
      CL.fx.update(dt, stage.height * .9); CL.dust.update(dt, stage.height * .9);
      // the eye adapts: a little brighter at night and under cloud
      var want = (.66 + night * 1.35 + dk * .28 * (1 - night) + ss(.22, 0, Math.abs(real.y)) * .22) * (CL.expo || 1), room = CL.Glass.inside(camera.position); want += (.60 + night * .04 - want) * room; var ex = stage.grade.uniforms.uExposure; ex.value += (want - ex.value) * Math.min(1, dt * 1.5);
    };
    var tmp = new V3(), zero = new V3(), upV = new V3(0, 1, 0), v1 = new V3(), lk = new THREE.Matrix4(), li = new THREE.Matrix4();
    realm.sky = sky; CL.realm = realm; return realm;
  };
})();
