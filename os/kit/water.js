/* =====================================================================================
   OASIS WATER  ·  one call for lakes, seas, canals and puddled streets.
   Plain script, no npm, no modules. Load after kit.js (and look.js if the world uses it).

     var water = OASIS.Kit.Water(scene, {
       size: [400, 400], y: 0, color: 0x3a8fb0, flow: [1, 0.3], speed: 0.03, scale: 4,
       mode: 'auto'            // 'auto' | 'mirror' | 'lite'
     });
     water.update(dt);          // call every frame (lite mode scrolls its ripples here)
     water.setMode('lite');     // switch at runtime; 'auto' follows the gfx setting
     water.mesh                 // the THREE.Mesh, already added to the scene

   'mirror' uses three.js r128's Water2 (true planar reflection + refraction, needs
   lib/three-r128/examples/js/objects/{Reflector,Refractor,Water2}.js loaded). It renders the
   scene twice more per frame, so 'auto' picks it only on the high and ultra tiers.
   'lite' is a PBR surface that reflects the sky environment (look.js IBL) with two scrolling
   procedural ripple layers: almost free, and still glossy.
   Ripple normal maps are painted in code (tileable), so no texture files are needed.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit, S = OASIS.settings;
  if (!K) { console.warn('[water] load kit.js first'); return; }

  // tileable ripple normal map: integer-frequency waves wrap exactly at the edges
  var cache = {};
  function rippleNormal(seed, size) {
    var id = seed + ':' + size; if (cache[id]) return cache[id];
    var rnd = K.rng(seed), waves = [];
    for (var w = 0; w < 14; w++) waves.push({ fx: Math.round((rnd() - 0.5) * 18) || 1, fy: Math.round((rnd() - 0.5) * 18), a: 0.35 / (1 + w * 0.35), p: rnd() * 6.283 });
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data, TAU = Math.PI * 2;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var u = x / size, v = y / size, dx = 0, dy = 0;
      for (var k = 0; k < waves.length; k++) { var q = waves[k], ph = TAU * (q.fx * u + q.fy * v) + q.p, cs = Math.cos(ph) * q.a; dx += cs * q.fx; dy += cs * q.fy; }
      dx *= 0.05; dy *= 0.05; var inv = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * size + x) * 4;
      d[i] = (-dx * inv * 0.5 + 0.5) * 255; d[i + 1] = (-dy * inv * 0.5 + 0.5) * 255; d[i + 2] = (inv * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return (cache[id] = t);
  }

  function tier() { var q = (S && S.get('gfx')) || 'auto'; if (q === 'auto') q = (window.devicePixelRatio || 1) > 1.5 ? 'medium' : 'high'; return q; }

  K.Water = function (scene, o) {
    o = o || {};
    var size = o.size || [200, 200], y = o.y || 0, color = new THREE.Color(o.color != null ? o.color : 0x3a8fb0);
    var flow = new THREE.Vector2(o.flow ? o.flow[0] : 1, o.flow ? o.flow[1] : 0.25).normalize(), speed = o.speed || 0.03, scale = o.scale || 4;
    var geo = new THREE.PlaneGeometry(size[0], size[1]);
    var n0 = rippleNormal(11, 256), n1 = rippleNormal(29, 256), water = { mesh: null, mode: null };

    function build(mode) {
      if (water.mesh) { scene.remove(water.mesh); if (water.mesh.material && water.mesh.material !== liteMat) water.mesh.material.dispose(); }
      var m;
      if (mode === 'mirror' && THREE.Water && THREE.Reflector && THREE.Refractor) {
        m = new THREE.Water(geo, { color: color, scale: scale, flowDirection: flow, flowSpeed: speed, reflectivity: o.reflectivity || 0.04,
          textureWidth: o.texSize || 1024, textureHeight: o.texSize || 1024, normalMap0: n0, normalMap1: n1, encoding: THREE.sRGBEncoding });
      } else {
        mode = 'lite';
        m = new THREE.Mesh(geo, liteMat);
      }
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; m.name = 'oasis-water';
      scene.add(m); water.mesh = m; water.mode = mode;
    }

    var liteMat = new THREE.MeshStandardMaterial({ color: color, roughness: o.roughness != null ? o.roughness : 0.08, metalness: 0.0,
      normalMap: n0, normalScale: new THREE.Vector2(0.55, 0.55), transparent: o.opacity != null && o.opacity < 1, opacity: o.opacity != null ? o.opacity : 1, envMapIntensity: 1.2 });
    n0.repeat.set(size[0] / (40 / scale), size[1] / (40 / scale));
    // second ripple layer blended in the shader so the surface never looks like a scrolling tile
    liteMat.onBeforeCompile = function (sh) {
      sh.uniforms.uN1 = { value: n1 }; sh.uniforms.uOff1 = water._off1 = { value: new THREE.Vector2() };
      var chunk = THREE.ShaderChunk.normal_fragment_maps.split('vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;')
        .join('vec3 mapN = normalize( ( texture2D( normalMap, vUv ).xyz * 2.0 - 1.0 ) + ( texture2D( uN1, vUv * 0.61 + uOff1 ).xyz * 2.0 - 1.0 ) * vec3( 0.6, 0.6, 0.0 ) );');
      sh.fragmentShader = 'uniform sampler2D uN1; uniform vec2 uOff1;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', chunk);
    };
    liteMat.customProgramCacheKey = function () { return 'oasis-water-lite'; };

    var off = 0;
    water.update = function (dt) {
      if (water.mode !== 'lite') return;
      off += dt * speed;
      n0.offset.set(flow.x * off, flow.y * off);
      if (water._off1) water._off1.value.set(-flow.y * off * 1.3, flow.x * off * 1.3);
    };
    water.setMode = function (mode) {
      water.wanted = mode || 'auto';
      var m = water.wanted === 'auto' ? (/^(high|ultra)$/.test(tier()) ? 'mirror' : 'lite') : water.wanted;
      if (m !== water.mode) build(m);
    };
    water.dispose = function () { if (water.mesh) scene.remove(water.mesh); geo.dispose(); liteMat.dispose(); };
    water.setMode(o.mode || 'auto');
    if (OASIS.on) OASIS.on('settings', function (s) { if (water.wanted === 'auto' && (s.key === 'gfx' || s.key === '*')) water.setMode('auto'); });
    return water;
  };
})(window.OASIS);
