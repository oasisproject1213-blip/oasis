/* =====================================================================================
   NEON CITY · HALCYON WARD  ·  the city itself
   Layout: a 9 x 9 grid of blocks (80 m cells, 16 m roads, 5 m sidewalks) ringed by a solid
   outer wall of towers, a skyline beyond that, and Halcyon Square in the middle.

   Draw-call budget (why it stays smooth):
     every building box in the city        -> 1 instanced draw, windows drawn procedurally in GLSL
     every neon sign                       -> 2 merged draws (horizontal + vertical atlases)
     every billboard                       -> 1 merged draw
     roads + sidewalks                     -> 1 draw with a wet-asphalt shader + planar reflection
     streetlights, traffic lights, beams   -> instanced
   EXPAND: add a district by changing NC.C.N, or give a block a special job in SPECIAL below.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit;
  var NC = window.NC = window.NC || {};
  var C = NC.C = { N: 9, CELL: 80, ROAD: 16, HALF: 8, BLOCK: 64, WALK: 5, CURB: 0.2, LAMP: [16, 40, 64] };
  C.ORIG = C.N * C.CELL / 2;                    // 360: city spans -368..368 (outer road edges)
  C.EDGE = C.ORIG + C.HALF;
  NC.roadLine = function (k) { return k * C.CELL - C.ORIG; };
  NC.blockCenter = function (i) { return (i + 0.5) * C.CELL - C.ORIG; };
  /* which block a point is in (or null on a road) */
  NC.blockAt = function (x, z) {
    var ux = x + C.ORIG, uz = z + C.ORIG, i = Math.floor(ux / C.CELL), j = Math.floor(uz / C.CELL);
    if (i < 0 || j < 0 || i >= C.N || j >= C.N) return null;
    var lx = ux - i * C.CELL, lz = uz - j * C.CELL;
    if (lx < C.HALF || lx > C.CELL - C.HALF || lz < C.HALF || lz > C.CELL - C.HALF) return null;
    return { i: i, j: j, lx: lx - C.CELL / 2, lz: lz - C.CELL / 2 };
  };
  NC.groundY = function (x, z) { if (Math.abs(x) > C.EDGE || Math.abs(z) > C.EDGE) return C.CURB; return NC.blockAt(x, z) ? C.CURB : 0; };

  /* ---------- shared GLSL ---------- */
  NC.GLSL = [
    'float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h12(i),h12(i+vec2(1,0)),u.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),u.x), u.y); }',
    'float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*vnoise(p); p=p*2.03+17.1; a*=0.5; } return v; }',
    'vec3 hueCol(float h){ return 0.5+0.5*cos(6.2831*(h+vec3(0.0,0.33,0.67))); }',
    'uniform vec3 uFogLow; uniform vec3 uFogHigh; uniform float uFogDen; uniform float uFlash; uniform float uHazeT;',
    'vec3 cityFog(vec3 col, vec3 wp){ float d = length(wp - cameraPosition); float hf = exp(-max(wp.y,0.0)*0.0085);',
    '  float f = 1.0 - exp(-pow(d*uFogDen, 1.35)); f *= mix(0.45, 1.0, hf); vec3 fc = mix(uFogHigh, uFogLow, hf) * (1.0 + uFlash*1.6);',
    // street haze: a low, slowly drifting layer lit by the neon below it (magenta in some streets, cyan in others)
    '  float gh = exp(-max(wp.y, 0.0)/9.0) * (1.0 - exp(-d*0.018)) * (0.75 + 0.5*vnoise(wp.xz*0.03 + vec2(uHazeT*0.05, 0.0)));',
    '  vec3 hc = mix(vec3(0.42,0.10,0.36), vec3(0.08,0.26,0.40), smoothstep(0.3, 0.7, vnoise(wp.xz*0.005 + 7.0)));',
    '  col = mix(col, hc*0.55, clamp(gh*0.28, 0.0, 0.4));',
    '  return mix(col, fc, clamp(f,0.0,1.0)); }'
  ].join('\n');
  NC.fogUniforms = function () { return { uFogLow: NC.U.fogLow, uFogHigh: NC.U.fogHigh, uFogDen: NC.U.fogDen, uFlash: NC.U.flash, uTime: NC.U.time, uHazeT: NC.U.time }; };
  NC.U = {
    time: { value: 0 }, flash: { value: 0 }, wet: { value: 1 }, rain: { value: 1 },
    fogLow: { value: new THREE.Color(0.25, 0.075, 0.25) }, fogHigh: { value: new THREE.Color(0.025, 0.03, 0.08) }, fogDen: { value: 0.0042 }
  };

  NC.solids = [];          // building footprints for collision: {x0,x1,z0,z1,h}
  NC.grid = {};            // block "i,j" -> list of solids (fast lookup)
  NC.signSpots = [];       // places NPCs/missions can use
  var rng = K.rng(9091);

  /* ================================================================ buildings */
  var BuildingShader = {
    vertex: [
      'attribute vec4 aData; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vS; varying vec4 vD;',
      'void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.0); vW = wp.xyz; vN = normal; vL = position;',
      ' vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vD = aData;',
      ' gl_Position = projectionMatrix * viewMatrix * wp; }'
    ].join('\n'),
    fragment: function () {
      return [
        'uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vS; varying vec4 vD;', NC.GLSL,
        // interior mapping: every window is a little room with depth (walls, lit ceiling, furniture, art)
        'vec3 room(vec2 f, vec3 d, vec3 tint, float h, float aspect){',
        '  vec3 p = vec3(f, 0.0); float D = 0.7 + h*0.7; d.x /= aspect; vec3 s = step(0.0, d);',
        '  float tx = (s.x - p.x) / d.x, ty = (s.y - p.y) / d.y, tz = D / max(d.z, 1e-3); float t = min(min(tx, ty), tz);',
        '  vec3 q = p + d*t; float dep = q.z / D; vec3 c;',
        '  if (t == tz) { c = tint * (0.7 + 0.25*q.y);',
        '    c *= 1.0 - 0.75 * step(q.y, 0.26 + 0.12*step(0.5, h)) * step(0.15 + 0.3*h, q.x) * step(q.x, 0.65 + 0.3*h);',
        '    c = mix(c, tint.zxy*0.8, 0.6 * step(0.55, q.y)*step(q.y, 0.78)*step(0.6 - 0.4*h, q.x)*step(q.x, 0.82 - 0.4*h)*step(0.4, fract(h*13.0)));',
        '  } else if (t == ty) c = s.y > 0.5 ? tint*(0.8 - 0.4*dep) : tint*0.18*(1.0 - 0.5*dep);',
        '  else c = tint * (0.42 - 0.18*dep);',
        '  return c; }',
        'void main(){',
        ' vec3 n = normalize(vN); float seed = floor(vD.x * 16.0 + 0.5) / 16.0, kind = floor(vD.y + 0.5); float st = mod(vD.w, 4.0); float acc = step(3.5, vD.w);',
        ' vec3 nh = hueCol(vD.z); nh = normalize(nh+0.05)*1.2;',
        ' float u, width; if (abs(n.x) > 0.5) { u = vL.z + 0.5; width = vS.z; } else { u = vL.x + 0.5; width = vS.x; }',
        ' float fx = u * width, fy = vL.y * vS.y, baseY = vW.y - fy;',
        ' vec3 V = normalize(cameraPosition - vW); float fres = pow(1.0 - max(dot(V, n), 0.0), 3.0);',
        ' vec3 col = vec3(0.022,0.024,0.032) * (0.75 + 0.5*h12(vec2(seed, 3.1)));',
        ' col *= 0.85 + 0.3*vnoise(vec2(fx*0.4, vW.y*0.15) + seed);',
        ' if (n.y > 0.5) {',
        '   col = vec3(0.018,0.019,0.024) * (0.7+0.6*vnoise(vW.xz*0.3)); vec2 g = fract(vW.xz*0.25); col *= 0.85 + 0.15*step(0.06, min(g.x,g.y));',
        ' } else if (n.y < -0.5) { col = vec3(0.01); }',
        ' else if (kind > 0.5 && kind < 1.5) {',               // roof equipment: metal
        '   col = vec3(0.04,0.042,0.05) + fres*0.05; col *= 0.7 + 0.3*step(0.5, fract(fy*2.0));',
        ' } else if (kind > 2.5 && kind < 3.5) {',             // crown / spire: animated light bands
        '   col = vec3(0.02,0.02,0.03) + nh * 2.2 * step(0.78, fract(fy*0.2 - uTime*0.25)) + nh*0.25;',
        ' } else {',
        '   vec2 cs = st < 0.5 ? vec2(2.6,3.6) : st < 1.5 ? vec2(1.6,3.6) : st < 2.5 ? vec2(1.4,3.6) : vec2(3.2,3.0);',
        '   vec2 cell = floor(vec2(fx, fy) / cs); vec2 f = fract(vec2(fx, fy) / cs);',
        // window rectangle per facade style, anti-aliased with screen-space derivatives (crisp, no shimmer)
        '   vec4 wr = st < 0.5 ? vec4(0.18,0.22,0.82,0.86) : st < 1.5 ? vec4(0.05,0.3,1.0,0.92) : st < 2.5 ? vec4(0.04,0.07,1.0,1.0) : vec4(0.35,0.3,0.65,0.75);',
        '   vec2 aa = max(fwidth(f), vec2(1e-4)) * 0.8;',
        '   float win = smoothstep(wr.x-aa.x, wr.x+aa.x, f.x)*smoothstep(wr.z+aa.x, wr.z-aa.x, f.x)*smoothstep(wr.y-aa.y, wr.y+aa.y, f.y)*smoothstep(wr.w+aa.y, wr.w-aa.y, f.y);',
        '   if (st > 0.5 && st < 2.5) win = smoothstep(wr.x-aa.x, wr.x+aa.x, f.x)*smoothstep(wr.y-aa.y, wr.y+aa.y, f.y)*(st < 1.5 ? smoothstep(wr.w+aa.y, wr.w-aa.y, f.y) : 1.0);',
        '   vec4 fr = wr + vec4(-0.035, -0.03, 0.035, 0.03);',
        '   float outer = smoothstep(fr.x-aa.x, fr.x+aa.x, f.x)*smoothstep(fr.z+aa.x, fr.z-aa.x, f.x)*smoothstep(fr.y-aa.y, fr.y+aa.y, f.y)*smoothstep(fr.w+aa.y, fr.w-aa.y, f.y);',
        '   if (st > 1.5 && st < 2.5) outer = 1.0;',
        '   float frame = clamp(outer - win, 0.0, 1.0);',
        // facade surface: concrete panels with rain streaks, floor slabs, sills that catch the street light
        '   float streak = vnoise(vec2(fx*1.9, fy*0.045 + seed*5.0)); col *= 0.72 + 0.55*streak;',
        '   float panel = step(0.97, fract(fx/(cs.x*2.0))) + step(0.985, fract(fy/cs.y)); col *= 1.0 - 0.35*clamp(panel, 0.0, 1.0);',
        '   float sill = smoothstep(fr.y - 0.06, fr.y - 0.035, f.y) * smoothstep(fr.y + aa.y, fr.y - aa.y, f.y) * step(wr.x, f.x + 0.06) * step(f.x, wr.z + 0.06);',
        '   float slab = smoothstep(0.035 + aa.y, 0.035 - aa.y, f.y);',
        '   vec3 streetL = mix(vec3(0.9,0.25,0.75), vec3(0.25,0.75,1.0), vnoise(vW.xz*0.015 + 2.0)) * exp(-fy/22.0);',
        '   col += (sill * 0.06 + slab * 0.03 * step(st, 2.5)) * (vec3(0.5,0.55,0.7) + streetL);',
        '   col += uFogLow * 0.07 * fres + streetL * 0.012;',
        // vertical fins on the slab towers: every few columns a pilaster with a lit edge
        '   float fin = st > 0.5 && st < 1.5 ? step(2.5, mod(cell.x, 3.0)) * smoothstep(0.06 + aa.x, 0.06 - aa.x, f.x) : 0.0;',
        '   float floorLit = 0.1 + 0.34*h12(vec2(cell.y, seed*7.7)) * step(0.25, h12(vec2(floor(cell.y/3.0), seed)));',
        '   float r = h12(cell + seed*13.17 + floor(fx/width*0.0));',
        '   float lit = step(r, floorLit) * step(4.4, fy);',
        '   vec3 wc = mix(vec3(1.0,0.66,0.36), vec3(0.55,0.74,1.0), step(0.55, h12(cell*1.7+seed)));',
        '   wc = mix(wc, nh*1.3, step(0.93, h12(cell*3.1+seed)));',
        '   float br = 0.35 + 0.6*h12(cell*2.3+seed*1.3);',
        '   if (h12(cell+0.37) > 0.985) br *= step(0.35, fract(sin(uTime*3.0 + cell.x*7.0)*43758.0));',
        '   if (kind > 3.5) br *= 0.8;',
        '   vec3 glass = vec3(0.012,0.016,0.03) + uFogLow*fres*0.45 + vec3(0.02,0.03,0.06)*fres;',
        '   vec3 T = abs(n.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);',
        '   vec3 rd = -V; vec3 dT = vec3(dot(rd, T), rd.y, max(dot(rd, -n), 0.05));',
        '   float hr = h12(cell*5.3 + seed);',
        '   vec3 inside = room(f, dT, wc, hr, cs.x/cs.y);',
        '   float blind = step(0.72, h12(cell*0.71+seed)) * step(1.0 - f.y, 0.25 + 0.6*h12(cell+seed*3.0)) * (0.6 + 0.4*step(0.5, fract(f.y*18.0)));',
        '   vec3 win3 = mix(inside * (lit > 0.5 ? br*1.35 : 0.035), wc*br*0.55*lit + vec3(0.01), blind);',
        // far away: the cells shrink below a pixel, so fade to a soft average instead of sparkling noise
        '   vec2 fw = fwidth(vec2(fx, fy) / cs); float far = smoothstep(0.3, 0.75, max(fw.x, fw.y));',
        '   float farLit = vnoise(vec2(fx/(cs.x*3.0), fy/(cs.y*2.0)) + seed*3.7); farLit = smoothstep(0.45, 0.9, farLit) * 0.55;',
        '   vec3 farCol = mix(col, glass, 0.6) + mix(vec3(1.0,0.66,0.36), vec3(0.55,0.74,1.0), 0.35) * farLit * 0.42 * step(4.4, fy);',
        // lintel shadow + side reveal: the glass sits back from the wall
        '   float recess = mix(0.45, 1.0, smoothstep(wr.w, wr.w - 0.14, f.y)) * mix(0.7, 1.0, smoothstep(wr.x, wr.x + 0.08, f.x));',
        // neon glints: the glass picks up the nearest signs as soft vertical smears
        '   vec3 glint = hueCol(vD.z + 0.5*vnoise(vec2(fx*0.07, 3.0))) * smoothstep(0.62, 0.95, vnoise(vec2(fx*0.18 + seed, fy*0.03))) * exp(-fy/30.0) * 0.18 * (0.3 + fres);',
        '   col = mix(col, (glass + glint) * recess + win3 * mix(1.0, recess, 0.6), win);',
        '   col = mix(col, vec3(0.05,0.055,0.07) + fres*0.06 + streetL*0.05, frame * 0.9);',
        '   col = mix(col, vec3(0.012,0.012,0.016) + nh * 0.05 * step(0.6, h12(vec2(seed, 4.0))), fin);',
        '   col = mix(col, farCol, far);',
        '   if (fy < 4.4 && kind < 0.5) {',                       // ground-floor shopfront
        '     float bay = fract(fx/5.0); float shop = step(0.06,bay)*step(bay,0.94)*step(0.25,fy)*step(fy,3.2);',
        '     vec3 sc = mix(vec3(1.0,0.75,0.5), nh, 0.55) * (0.9 + 0.6*h12(vec2(floor(fx/5.0), seed)));',
        '     vec2 sf = vec2(fract(fx/5.0), clamp((fy-0.25)/2.95, 0.0, 1.0)); vec3 T2 = abs(n.x) > 0.5 ? vec3(0.0,0.0,1.0) : vec3(1.0,0.0,0.0);',
        '     vec3 shopIn = room(sf, vec3(dot(-V, T2), -V.y, max(dot(-V, -n), 0.05)), sc, h12(vec2(floor(fx/5.0), seed+4.0)), 5.0/2.95) * 0.62;',
        '     col = mix(col, shopIn, shop*step(0.3, h12(vec2(floor(fx/5.0)+2.0, seed))));',
        '     col += nh * 2.6 * smoothstep(0.08, 0.0, abs(fy - 3.55)) * step(0.4, h12(vec2(seed, 9.0)));',
        '   }',
        '   col += mix(vec3(0.9,0.2,0.7), vec3(0.2,0.7,1.0), vnoise(vW.xz*0.02)) * 0.07 * exp(-fy/9.0);',   // street glow
        // cornice: a parapet band along the top edge, and contact shadow where the wall meets the street
        '   float corn = smoothstep(0.75 + aa.y*cs.y, 0.7, vS.y - fy) * step(kind, 0.5) * step(8.0, vS.y);',
        '   col = mix(col, vec3(0.05,0.052,0.066) + fres*0.08 + nh*0.03, corn);',
        '   col += nh * 0.5 * smoothstep(0.08, 0.0, abs(vS.y - fy - 0.78)) * corn * step(0.5, h12(vec2(seed, 11.0)));',
        '   col *= 0.55 + 0.45*smoothstep(0.0, 1.4, vW.y);',
        ' }',
        ' if (acc > 0.5 && abs(n.y) < 0.5) { float ed = min(fx, width - fx); col += nh * 2.4 * smoothstep(0.22, 0.05, ed); col += nh * 2.4 * smoothstep(0.3, 0.05, vS.y - fy); }',
        ' col += uFlash * 0.25 * fres;',
        ' gl_FragColor = vec4(cityFog(col, vW), 1.0); }'
      ].join('\n');
    }
  };
  function buildingMaterial() {
    return new THREE.ShaderMaterial({ uniforms: NC.fogUniforms(), vertexShader: BuildingShader.vertex, fragmentShader: BuildingShader.fragment(), extensions: { derivatives: true } });
  }

  var boxes = [];   // {x, y, z, w, h, d, seed, kind, hue, style}
  function box(x, y, z, w, h, d, kind, hue, style, seed) { boxes.push({ x: x, y: y, z: z, w: w, h: h, d: d, kind: kind || 0, hue: hue == null ? rng() : hue, style: style || 0, seed: seed == null ? rng() * 100 : seed }); }
  function solid(x0, x1, z0, z1, h, key) { var s = { x0: x0, x1: x1, z0: z0, z1: z1, h: h }; NC.solids.push(s); (NC.grid[key] = NC.grid[key] || []).push(s); }
  var PAL = [0.83, 0.5, 0.55, 0.92, 0.12, 0.75, 0.62, 0.0];   // neon hues the city favours (magenta, cyan, teal...)

  /* a tower on a lot: podium + tiers + crown + roof kit + signs */
  function tower(cx, cz, w, d, H, key, faces) {
    var hue = PAL[Math.floor(rng() * PAL.length)] + (rng() - 0.5) * 0.04, style = Math.floor(rng() * 4), accent = rng() < 0.32 ? 4 : 0, seed = rng() * 100;
    var podH = 5 + Math.floor(rng() * 3) * 4.4;
    if (H < 16) { box(cx, 0, cz, w, H, d, 0, hue, style + accent, seed); solid(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, H, key); roofKit(cx, H, cz, w, d); signs(cx, cz, w, d, H, hue, faces); return; }
    box(cx, 0, cz, w, podH, d, 0, hue, (style + 1) % 4, seed + 1);
    var y = podH, tw = w * (0.78 + rng() * 0.2), td = d * (0.78 + rng() * 0.2), ox = (rng() - 0.5) * (w - tw), oz = (rng() - 0.5) * (d - td);
    var tiers = H > 90 ? 3 : H > 45 ? 2 : 1, remaining = H - podH;
    for (var t = 0; t < tiers; t++) {
      var th = t === tiers - 1 ? remaining : remaining * (0.45 + rng() * 0.25);
      box(cx + ox, y, cz + oz, tw, th, td, 0, hue, style + accent, seed);
      y += th; remaining -= th;
      if (t < tiers - 1) { tw *= 0.7 + rng() * 0.15; td *= 0.7 + rng() * 0.15; }
    }
    if (H > 70 && rng() < 0.55) box(cx + ox, y, cz + oz, tw * 0.92, 4 + rng() * 6, td * 0.92, 3, hue, 0, seed);
    if (H > 110 && rng() < 0.5) { var sh = 12 + rng() * 30; box(cx + ox, y, cz + oz, 1.2, sh, 1.2, 1, hue); NC.blinkers.push(new THREE.Vector3(cx + ox, y + sh + 0.6, cz + oz)); }
    solid(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, H, key);
    roofKit(cx + ox, y, cz + oz, tw, td);
    signs(cx, cz, w, d, H, hue, faces);
    if (H > 60 && rng() < 0.35) NC.boards.push({ cx: cx, cz: cz, w: w, d: d, y: podH + 8 + rng() * Math.min(40, H - podH - 20), faces: faces });
  }
  function roofKit(cx, y, cz, w, d) {
    var n = 1 + Math.floor(rng() * 4);
    for (var i = 0; i < n; i++) { var bw = 2 + rng() * 4, bd = 2 + rng() * 4; box(cx + (rng() - 0.5) * (w - bw), y, cz + (rng() - 0.5) * (d - bd), bw, 1.2 + rng() * 2.5, bd, 1); }
    if (rng() < 0.3) { box(cx + (rng() - 0.5) * w * 0.5, y, cz + (rng() - 0.5) * d * 0.5, 0.25, 6 + rng() * 10, 0.25, 1); }
  }

  /* ---------- neon signs (merged, two atlases) ---------- */
  var WORDS = ['RAMEN', 'HOTEL', 'BAR', 'SYNTH', 'OASIS', 'NOODLES', 'ARCADE', '24H', 'KARAOKE', 'LIVE', 'MOTEL', 'CHROME', 'VOID', 'HALCYON', 'NEON', 'OPEN', 'TATTOO', 'DINER', 'BOOKS', 'PHARMA', 'CAFE', 'GARAGE', 'JAZZ', 'MEDIC', 'LUCKY 8', 'DREAM', 'EXIT', 'PARKING', 'SUSHI', 'CLUB', 'DATA', 'MÖBIUS', 'LOW NOTE', 'TEA', 'REPAIR', 'PAWN', 'GYM', 'CINEMA', 'NOVA', 'ZEN', 'HONEY', 'LOTUS', 'DUMPLING', 'SPIRIT', 'ORBIT', 'ECHO', 'PULSE', 'HAVEN'];
  var GLY = '◇△○□✕◈▽◎▣☰∴≡'.split('');
  function signAtlas(vertical) {
    var cols = vertical ? 16 : 4, rows = vertical ? 4 : 16, sw = vertical ? 128 : 512, sh = vertical ? 512 : 128;
    return K.canvasTex(2048, 2048, function (g) {
      g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      for (var k = 0; k < cols * rows; k++) {
        var cx = (k % cols) * sw + sw / 2, cy = Math.floor(k / cols) * sh + sh / 2;
        g.save(); g.translate(cx, cy);
        if (!vertical) {
          var w = WORDS[k % WORDS.length]; g.font = '700 ' + (w.length > 6 ? 66 : 84) + 'px "Pixelify Sans", "Space Grotesk", sans-serif';
          if (k % 5 === 0) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; g.strokeRect(-sw / 2 + 12, -sh / 2 + 12, sw - 24, sh - 24); }
          g.shadowColor = '#fff'; g.shadowBlur = 18; g.fillStyle = '#fff'; g.fillText(w, 0, 4); g.shadowBlur = 0; g.fillText(w, 0, 4);
        } else {
          var word = k % 3 === 0 ? (WORDS[(k * 7) % WORDS.length]) : null; g.font = '700 70px "Pixelify Sans", sans-serif'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 14;
          var chars = word ? word.replace(/\s/g, '').slice(0, 6).split('') : [GLY[k % GLY.length], GLY[(k * 3) % GLY.length], GLY[(k * 5 + 1) % GLY.length], GLY[(k * 7 + 2) % GLY.length]];
          var step = sh / (chars.length + 0.6);
          chars.forEach(function (ch, i) { g.fillText(ch, 0, -sh / 2 + step * (i + 0.8)); });
          g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeRect(-sw / 2 + 10, -sh / 2 + 10, sw - 20, sh - 20);
        }
        g.restore();
      }
    });
  }
  var signQuads = { h: [], v: [] };
  /* faces: which sides of the lot face a street: array of [nx, nz] */
  function signs(cx, cz, w, d, H, hue, faces) {
    faces.forEach(function (f) {
      var nx = f[0], nz = f[1], half = nx ? w / 2 : d / 2, along = nx ? d : w;
      var n = 1 + Math.floor(rng() * (along > 30 ? 3 : 2));
      for (var i = 0; i < n; i++) {
        var off = (rng() - 0.5) * (along - 8), col = new THREE.Color().setHSL((PAL[Math.floor(rng() * PAL.length)] + 1) % 1, 1, 0.55);
        var px = cx + nx * (half + 0.12) + (nz ? off : 0), pz = cz + nz * (half + 0.12) + (nx ? off : 0);
        if (rng() < 0.55) {            // flat horizontal sign on the facade
          var sw2 = 5 + rng() * 6, y = 4.2 + rng() * Math.min(14, H - 6);
          signQuads.h.push({ x: px, y: y, z: pz, w: sw2, h: sw2 / 4, nx: nx, nz: nz, slot: Math.floor(rng() * 64), col: col, blade: false });
        } else {                       // vertical blade sign sticking out over the sidewalk
          var bh = 6 + rng() * 9, y2 = 5 + rng() * Math.min(20, Math.max(1, H - bh - 6));
          signQuads.v.push({ x: px + nx * 1.1, y: y2 + bh / 2, z: pz + nz * 1.1, w: bh / 4, h: bh, nx: nx, nz: nz, slot: Math.floor(rng() * 64), col: col, blade: true });
        }
      }
    });
  }
  function signMesh(list, tex, vertical) {
    var P = [], UV = [], CO = [], SE = [], I = [], v = 0, cols = vertical ? 16 : 4, rows = vertical ? 4 : 16;
    list.forEach(function (s) {
      var u0 = (s.slot % cols) / cols, v0 = 1 - (Math.floor(s.slot / cols) + 1) / rows, u1 = u0 + 1 / cols, v1 = v0 + 1 / rows;
      var sides = s.blade ? 2 : 1;
      for (var side = 0; side < sides; side++) {
        // tangent along the facade for flat signs; for blades, the sign plane is perpendicular to the facade
        var tx, tz, ox = 0, oz = 0;
        if (!s.blade) { tx = s.nz ? 1 : 0; tz = s.nx ? 1 : 0; if (s.nx > 0 || s.nz < 0) { tx = -tx; tz = -tz; } if (s.nz) { tx = s.nz > 0 ? 1 : -1; tz = 0; } if (s.nx) { tx = 0; tz = s.nx > 0 ? -1 : 1; } }
        else { tx = s.nx; tz = s.nz; if (side) { tx = -tx; tz = -tz; } var px2 = s.nz ? 1 : 0, pz2 = s.nx ? 1 : 0; ox = (side ? -1 : 1) * px2 * 0.06; oz = (side ? -1 : 1) * pz2 * 0.06; }
        var hw = s.w / 2, hh = s.h / 2;
        var cxs = [[-hw, -hh, u0, v0], [hw, -hh, u1, v0], [hw, hh, u1, v1], [-hw, hh, u0, v1]];
        cxs.forEach(function (c) { P.push(s.x + tx * c[0] + ox, s.y + c[1], s.z + tz * c[0] + oz); UV.push(c[2], c[3]); CO.push(s.col.r, s.col.g, s.col.b); SE.push(rng()); });
        I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
      }
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(CO, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(SE, 1)); g.setIndex(I);
    var m = new THREE.ShaderMaterial({
      uniforms: Object.assign({ map: { value: tex } }, NC.fogUniforms()),
      vertexShader: 'attribute vec3 aCol; attribute float aSeed; varying vec2 vUv; varying vec3 vC; varying float vS; varying vec3 vW; void main(){ vUv=uv; vC=aCol; vS=aSeed; vec4 wp = modelMatrix*vec4(position,1.0); vW=wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }',
      fragmentShader: 'uniform sampler2D map; uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vS; varying vec3 vW;\n' + NC.GLSL +
        '\nvoid main(){ float t = texture2D(map, vUv).r; float fl = 1.0; if (vS > 0.9) fl = step(0.25, fract(sin(floor(uTime*12.0 + vS*90.0))*4375.5)); if (vS < 0.06) fl = 0.6 + 0.4*sin(uTime*3.0 + vS*100.0);' +
        ' vec3 c = vC * (t*3.4*fl) + vC*0.035; c = mix(c, vec3(1.0), t*t*0.35*fl); gl_FragColor = vec4(cityFog(c, vW), 1.0); }',
      side: THREE.DoubleSide
    });
    return new THREE.Mesh(g, m);
  }

  /* ---------- holo billboards (cycling ads, glitch transitions) ---------- */
  var ADS = [
    ['OASIS', 'welcome to the future', '#ff6ad5', '#6fd6ff'], ['MÖBIUS LABS', 'one side. infinite road.', '#7dffb2', '#9a7dff'],
    ['VOLT', 'the drink that hums', '#ffd36e', '#ff5a3a'], ['HALCYON TRANSIT', 'skyline line now open', '#6fd6ff', '#ffffff'],
    ['AUNTIE WEN', 'noodles since forever', '#ff8a5c', '#ffd36e'], ['ORBIT HOTELS', 'sleep above the rain', '#9a7dff', '#ff6ad5'],
    ['SKYTAXI', 'tap. fly. arrive.', '#5cffe9', '#ffd36e'], ['THE LOW NOTE', 'live synth · every night', '#ff3fd2', '#38f2ff']
  ];
  function adAtlas() {
    return K.canvasTex(2048, 2048, function (g) {
      ADS.forEach(function (a, i) {
        var x = (i % 2) * 1024, y = Math.floor(i / 2) * 512;
        var gr = g.createLinearGradient(x, y, x + 1024, y + 512); gr.addColorStop(0, '#05010c'); gr.addColorStop(1, '#120326');
        g.fillStyle = gr; g.fillRect(x, y, 1024, 512);
        g.globalAlpha = 0.35; for (var k = 0; k < 9; k++) { g.strokeStyle = k % 2 ? a[2] : a[3]; g.lineWidth = 3; g.beginPath(); g.arc(x + 820, y + 256, 40 + k * 26, 0, Math.PI * 2); g.stroke(); } g.globalAlpha = 1;
        g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.font = '700 ' + (a[0].length > 10 ? 92 : 128) + 'px "Pixelify Sans", sans-serif'; g.shadowColor = a[2]; g.shadowBlur = 30; g.fillStyle = a[2]; g.fillText(a[0], x + 60, y + 270);
        g.shadowBlur = 0; g.font = '500 46px "Space Grotesk", sans-serif'; g.fillStyle = a[3]; g.fillText(a[1], x + 64, y + 350);
        g.fillStyle = a[3]; g.fillRect(x + 64, y + 390, 220, 6);
      });
    });
  }
  function boardMesh(tex) {
    var P = [], UV = [], SL = [], I = [], v = 0;
    NC.boards.forEach(function (b, k) {
      var f = b.faces[k % b.faces.length]; if (!f) return;
      var nx = f[0], nz = f[1], bw = Math.min(16, (nx ? b.d : b.w) * 0.7), bh = bw * 0.5, half = nx ? b.w / 2 : b.d / 2;
      var x = b.cx + nx * (half + 0.4), z = b.cz + nz * (half + 0.4), tx = nz ? (nz > 0 ? 1 : -1) : 0, tz = nx ? (nx > 0 ? -1 : 1) : 0;
      [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].forEach(function (c) { P.push(x + tx * c[0] * bw / 2, b.y + c[1] * bh / 2, z + tz * c[0] * bw / 2); UV.push(c[2], c[3]); SL.push(k); });
      I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
      box(x - nx * 0.25, b.y - bh / 2 - 0.4, z - nz * 0.25, nx ? 0.5 : bw + 0.6, bh + 0.8, nz ? 0.5 : bw + 0.6, 1, 0.6);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aSlot', new THREE.Float32BufferAttribute(SL, 1)); g.setIndex(I);
    var m = new THREE.ShaderMaterial({
      uniforms: Object.assign({ map: { value: tex } }, NC.fogUniforms()),
      vertexShader: 'attribute float aSlot; varying vec2 vUv; varying float vSl; varying vec3 vW; void main(){ vUv=uv; vSl=aSlot; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }',
      fragmentShader: 'uniform sampler2D map; uniform float uTime; varying vec2 vUv; varying float vSl; varying vec3 vW;\n' + NC.GLSL +
        '\nvoid main(){ float cyc = uTime/7.0 + vSl*0.37; float idx = mod(floor(cyc) + vSl, 8.0); float ph = fract(cyc);' +
        ' float gl = smoothstep(0.92, 1.0, ph) + smoothstep(0.06, 0.0, ph); vec2 uv = vUv; uv.x += (h12(vec2(floor(uv.y*40.0), floor(uTime*20.0)))-0.5)*0.08*gl;' +
        ' vec2 a = vec2(mod(idx,2.0)*0.5, 1.0 - (floor(idx/2.0)+1.0)*0.25) + uv*vec2(0.5,0.25); vec3 c = texture2D(map, a).rgb;' +
        ' c *= 0.85 + 0.15*sin(vUv.y*500.0 + uTime*8.0); c *= 1.0 - gl*0.6*h12(vec2(floor(uTime*30.0), vSl)); c += vec3(0.4,0.8,1.0)*gl*0.3;' +
        ' float edge = smoothstep(0.0, 0.02, vUv.x)*smoothstep(1.0, 0.98, vUv.x)*smoothstep(0.0,0.03,vUv.y)*smoothstep(1.0,0.97,vUv.y);' +
        ' gl_FragColor = vec4(cityFog(c*2.1*edge + (1.0-edge)*vec3(0.5,0.9,1.0)*2.0, vW), 1.0); }',
      side: THREE.DoubleSide
    });
    return new THREE.Mesh(g, m);
  }

  /* ================================================================ ground: wet roads + sidewalks */
  function groundMesh() {
    var P = [], K2 = [], I = [], v = 0;
    function quad(a, b, c, d, kind) { [a, b, c, d].forEach(function (p) { P.push(p[0], p[1], p[2]); K2.push(kind); }); I.push(v, v + 2, v + 1, v, v + 3, v + 2); v += 4; }
    var E = C.EDGE + 90, y = C.CURB;
    quad([-E, 0, -E], [E, 0, -E], [E, 0, E], [-E, 0, E], 0);
    function slab(x0, x1, z0, z1) {
      quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 1);
      quad([x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1], 2);   // +z curb face
      quad([x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0], 2);   // -z
      quad([x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1], 2);   // +x
      quad([x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0], 2);   // -x
    }
    for (var i = 0; i < C.N; i++) for (var j = 0; j < C.N; j++) {
      var cx = NC.blockCenter(i), cz = NC.blockCenter(j), h = C.BLOCK / 2; slab(cx - h, cx + h, cz - h, cz + h);
    }
    // outer ring sidewalks
    slab(-E, E, -E, -C.EDGE); slab(-E, E, C.EDGE, E); slab(-E, -C.EDGE, -C.EDGE, C.EDGE); slab(C.EDGE, E, -C.EDGE, C.EDGE);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K2, 1)); g.setIndex(I);
    g.computeVertexNormals();
    var u = Object.assign({
      uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uHasRefl: { value: 0 }, uWet: NC.U.wet, uRain: NC.U.rain,
      uCarPos: { value: new THREE.Vector3(0, -100, 0) }, uCarDir: { value: new THREE.Vector3(0, 0, -1) }, uCarGlow: { value: new THREE.Color(0, 0, 0) }, uLights: { value: 0 },
      uLampCol: { value: new THREE.Color(0.55, 0.75, 1.0) }
    }, NC.fogUniforms());
    var m = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: 'attribute float aKind; varying vec3 vW; varying float vK; varying vec3 vN; void main(){ vK=aKind; vN=normal; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }',
      fragmentShader: [
        'uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uHasRefl, uWet, uRain, uTime, uLights; uniform vec3 uCarPos, uCarDir, uCarGlow, uLampCol;',
        'varying vec3 vW; varying float vK; varying vec3 vN;', NC.GLSL,
        'const float CELL = 80.0; const float HALF = 8.0; const float ORIG = ' + C.ORIG.toFixed(1) + ';',
        'float ripple(vec2 p, float t){ vec2 g = p*1.6; vec2 id = floor(g); vec2 f = fract(g)-0.5; float r = h12(id); float ph = fract(t*1.3 + r*7.0); vec2 c = vec2(h12(id+3.1), h12(id+5.7))*0.5-0.25; float d = length(f-c); return smoothstep(0.035, 0.0, abs(d - ph*0.42)) * (1.0-ph) * step(0.35, r); }',
        'void main(){',
        ' vec3 V = normalize(cameraPosition - vW); vec2 lp = mod(vW.xz + ORIG, CELL); vec2 dr = min(lp, CELL - lp);',
        ' bool rX = dr.x < HALF, rZ = dr.y < HALF; float inCity = step(abs(vW.x), ORIG+HALF+0.1)*step(abs(vW.z), ORIG+HALF+0.1);',
        ' float n1 = vnoise(vW.xz*1.7), n2 = fbm(vW.xz*0.07 + 3.0);',
        ' vec3 col; float refl; float puddle; vec3 mark = vec3(0.0);',
        ' if (vK < 0.5) {',
        '   col = vec3(0.018,0.019,0.024) * (0.75 + 0.5*n1) * (0.8 + 0.4*vnoise(vW.xz*0.15));',
        '   puddle = smoothstep(0.5, 0.6, n2);',
        '   if (inCity > 0.5) {',
        '     if (rX && !rZ) {',
        '       float m = step(0.1, dr.x)*step(dr.x, 0.26)*0.9 + step(3.9, dr.x)*step(dr.x, 4.1)*step(fract(vW.z/6.0), 0.45) + step(7.25, dr.x)*step(dr.x, 7.4);',
        '       float cw = step(HALF+0.6, dr.y)*step(dr.y, HALF+3.6)*step(fract(vW.x/1.1), 0.55)*step(dr.x, 7.0);',
        '       mark = (dr.x < 0.3 ? vec3(0.9,0.65,0.1) : vec3(0.75)) * max(m, cw) * (0.45 + 0.55*n1);',
        '       puddle = max(puddle, smoothstep(6.4, 7.8, dr.x)*0.7);',
        '     } else if (rZ && !rX) {',
        '       float m = step(0.1, dr.y)*step(dr.y, 0.26)*0.9 + step(3.9, dr.y)*step(dr.y, 4.1)*step(fract(vW.x/6.0), 0.45) + step(7.25, dr.y)*step(dr.y, 7.4);',
        '       float cw = step(HALF+0.6, dr.x)*step(dr.x, HALF+3.6)*step(fract(vW.z/1.1), 0.55)*step(dr.y, 7.0);',
        '       mark = (dr.y < 0.3 ? vec3(0.9,0.65,0.1) : vec3(0.75)) * max(m, cw) * (0.45 + 0.55*n1);',
        '       puddle = max(puddle, smoothstep(6.4, 7.8, dr.y)*0.7);',
        '     }',
        '   }',
        '   col += mark * 0.14; refl = mix(0.46, 0.95, puddle);',
        ' } else if (vK < 1.5) {',
        '   vec2 t = fract(vW.xz/1.5); col = vec3(0.04,0.041,0.048)*(0.8+0.4*h12(floor(vW.xz/1.5))); col *= 0.75 + 0.25*step(0.04, min(t.x,t.y));',
        '   puddle = smoothstep(0.6, 0.68, n2)*0.8; refl = mix(0.18, 0.8, puddle);',
        ' } else { col = vec3(0.05,0.05,0.055) * (0.7+0.3*n1); col = mix(col, vec3(0.25,0.2,0.04), step(0.5, fract((vW.x+vW.z)/4.0))*0.4); puddle = 0.0; refl = 0.12; }',
        // lamp pools (lamps every 24 m along both sides of every road)
        ' vec2 lc = vec2(min(min(abs(lp.y-16.0), abs(lp.y-40.0)), abs(lp.y-64.0)), min(min(abs(lp.x-16.0), abs(lp.x-40.0)), abs(lp.x-64.0)));',
        ' float pool = exp(-(pow(dr.x - (HALF-1.1), 2.0) + lc.x*lc.x)/30.0) + exp(-(pow(dr.y - (HALF-1.1), 2.0) + lc.y*lc.y)/30.0);',
        ' vec3 light = uLampCol * pool * 0.3 * inCity;',
        ' vec2 rc2 = vW.xz - uCarPos.xz; float cd = dot(rc2, rc2); light += uCarGlow * exp(-cd/7.0) * 0.9;',
        ' float pr = dot(rc2, uCarDir.xz); float lat = length(rc2 - uCarDir.xz*pr); light += vec3(0.85,0.9,1.0) * uLights * step(0.0, pr) * smoothstep(pr*0.32+1.2, pr*0.12, lat) * exp(-pr/22.0) * smoothstep(1.0, 3.0, pr) * 0.75;',
        ' col += col*light*14.0 + light*0.04;',
        // wet reflection with vertical streaking + rain ripples
        ' float rp = uRain > 0.01 ? ripple(vW.xz, uTime) + ripple(vW.xz*1.37+4.0, uTime*1.1) : 0.0; rp *= mix(0.25, 1.0, puddle);',
        ' vec2 dist = vec2(vnoise(vW.xz*2.2)-0.5, vnoise(vW.xz*2.2+9.0)-0.5) * mix(0.009, 0.0015, puddle) + rp*0.01;',
        ' float fres = 0.28 + 0.72*pow(1.0 - max(dot(V, vec3(0.0,1.0,0.0)), 0.0), 3.0);',
        ' col *= mix(1.0, 0.7, uWet*(1.0-puddle*0.5));',
        ' vec3 rcol;',
        ' if (uHasRefl > 0.5) { vec4 rc = uReflMat * vec4(vW, 1.0); vec2 ruv = rc.xy/rc.w + dist; float bl = mix(0.012, 0.002, puddle);',
        '   bl = mix(0.022, 0.003, puddle) * (0.6 + 0.8*vnoise(vW.xz*0.9));',
        // wet asphalt stretches lights vertically: a long one-sided tail plus a short symmetric blur
        '   rcol = texture2D(uRefl, ruv).rgb*0.3 + (texture2D(uRefl, ruv+vec2(0.0,bl)).rgb + texture2D(uRefl, ruv-vec2(0.0,bl)).rgb)*0.17 + (texture2D(uRefl, ruv+vec2(0.0,bl*2.6)).rgb + texture2D(uRefl, ruv-vec2(0.0,bl*2.6)).rgb)*0.11 + texture2D(uRefl, ruv-vec2(0.0,bl*5.0)).rgb*0.14;',
        '   rcol *= 1.15;',
        ' } else { rcol = mix(uFogLow*0.7, uFogHigh, 0.5) * (0.6 + 0.8*vnoise(vW.xz*0.05 + uTime*0.02)); }',
        ' col = mix(col, rcol, clamp(refl*fres*uWet, 0.0, 0.96)) + rp*0.06*vec3(0.6,0.7,1.0);',
        ' gl_FragColor = vec4(cityFog(col, vW), 1.0); }'
      ].join('\n'),
      side: THREE.DoubleSide
    });
    return new THREE.Mesh(g, m);
  }

  /* ================================================================ sky + skyline */
  function sky() {
    var m = new THREE.ShaderMaterial({
      uniforms: NC.fogUniforms(), side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: 'uniform float uTime; varying vec3 vD;\n' + NC.GLSL + '\nvoid main(){ float h = vD.y; vec3 top = vec3(0.006,0.007,0.02); vec3 hor = uFogLow*0.95 + vec3(0.05,0.0,0.06);' +
        ' vec3 col = mix(hor, top, smoothstep(-0.02, 0.45, h)); vec2 cp = vD.xz/(max(h,0.02)+0.12); float cl = fbm(cp*1.3 + vec2(uTime*0.01, 0.0)); cl = smoothstep(0.38, 0.85, cl);' +
        ' vec3 ccol = mix(uFogLow*1.1, vec3(0.03,0.03,0.06), smoothstep(0.0, 0.5, h)) * (0.6 + uFlash*3.0); col = mix(col, ccol, cl*smoothstep(-0.05, 0.15, h)*0.85);' +
        ' col += vec3(0.7,0.75,1.0)*uFlash*0.35*cl; gl_FragColor = vec4(col, 1.0); }'
    });
    var s = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; return s;
  }

  /* ================================================================ streetlights & traffic lights (instanced) */
  function streetlights(scene) {
    var spots = [];
    for (var k = 0; k <= C.N; k++) {
      var line = NC.roadLine(k);
      for (var b = 0; b < C.N; b++) {
        var base = NC.roadLine(b);
        C.LAMP.forEach(function (o) {
          [-1, 1].forEach(function (side) {
            spots.push({ x: line + side * (C.HALF + 0.9), z: base + o, ax: -side, az: 0 });
            spots.push({ x: base + o, z: line + side * (C.HALF + 0.9), ax: 0, az: -side });
          });
        });
      }
    }
    var n = spots.length;
    var poleG = new THREE.CylinderGeometry(0.08, 0.12, 7.5, 6); poleG.translate(0, 3.75, 0);
    var armG = new THREE.BoxGeometry(0.1, 0.1, 2.4); armG.translate(0, 7.4, 1.1);
    var headG = new THREE.BoxGeometry(0.35, 0.08, 1.1); headG.translate(0, 7.32, 2.0);
    var coneG = new THREE.ConeGeometry(2.6, 7.2, 20, 1, true); coneG.translate(0, -3.6 + 7.3, 2.0);
    var poleM = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.4, metalness: 0.8 });
    var headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.85, 1.0).multiplyScalar(3), toneMapped: false });
    var coneM = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(0.35, 0.55, 0.9) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ vY = position.y; vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); vD = length(cameraPosition - wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }',
      fragmentShader: 'uniform vec3 uCol; varying float vY; varying vec3 vN; varying vec3 vV; varying float vD; void main(){ float f = pow(abs(dot(vN, vV)), 1.6); float h = smoothstep(0.0, 7.3, vY); gl_FragColor = vec4(uCol * f * h * 0.085 * smoothstep(160.0, 40.0, vD) * smoothstep(1.0, 4.0, vD), 1.0); }'
    });
    var meshes = [new THREE.InstancedMesh(poleG, poleM, n), new THREE.InstancedMesh(armG, poleM, n), new THREE.InstancedMesh(headG, headM, n), new THREE.InstancedMesh(coneG, coneM, n)];
    var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    spots.forEach(function (s, i) { var yaw = Math.atan2(s.ax, s.az); Q.setFromAxisAngle(Y, yaw); P.set(s.x, C.CURB, s.z); M.compose(P, Q, one); meshes.forEach(function (m) { m.setMatrixAt(i, M); }); });
    meshes.forEach(function (m) { m.frustumCulled = false; scene.add(m); });
    meshes[3].renderOrder = 5; NC.lampSpots = spots;
  }
  /* traffic lights: one signal head per corner. NC.signal(i,j) tells cars whether N-S is green. */
  function trafficLights(scene) {
    var n = (C.N + 1) * (C.N + 1) * 4, i = 0;
    var poleG = new THREE.CylinderGeometry(0.09, 0.1, 5.2, 6); poleG.translate(0, 2.6, 0);
    var headG = new THREE.BoxGeometry(0.4, 1.1, 0.35); headG.translate(0, 4.9, 0);
    var lampG = new THREE.BoxGeometry(0.28, 0.28, 0.06); lampG.translate(0, 4.9, 0.2);
    var poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x111216, metalness: 0.8, roughness: 0.4 }), n);
    var heads = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.6 }), n);
    var lamps = new THREE.InstancedMesh(lampG, new THREE.MeshBasicMaterial({ toneMapped: false }), n);
    var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    NC.tl = [];
    for (var a = 0; a <= C.N; a++) for (var b = 0; b <= C.N; b++) {
      var x = NC.roadLine(a), z = NC.roadLine(b), phase = K.hash2(a, b) * 30;
      NC.tl.push({ a: a, b: b, phase: phase });
      [[1, 1, 0], [-1, -1, Math.PI], [1, -1, Math.PI / 2], [-1, 1, -Math.PI / 2]].forEach(function (c, k) {
        var ns = k < 2;   // this head faces N-S traffic
        Q.setFromAxisAngle(Y, c[2] + Math.PI); P.set(x + c[0] * (C.HALF + 0.6), C.CURB, z + c[1] * (C.HALF + 0.6)); M.compose(P, Q, one);
        poles.setMatrixAt(i, M); heads.setMatrixAt(i, M); lamps.setMatrixAt(i, M); lamps.setColorAt(i, new THREE.Color(0, 1, 0));
        NC.tl[NC.tl.length - 1]['h' + k] = { i: i, ns: ns }; i++;
      });
    }
    [poles, heads, lamps].forEach(function (m) { m.frustumCulled = false; scene.add(m); });
    var g = new THREE.Color(0.1, 3.0, 0.9), y = new THREE.Color(3.0, 2.0, 0.1), r = new THREE.Color(3.0, 0.08, 0.1);
    NC.signal = function (a, b, t) { var tl = NC.tl[a * (C.N + 1) + b]; if (!tl) return 1; var c = (t + tl.phase) % 26; return c < 11 ? 1 : c < 13 ? 0.5 : c < 24 ? -1 : -0.5; }; // 1 NS green, -1 EW green, +-0.5 amber
    var acc = 0;
    NC.updateLights = function (dt, t) {
      acc += dt; if (acc < 0.25) return; acc = 0;
      NC.tl.forEach(function (tl) {
        var s = NC.signal(tl.a, tl.b, t);
        for (var k = 0; k < 4; k++) { var h = tl['h' + k], st = h.ns ? s : -s; lamps.setColorAt(h.i, st === 1 ? g : (st === 0.5 || st === -0.5) ? (st > 0 ? y : r) : r); }
      });
      lamps.instanceColor.needsUpdate = true;
    };
  }

  /* ================================================================ Halcyon Square (centre plaza) */
  function plaza(scene, i, j) {
    var cx = NC.blockCenter(i), cz = NC.blockCenter(j);
    NC.plaza = new THREE.Vector3(cx, C.CURB, cz);
    // giant holographic Möbius ribbon: the OASIS sign, floating above the square
    if (OASIS.makeMobiusGeometry) {
      var mm = OASIS.makeMobiusMaterial(); mm.uniforms.uGlow.value = 1.1;
      var mob = new THREE.Mesh(OASIS.makeMobiusGeometry(9, 3.4, 260, 12), mm);
      mob.position.set(cx, 26, cz); mob.rotation.set(0.5, 0, 0.2); scene.add(mob); NC.mobius = mob;
      var base = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 1.2, 40), new THREE.MeshStandardMaterial({ color: 0x0c0d12, metalness: 0.9, roughness: 0.25 }));
      base.position.set(cx, C.CURB + 0.6, cz); scene.add(base);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(6.05, 0.06, 6, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.6, 2.2), toneMapped: false }));
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, C.CURB + 1.22, cz); scene.add(ring);
      solid(cx - 6, cx + 6, cz - 6, cz + 6, 1.2, i + ',' + j);
    }
    // plaza trees: sculpted leafy canopies, branching bark trunks and strings of fairy lights
    var T = NC.treeKit(), M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Sv = new THREE.Vector3(), Pv = new THREE.Vector3(), Yax = new THREE.Vector3(0, 1, 0);
    var trunks = new THREE.InstancedMesh(T.trunk, T.barkMat, 12), cans = new THREE.InstancedMesh(T.canopy, T.leafMat, 12);
    var lp = [], lc = [], col = new THREE.Color();
    for (var k = 0; k < 12; k++) {
      var a = k / 12 * Math.PI * 2, r = 19 + (k % 2) * 4, sc = 0.85 + ((k * 37) % 10) / 30;
      Pv.set(cx + Math.cos(a) * r, C.CURB, cz + Math.sin(a) * r); Qt.setFromAxisAngle(Yax, k * 2.1); Sv.set(sc, sc * (0.92 + (k % 3) * 0.06), sc);
      M.compose(Pv, Qt, Sv); trunks.setMatrixAt(k, M); cans.setMatrixAt(k, M);
      for (var q = 0; q < T.lights.length; q += 3) { var v = new THREE.Vector3(T.lights[q], T.lights[q + 1], T.lights[q + 2]).applyMatrix4(M); lp.push(v.x, v.y, v.z); col.setHSL(((k % 3) === 0 ? 0.52 : (k % 3) === 1 ? 0.1 : 0.88) + Math.random() * 0.04, 1, 0.62); lc.push(col.r, col.g, col.b); }
    }
    scene.add(trunks); scene.add(cans);
    var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    var fairy = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.2, map: K.glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    scene.add(fairy);
    // benches
    var bench = new THREE.BoxGeometry(2.4, 0.45, 0.6); bench.translate(0, 0.45, 0);
    var benches = new THREE.InstancedMesh(bench, new THREE.MeshStandardMaterial({ color: 0x2a2a33, metalness: 0.6, roughness: 0.4 }), 8);
    for (var b = 0; b < 8; b++) { var a2 = (b + 0.5) / 8 * Math.PI * 2; M.makeRotationY(-a2 + Math.PI / 2); M.setPosition(cx + Math.cos(a2) * 13, C.CURB, cz + Math.sin(a2) * 13); benches.setMatrixAt(b, M); }
    scene.add(benches);
  }

  /* ================================================================ tree kit (built once, shared)
     Canopy: 9 noise-displaced lobes with smooth radial normals, a leaf texture + bump on spherical UVs
     and baked occlusion in the vertex colours (dark underneath and inside, bright where the sky hits).
     Trunk: tapered bark with three limbs reaching into the canopy. Lights: points on the canopy skin. */
  NC.treeKit = function () {
    if (NC._treeKit) return NC._treeKit;
    var R = K.rng(77), P = [], N = [], UV = [], CO = [], lights = [], v = new THREE.Vector3(), n = new THREE.Vector3();
    var lobes = [[0, 4.6, 0, 1.55], [1.05, 4.15, 0.35, 1.15], [-0.95, 4.25, -0.4, 1.2], [0.3, 4.1, -1.05, 1.1], [-0.35, 4.0, 1.0, 1.1], [0.55, 5.35, 0.45, 1.05], [-0.6, 5.25, 0.3, 0.95], [0.1, 5.5, -0.6, 0.95], [0.0, 3.55, 0.0, 1.15]];
    lobes.forEach(function (L, li) {
      var g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position.array, cnt = p.length / 3, sx = R() * 10, sy = R() * 10;
      for (var i = 0; i < cnt; i++) {
        v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).normalize();
        var d = 1 + (K.noise2(v.x * 2.4 + sx, v.y * 2.4 + v.z * 1.7 + sy) - 0.5) * 0.42 + (K.noise2(v.x * 7 + sy, v.z * 7 - v.y * 3) - 0.5) * 0.16;
        n.copy(v);
        var x = L[0] + v.x * L[3] * d, y = L[1] + v.y * L[3] * d * 0.86, z = L[2] + v.z * L[3] * d;
        P.push(x, y, z); N.push(n.x, n.y * 1.1, n.z);
        UV.push(Math.atan2(v.z, v.x) / 6.2832 * 3 + li * 0.37, Math.acos(Math.max(-1, Math.min(1, v.y))) / 3.1416 * 1.6);
        var occ = 0.42 + 0.58 * Math.max(0, Math.min(1, (y - 2.9) / 3.0)) * (0.55 + 0.45 * Math.max(0, v.y * 0.5 + 0.5)) * (li === 8 ? 0.7 : 1);
        CO.push(occ * (0.85 + R() * 0.1), occ, occ * (0.9 + R() * 0.15));
        if (R() < 0.03 && v.y > -0.4) lights.push(x * 1.02, y * 1.0, z * 1.02);
      }
      g.dispose();
    });
    var canopy = new THREE.BufferGeometry();
    canopy.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); canopy.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    canopy.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); canopy.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3));
    canopy.normalizeNormals(); canopy.computeBoundingSphere();
    // leaf texture: thousands of small overlapping leaves in deep greens with teal edges
    var leafTex = K.canvasTex(512, 512, function (g) {
      g.fillStyle = '#0b1f16'; g.fillRect(0, 0, 512, 512);
      var r = K.rng(5);
      for (var i = 0; i < 2600; i++) {
        var x = r() * 512, y = r() * 512, a = r() * 6.28, l = 7 + r() * 9, w = l * (0.38 + r() * 0.15), h = 0.33 + r() * 0.08, lum = 10 + r() * 22;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = 'hsl(' + (h * 360) + ',' + (40 + r() * 25) + '%,' + lum + '%)';
        g.beginPath(); g.ellipse(0, 0, l, w, 0, 0, 6.28); g.fill();
        g.strokeStyle = 'rgba(120,255,210,' + (0.05 + r() * 0.1) + ')'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke();
        g.restore();
      }
    });
    leafTex.wrapS = leafTex.wrapT = THREE.RepeatWrapping; leafTex.anisotropy = 4;
    var leafMat = new THREE.MeshStandardMaterial({ map: leafTex, bumpMap: leafTex, bumpScale: 0.06, vertexColors: true, color: 0x86a898, roughness: 0.62, metalness: 0.0, emissive: new THREE.Color(0.0, 0.16, 0.13), emissiveMap: leafTex, emissiveIntensity: 0.55 });
    // bark: tapered trunk + three limbs, with a bark texture
    var barkTex = K.canvasTex(128, 256, function (g) {
      g.fillStyle = '#1b1411'; g.fillRect(0, 0, 128, 256); var r = K.rng(9);
      for (var i = 0; i < 220; i++) { g.strokeStyle = 'rgba(' + (40 + r() * 30 | 0) + ',' + (30 + r() * 22 | 0) + ',' + (24 + r() * 16 | 0) + ',' + (0.4 + r() * 0.5) + ')'; g.lineWidth = 1 + r() * 3; var x = r() * 128; g.beginPath(); g.moveTo(x, 0); for (var y = 0; y <= 256; y += 32) g.lineTo(x + (r() - 0.5) * 8, y); g.stroke(); }
    });
    barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
    var trunkG = K.merge([
      { geo: K.xf(new THREE.CylinderGeometry(0.13, 0.24, 3.6, 10, 4), 0, 1.8, 0), color: 0xffffff },
      { geo: K.xf(new THREE.CylinderGeometry(0.05, 0.11, 1.9, 7), 0.55, 3.75, 0.1, 0, 0, -0.62), color: 0xffffff },
      { geo: K.xf(new THREE.CylinderGeometry(0.05, 0.1, 1.7, 7), -0.5, 3.65, -0.25, 0.2, 0, 0.66), color: 0xffffff },
      { geo: K.xf(new THREE.CylinderGeometry(0.045, 0.09, 1.6, 7), 0.05, 3.7, 0.55, 0.62, 0, 0), color: 0xffffff },
      { geo: K.xf(new THREE.CylinderGeometry(0.3, 0.42, 0.25, 10), 0, 0.12, 0), color: 0x9a9a9a }
    ]);
    var barkMat = new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 0.04, vertexColors: true, roughness: 0.85 });
    NC._treeKit = { canopy: canopy, trunk: trunkG, leafMat: leafMat, barkMat: barkMat, lights: lights };
    return NC._treeKit;
  };

  /* ================================================================ elevated sky-rail with a train */
  function skyrail(scene) {
    var k = 3, x = NC.roadLine(k), H = 17;   // runs above road k (north-south), then loops along road 6
    var pillarG = new THREE.BoxGeometry(1.4, H, 1.4); pillarG.translate(0, H / 2, 0);
    var deckG = new THREE.BoxGeometry(5, 1.2, C.N * C.CELL + C.HALF * 2);
    var mat = new THREE.MeshStandardMaterial({ color: 0x1a1b22, roughness: 0.7, metalness: 0.4 });
    var pillars = new THREE.InstancedMesh(pillarG, mat, 30), M = new THREE.Matrix4(), c = 0;
    for (var z = -C.ORIG + 20; z < C.ORIG; z += 40) { M.makeTranslation(x, 0, z); pillars.setMatrixAt(c++, M); solid(x - 0.7, x + 0.7, z - 0.7, z + 0.7, H, Math.floor((x + C.ORIG) / C.CELL) + ',' + Math.floor((z + C.ORIG) / C.CELL)); }
    pillars.count = c; scene.add(pillars);
    var deck = new THREE.Mesh(deckG, mat); deck.position.set(x, H + 0.6, 0); scene.add(deck);
    var stripG = new THREE.BoxGeometry(0.08, 0.08, C.N * C.CELL);
    [-2.45, 2.45].forEach(function (o) { var s = new THREE.Mesh(stripG, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 2.4), toneMapped: false })); s.position.set(x + o, H + 0.1, 0); scene.add(s); });
    // the train: 5 cars with lit window bands
    var car = K.merge([
      { geo: K.xf(new THREE.BoxGeometry(3.2, 3, 16), 0, 1.5, 0), color: 0xb8c0d0 },
      { geo: K.xf(new THREE.BoxGeometry(3.25, 0.9, 14.5), 0, 2.0, 0), color: 0xffd9a0, emissive: 1 },
      { geo: K.xf(new THREE.BoxGeometry(3.3, 0.12, 16), 0, 0.3, 0), color: 0x38f2ff, emissive: 1 }
    ]);
    var train = new THREE.InstancedMesh(car, K.mergedMaterial({ roughness: 0.35, metalness: 0.6, glow: 1.6 }), 5);
    train.frustumCulled = false; scene.add(train);
    NC.updateTrain = function (t) {
      var L = C.N * C.CELL, head = ((t * 22) % (L + 120)) - L / 2 - 60;
      for (var i = 0; i < 5; i++) { M.makeTranslation(x, H + 1.2, head - i * 16.6); train.setMatrixAt(i, M); }
      train.instanceMatrix.needsUpdate = true;
      return head;
    };
    NC.railX = x; NC.railH = H;
  }

  /* ================================================================ flying traffic + aircraft blinkers */
  function skyTraffic(scene) {
    var n = 90, g = new THREE.BoxGeometry(1, 0.5, 3.2);
    var body = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x15151c, metalness: 0.8, roughness: 0.3 }), n);
    var lightsG = K.merge([{ geo: K.xf(new THREE.BoxGeometry(0.9, 0.12, 0.05), 0, 0, -1.62), color: 0xffffff, emissive: 1 }, { geo: K.xf(new THREE.BoxGeometry(0.9, 0.12, 0.05), 0, 0, 1.62), color: 0xff2040, emissive: 1 }]);
    var lights = new THREE.InstancedMesh(lightsG, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new THREE.Color(3, 3, 3) }), n);
    body.frustumCulled = lights.frustumCulled = false; scene.add(body); scene.add(lights);
    var lanes = [];
    for (var i = 0; i < n; i++) lanes.push({ axis: i % 2, line: NC.roadLine(Math.floor(rng() * (C.N + 1))), y: 55 + (i % 4) * 22 + rng() * 6, dir: rng() < 0.5 ? 1 : -1, s: rng() * 900, v: 18 + rng() * 14, off: (rng() - 0.5) * 6 });
    var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    // blinkers on the tallest spires
    var bl = NC.blinkers, bg = new THREE.SphereGeometry(0.45, 6, 4), bm = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.2, 0.2), toneMapped: false }), Math.max(1, bl.length));
    bl.forEach(function (p, i) { M.makeTranslation(p.x, p.y, p.z); bm.setMatrixAt(i, M); }); bm.count = bl.length; scene.add(bm);
    NC.updateSky = function (dt, t) {
      lanes.forEach(function (l, i) {
        l.s += l.v * dt * l.dir; var L = 1000, p = ((l.s % L) + L) % L - L / 2;
        if (l.axis) P.set(p, l.y, l.line + l.off); else P.set(l.line + l.off, l.y, p);
        Q.setFromAxisAngle(Y, l.axis ? (l.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (l.dir > 0 ? Math.PI : 0));
        M.compose(P, Q, one); body.setMatrixAt(i, M); lights.setMatrixAt(i, M);
      });
      body.instanceMatrix.needsUpdate = true; lights.instanceMatrix.needsUpdate = true;
      bm.visible = Math.sin(t * 3.2) > 0.2;
    };
  }

  /* ================================================================ skybridges */
  function skybridges() {
    for (var k = 0; k < 26; k++) {
      var along = rng() < 0.5, a = 1 + Math.floor(rng() * (C.N - 1)), b = Math.floor(rng() * C.N);
      var y = 24 + rng() * 40, line = NC.roadLine(a), c = NC.blockCenter(b) + (rng() - 0.5) * 30;
      if (along) box(line, y, c, C.ROAD + 12, 3.2, 4, 0, rng(), 1 + 4, rng() * 100); else box(c, y, line, 4, 3.2, C.ROAD + 12, 0, rng(), 1 + 4, rng() * 100);
    }
  }

  /* ================================================================ build */
  /* special blocks: centre square, plus named places the NPCs and missions refer to */
  var SPECIAL = { '4,4': 'plaza' };
  NC.places = {};
  NC.build = function (scene, stage) {
    NC.blinkers = []; NC.boards = [];
    for (var i = 0; i < C.N; i++) for (var j = 0; j < C.N; j++) {
      var key = i + ',' + j, cx = NC.blockCenter(i), cz = NC.blockCenter(j), inner = C.BLOCK / 2 - C.WALK;
      if (SPECIAL[key] === 'plaza') { plaza(scene, i, j); continue; }
      var dc = Math.hypot(cx, cz) / C.ORIG, layout = rng(), lots = [];
      if (layout < 0.3) lots.push([cx, cz, inner * 2, inner * 2]);
      else if (layout < 0.65) { var horiz = rng() < 0.5; for (var s = -1; s <= 1; s += 2) lots.push(horiz ? [cx + s * inner / 2, cz, inner - 1.5, inner * 2] : [cx, cz + s * inner / 2, inner * 2, inner - 1.5]); }
      else for (var a = -1; a <= 1; a += 2) for (var b = -1; b <= 1; b += 2) lots.push([cx + a * inner / 2, cz + b * inner / 2, inner - 1.5, inner - 1.5]);
      lots.forEach(function (l) {
        var faces = [];
        if (l[0] + l[2] / 2 > cx + inner - 1) faces.push([1, 0]); if (l[0] - l[2] / 2 < cx - inner + 1) faces.push([-1, 0]);
        if (l[1] + l[3] / 2 > cz + inner - 1) faces.push([0, 1]); if (l[1] - l[3] / 2 < cz - inner + 1) faces.push([0, -1]);
        var H = rng() < 0.12 ? 8 + rng() * 8 : (26 + Math.pow(1 - dc, 2) * 150) * (0.45 + rng() * 1.1);
        if (rng() < 0.05) H = 190 + rng() * 80;
        tower(l[0], l[1], l[2], l[3], H, key, faces);
      });
    }
    // outer wall of towers (the edge of the playable ward)
    var E = C.EDGE + C.WALK;
    for (var side = 0; side < 4; side++) {
      for (var p = -C.EDGE - 40; p < C.EDGE + 40;) {
        var w = 26 + rng() * 26, depth = 34 + rng() * 20, H2 = 40 + rng() * 150, c2 = p + w / 2, x, z, faces2;
        if (side === 0) { x = c2; z = -E - depth / 2; faces2 = [[0, 1]]; } else if (side === 1) { x = c2; z = E + depth / 2; faces2 = [[0, -1]]; }
        else if (side === 2) { x = -E - depth / 2; z = c2; faces2 = [[1, 0]]; } else { x = E + depth / 2; z = c2; faces2 = [[-1, 0]]; }
        var sw = side < 2 ? w : depth, sd = side < 2 ? depth : w;
        tower(x, z, sw - 1, sd - 1, H2, 'outer', faces2);
        p += w;
      }
    }
    // distant skyline ring (no collision, cheaper windows)
    var dense = stage.tier !== 'low';
    // mid skyline: districts beyond the wall, clustered into a few downtowns so the horizon has peaks and valleys
    var hubs = [[-700, -620, 1.0], [640, -760, 0.9], [820, 420, 0.8], [-560, 760, 0.85], [60, 900, 0.7], [-900, 80, 0.75]];
    for (var r2 = 0, made = 0; made < (dense ? 300 : 140) && r2 < 3000; r2++) {
      var mx = (rng() - 0.5) * 2300, mz = (rng() - 0.5) * 2300, m = Math.max(Math.abs(mx), Math.abs(mz));
      if (m < C.EDGE + 75 || Math.hypot(mx, mz) > 1150) continue;
      var boost = 0; hubs.forEach(function (hb) { boost = Math.max(boost, hb[2] * Math.exp(-(Math.pow(mx - hb[0], 2) + Math.pow(mz - hb[1], 2)) / 60000)); });
      var mh = 30 + rng() * 70 + boost * (120 + rng() * 220), mw = 18 + rng() * 26, md = 18 + rng() * 26, mhue = PAL[Math.floor(rng() * PAL.length)], mst = Math.floor(rng() * 4) + (rng() < 0.2 ? 4 : 0);
      box(mx, 0, mz, mw, mh * 0.35, md, 4, mhue, mst);
      box(mx, mh * 0.35, mz, mw * 0.8, mh * 0.65, md * 0.8, 4, mhue, mst);
      if (mh > 200) { box(mx, mh, mz, mw * 0.55, 6 + rng() * 6, md * 0.55, 3, mhue); if (rng() < 0.6) { box(mx, mh + 9, mz, 1, 20 + rng() * 25, 1, 1, mhue); NC.blinkers.push(new THREE.Vector3(mx, mh + 40, mz)); } }
      made++;
    }
    for (var r = 0; r < (dense ? 420 : 260); r++) {
      var ang = rng() * Math.PI * 2, rad = 520 + rng() * 650, h3 = 60 + rng() * 260 * (1 - (rad - 520) / 900);
      var bw2 = 20 + rng() * 40; box(Math.cos(ang) * rad, 0, Math.sin(ang) * rad, bw2, h3, bw2 * (0.6 + rng() * 0.8), 4, PAL[r % PAL.length], Math.floor(rng() * 4) + (rng() < 0.25 ? 4 : 0));
      if (h3 > 220) box(Math.cos(ang) * rad, h3, Math.sin(ang) * rad, bw2 * 0.6, 8, bw2 * 0.4, 3, PAL[r % PAL.length]);
    }
    // the megatower: HALCYON SPIRE, the landmark you can see from anywhere
    var sx = NC.blockCenter(6), sz = -C.EDGE - 140;
    box(sx, 0, sz, 70, 260, 70, 0, 0.55, 2 + 4, 777); box(sx, 260, sz, 52, 120, 52, 0, 0.55, 2 + 4, 778); box(sx, 380, sz, 34, 90, 34, 0, 0.55, 2 + 4, 779);
    box(sx, 470, sz, 30, 14, 30, 3, 0.83); box(sx, 484, sz, 2, 70, 2, 1, 0.83); NC.blinkers.push(new THREE.Vector3(sx, 556, sz));
    skybridges();

    var bmat = buildingMaterial();
    var geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    var inst = new THREE.InstancedMesh(geo, bmat, boxes.length);
    var data = new Float32Array(boxes.length * 4), M = new THREE.Matrix4();
    boxes.forEach(function (b, k) { M.makeScale(b.w, b.h, b.d); M.setPosition(b.x, b.y, b.z); inst.setMatrixAt(k, M); data[k * 4] = b.seed; data[k * 4 + 1] = b.kind; data[k * 4 + 2] = ((b.hue % 1) + 1) % 1; data[k * 4 + 3] = b.style; });
    geo.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4));
    inst.frustumCulled = false; scene.add(inst); NC.buildings = inst;

    scene.add(signMesh(signQuads.h, signAtlas(false), false));
    scene.add(signMesh(signQuads.v, signAtlas(true), true));
    scene.add(boardMesh(adAtlas()));
    // board boxes were added after the instanced mesh was built; add them as a small second batch
    var late = boxes.slice(inst.count);
    if (late.length) { var g2 = new THREE.BoxGeometry(1, 1, 1); g2.translate(0, 0.5, 0); var i2 = new THREE.InstancedMesh(g2, bmat, late.length), d2 = new Float32Array(late.length * 4); late.forEach(function (b, k) { M.makeScale(b.w, b.h, b.d); M.setPosition(b.x, b.y, b.z); i2.setMatrixAt(k, M); d2[k * 4] = b.seed; d2[k * 4 + 1] = b.kind; d2[k * 4 + 2] = b.hue; d2[k * 4 + 3] = b.style; }); g2.setAttribute('aData', new THREE.InstancedBufferAttribute(d2, 4)); i2.frustumCulled = false; scene.add(i2); }

    NC.ground = groundMesh(); scene.add(NC.ground);
    NC.sky = sky(); scene.add(NC.sky);
    streetlights(scene); trafficLights(scene); skyrail(scene); skyTraffic(scene);
    setupReflection(stage);
  };

  /* ================================================================ planar reflection for the wet ground */
  var reflRT = null, mirror = new THREE.PerspectiveCamera(), texMat = new THREE.Matrix4(), hideOnRefl = [];
  NC.hideInReflection = function (o) { hideOnRefl.push(o); };
  function setupReflection(stage) {
    if (stage.tier === 'low') return;
    reflRT = new THREE.WebGLRenderTarget(256, 256, { type: stage.renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    stage.onResize(function (w, h) { var s = stage.tier === 'high' ? 0.5 : 0.36; reflRT.setSize(Math.max(64, Math.floor(w * s)), Math.max(64, Math.floor(h * s))); });
    NC.ground.material.uniforms.uRefl.value = reflRT.texture; NC.ground.material.uniforms.uHasRefl.value = 1;
  }
  var tmpV = new THREE.Vector3(), tmpT = new THREE.Vector3();
  NC.renderReflection = function (renderer, scene, cam) {
    if (!reflRT) return;
    mirror.copy(cam); mirror.position.set(cam.position.x, -cam.position.y, cam.position.z);
    cam.getWorldDirection(tmpV); tmpT.copy(cam.position).add(tmpV); tmpT.y = -tmpT.y;
    mirror.up.set(0, -1, 0); mirror.lookAt(tmpT); mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(cam.projectionMatrix);
    texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); texMat.multiply(mirror.projectionMatrix); texMat.multiply(mirror.matrixWorldInverse);
    NC.ground.material.uniforms.uReflMat.value.copy(texMat);
    NC.ground.visible = false; hideOnRefl.forEach(function (o) { o.userData.wasVisible = o.visible; o.visible = false; });
    var fog = scene.fog; renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, mirror); renderer.setRenderTarget(null);
    NC.ground.visible = true; hideOnRefl.forEach(function (o) { o.visible = o.userData.wasVisible; });
    scene.fog = fog;
  };

  /* collision: push a circle out of building footprints. Returns the push normal if it hit. */
  var hitN = { x: 0, z: 0, hit: false };
  NC.collide = function (pos, r, maxY) {
    hitN.hit = false; hitN.x = hitN.z = 0;
    var lim = C.EDGE - r;   // outer wall
    if (pos.x > lim) { pos.x = lim; hitN.x = -1; hitN.hit = true; } if (pos.x < -lim) { pos.x = -lim; hitN.x = 1; hitN.hit = true; }
    if (pos.z > lim) { pos.z = lim; hitN.z = -1; hitN.hit = true; } if (pos.z < -lim) { pos.z = -lim; hitN.z = 1; hitN.hit = true; }
    var ux = pos.x + C.ORIG, uz = pos.z + C.ORIG, bi = Math.floor(ux / C.CELL), bj = Math.floor(uz / C.CELL);
    for (var di = -1; di <= 1; di++) for (var dj = -1; dj <= 1; dj++) {
      var list = NC.grid[(bi + di) + ',' + (bj + dj)]; if (!list) continue;
      for (var k = 0; k < list.length; k++) {
        var s = list[k]; if (maxY != null && s.h < maxY) continue;
        var cx = Math.max(s.x0, Math.min(pos.x, s.x1)), cz = Math.max(s.z0, Math.min(pos.z, s.z1));
        var dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          var d = Math.sqrt(d2);
          if (d < 1e-4) { // centre inside the box: push out along the shortest axis
            var px = Math.min(pos.x - s.x0, s.x1 - pos.x), pz = Math.min(pos.z - s.z0, s.z1 - pos.z);
            if (px < pz) { dx = pos.x - s.x0 < s.x1 - pos.x ? -1 : 1; dz = 0; pos.x = dx < 0 ? s.x0 - r : s.x1 + r; } else { dz = pos.z - s.z0 < s.z1 - pos.z ? -1 : 1; dx = 0; pos.z = dz < 0 ? s.z0 - r : s.z1 + r; }
            hitN.x = dx; hitN.z = dz;
          } else { pos.x = cx + dx / d * r; pos.z = cz + dz / d * r; hitN.x = dx / d; hitN.z = dz / d; }
          hitN.hit = true;
        }
      }
    }
    return hitN;
  };
  /* nearest road lane point (used to park/summon cars and to spawn traffic) */
  NC.snapToRoad = function (x, z) {
    var kx = Math.round((x + C.ORIG) / C.CELL), kz = Math.round((z + C.ORIG) / C.CELL);
    var lx = NC.roadLine(kx), lz = NC.roadLine(kz);
    if (Math.abs(x - lx) < Math.abs(z - lz)) return { x: lx - 4, z: z, yaw: 0 };
    return { x: x, z: lz + 4, yaw: Math.PI / 2 };
  };
})();
