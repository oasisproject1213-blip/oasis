/* =====================================================================================
   FARPOINT · surfaces: the landing zone of each world. A 5.8 km playable square inside a
   20 km terrain that rolls off into fogged mountains, with sky, weather, flora, fauna,
   a settlement, mineral nodes, discovery sites and a ruin of the Quiet.

   EXPAND
   - New site:     add to SITES in a recipe (id, name, kind, x, z, text) + a builder in PROPS
   - New species:  FAUNA in a recipe (uses FP.fauna kinds 'veil' or 'kite')
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, FP = window.FP, V3 = THREE.Vector3, PI = Math.PI;
  var HALF = 2900, SEG = 400, FAR = 10000, INNER = 0.6;
  function ss(a, b, x) { var t = K.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------------------------------------------------------------- recipes */
  FP.SURF = {
    calder: {
      sun: [0.55, 0.42, 0.35], sunCol: 0xffe2b8, sunI: 3.2, zen: [0.16, 0.36, 0.72], hor: [0.66, 0.78, 0.86], ground: [0.22, 0.24, 0.16], fog: 0.00018, water: -22,
      g: 9.0, temp: 0, settle: 'LANDFALL', town: 'Landfall',
      h: function (x, z) {
        var d = Math.hypot(x, z);
        var h = (FP.fbm2(x * 0.0006, z * 0.0006, 5) - 0.45) * 220 + Math.pow(FP.ridge2(x * 0.0009 + 3, z * 0.0009, 5), 2) * 260 * ss(600, 2600, d);
        h += ss(2600, 7000, d) * 650 * FP.ridge2(x * 0.0004, z * 0.0004, 4);
        h += ss(900, 0, d) * 20;
        return lerp(h, 14, ss(260, 0, d));
      },
      col: function (h, slope, n, out) {
        if (h < -19) return out.setRGB(0.55, 0.5, 0.38);                                   // shore
        if (slope > 0.55) return out.setRGB(0.36 + n * 0.08, 0.34 + n * 0.06, 0.3);          // rock
        if (h > 300) return out.setRGB(0.86, 0.88, 0.9);
        return out.setRGB(lerp(0.2, 0.42, n), lerp(0.3, 0.38, n), lerp(0.1, 0.14, n));      // green-gold meadow
      },
      flora: 'calder', grass: [0.32, 0.4, 0.14],
      FAUNA: [{ id: 'lumen', kind: 'veil', n: 22, color: [0.5, 0.9, 1.0], name: 'Lumen drifter', text: 'A gas-bladder grazer that floats on Calder\'s warm updrafts and glows to find its kin at dusk.' },
              { id: 'glasswing', kind: 'kite', n: 14, color: [0.9, 0.9, 0.8], name: 'Glasswing', text: 'Translucent fliers that ride thermals over the ridges in loose spirals. Their wings ring like thin glass.' }],
      SITES: [{ id: 'fronds', name: 'Singing Fronds', kind: 'fronds', x: 620, z: -880, text: 'A grove of spiral fronds hollowed by the wind. They hum a chord that changes with the weather.' },
              { id: 'tidepools', name: 'Mirror Tidepools', kind: 'pools', x: -1300, z: -500, text: 'Shallow pools lit by colonies of blue algae. The light pulses in waves when something moves nearby.' },
              { id: 'skyfall', name: 'Skyfall Crater', kind: 'crater', x: 1500, z: 900, text: 'A young impact crater. The iron heart of the meteor still sits in the middle, rusting gold.' },
              { id: 'lander', name: 'The First Lander', kind: 'lander', x: -700, z: 1250, text: 'The colony ship\'s first lander, stripped for parts. Someone still leaves flowers by the hatch.' }],
      QUIET: { x: -2100, z: -1700, name: 'Stone of Dawn' }
    },
    vask: {
      sun: [-0.45, 0.55, 0.4], sunCol: 0xffd3a8, sunI: 3.0, zen: [0.3, 0.2, 0.2], hor: [0.72, 0.5, 0.38], ground: [0.4, 0.22, 0.14], fog: 0.00016,
      g: 6.2, temp: 0, settle: 'RUSTWATER', town: 'Rustwater', dust: true,
      h: function (x, z) {
        var d = Math.hypot(x, z), n = FP.fbm2(x * 0.0005 + 7, z * 0.0005, 5);
        var t = n * 7, f = Math.floor(t), fr = t - f; var terr = (f + ss(0.72, 0.9, fr)) / 7;   // terraced mesas
        var h = (terr - 0.4) * 340;
        var c = 1 - Math.abs(K.noise2(x * 0.0012, z * 0.0012) * 2 - 1); h -= Math.pow(c, 7) * 150 * ss(300, 900, d);
        h += FP.fbm2(x * 0.01, z * 0.01, 3) * 6;
        h += ss(2600, 7000, d) * 500 * FP.ridge2(x * 0.0005, z * 0.0005, 4);
        return lerp(h, 10, ss(260, 0, d));
      },
      col: function (h, slope, n, out) {
        if (slope > 0.5) { var b = 0.5 + 0.5 * Math.sin(h * 0.25); return out.setRGB(0.42 + b * 0.16, 0.2 + b * 0.08, 0.12 + b * 0.04); }   // banded cliffs
        return out.setRGB(lerp(0.46, 0.58, n), lerp(0.22, 0.3, n), lerp(0.12, 0.17, n));
      },
      flora: 'vask', grass: null,
      FAUNA: [{ id: 'dunekite', kind: 'kite', n: 12, color: [0.8, 0.42, 0.22], name: 'Dune kite', text: 'A wide, slow flier that skims the mesas, filtering windborne spores with fringed lips.' },
              { id: 'rustmoth', kind: 'kite', n: 20, color: [0.95, 0.7, 0.4], scale: 0.35, name: 'Rustmoth', text: 'Hand-sized fliers that swarm around the old processors, licking iron oxide from the metal.' }],
      SITES: [{ id: 'glass', name: 'Glass Canyon', kind: 'glass', x: 1100, z: -1300, text: 'Lightning fused the canyon sand into cyan glass. On a windy day the whole canyon whistles.' },
              { id: 'arch', name: 'The Rust Arch', kind: 'arch', x: -1500, z: -300, text: 'A sandstone arch 90 metres high, carved by ten thousand years of wind.' },
              { id: 'processor', name: 'Dead Processor 4', kind: 'tower', x: 400, z: 1500, text: 'An atmosphere processor from the failed terraforming push. It stopped when the money did.' },
              { id: 'shells', name: 'Sandglass Shells', kind: 'shells', x: -900, z: 1700, text: 'Spiral shells grown from silica. Something lived in them once, when Vask had seas.' }],
      QUIET: { x: 2200, z: 600, name: 'Stone of Rust' }
    },
    ossyra: {
      sun: [0.6, 0.18, -0.5], sunCol: 0xdfeaff, sunI: 2.4, zen: [0.03, 0.06, 0.16], hor: [0.42, 0.55, 0.72], ground: [0.6, 0.7, 0.8], fog: 0.00016,
      g: 4.4, temp: -1, settle: 'WHITECAP', town: 'Whitecap', giant: true, snow: true,
      h: function (x, z) {
        var d = Math.hypot(x, z);
        var h = (FP.fbm2(x * 0.0005 - 3, z * 0.0005, 5) - 0.45) * 200;
        var cr = Math.pow(1 - Math.abs(K.noise2(x * 0.002, z * 0.004) * 2 - 1), 12); h -= cr * 40 * ss(400, 900, d);
        h += ss(2600, 7000, d) * 800 * FP.ridge2(x * 0.0004 + 9, z * 0.0004, 5);
        return lerp(h, 6, ss(260, 0, d));
      },
      col: function (h, slope, n, out) {
        if (slope > 0.55) return out.setRGB(0.42, 0.6, 0.78);
        return out.setRGB(lerp(0.82, 0.94, n), lerp(0.88, 0.96, n), lerp(0.94, 1.0, n));
      },
      flora: 'ossyra', grass: null,
      FAUNA: [{ id: 'frostveil', kind: 'veil', n: 16, color: [0.6, 0.8, 1.0], name: 'Frost veil', text: 'A cold-blooded drifter with a body like frosted glass. It sleeps for years between geyser plumes.' },
              { id: 'snowkite', kind: 'kite', n: 10, color: [0.92, 0.95, 1.0], name: 'Snow kite', text: 'White gliders that nest under the ice spires and hunt frost veils in pairs.' }],
      SITES: [{ id: 'geysers', name: 'The Geyser Field', kind: 'geysers', x: 1300, z: 700, text: 'Tidal heat from Maelis pumps brine up through the crust in plumes 200 metres tall.' },
              { id: 'vault', name: 'The Blue Vault', kind: 'icearch', x: -1100, z: -1300, text: 'A glacier arch lit from inside. The ice here is older than the settlement on Calder by a million years.' },
              { id: 'leviathan', name: 'Frozen Leviathan', kind: 'bones', x: -1600, z: 900, text: 'The ribs of something vast, frozen in the ice. Ossyra had an ocean, and the ocean had giants.' },
              { id: 'probe', name: 'Whitecap Probe 1', kind: 'probe', x: 700, z: -1700, text: 'The first probe to land on Ossyra, still transmitting weather every hour on the hour.' }],
      QUIET: { x: 2000, z: -2000, name: 'Stone of Frost' }
    },
    pyre: {
      sun: [0.15, 0.9, 0.2], sunCol: 0xffb48a, sunI: 2.6, zen: [0.14, 0.05, 0.04], hor: [0.46, 0.2, 0.12], ground: [0.12, 0.08, 0.07], fog: 0.00022, lava: -18,
      g: 11.0, temp: 1, settle: 'CINDER POST', town: 'Cinder Post', ash: true,
      h: function (x, z) {
        var d = Math.hypot(x, z);
        var h = (FP.fbm2(x * 0.0006 + 11, z * 0.0006, 5) - 0.4) * 200;
        var ch = Math.pow(1 - Math.abs(K.noise2(x * 0.0009 + 2, z * 0.0009) * 2 - 1), 6); h -= ch * 110 * ss(350, 800, d);
        h += Math.pow(FP.ridge2(x * 0.0015, z * 0.0015, 4), 3) * 90;
        h += ss(2600, 7000, d) * 900 * FP.ridge2(x * 0.0005 - 4, z * 0.0005, 4);
        return lerp(h, 14, ss(260, 0, d));
      },
      col: function (h, slope, n, out) {
        if (h < -12) return out.setRGB(0.25, 0.1, 0.06);
        if (slope > 0.5) return out.setRGB(0.09 + n * 0.04, 0.08 + n * 0.03, 0.08);
        return out.setRGB(lerp(0.13, 0.2, n), lerp(0.1, 0.13, n), lerp(0.09, 0.1, n));
      },
      flora: 'pyre', grass: null,
      FAUNA: [{ id: 'ember', kind: 'veil', n: 18, color: [1.0, 0.45, 0.15], name: 'Ember wisp', text: 'A drifter that feeds on heat. It flares brighter the closer it gets to the lava, then burns out in a season.' },
              { id: 'cinderkite', kind: 'kite', n: 10, color: [0.2, 0.16, 0.15], name: 'Cinder kite', text: 'A black-winged soarer with heat-proof scales, riding the updraughts off the lava rivers.' }],
      SITES: [{ id: 'falls', name: 'The Lava Falls', kind: 'lavafall', x: -1200, z: 1100, text: 'Molten rock pours off a basalt shelf into a glowing lake. The air above it shimmers like water.' },
              { id: 'obsidian', name: 'Obsidian Garden', kind: 'obsidian', x: 1300, z: -800, text: 'Volcanic glass forced up in blades as tall as houses. Sharp enough to cut a suit.' },
              { id: 'vents', name: 'Breathing Vents', kind: 'vents', x: 600, z: 1600, text: 'Fumaroles that exhale in rhythm with the tide Auric pulls through the crust.' },
              { id: 'melted', name: 'Melted Probe', kind: 'probe', x: -1500, z: -1400, text: 'A survey probe that landed in the wrong place. The heat shield lasted eleven minutes.' }],
      QUIET: { x: -2300, z: 300, name: 'Stone of Embers' }
    }
  };

  /* ---------------------------------------------------------------- sky dome */
  FP.surfSkyMat = function (R) {
    return new THREE.ShaderMaterial({
      uniforms: { uSun: { value: new V3().fromArray(R.sun).normalize() }, uZen: { value: new V3().fromArray(R.zen) }, uHor: { value: new V3().fromArray(R.hor) }, uGround: { value: new V3().fromArray(R.ground) },
        uSunCol: { value: new THREE.Color(R.sunCol) }, uT: { value: 0 }, uGiant: { value: R.giant ? 1 : 0 }, uDisc: { value: 1 } },
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: FP.GLSL_NOISE + [
        'uniform vec3 uSun, uZen, uHor, uGround, uSunCol; uniform float uT, uGiant, uDisc; varying vec3 vD;',
        'void main(){',
        '  vec3 d = normalize(vD); float y = d.y;',
        '  vec3 col = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.55));',
        '  col = mix(col, uGround, smoothstep(0.0, -0.12, y));',
        '  float sd = max(dot(d, uSun), 0.0);',
        '  col += uSunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 64.0) * 0.6) ;',
        '  col += uSunCol * smoothstep(0.9993, 0.9997, sd) * 30.0 * uDisc;',
        // high wispy clouds
        '  if (y > 0.0) { vec2 cp = d.xz / (y + 0.12); float c = smoothstep(0.55, 0.85, fpF(vec3(cp * 1.4 + vec2(uT * 0.004, 0.0), 1.0))); col = mix(col, mix(uHor * 1.15, uSunCol, 0.3), c * 0.45 * smoothstep(0.0, 0.2, y)); }',
        // stars where the sky is dark
        '  float dark = 1.0 - smoothstep(0.05, 0.35, dot(uZen, vec3(0.33)));',
        '  vec3 sp = d * 300.0; float st = step(0.985, fpH(floor(sp))) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5));',
        '  col += vec3(st) * dark * smoothstep(0.0, 0.2, y) * 1.5;',
        // Maelis hangs in Ossyra\'s sky
        '  if (uGiant > 0.0) { vec3 gd = normalize(vec3(-0.5, 0.42, 0.75)); float gr = 0.32; float ang = acos(clamp(dot(d, gd), -1.0, 1.0));',
        '    vec3 up = vec3(0.0, 1.0, 0.0); vec3 gx = normalize(cross(up, gd)); vec3 gy = cross(gd, gx); vec2 q = vec2(dot(d, gx), dot(d, gy)) / gr;',
        '    float rq = length(vec2(q.x, q.y * 3.6 + q.x * 0.6));',
        '    if (rq > 1.3 && rq < 2.2 && !(ang < gr && (q.y * 3.6 + q.x * 0.6) > 0.0)) col = mix(col, vec3(0.8, 0.7, 0.6), 0.55 * fpN(vec3(rq * 30.0)) * smoothstep(1.3, 1.4, rq) * smoothstep(2.2, 2.0, rq));',
        '    if (ang < gr) { float lat = q.y + (fpF(vec3(q * 3.0, 1.0)) - 0.5) * 0.15; vec3 gc = mix(vec3(0.55, 0.4, 0.3), vec3(0.85, 0.66, 0.46), sin(lat * 14.0) * 0.5 + 0.5);',
        '      gc = mix(gc, vec3(0.42, 0.3, 0.55), smoothstep(0.6, 1.0, sin(lat * 6.0 + 1.3)) * 0.5); float lit = clamp(dot(normalize(vec3(q.x, q.y, sqrt(max(0.0, 1.0 - dot(q, q))))), normalize(vec3(0.7, 0.3, 0.5))), 0.0, 1.0);',
        '      col = mix(col, gc * (0.08 + lit * 0.9), smoothstep(gr, gr - 0.004, ang)); }',
        '    if (rq > 1.3 && rq < 2.2 && ang < gr && (q.y * 3.6 + q.x * 0.6) > 0.0) col = mix(col, vec3(0.8, 0.7, 0.6) * 0.8, 0.6 * fpN(vec3(rq * 30.0)));',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <encodings_fragment>',
        '}'
      ].join('\n')
    });
  };

  /* ---------------------------------------------------------------- terrain material: vertex colour + world-space micro detail */
  function terrainMat(R) {
    var m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: R.snow ? 0.45 : 0.92, metalness: 0.0 });
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FP.GLSL_NOISE + '\nvarying vec3 vWP;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dn = fpF3(vWP * 0.08) * 0.6 + fpF3(vWP * 0.7) * 0.4; float far0 = smoothstep(400.0, 80.0, length(vWP - cameraPosition)); diffuseColor.rgb *= 0.78 + 0.44 * mix(0.5, dn, 0.5 + 0.5 * far0) + (fpN(vWP * 0.012) - 0.5) * 0.25;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = 0.35; vec3 q = vWP * 0.9; float n0 = fpF3(q); float nx = fpF3(q + vec3(e, 0.0, 0.0)); float nz = fpF3(q + vec3(0.0, 0.0, e)); vec3 bw = vec3(n0 - nx, 0.0, n0 - nz) * 2.2 * far0; normal = normalize(normal + (viewMatrix * vec4(bw, 0.0)).xyz); }');
    };
    return m;
  }

  /* ---------------------------------------------------------------- fauna */
  FP.faunaGeo = {
    veil: function () {
      var bell = FP.lathe([[0.01, 1.0], [0.5, 0.95], [0.85, 0.7], [1.0, 0.35], [0.95, 0.1], [0.7, 0.05], [0.4, 0.15], [0.01, 0.1]], 24);
      var items = [{ geo: bell, color: 0xffffff, emissive: 0.35 }];
      for (var i = 0; i < 9; i++) { var a = i / 9 * PI * 2, pts = []; for (var j = 0; j <= 10; j++) pts.push(new V3(Math.cos(a) * (0.6 - j * 0.02) + Math.sin(j * 0.7 + i) * 0.08, 0.1 - j * 0.32, Math.sin(a) * (0.6 - j * 0.02))); items.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 5), color: 0xffffff, emissive: 0.8 }); }
      var core = new THREE.SphereGeometry(0.32, 14, 10); core.translate(0, 0.45, 0); items.push({ geo: core, color: 0xffffff, emissive: 2.2 });
      return K.merge(items);
    },
    kite: function () {
      var body = FP.loft([{ z: 1.2, w: 0.05, h: 0.04 }, { z: 0.9, w: 0.6, h: 0.14, p: 2 }, { z: 0.2, w: 1.9, h: 0.1, p: 1.6 }, { z: -0.4, w: 1.6, h: 0.08, p: 1.6 }, { z: -0.8, w: 0.3, h: 0.06, p: 2 }, { z: -2.4, w: 0.04, h: 0.03 }], 24);
      var eye = new THREE.SphereGeometry(0.06, 8, 6); eye.translate(0.18, 0.08, 0.95); var eye2 = eye.clone(); eye2.translate(-0.36, 0, 0);
      return K.merge([{ geo: body, color: 0xffffff }, { geo: eye, color: 0xffffff, emissive: 2 }, { geo: eye2, color: 0xffffff, emissive: 2 }]);
    }
  };
  function faunaMat(kind) {
    var m = FP.hullMat({ panel: 0.001, seam: 0, rough: kind === 'veil' ? 0.25 : 0.55, metal: 0.0, glow: 2.4 });
    if (kind === 'veil') { m.transparent = true; m.opacity = 0.82; m.depthWrite = false; }
    var base = m.onBeforeCompile; m.userData.uT = { value: 0 };
    m.onBeforeCompile = function (sh) {
      base(sh); sh.uniforms.uT = m.userData.uT;
      var anim = kind === 'veil'
        ? 'float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11; float pulse = sin(uT * 2.2 + ph); transformed.xz *= 1.0 + pulse * 0.12 * smoothstep(0.0, 1.0, transformed.y + 0.2); transformed.x += sin(uT * 1.7 + transformed.y * 1.5 + ph) * 0.12 * smoothstep(0.1, -3.0, transformed.y);'
        : 'float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11; float ax = abs(transformed.x); transformed.y += sin(uT * 3.2 + ph - ax * 0.8) * ax * ax * 0.22; transformed.x += sin(uT * 4.0 + ph + transformed.z * 2.0) * 0.08 * smoothstep(-0.6, -2.4, transformed.z);';
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n' + anim + '\n#endif');
    };
    return m;
  }

  /* ---------------------------------------------------------------- the surface builder */
  FP.Surface = function (scene, id) {
    var R = FP.SURF[id], body = FP.byId[id], Sf = { id: id, R: R, root: new THREE.Group(), colliders: [], nodes: [], sites: [], fauna: [], scanables: [], fx: [] };
    var rng = K.rng(id.length * 977 + 13), col = new THREE.Color();
    scene.add(Sf.root);
    // ---- terrain
    var N = SEG + 1, H = new Float32Array(N * N), xs = new Float32Array(N);
    for (var i = 0; i < N; i++) { var u = i / SEG * 2 - 1, a = Math.abs(u); xs[i] = Math.sign(u) * (a < INNER ? a / INNER * HALF : HALF + Math.pow((a - INNER) / (1 - INNER), 2) * (FAR - HALF)); }
    var craters = [];
    R.SITES.forEach(function (s) { if (s.kind === 'crater') craters.push(s); });
    function rawH(x, z) {
      var h = R.h(x, z);
      craters.forEach(function (c) { var d = Math.hypot(x - c.x, z - c.z) / 150; if (d < 1.6) h += (d < 1 ? (d * d - 1) * 40 : 0) + Math.exp(-Math.pow((d - 1) * 4, 2)) * 22; });
      return h;
    }
    var pos = new Float32Array(N * N * 3), cols = new Float32Array(N * N * 3), idx = [];
    for (var zi = 0; zi < N; zi++) for (var xi = 0; xi < N; xi++) { var k = zi * N + xi, hh = rawH(xs[xi], xs[zi]); H[k] = hh; pos[k * 3] = xs[xi]; pos[k * 3 + 1] = hh; pos[k * 3 + 2] = xs[zi]; }
    for (var zj = 0; zj < SEG; zj++) for (var xj = 0; xj < SEG; xj++) { var a0 = zj * N + xj, b0 = a0 + N; idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1); }
    var tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setIndex(idx); tg.computeVertexNormals();
    var nrm = tg.attributes.normal;
    for (var v = 0; v < N * N; v++) { var slope = 1 - nrm.getY(v), nn = K.noise2(pos[v * 3] * 0.004, pos[v * 3 + 2] * 0.004); R.col(H[v], slope, nn, col); cols[v * 3] = col.r; cols[v * 3 + 1] = col.g; cols[v * 3 + 2] = col.b; }
    tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    var terrain = new THREE.Mesh(tg, terrainMat(R)); terrain.receiveShadow = true; terrain.castShadow = true; Sf.root.add(terrain); Sf.terrain = terrain;
    var cell = HALF / (SEG * INNER / 2), i0 = SEG * (1 - INNER) / 2;
    Sf.height = function (x, z) {
      if (Math.abs(x) >= HALF - 1 || Math.abs(z) >= HALF - 1) return rawH(x, z);
      var fx = (x + HALF) / cell + i0, fz = (z + HALF) / cell + i0, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
      var h00 = H[iz * N + ix], h10 = H[iz * N + ix + 1], h01 = H[(iz + 1) * N + ix], h11 = H[(iz + 1) * N + ix + 1];
      return tx + tz <= 1 ? h00 + (h10 - h00) * tx + (h01 - h00) * tz : h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
    };
    Sf.ground = function (x, z) { var h = Sf.height(x, z); if (R.water != null) h = Math.max(h, R.water - 0.6); return h; };
    Sf.normal = function (x, z, out) { var e = 1.5; return (out || new V3()).set(Sf.height(x - e, z) - Sf.height(x + e, z), 2 * e, Sf.height(x, z - e) - Sf.height(x, z + e)).normalize(); };
    // ---- sky + fluids
    var sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), FP.surfSkyMat(R)); sky.scale.setScalar(9000); sky.frustumCulled = false; sky.renderOrder = -100; Sf.root.add(sky); Sf.sky = sky;
    if (R.water != null) {
      var wm = new THREE.MeshStandardMaterial({ color: 0x0b2632, roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.9, envMapIntensity: 0.8 });
      wm.userData.uT = { value: 0 };
      wm.onBeforeCompile = function (sh) {
        sh.uniforms.uT = wm.userData.uT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FP.GLSL_NOISE + '\nuniform float uT; varying vec3 vWP;')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 q = vec3(vWP.xz * 0.06, uT * 0.25); float n0 = fpF3(q), nx = fpF3(q + vec3(0.05, 0.0, 0.0)), nz = fpF3(q + vec3(0.0, 0.05, 0.0)); normal = normalize(normal + (viewMatrix * vec4((n0 - nx) * 1.2, 0.0, (n0 - nz) * 1.2, 0.0)).xyz); }');
      };
      var water = new THREE.Mesh(new THREE.PlaneGeometry(FAR * 2, FAR * 2, 1, 1).rotateX(-PI / 2), wm); water.position.y = R.water; water.receiveShadow = true; Sf.root.add(water); Sf.fx.push(function (dt, t) { wm.userData.uT.value = t; });
    }
    if (R.lava != null) {
      var lm = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: FP.GLSL_NOISE + 'uniform float uT; varying vec3 vWP; void main(){ vec2 p = vWP.xz * 0.02; float n = fpF(vec3(p + vec2(uT * 0.02, uT * 0.013), uT * 0.05)); float c = pow(1.0 - abs(fpN(vec3(p * 3.0, uT * 0.1)) * 2.0 - 1.0), 6.0); float crust = smoothstep(0.45, 0.65, n); vec3 hot = mix(vec3(2.0, 0.42, 0.06), vec3(3.6, 1.3, 0.22), c); vec3 col = mix(hot, vec3(0.08, 0.04, 0.03), crust * (1.0 - c)); gl_FragColor = vec4(col, 1.0); }' });
      var lava = new THREE.Mesh(new THREE.PlaneGeometry(FAR * 2, FAR * 2, 1, 1).rotateX(-PI / 2), lm); lava.position.y = R.lava; Sf.root.add(lava); Sf.fx.push(function (dt, t) { lm.uniforms.uT.value = t; });
      var lavaLight = new THREE.HemisphereLight(0x000000, 0xff5020, 0.0); Sf.root.add(lavaLight);
      Sf.lavaLevel = R.lava;
    }
    function place(obj, x, z, sink) { obj.position.set(x, Sf.height(x, z) - (sink || 0), z); Sf.root.add(obj); return obj; }
    function flatSpot(x, z, r) { var h0 = Sf.height(x, z), mx = 0; for (var a = 0; a < 6; a++) { var hh = Sf.height(x + Math.cos(a) * r, z + Math.sin(a) * r); mx = Math.max(mx, Math.abs(hh - h0)); } return mx; }
    function away(x, z, r) { if (Math.hypot(x, z) < 240) return false; for (var i = 0; i < R.SITES.length; i++) if (Math.hypot(x - R.SITES[i].x, z - R.SITES[i].z) < (r || 60)) return false; return Math.hypot(x - R.QUIET.x, z - R.QUIET.z) > 90; }

    // ---- scattered rocks (4 shapes, instanced)
    var rockMat = new THREE.MeshStandardMaterial({ vertexColors: false, color: 0xffffff, roughness: R.snow ? 0.5 : 0.9, metalness: 0.05 });
    rockMat.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FP.GLSL_NOISE + '\nvarying vec3 vOP;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.6 + 0.7 * fpF(vOP * 2.5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6, smoothstep(0.5, 0.8, fpN(vOP * 9.0)) * 0.6);');
    };
    FP.relief(rockMat, (R.snow ? 'ice' : R.dust ? 'sand' : 'rock'), 0.35);

    var rockCol = { calder: [0.42, 0.4, 0.36], vask: [0.62, 0.32, 0.2], ossyra: [0.62, 0.74, 0.86], pyre: [0.1, 0.09, 0.09] }[id];
    var mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new V3(), p3 = new V3();
    for (var sh = 0; sh < 4; sh++) {
      var cnt = 180, geo = FP.rock(sh * 3 + id.length, { detail: 3, sx: 1 + sh * 0.2, sy: 0.55 + sh * 0.12, sz: 1, strata: id === 'vask', flatBase: true });
      var im = new THREE.InstancedMesh(geo, rockMat, cnt); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cnt * 3), 3);
      for (var r = 0; r < cnt; r++) {
        var x = (rng() * 2 - 1) * (HALF - 50), z = (rng() * 2 - 1) * (HALF - 50);
        if (!away(x, z, 40) || (R.water != null && Sf.height(x, z) < R.water + 1) || (R.lava != null && Sf.height(x, z) < R.lava + 2)) { x = 9e4; }
        var s = 0.6 + Math.pow(rng(), 3) * 9; eu.set(rng() * 0.4, rng() * 6.28, rng() * 0.4); q.setFromEuler(eu); sc.set(s, s, s);
        p3.set(x, x > 5e4 ? -9999 : Sf.height(x, z) - s * 0.15, z); mtx.compose(p3, q, sc); im.setMatrixAt(r, mtx);
        col.setRGB(rockCol[0] * (0.8 + rng() * 0.4), rockCol[1] * (0.8 + rng() * 0.4), rockCol[2] * (0.85 + rng() * 0.3)); im.setColorAt(r, col);
        if (x < 5e4 && s > 2.5) Sf.colliders.push({ x: x, z: z, r: s * 0.8, h: s * 0.9, y: p3.y });
      }
      im.castShadow = im.receiveShadow = true; Sf.root.add(im);
    }

    // ---- flora
    FP.FLORA[R.flora](Sf, rng, away);

    // ---- mineral nodes: glowing crystal clusters to sample (E)
    var crystalCol = { calder: 0x7fe0c0, vask: 0x6fd6ff, ossyra: 0xb0a0ff, pyre: 0xffa040 }[id];
    var cg = [], cr = K.rng(5);
    for (var c = 0; c < 7; c++) { var ln = 0.6 + cr() * 1.2, cy = FP.lathe([[0.01, 0], [0.12, 0.05], [0.14, ln * 0.8], [0.01, ln]], 6); cy.rotateX((cr() - 0.5) * 1.1); cy.rotateZ((cr() - 0.5) * 1.1); cy.translate((cr() - 0.5) * 0.5, 0, (cr() - 0.5) * 0.5); cg.push({ geo: cy, color: crystalCol, emissive: 0.5 }); }
    var baseR = FP.rock(2, { detail: 2, sy: 0.4, flatBase: true }); baseR.scale(0.6, 0.6, 0.6); cg.push({ geo: baseR, color: 0x3a3a40 });
    var crystalGeo = K.merge(cg), crystalMat = FP.hullMat({ panel: 0.001, seam: 0, rough: 0.12, metal: 0.1, glow: 2.2 });
    Sf.minerals = [];
    for (var m = 0; m < 46; m++) {
      var mx = (rng() * 2 - 1) * (HALF - 150), mz = (rng() * 2 - 1) * (HALF - 150);
      if (!away(mx, mz, 30) || (R.water != null && Sf.height(mx, mz) < R.water + 1) || (R.lava != null && Sf.height(mx, mz) < R.lava + 3)) continue;
      var mm = new THREE.Mesh(crystalGeo, crystalMat); mm.castShadow = true; mm.rotation.y = rng() * 6; mm.scale.setScalar(1.2 + rng() * 0.8);
      place(mm, mx, mz, 0.2); Sf.minerals.push({ mesh: mm, x: mx, z: mz, taken: false });
    }

    // ---- fauna
    R.FAUNA.forEach(function (F, fi) {
      var geo = FP.faunaGeo[F.kind](), mat = faunaMat(F.kind), n = F.n, im2 = new THREE.InstancedMesh(geo, mat, n);
      im2.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im2.frustumCulled = false; im2.castShadow = F.kind === 'kite';
      var flock = { F: F, im: im2, mat: mat, list: [] };
      var cx = (rng() * 2 - 1) * 1600, cz = (rng() * 2 - 1) * 1600;
      for (var j = 0; j < n; j++) {
        var hx = cx + (rng() - 0.5) * 700, hz = cz + (rng() - 0.5) * 700;
        flock.list.push({ p: new V3(hx, Sf.ground(hx, hz) + 10 + rng() * 30, hz), home: new V3(hx, 0, hz), yaw: rng() * 6.28, ph: rng() * 10, s: (F.scale || 1) * (F.kind === 'veil' ? 1.6 + rng() * 1.6 : 1.4 + rng() * 1.2), sp: F.kind === 'veil' ? 1.2 + rng() : 7 + rng() * 5 });
        col.setRGB(F.color[0], F.color[1], F.color[2]); im2.setColorAt(j, col);
      }
      Sf.root.add(im2); Sf.fauna.push(flock);
    });
    Sf.updateFauna = function (dt, t, avoid) {
      Sf.fauna.forEach(function (fl) {
        fl.mat.userData.uT.value = t;
        fl.list.forEach(function (a, j) {
          if (fl.F.kind === 'veil') {
            a.yaw += Math.sin(t * 0.2 + a.ph) * dt * 0.3; a.p.x += Math.sin(a.yaw) * a.sp * dt; a.p.z += Math.cos(a.yaw) * a.sp * dt;
            var gy = Sf.ground(a.p.x, a.p.z) + 9 + Math.sin(t * 0.3 + a.ph) * 5 + (a.ph % 3) * 6; a.p.y += (gy - a.p.y) * Math.min(1, dt * 0.5);
            eu.set(Math.sin(t * 0.7 + a.ph) * 0.08, a.yaw, 0);
          } else {
            a.yaw += dt * (0.25 + (a.ph % 1) * 0.2) * (j % 2 ? 1 : -1); a.p.x += Math.sin(a.yaw) * a.sp * dt; a.p.z += Math.cos(a.yaw) * a.sp * dt;
            var gk = Sf.ground(a.p.x, a.p.z) + 26 + (a.ph % 4) * 10 + Math.sin(t * 0.4 + a.ph) * 6; a.p.y += (gk - a.p.y) * Math.min(1, dt * 0.8);
            eu.set(0, a.yaw, (j % 2 ? -1 : 1) * 0.35);
          }
          var dh = Math.hypot(a.p.x - a.home.x, a.p.z - a.home.z); if (dh > 450) a.yaw = K.lerpAngle(a.yaw, Math.atan2(a.home.x - a.p.x, a.home.z - a.p.z), dt * 0.8);
          if (avoid && a.p.distanceTo(avoid) < 6) { a.p.addScaledVector(p3.subVectors(a.p, avoid).normalize(), dt * 8); }
          q.setFromEuler(eu); sc.setScalar(a.s); mtx.compose(a.p, q, sc); fl.im.setMatrixAt(j, mtx);
        });
        fl.im.instanceMatrix.needsUpdate = true;
      });
    };

    // ---- settlement, sites and the Quiet ruin
    FP.buildSettlement(Sf, R);
    R.SITES.forEach(function (s) { var o = FP.PROPS[s.kind](Sf, s, rng); Sf.sites.push({ s: s, obj: o, x: s.x, z: s.z, y: Sf.height(s.x, s.z) }); });
    Sf.quiet = FP.buildQuiet(Sf, R.QUIET, id);

    // ---- weather particles near the camera (snow, dust, ash)
    var wcount = 1400, wp = new Float32Array(wcount * 3), wg = new THREE.BufferGeometry(); for (var w = 0; w < wcount; w++) { wp[w * 3] = (rng() - 0.5) * 120; wp[w * 3 + 1] = rng() * 60; wp[w * 3 + 2] = (rng() - 0.5) * 120; }
    wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    var wcol = R.snow ? 0xffffff : R.dust ? 0xd9a070 : R.ash ? 0x6a5a55 : 0xfff2c0;
    var wmat = new THREE.PointsMaterial({ color: wcol, size: R.snow ? 0.12 : R.dust ? 0.07 : R.ash ? 0.1 : 0.05, transparent: true, opacity: R.flora === 'calder' ? 0.5 : 0.8, depthWrite: false, map: K.glowTex() });
    var wpts = new THREE.Points(wg, wmat); wpts.frustumCulled = false; Sf.root.add(wpts);
    var drift = R.snow ? new V3(0.6, -1.2, 0.3) : R.dust ? new V3(7, -0.3, 3) : R.ash ? new V3(0.4, -0.5, 0.2) : new V3(0.3, 0.2, 0.2);
    var embers = R.ash ? K.Particles(Sf.root, 400, {}) : null;
    Sf.fx.push(function (dt, t, cam) {
      for (var i = 0; i < wcount; i++) {
        var x = wp[i * 3] + drift.x * dt + Math.sin(t + i) * 0.02, y = wp[i * 3 + 1] + drift.y * dt, z = wp[i * 3 + 2] + drift.z * dt;
        var rx = x - cam.x, ry = y - cam.y, rz = z - cam.z;
        if (rx > 60) x -= 120; else if (rx < -60) x += 120; if (rz > 60) z -= 120; else if (rz < -60) z += 120; if (ry < -20) y += 60; else if (ry > 40) y -= 60;
        wp[i * 3] = x; wp[i * 3 + 1] = y; wp[i * 3 + 2] = z;
      }
      wg.attributes.position.needsUpdate = true; sky.position.copy(cam); sky.material.uniforms.uT.value = t;
      if (embers) { for (var e = 0; e < 3; e++) { var ex = cam.x + (Math.random() - 0.5) * 160, ez = cam.z + (Math.random() - 0.5) * 160; if (Sf.height(ex, ez) < R.lava + 1) embers.spawn(ex, R.lava + 0.5, ez, (Math.random() - 0.5), 2 + Math.random() * 3, (Math.random() - 0.5), 0xff7a2a, 2 + Math.random() * 2, 0.25, -0.3, 0.4); } embers.update(dt, 600); }
    });
    // dynamic grass field around the player (Calder, Vask scrub)
    if (R.grass) FP.grassField(Sf, R);
    Sf.update = function (dt, t, cam, avoid) { Sf.fx.forEach(function (f) { f(dt, t, cam); }); Sf.updateFauna(dt, t, avoid); if (Sf.grass) Sf.grass(cam); };
    Sf.show = function (on) { Sf.root.visible = on; };
    Sf.HALF = HALF;
    return Sf;
  };

  /* ---------------------------------------------------------------- grass: 9000 blades re-seeded around the camera */
  FP.grassField = function (Sf, R) {
    var n = 9000, blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.09, 0, 0, 0.09, 0, 0, -0.05, 0.45, 0.02, 0.05, 0.45, 0.02, 0, 0.9, 0.08], 3));
    blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); blade.computeVertexNormals();
    var gm = new THREE.MeshStandardMaterial({ color: new THREE.Color().fromArray(R.grass), roughness: 0.8, side: THREE.DoubleSide });
    gm.userData.uT = { value: 0 };
    gm.onBeforeCompile = function (sh) {
      sh.uniforms.uT = gm.userData.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; varying float vHt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHt = position.y / 0.9;\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3; transformed.x += sin(uT * 1.8 + ph) * 0.12 * vHt * vHt; transformed.z += cos(uT * 1.3 + ph) * 0.06 * vHt * vHt;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHt;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.7 + 0.5 * vHt;');
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(0.0, 1.0, 0.0);');
    };
    var im = new THREE.InstancedMesh(blade, gm, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.frustumCulled = false; im.receiveShadow = true; Sf.root.add(im);
    var lastX = 1e9, lastZ = 1e9, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new V3(), p = new V3(), c = new THREE.Color(), RAD = 48;
    Sf.fx.push(function (dt, t) { gm.userData.uT.value = t; });
    Sf.grass = function (cam) {
      var cx = Math.round(cam.x / 8) * 8, cz = Math.round(cam.z / 8) * 8;
      if (Math.abs(cx - lastX) < 8 && Math.abs(cz - lastZ) < 8) return; lastX = cx; lastZ = cz;
      var k = 0, step = RAD * 2 / Math.sqrt(n);
      for (var gz = -RAD; gz < RAD && k < n; gz += step) for (var gx = -RAD; gx < RAD && k < n; gx += step) {
        var wx = Math.floor((cx + gx) / step) * step, wz = Math.floor((cz + gz) / step) * step, hsh = FP.h3(wx * 0.13, wz * 0.71, 3.1);
        var x = wx + (FP.h3(wx, wz, 1) - 0.5) * step * 1.8, z = wz + (FP.h3(wz, wx, 2) - 0.5) * step * 1.8, y = Sf.height(x, z);
        var dens = K.noise2(x * 0.02, z * 0.02), sl = Sf.normal(x, z, p).y;
        var ok = dens > 0.25 && sl > 0.85 && (R.water == null || y > R.water + 1.5) && Math.hypot(x, z) > 60 && (gx * gx + gz * gz) < RAD * RAD;
        e.set((hsh - 0.5) * 0.5, hsh * 20, (FP.h3(wz, wx, 5) - 0.5) * 0.5); q.setFromEuler(e); var sz = ok ? 0.7 + hsh * 1.1 : 0; s.set(sz, sz * (0.8 + dens), sz);
        p.set(x, y - 0.05, z); m.compose(p, q, s); im.setMatrixAt(k, m); c.setScalar(0.75 + hsh * 0.5); im.setColorAt(k, c); k++;
      }
      for (; k < n; k++) { m.makeScale(0, 0, 0); im.setMatrixAt(k, m); }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    };
  };
})();
