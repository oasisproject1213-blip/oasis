/* =====================================================================================
   OASIS CITY · surfaces: buildings, shopfronts, streets and pavements.
   The city's own boxes keep their place and size (collisions, races and missions stay exact); only what they are made of
   changes. Every window is cut into the wall per pixel: real depth, frames, glass reflections, blinds, a furnished room.
   EXPAND: a facade style = a row in STYLES + (if new) a branch in the shader; which building gets what = LOOKS.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC;

  // bay, floor height, window x0,x1 (fraction of bay), y0,y1 (fraction of floor), recess m, wall kind (0 brick 1 stone 2 concrete 3 metal/glass 4 white panel)
  var STYLES = [
    /*0 walk-up*/   [2.3, 3.2, 0.27, 0.73, 0.27, 0.80, 0.18, 0],
    /*1 prewar*/    [2.6, 3.5, 0.27, 0.73, 0.23, 0.79, 0.30, 1],
    /*2 ribbon*/    [1.6, 3.6, 0.0, 1.0, 0.28, 0.84, 0.28, 2],
    /*3 curtain*/   [1.5, 3.9, 0.0, 1.0, 0.24, 1.0, 0.07, 3],
    /*4 deco pier*/ [1.9, 3.7, 0.2, 0.8, 0.26, 0.86, 0.38, 1],
    /*5 crown*/     [5.2, 4.2, 0.0, 1.0, 0.20, 0.86, 0.45, 4],
    /*6 loft*/      [4.2, 4.4, 0.12, 0.88, 0.2, 0.84, 0.32, 0],
    /*7 shop*/      [5.4, 4.8, 0.06, 0.94, 0.09, 0.70, 0.45, 2],
    /*8 blank*/     [3.0, 3.4, 0.5, 0.5, 0.5, 0.5, 0.1, 2],
    /*9 lobby*/     [3.6, 6.4, 0.04, 0.96, 0.02, 0.86, 0.9, 1],
    /*10 mega*/     [2.7, 3.8, 0.05, 0.95, 0.38, 0.80, 0.42, 5],
    /*11 spine*/    [4.8, 3.8, 0.24, 0.98, 0.10, 0.92, 0.12, 5]
  ];

  // face-local coordinates come straight from the instance matrix, so the game's unit boxes, cylinders and tapers all work
  var VP = 'uniform vec3 uStyles, uWall; uniform float uGeo, uTaper; varying vec4 vU; varying vec4 vS; varying vec3 vWC;';
  var VERT = [
    'mat4 im = mat4(1.0);', '#ifdef USE_INSTANCING', 'im = instanceMatrix;', '#endif',
    'vec3 sc3 = vec3(length(im[0].xyz), length(im[1].xyz), length(im[2].xyz)); vec3 an = abs(normal); float H = sc3.y, L; float uu;',
    'if (uGeo > 0.5) { L = uGeo > 1.5 ? sc3.x * 2.828 : sc3.x * 3.1416; uu = uv.x * L; if (uGeo > 1.5) { L *= 0.25; uu = mod(uv.x * 4.0, 1.0001) * L; } }',
    'else { vec3 T = vec3(normal.z, 0.0, -normal.x); L = an.x > 0.5 ? sc3.z : sc3.x; uu = dot(position * sc3, T) + L * 0.5; }',
    'float hh_ = fract(sin(dot(floor(im[3].xz / 40.0), vec2(12.99, 78.23))) * 437.58); float sd = fract(hh_ * 91.7 + im[3].y * 0.013) * 9.0;',
    'float sty = H < 34.0 ? uStyles.x : H < 85.0 ? uStyles.y : uStyles.z; bool roof = normal.y > 0.7; if (normal.y < -0.7) roof = true;',
    // Tokyo is not one grey: glazed white tile, cream, pale blue-grey, terracotta, sage and ink stand between the plain walls; towers get bronze, teal, silver or deep blue skins
    'float cl = fract(hh_ * 53.9); vec3 wl = uWall * 1.15; if (sty < 9.5 && sty > 0.5) wl = cl < 0.17 ? vec3(0.64, 0.63, 0.60) : cl < 0.31 ? vec3(0.58, 0.48, 0.34) : cl < 0.43 ? vec3(0.34, 0.42, 0.50) : cl < 0.54 ? vec3(0.47, 0.19, 0.11) : cl < 0.62 ? vec3(0.24, 0.34, 0.25) : cl < 0.71 ? (sty < 1.5 || (sty > 5.5 && sty < 6.5) ? vec3(0.15, 0.13, 0.13) : vec3(0.07, 0.14, 0.28)) : cl < 0.79 ? vec3(0.56, 0.38, 0.33) : uWall * 1.15; else if (sty > 9.5) wl = cl < 0.24 ? vec3(0.62, 0.63, 0.64) : cl < 0.40 ? vec3(0.50, 0.34, 0.18) : cl < 0.55 ? vec3(0.09, 0.36, 0.38) : cl < 0.70 ? vec3(0.11, 0.24, 0.50) : cl < 0.80 ? vec3(0.48, 0.13, 0.10) : uWall * 1.5; wl *= 0.82 + 0.4 * fract(hh_ * 7.3);',
    'vU = vec4(uu, (position.y + 0.5) * H, L, H); vS = vec4(sd, roof ? 20.0 : sty, 0.34 + 0.26 * hh_, H > 48.0 && hh_ > 0.45 ? 1.0 + floor(fract(hh_ * 31.7) * 3.99) : 0.0); vWC = roof ? vec3(0.09, 0.088, 0.085) : wl;'
  ].join('\n');
  var HSV = 'vec3 hsv(float h, float s, float v){ return v * mix(vec3(1.0), clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0), s); }';
  var FP = [
    HSV, 'varying vec4 vU; varying vec4 vS; varying vec3 vWC;',
'float bx(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * smoothstep(b + w, b - w, x); }',
      // the room behind a window: walls, ceiling light, back wall with furniture, shelves for shops
      'vec3 room(vec2 f, vec2 size, vec3 d, float D, vec3 tint, float h, float shop){',
      '  vec3 p = vec3(f * size, 0.0); vec3 s = step(0.0, d); vec3 iv = 1.0 / (abs(d) + 1e-4);',
      '  float tx = (s.x > 0.5 ? size.x - p.x : p.x) * iv.x, ty = (s.y > 0.5 ? size.y - p.y : p.y) * iv.y, tz = D * iv.z; float t = min(min(tx, ty), tz); vec3 q = p + d * t; vec3 n01 = vec3(q.xy / size, q.z / D); if (uInOn > 0.5) return ocRoom(q, size, shop, h, length(vWP - cameraPosition) + t); float fall = 1.0 / (1.0 + 0.10 * dot(q - vec3(size.x * 0.5, size.y, D * 0.45), q - vec3(size.x * 0.5, size.y, D * 0.45)));',
      '  vec3 c;',
      '  if (t == tz) { c = tint * 0.8; float fx = n01.x, fy = n01.y;',
      '    if (shop > 0.5 && shop < 1.5) { float sh = step(0.12, fract(fy * 5.0)); float it = h21(floor(vec2(fx * 26.0, fy * 5.0)) + h * 91.0); c = mix(vec3(0.05), hsv(it, 0.55, 0.9) * (0.35 + 0.65 * step(0.25, it)), sh * step(fy, 0.86)); }',
      '    else { float pic = bx(fx, 0.12 + 0.4 * h, 0.4 + 0.4 * h, 0.01) * bx(fy, 0.45, 0.75, 0.01); c = mix(c, hsv(h * 3.7, 0.45, 0.55) * (0.5 + 0.5 * fy), pic); c *= 1.0 - 0.8 * step(fy, 0.24 + 0.1 * h) * step(0.2 * h, fx) * step(fx, 0.55 + 0.4 * h); }',
      '  } else if (t == ty) { if (s.y > 0.5) { vec2 g = abs(fract(vec2(n01.x * max(1.0, floor(size.x / 2.2)), n01.z * 2.0)) - 0.5); c = tint * 0.75 + vec3(3.0) * step(max(g.x, g.y * 1.6), 0.2); fall = 1.0; } else c = mix(vec3(0.16, 0.1, 0.06), vec3(0.18), h) * (0.8 + 0.3 * step(0.5, fract(q.x * 1.6))); }',
      '  else { c = tint * (0.62 + 0.1 * step(0.5, h)); if (shop > 0.5 && shop < 1.5) { float sh = step(0.12, fract(n01.y * 5.0)); vec2 k = floor(vec2(n01.z * 22.0, n01.y * 5.0)); float it = h21(k + h * 53.0); c = mix(vec3(0.05), hsv(it, 0.5, 0.85) * (0.3 + 0.7 * step(0.25, it)), sh * step(n01.y, 0.8) * step(0.08, n01.z)); } } return c * fall; }'
  ].join('\n');
  function facadeCode() {
    var sw = STYLES.map(function (s, i) { return (i ? 'else ' : '') + (i < STYLES.length - 1 ? 'if (st < ' + (i + 0.5).toFixed(1) + ') ' : '') + '{ bay = vec2(' + s[0].toFixed(2) + ',' + s[1].toFixed(2) + '); wr = vec4(' + [s[2], s[4], s[3], s[5]].map(function (v) { return v.toFixed(3); }).join(',') + '); rec = ' + s[6].toFixed(2) + '; wk = ' + s[7].toFixed(1) + '; }'; }).join('\n');
    return [
      'vec2 mdx = dFdx(vU.xy), mdy = dFdy(vU.xy), gdx = dFdx(vWP.xz), gdy = dFdy(vWP.xz); vec3 mc, mn;',
      'float st = floor(vS.y + 0.5), seed = floor(vS.x * 100.0 + 0.5) * 0.01, litK = vS.z; vec2 bay; vec4 wr; float rec, wk; if (st > 19.0) { vec4 g = texture2D(tNoise, vWP.xz * 0.11); diffuseColor.rgb = vWC * (0.6 + 0.8 * g.r); cityRough = 0.9 - 0.4 * uWet * smoothstep(0.45, 0.6, g.r); cityMetal = 0.0; if (uMatOn > 0.5 && distance(vWP, cameraPosition) < 160.0) { ocMat(9, vWP.xz, gdx, gdy, mc, mn); diffuseColor.rgb *= mc; cityN = normalize(vec3(mn.x, 1.0, -mn.y)); } } else {', sw,
      // fit a whole number of bays and floors into the wall
      'float nb = max(1.0, floor(vU.z / bay.x + 0.35)), nf = max(1.0, floor(vU.w / bay.y + 0.5)); bay = vec2(vU.z / nb, vU.w / nf); vec2 uvm = vU.xy; vec2 cell = floor(uvm / bay); cell = min(cell, vec2(nb, nf) - 1.0); vec2 f = uvm / bay - cell;',
      'vec3 Nw = normalize(inverseTransformDirection(vNormal, viewMatrix)); vec3 Tw = normalize(vec3(Nw.z, 0.0, -Nw.x)); vec3 Vw = normalize(vWP - cameraPosition); vec3 d = vec3(dot(Vw, Tw), Vw.y, max(-dot(Vw, Nw), 0.02));',
      'vec2 fw = fwidth(uvm) + 1e-5; vec2 px = fw / bay; float cd = length(vWP - cameraPosition); float far = smoothstep(0.22, 0.6, max(px.x, px.y));',
      'float r0_ = h21(cell + seed * 7.13), rr2 = h21(cell * 1.7 + seed * 3.1 + 4.0), rr3 = h21(cell.yx * 2.3 + seed);',
      'bool edgeBay = (st > 7.5 && st < 8.5); if (st < 1.5 && nb > 3.0 && h21(vec2(cell.x, seed)) > 0.93) edgeBay = true;',
      'if (edgeBay) wr = vec4(0.5);',
      'vec2 o0 = wr.xy * bay, o1 = wr.zw * bay, p = f * bay; bool isWin = all(greaterThan(p, o0)) && all(lessThan(p, o1));',
      // ---- wall
      'vec4 nA = texture2D(tNoise, vec2(uvm.x * 0.05 + seed, uvm.y * 0.05)), nB = texture2D(tNoise, vec2(uvm.x * 0.35 + seed, uvm.y * 0.35)), nS = texture2D(tNoise, vec2(uvm.x * 0.16 + seed, uvm.y * 0.012));',
      'vec3 wc = vWC; float wr_ = 0.85; vec2 bmp = vec2(0.0); float near = smoothstep(70.0, 25.0, cd);',
      'if (wk < 0.5) { vec2 q = uvm / vec2(0.225, 0.075); float row = floor(q.y); q.x += 0.5 * mod(row, 2.0); vec2 bf = fract(q); float bh = h21(floor(q) + seed); vec2 m = vec2(0.045, 0.13); vec2 bw = fwidth(q); float af = clamp(1.4 - max(bw.x, bw.y) * 1.6, 0.0, 1.0); float inb = bx(bf.x, m.x, 1.0 - m.x, bw.x) * bx(bf.y, m.y, 1.0 - m.y, bw.y); wc = mix(wc * 0.92, mix(vec3(0.3, 0.28, 0.25) * 0.8, wc * (0.68 + 0.6 * bh), inb), af); bmp = vec2((bf.x < 0.5 ? -1.0 : 1.0) * (1.0 - bx(bf.x, 0.08, 0.92, 0.05)), (bf.y < 0.5 ? -1.0 : 1.0) * (1.0 - bx(bf.y, 0.2, 0.8, 0.1))) * 0.5 * af * near; wr_ = 0.88; }',
      'else if (wk < 1.5) { vec2 q = uvm / vec2(1.3, bay.y / 6.0); float row = floor(q.y); q.x += 0.5 * mod(row, 2.0); vec2 bf = fract(q); vec2 bw = fwidth(q); float af = clamp(1.3 - max(bw.x, bw.y) * 3.0, 0.0, 1.0); float jt = 1.0 - bx(bf.x, 0.008, 0.992, bw.x) * bx(bf.y, 0.018, 0.982, bw.y); wc *= (0.9 + 0.16 * h21(floor(q) + seed)) * (1.0 - 0.45 * jt * af); wr_ = 0.78; }',
      'else if (wk < 2.5) { vec2 q = uvm / vec2(bay.x * 2.0, bay.y); vec2 bf = fract(q), bw = fwidth(q); wc *= 0.86 + 0.28 * nB.r; wc *= 1.0 - 0.4 * (1.0 - bx(bf.y, 0.008, 0.992, bw.y) * bx(bf.x, 0.004, 0.996, bw.x)) * clamp(1.0 - bw.y * 4.0, 0.0, 1.0); wr_ = 0.8; }',
      'else if (wk < 3.5) { wr_ = 0.32; cityMetal = 0.55; }',
      'else if (wk < 4.5) { vec2 q = uvm / vec2(bay.x * 0.5, bay.y); vec2 bf = fract(q), bw = fwidth(q); wc *= 1.0 - 0.3 * (1.0 - bx(bf.x, 0.004, 0.996, bw.x)) * clamp(1.0 - bw.x * 6.0, 0.0, 1.0); wr_ = 0.34; }',
      // composite megatower skin: big dark panels, some raised, some brushed metal, vents and service ribs
      'else { vec2 q = uvm / vec2(bay.x, bay.y * 0.5); vec2 id2 = floor(q); vec2 bf = fract(q), bw = fwidth(q); float ph = h21(id2 + seed * 3.0); float af = clamp(1.0 - max(bw.x, bw.y) * 5.0, 0.0, 1.0); float jt = 1.0 - bx(bf.x, 0.010, 0.990, bw.x) * bx(bf.y, 0.03, 0.97, bw.y); wc *= 0.75 + 0.5 * ph; float vent = step(0.88, ph) * step(0.5, fract(uvm.y * 7.0)); wc *= 1.0 - (0.7 * jt + 0.5 * vent) * af; wr_ = mix(0.5, 0.3, step(0.6, ph)); cityMetal = 0.72; bmp = vec2((ph - 0.5) * 0.10, (h21(id2.yx + seed) - 0.5) * 0.10) * near; }',
      // scanned brick, stone, concrete and metal, close enough to see them
      'float mf = smoothstep(110.0, 65.0, cd) * uMatOn; if (mf > 0.0 && !isWin) { int k = wk < 0.5 ? (fract(seed * 3.31) > 0.5 ? 3 : 4) : wk < 1.5 ? 6 : wk < 2.5 ? 5 : 7; ocMat(k, vec2(uvm.x, -uvm.y) + seed * 3.7, vec2(mdx.x, -mdx.y), vec2(mdy.x, -mdy.y), mc, mn);',
      '  if (wk < 0.5) { wc = mix(wc, vWC * mix(vec3(dot(mc, vec3(0.3333))), mc, 0.45), mf); bmp = mix(bmp, mn.xy * 1.1, mf); wr_ = mix(wr_, mn.z, mf); }',
      '  else if (wk < 2.5) { wc *= mix(vec3(1.0), mix(vec3(dot(mc, vec3(0.3333))), mc, 0.35), mf); bmp += mn.xy * 0.9 * mf; wr_ = mix(wr_, mn.z, 0.7 * mf); }',
      '  else { float ml = dot(mc, vec3(0.3333)); float mk_ = wk > 4.5 ? 0.75 : 0.3; wc *= mix(1.0, ml, mk_ * mf); bmp += mn.xy * 0.5 * mk_ * mf; wr_ = mix(wr_, clamp(mn.z * (wk > 4.5 ? 0.8 : 0.55), 0.15, 0.9), mk_ * mf); } }',
      // rain streaks and soot: under sills, at the base and near the top
      'float grime = wk < 2.5 ? 1.0 : 0.35; wc *= 1.0 - grime * 0.42 * smoothstep(0.42, 0.75, nS.r) - grime * 0.22 * (nA.r - 0.35); wc *= mix(0.66, 1.0, smoothstep(0.0, 2.6, vWP.y));',
      'if (!edgeBay && st < 1.5) { float under = bx(p.x, o0.x, o1.x, 0.08) * smoothstep(o0.y, o0.y - 1.0, p.y) * step(p.y, o0.y); wc *= 1.0 - 0.28 * (1.0 - under) * step(p.y, o0.y) * 0.0 - 0.22 * under * nS.g; float lint = bx(p.x, o0.x - 0.12, o1.x + 0.12, fw.x) * bx(p.y, o1.y, o1.y + 0.22, fw.y), sill = bx(p.x, o0.x - 0.1, o1.x + 0.1, fw.x) * bx(p.y, o0.y - 0.13, o0.y, fw.y); wc = mix(wc, vec3(0.42, 0.39, 0.33) * (0.8 + 0.3 * nB.r), max(lint, sill) * (st < 0.5 ? 1.0 : 0.55)); bmp.y += sill * 0.8 - 0.0; }',
      'if (st > 3.5 && st < 4.5) { if (p.x > o0.x && p.x < o1.x && !isWin) { wc = mix(vec3(0.05, 0.047, 0.045), wc * 0.35, 0.4) * (0.7 + 0.5 * step(0.5, fract(p.x / (o1.x - o0.x) * 5.0))); wr_ = 0.5; } }',
      'cityN = Nw; if (max(near, mf) > 0.0) cityN = normalize(Nw + Tw * (bmp.x + (nB.b - 0.5) * 0.12 * near) + vec3(0.0, bmp.y + (nB.g - 0.5) * 0.10 * near, 0.0));',
      'vec3 al = wc; float ro = wr_, ao = 1.0; vec3 em = vec3(0.0);',
      'vec3 lampT = rr3 < 0.62 ? vec3(1.0, 0.66, 0.36) : rr3 < 0.9 ? vec3(1.0, 0.86, 0.68) : vec3(0.68, 0.84, 1.0); float resid = st < 1.5 || (st > 5.5 && st < 9.5) ? 1.0 : 0.0;',
      // which rooms are lit: offices light whole stretches of a floor, homes light single rooms
      'float litR = resid > 0.5 ? step(r0_, litK) : step(h21(vec2(floor(cell.x / 5.0) + seed * 3.0, cell.y)), litK * 0.75) * step(0.12, r0_); float shop = st > 6.5 && st < 7.5 || (st > 8.5 && st < 9.5) ? 1.0 : 0.0; if (shop > 0.5) litR = step(h21(vec2(seed, cell.x)), 0.86);',
      'float day = 1.0 - uNight; float inside = litR * mix(0.10, 1.0, uNight) * (0.55 + 0.75 * rr2); if (shop > 0.5) inside = litR * mix(0.5, 1.5, uNight);',
      'if (isWin) {',
      '  float t = rec / d.z; vec2 hit = p + d.xy * t; bool side = any(lessThan(hit, o0)) || any(greaterThan(hit, o1));',
      '  if (side && far < 0.99) {',                                                                  // the reveal
      '    vec2 tq = (mix(o0, o1, step(0.0, d.xy)) - p) / (d.xy + sign(d.xy) * 1e-4 + 1e-6); float tm = min(tq.x, tq.y), dep = clamp(tm * d.z / rec, 0.0, 1.0); al = wc * 0.8; ao = mix(0.75, 0.35, dep); ro = 0.8; cityN = tq.x < tq.y ? -Tw * sign(d.x) : vec3(0.0, -sign(d.y), 0.0); if (wk > 2.5) al = vec3(0.12);',
      '  } else {',
      '    vec2 g = clamp((mix(hit, p, far) - o0) / (o1 - o0), 0.0, 1.0); vec2 sz = o1 - o0; vec2 gm = g * sz; float fr = 0.055; float frame = 1.0 - bx(gm.x, fr, sz.x - fr, fw.x) * bx(gm.y, fr, sz.y - fr, fw.y);',
      '    if (st < 1.5) frame = max(frame, bx(gm.y, sz.y * 0.52 - 0.03, sz.y * 0.52 + 0.03, fw.y));',
      '    else if (st > 5.5 && st < 6.5) { vec2 q = fract(g * vec2(5.0, 4.0)); vec2 qq = min(q, 1.0 - q) * sz / vec2(5.0, 4.0); frame = max(frame, 1.0 - smoothstep(0.02, 0.02 + fw.x + fw.y, min(qq.x, qq.y))); }',
      '    else if (st > 1.5 && st < 3.5) { frame = 1.0 - bx(gm.x, 0.03, sz.x - 0.03, fw.x); if (st > 2.5) frame = max(frame, 1.0 - bx(gm.y, 0.04, sz.y - 0.02, fw.y)); }',
      '    else if (st > 4.5 && st < 5.5) frame = 1.0 - bx(gm.x, 0.02, sz.x - 0.02, fw.x);',
      '    else if (shop > 0.5) { frame = max(frame, bx(gm.y, sz.y * 0.78 - 0.03, sz.y * 0.78 + 0.03, fw.y)); float dr = step(0.72, h21(vec2(cell.x, seed + 2.0))); if (dr > 0.5) frame = max(frame, bx(abs(gm.x - sz.x * 0.5), 0.88, 0.95, fw.x) + bx(gm.x, sz.x * 0.5 - 0.025, sz.x * 0.5 + 0.025, fw.x)); }',
      '    frame = mix(frame, 0.12, far);',
      '    vec3 rt = vec3(0.62, 0.56, 0.48) * mix(vec3(1.0), hsv(rr2, 0.5, 1.0), 0.35); float D = shop > 0.5 ? 7.0 : resid > 0.5 ? 4.0 : 9.0; vec3 rm = cd < 260.0 ? room(g, sz, d, D, rt, rr2, shop > 0.5 && st < 8.0 ? 1.0 : resid > 0.5 ? 0.0 : 2.0) : rt * 0.35; vec3 avg = rt * 0.42; rm = mix(rm, avg, smoothstep(140.0, 260.0, cd));',
      '    float bl = resid > 0.5 && shop < 0.5 ? step(0.5, rr3) * step(1.0 - g.y, 0.2 + 0.8 * r0_) : (shop < 0.5 ? step(0.75, r0_) * step(1.0 - g.y, rr2) : 0.0); vec3 blc = vec3(0.6, 0.56, 0.48) * (0.75 + 0.25 * step(0.5, fract(gm.y * 11.0)));',
      '    vec3 glassC = wk > 2.5 && shop < 0.5 ? vWC * 0.5 : vec3(0.02, 0.024, 0.026); al = mix(glassC, blc * 0.3, bl * 0.7); ro = 0.055 + 0.03 * nB.r; cityMetal = shop > 0.5 ? 0.0 : (wk > 2.5 ? 0.8 : 0.25); if (cityMetal > 0.5) al = mix(al, vec3(0.42, 0.47, 0.5) * (0.55 + vWC), 0.55);',
      '    cityN = normalize(Nw + Tw * (h21(cell + seed) - 0.5) * 0.035 + vec3(0.0, (h21(cell.yx + seed) - 0.5) * 0.035, 0.0)); if (shop > 0.5) { al = vec3(0.02); }',
      '    vec3 il = mix(rm, blc * 0.5, bl * 0.85) * lampT * inside; il += rm * day * 0.05 * (1.0 - bl); em = il * 2.1;',
      '    float ff = pow(1.0 - d.z, 4.0); em *= 1.0 - 0.7 * ff; vec3 fc = st < 1.5 ? mix(vec3(0.5, 0.49, 0.45), vec3(0.04), step(0.5, h21(vec2(seed, 5.0)))) : vec3(0.035); al = mix(al, fc, frame); ro = mix(ro, 0.5, frame); em *= 1.0 - frame; cityMetal *= 1.0 - frame; ao = mix(ao, 0.8, frame);',
      '  }',
      '} else if (st > 2.5 && st < 3.5) { al = vWC * 0.35 + 0.01; ro = 0.12; cityMetal = 0.75; }',       // spandrel glass
      'if (shop > 0.5 && st < 8.0 && f.y > 0.72 && f.y < 0.96) { float on = step(h21(vec2(floor(cell.x / 2.0), seed)), 0.6); vec3 sc = hsv(h21(vec2(floor(cell.x / 2.0), seed + 1.0)), 0.6, 0.5); al = mix(vec3(0.05), sc * 0.5, 0.7); ro = 0.45; cityN = Nw; }',
      // distant walls: fade to the average so nothing shimmers
      'if (far > 0.0 && !edgeBay) { float cov = (wr.z - wr.x) * (wr.w - wr.y); if (seed > 0.45) { float q3 = h21(floor(cell * vec2(0.5, 1.0)) + seed * 9.0); lampT = q3 > 0.90 ? vec3(1.6, 0.15, 0.75) : q3 > 0.80 ? vec3(0.1, 0.95, 1.4) : q3 > 0.74 ? vec3(0.6, 0.25, 1.6) : lampT; } float ln_ = textureLod(tNoise, vec2(cell.x * 0.037, cell.y * 0.041) + seed, 0.0).b; float lt = resid > 0.5 ? litK : litK * 0.7; vec3 farE = lampT * vec3(0.55) * smoothstep(1.0 - lt - 0.25, 1.0 - lt + 0.25, ln_) * 0.62 * uNight * cov; em = mix(em, farE, far); vec3 ga = wk > 2.5 ? vec3(0.42, 0.47, 0.5) * (0.4 + vWC) * 0.6 : vec3(0.055, 0.065, 0.075) + vWC * 0.12; al = mix(al, mix(wc, ga, cov), far); ro = mix(ro, mix(0.8, wk > 2.5 ? 0.14 : 0.4, cov), far); cityMetal = mix(cityMetal, wk > 2.5 ? 0.6 * cov : 0.1, far); cityN = normalize(mix(cityN, Nw, far)); ao = mix(ao, 0.85, far); }',
      // light seams: a crown line, corner lines and a belt every dozen floors, in one colour per tower
      'if (vS.w > 0.5) { float ed = vU.w - vU.y; vec3 hc = vS.w > 3.5 ? vec3(1.0, 0.10, 0.42) : vS.w > 2.5 ? vec3(0.45, 0.30, 1.0) : vS.w > 1.5 ? vec3(0.12, 0.72, 1.0) : vec3(1.0, 0.50, 0.16); float cx = min(vU.x, vU.z - vU.x); float w2 = max(fw.x, 0.09), w3 = max(fw.y, 0.10); float seam = bx(ed, 0.3, 0.3 + 2.4 * w3, fw.y) + bx(cx, 0.25, 0.25 + 1.6 * w2, fw.x) * step(9.0, vU.y) * step(0.35, fract(seed * 3.7)); float by = mod(vU.y + seed * 5.0, bay.y * 13.0); seam += bx(by, 0.2, 0.2 + 1.8 * w3, fw.y) * step(9.0, vU.y); em = mix(em, hc * 2.6 * mix(0.25, 1.0, uNight), min(seam, 1.0)); float up = exp(-by / 5.0) * 0.35 + exp(-ed / 5.0) * 0.3; em += wc * hc * up * uNight * (isWin ? 0.0 : 1.0); }',
      'diffuseColor.rgb = al; cityRough = mix(ro, ro * 0.75, uWet * 0.5); cityEm = em * uPower(vWP.xz); cityAO = ao; }'
    ].join('\n');
  }


  var CODE = facadeCode();
  C.facade = function (styles, wall, geo) {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
    m.oc = { key: 'facade', vpars: VP, vert: VERT, fpars: FP, diffuse: CODE, uniforms: { uStyles: { value: new THREE.Vector3(styles[0], styles[1], styles[2]) }, uWall: { value: new THREE.Color(wall[0], wall[1], wall[2]) }, uGeo: { value: geo || 0 }, uTaper: { value: 0 } } };
    return m;
  };

  /* what each of the game's six wall types becomes */
  var BRICK = [[0.27, 0.095, 0.06], [0.21, 0.075, 0.05], [0.33, 0.15, 0.09], [0.17, 0.085, 0.06], [0.36, 0.25, 0.16], [0.24, 0.2, 0.17]], STONE = [[0.5, 0.45, 0.36], [0.43, 0.38, 0.31], [0.55, 0.51, 0.44], [0.36, 0.33, 0.29], [0.3, 0.2, 0.14], [0.46, 0.43, 0.4]], CONC = [[0.33, 0.32, 0.3], [0.27, 0.27, 0.27], [0.4, 0.38, 0.35], [0.3, 0.31, 0.33], [0.36, 0.34, 0.3], [0.24, 0.25, 0.27]], GLASS = [[0.1, 0.17, 0.22], [0.08, 0.14, 0.15], [0.16, 0.17, 0.18], [0.18, 0.14, 0.09], [0.06, 0.09, 0.14], [0.12, 0.13, 0.17]], WHITE = [[0.68, 0.68, 0.66], [0.6, 0.62, 0.64], [0.72, 0.68, 0.61], [0.55, 0.56, 0.58], [0.64, 0.6, 0.55], [0.7, 0.7, 0.7]];
  // the future sits on old bones: brick and stone at the bottom, dark composite and glass megatowers above
  var DARKM = [[0.10, 0.11, 0.13], [0.07, 0.085, 0.11], [0.14, 0.13, 0.14], [0.06, 0.07, 0.075], [0.12, 0.10, 0.09], [0.09, 0.10, 0.14]], STONE2 = STONE.map(function (c) { return c.map(function (v) { return v * 0.7; }); }), WHITE2 = WHITE.map(function (c) { return c.map(function (v) { return v * 0.62; }); });
  C.LOOKS = [{ s: [6, 10, 10], p: DARKM }, { s: [2, 2, 11], p: CONC }, { s: [1, 4, 11], p: STONE2 }, { s: [3, 3, 3], p: GLASS }, { s: [5, 5, 10], p: WHITE2 }, { s: [0, 0, 10], p: BRICK }];

  /* shop windows at street level: a lit room full of shelves behind real glass */
  C.shopfront = function () {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0 });
    m.oc = { key: 'shop', vpars: 'varying vec2 vQ; varying vec4 vS2;', vert: 'vQ = uv; mat4 im2 = mat4(1.0);\n#ifdef USE_INSTANCING\n im2 = instanceMatrix;\n#endif\n vS2 = vec4(length(im2[0].xyz), length(im2[1].xyz), fract(sin(dot(im2[3].xz, vec2(12.99, 78.23))) * 437.58), 0.0);',
      fpars: HSV + '\nvarying vec2 vQ; varying vec4 vS2;\n' + FP.slice(FP.indexOf('float bx(')),
      diffuse: [
        'vec3 Nw = normalize(inverseTransformDirection(vNormal, viewMatrix)); vec3 Tw = normalize(vec3(Nw.z, 0.0, -Nw.x)); vec3 Vw = normalize(vWP - cameraPosition); vec3 d = vec3(dot(Vw, Tw), Vw.y, max(-dot(Vw, Nw), 0.02)); vec2 sz = vS2.xy; float h = vS2.z; vec2 gm = vQ * sz; vec2 fw = fwidth(gm) + 1e-5; float cd = length(vWP - cameraPosition);',
        'vec3 lampT = h < 0.55 ? vec3(1.0, 0.72, 0.44) : h < 0.85 ? vec3(1.0, 0.88, 0.72) : vec3(0.72, 0.86, 1.0); vec3 tint = mix(vec3(0.6, 0.55, 0.47), hsv(h * 5.3, 0.4, 0.7), 0.35);',
        'vec3 rm = room(clamp(vQ, 0.0, 1.0), sz, d, clamp(sz.x * 0.9, 4.0, 7.0), tint, h, 1.0); rm = mix(rm, tint * 0.32, smoothstep(50.0, 130.0, cd)); float open = step(h, 0.88);',
        'float n = max(1.0, floor(sz.x / 1.9 + 0.5)); float mx = abs(fract(vQ.x * n) - 0.5) * sz.x / n; float frame = 1.0 - smoothstep(0.03, 0.03 + fw.x, sz.x / n * 0.5 - mx) ; frame = max(frame, 1.0 - bx(gm.y, 0.32, sz.y - 0.07, fw.y)); frame = max(frame, bx(gm.y, sz.y * 0.8 - 0.025, sz.y * 0.8 + 0.025, fw.y)); frame *= 1.0 - 0.6 * smoothstep(60.0, 140.0, cd);',
        'float base = step(gm.y, 0.32); vec3 fc = mix(vec3(0.03), hsv(h * 9.1, 0.5, 0.18), base * step(0.5, fract(h * 13.0)));',
        // some shops are closed: a steel shutter
        'vec2 sdx = dFdx(gm), sdy = dFdy(gm); if (open < 0.5) { float rib = 0.5 + 0.5 * sin(gm.y * 62.0); float af = clamp(1.0 - fw.y * 14.0, 0.0, 1.0); diffuseColor.rgb = vec3(0.2, 0.21, 0.22) * (0.65 + 0.5 * mix(0.5, rib, af)) * (0.7 + 0.5 * texture2D(tNoise, gm * 0.3 + h).r); cityRough = 0.5; cityMetal = 0.6; if (uMatOn > 0.5) { vec3 mc, mn; ocMat(8, vec2(gm.x, -gm.y) + h * 9.0, vec2(sdx.x, -sdx.y), vec2(sdy.x, -sdy.y), mc, mn); diffuseColor.rgb = mix(vec3(0.2, 0.21, 0.22), hsv(h * 17.0, 0.45, 0.3), 0.5) * mc; cityRough = mn.z; cityMetal = 0.35; cityN = normalize(Nw + Tw * mn.x + vec3(0.0, mn.y, 0.0)); } }',
        'else { diffuseColor.rgb = mix(vec3(0.015), fc, frame); cityRough = mix(0.05, 0.45, frame); cityEm = rm * lampT * (1.0 - frame) * (1.0 - 0.7 * pow(1.0 - d.z, 4.0)) * mix(0.35, 1.15, uNight); }'
      ].join('\n') };
    return m;
  };

  /* ---------- streets ---------- */
  var GP = 'float ln(float d, float w){ float f = fwidth(d) + 1e-4; return smoothstep(w + f, w - f, abs(d)) * min(1.0, w * 3.0 / f); }\nfloat puddle(vec2 wp){ return smoothstep(0.50, 0.62, texture2D(tNoise, wp * 0.0071 + 0.3).r * 0.62 + texture2D(tNoise, wp * 0.031).r * 0.38); }\n' +
    'vec2 ring(vec2 p, float t){ vec2 g = floor(p), f = fract(p) - 0.5; float r = h21(g); float ph = fract(t * (0.8 + r * 0.6) + r * 7.0); vec2 c = (h23(g + 3.1).xy - 0.5) * 0.5; vec2 q = f - c; float d = length(q); return q / (d + 1e-3) * sin((d - ph * 0.45) * 50.0) * smoothstep(0.08, 0.0, abs(d - ph * 0.42)) * (1.0 - ph); }\n';
  var WETN = 'float pud = puddle(wp) * uWet; float film = uWet * (0.55 + 0.45 * pud); al *= 1.0 - 0.45 * film * por; ro = mix(ro, mix(0.24, 0.045, pud), film); float nr = smoothstep(80.0, 20.0, length(vWP - cameraPosition)); bump *= (1.0 - 0.93 * pud) * nr; if (uRain > 0.05 && nr > 0.0) bump += (ring(wp * 1.7, uTime) + ring(wp * 3.1 + 7.0, uTime * 1.2) * 0.6) * 0.09 * uRain * nr * (0.35 + 0.65 * pud); cityN = normalize(vec3(-bump.x, 1.0, -bump.y)); diffuseColor.rgb = al; cityRough = ro;';
  var ASPH = [
    'vec2 wp = vWP.xz; vec4 nA = texture2D(tNoise, wp * 0.031), nB = texture2D(tNoise, wp * 0.23), nC = texture2D(tNoise, wp * 0.9); float por = 0.9; float nx = texture2D(tNoise, (wp + vec2(0.02, 0.0)) * 0.9).b, nz = texture2D(tNoise, (wp + vec2(0.0, 0.02)) * 0.9).b; vec2 bump = vec2(nx - nC.b, nz - nC.b) * 0.5;',
    'vec3 al = vec3(0.056, 0.057, 0.06) * (0.72 + 0.5 * nA.r + 0.35 * nC.b); al = mix(al, vec3(0.034, 0.034, 0.037), smoothstep(0.55, 0.62, texture2D(tNoise, wp * 0.013 + 0.7).r) * 0.75); al *= 1.0 - 0.6 * smoothstep(0.045, 0.0, nB.a) * smoothstep(0.5, 0.7, nA.g); float ro = 0.83 - 0.12 * nC.b;',
    'float mf = smoothstep(120.0, 70.0, length(vWP - cameraPosition)) * uMatOn; vec2 gdx = dFdx(wp), gdy = dFdy(wp); if (mf > 0.0) { vec3 c1 = vec3(1.0), n1 = vec3(0.0, 0.0, 0.8), c2 = c1, n2 = n1; float k = smoothstep(0.46, 0.53, texture2D(tNoise, wp * 0.017 + 0.2).r); if (k < 0.995) { ocMat(0, wp, gdx, gdy, c1, n1); n1.y = -n1.y; } if (k > 0.005) { mat2 R = mat2(0.8, 0.6, -0.6, 0.8); ocMat(1, R * wp, R * gdx, R * gdy, c2, n2); n2.xy = vec2(n2.x, -n2.y) * R; }',
    '  float l1 = dot(c1, vec3(0.3333)), l2 = dot(c2, vec3(0.3333)); al = mix(al, vec3(0.056, 0.057, 0.06) * (0.62 + 0.7 * nA.r) * mix(l1, l2, k), mf); bump = mix(bump, -mix(n1.xy, n2.xy, k) * 0.9, mf); ro = mix(ro, clamp(mix(n1.z, n2.z * 0.9, k), 0.5, 0.95), mf); }'].join('\n');
  C.asphalt = function () {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
    m.oc = { key: 'road', vpars: 'varying vec4 vR;', vert: 'vec3 ax_ = (modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz; vec3 wp_ = (modelMatrix * vec4(position, 1.0)).xyz; vR = vec4(position.y, abs(ax_.x) > abs(ax_.z) ? wp_.x : wp_.z, wp_.y, 0.0);', fpars: 'varying vec4 vR;\n' + GP,
      diffuse: ASPH + [
        'float x = vR.x, z = vR.y; float e = abs(mod(z + 40.0, 80.0) - 40.0); float street = step(vR.z, 1.0) * step(abs(z), 1448.0); float mid = mix(1.0, step(12.6, e), street);',
        'float wear = smoothstep(0.25, 0.6, nB.r + nC.b * 0.35);',
        'float yl = max(ln(x - 0.15, 0.06), ln(x + 0.15, 0.06)) * mid; float mk = ln(abs(x) - 4.0, 0.07) * step(fract(z / 8.0), 0.38) * mid; mk = max(mk, ln(abs(x) - 7.55, 0.06) * mid);',
        'float tr = exp(-pow((abs(abs(abs(x) - 3.8) - 1.8) - 0.85) / 0.3, 2.0)); al *= 1.0 - 0.15 * tr; ro -= 0.07 * tr;',
        'float gut = smoothstep(7.3, 7.7, abs(x)); al = mix(al, vec3(0.085, 0.083, 0.08) * (0.7 + 0.5 * nA.r), gut * 0.8 * street);',
        'vec2 mh = vec2(x - 2.0, mod(z, 53.0) - 21.0); float md = length(mh); if (md < 0.44 && street > 0.5) { al = vec3(0.07) * (0.6 + 0.5 * step(0.5, fract(mh.x * 9.0)) * step(0.5, fract(mh.y * 9.0))); cityMetal = 0.8; ro = 0.45; al *= smoothstep(0.44, 0.41, md); }',
        'al = mix(al, vec3(0.62, 0.6, 0.56), mk * wear * 0.85); al = mix(al, vec3(0.6, 0.36, 0.05), yl * wear * 0.9); ro = mix(ro, 0.62, max(mk, yl) * wear);'].join('\n') + WETN };
    return m;
  };
  C.junction = function () { var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }); m.oc = { key: 'junction', fpars: GP, diffuse: ASPH + WETN }; return m; };
  C.zebra = function () { var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, transparent: true, depthWrite: false }); m.oc = { key: 'zebra', fpars: GP, diffuse: ASPH + 'float wr1 = smoothstep(0.2, 0.55, nB.r + nC.b * 0.35); al = mix(al, vec3(0.6, 0.585, 0.55), 0.25 + 0.65 * wr1); ro = 0.62;' + WETN }; return m; };
  C.pavement = function () {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
    m.oc = { key: 'pavement', fpars: GP, diffuse: [
      'vec2 wp = vWP.xz; vec4 nA = texture2D(tNoise, wp * 0.031), nB = texture2D(tNoise, wp * 0.23), nC = texture2D(tNoise, wp * 0.9); float por = 0.75; float nx = texture2D(tNoise, (wp + vec2(0.02, 0.0)) * 0.9).b, nz = texture2D(tNoise, (wp + vec2(0.0, 0.02)) * 0.9).b; vec2 bump = vec2(nx - nC.b, nz - nC.b) * 0.3;',
      'vec2 rd = abs(mod(wp + 40.0, 80.0) - 40.0); float ed = min(rd.x, rd.y) - 8.0; if (ed < -0.03 && max(abs(wp.x), abs(wp.y)) < 1447.0) discard;',
      'vec2 q = wp / 1.5; vec2 f = fract(q), id = floor(q); float j = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 1.5; float r = h21(id); vec3 al = mix(vec3(0.25, 0.245, 0.235), vec3(0.19, 0.187, 0.183), r) * (0.72 + 0.45 * nA.r + 0.18 * nC.b); float fw = fwidth(j); float jt = smoothstep(0.012 + fw, 0.004, j) * smoothstep(0.4, 0.1, fw); al *= 1.0 - 0.6 * jt; float ro = 0.8 - 0.1 * r; al *= 1.0 - 0.35 * smoothstep(0.72, 0.78, nB.r);',
      'float mf = smoothstep(100.0, 60.0, length(vWP - cameraPosition)) * uMatOn; vec2 gdx = dFdx(wp), gdy = dFdy(wp); if (mf > 0.0) { vec3 c1, n1; ocMat(2, wp, gdx, gdy, c1, n1); al = mix(al, vec3(0.205, 0.2, 0.192) * (0.62 + 0.75 * nA.r) * mix(vec3(dot(c1, vec3(0.3333))), c1, 0.4) * (1.0 - 0.3 * smoothstep(0.72, 0.78, nB.r)), mf); bump = mix(bump, vec2(-n1.x, n1.y) * 0.9, mf); ro = mix(ro, n1.z, mf); }',
      'float cw = fwidth(ed); al = mix(al, vec3(0.32, 0.315, 0.3) * (0.8 + 0.3 * nB.r), smoothstep(0.42, 0.38, ed)); al *= 1.0 - 0.75 * smoothstep(0.10 + cw, 0.04, abs(ed)) ;',
      'float out_ = step(1449.0, max(abs(wp.x), abs(wp.y))); al = mix(al, vec3(0.075, 0.085, 0.05) * (0.6 + 0.8 * nA.r), out_);'].join('\n') + WETN };
    return m;
  };
  /* the sea front: the same stone without kerbs, with dark granite bands */
  C.promenade = function () {
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
    m.oc = { key: 'promenade', fpars: GP, diffuse: [
      'vec2 wp = vWP.xz; vec4 nA = texture2D(tNoise, wp * 0.031), nB = texture2D(tNoise, wp * 0.23), nC = texture2D(tNoise, wp * 0.9); float por = 0.75; float nx = texture2D(tNoise, (wp + vec2(0.02, 0.0)) * 0.9).b, nz = texture2D(tNoise, (wp + vec2(0.0, 0.02)) * 0.9).b; vec2 bump = vec2(nx - nC.b, nz - nC.b) * 0.3;',
            'vec2 q = wp / 1.5; vec2 f = fract(q), id = floor(q); float j = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 1.5; float r = h21(id); vec3 al = mix(vec3(0.25, 0.245, 0.235), vec3(0.19, 0.187, 0.183), r) * (0.72 + 0.45 * nA.r + 0.18 * nC.b); float fw = fwidth(j); float jt = smoothstep(0.012 + fw, 0.004, j) * smoothstep(0.4, 0.1, fw); al *= 1.0 - 0.6 * jt; float ro = 0.8 - 0.1 * r; al *= 1.0 - 0.35 * smoothstep(0.72, 0.78, nB.r);',
      'float mf = smoothstep(100.0, 60.0, length(vWP - cameraPosition)) * uMatOn; vec2 gdx = dFdx(wp), gdy = dFdy(wp); if (mf > 0.0) { vec3 c1, n1; ocMat(2, wp, gdx, gdy, c1, n1); al = mix(al, vec3(0.205, 0.2, 0.192) * (0.62 + 0.75 * nA.r) * mix(vec3(dot(c1, vec3(0.3333))), c1, 0.4) * (1.0 - 0.3 * smoothstep(0.72, 0.78, nB.r)), mf); bump = mix(bump, vec2(-n1.x, n1.y) * 0.9, mf); ro = mix(ro, n1.z, mf); }',
      'float bz = smoothstep(0.5 + fwidth(wp.y), 0.5, abs(mod(wp.y, 16.0) - 8.0)); al = mix(al * 1.1, vec3(0.10, 0.105, 0.115) * (0.8 + 0.3 * nB.r), bz * 0.85); ro = mix(ro, 0.4, bz);'].join('\n') + WETN };
    return m;
  };
})();
