/* =====================================================================================
   THE LAND OF THE GODS · people, part 2: sculpted, skinned bodies.

   The bodies in lg/people-data.js are sculpted offline (tools/build.py: an anatomical
   distance-field model of bone landmarks, muscle masses and a detailed face, meshed with
   marching cubes, reduced to three levels of detail and skinned to this game's rig).
   Here they are bound to the joints of LG.buildPerson, so every existing pose, attack and
   cut-scene drives one continuous, smoothly deforming body.

   LG.People.geometry(kind, part, lod)   kind m|f|b, part body|cloth_mid|cloth_long|cloth_short, lod 0..2
   LG.People.skinMaterial(o)             skin: wrap lighting (light scattered under the skin), pores, cavity tint
   LG.People.clothMaterial(o)            silk / cotton with a woven surface and a gold zari border
   LG.People.dress(person, o)            replaces the primitive body of a buildPerson rig
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, PI = Math.PI;
  var BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'hdL', 'uaR', 'faR', 'hdR', 'thL', 'snL', 'ftL', 'thR', 'snR', 'ftR'];
  var D = LG.PEOPLE_DATA || {};
  var cache = {};

  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  /* the chest rides the ribcage: the arms may pull on the armpit and the shoulder, never on the breast or the back */
  function steady(P, j, w, J) {
    var ax = Math.sin(J.aA), ay = -Math.cos(J.aA), ar = J.sh[0] < 0.18 ? 0.046 : 0.055;
    for (var i = 0, n = P.length / 3; i < n; i++) {
      var x = Math.abs(P[i * 3]), y = P[i * 3 + 1], k = 1 - LG.smooth(J.sh[0] - 0.045, J.sh[0] + 0.012, x + Math.max(0, y - J.sh[1] + 0.03) * 0.5);
      // below the armpit whatever lies farther from the arm's own axis than the arm is thick is flank: a lifted arm must not drag it out
      var off = ay * (x - J.sh[0]) - ax * (y - J.sh[1]);
      k = Math.max(k, LG.smooth(ar, ar + 0.02, off) * (1 - LG.smooth(J.sh[1] - 0.085, J.sh[1] - 0.04, y))); if (k <= 0 || y < J.spine[1] || y > J.neck[1]) continue;
      var c = -1, take = 0, q; for (q = 0; q < 4; q++) { if (j[i * 4 + q] === 2 && w[i * 4 + q]) c = q; }
      for (q = 0; q < 4; q++) if (j[i * 4 + q] >= 5 && j[i * 4 + q] <= 10 && w[i * 4 + q]) { var t = Math.round(w[i * 4 + q] * k); w[i * 4 + q] -= t; take += t; if (c < 0 && !w[i * 4 + q]) { j[i * 4 + q] = 2; c = q; } }
      if (!take) continue; if (c < 0) { for (q = 0, c = 0; q < 4; q++) if (w[i * 4 + q] < w[i * 4 + c]) c = q; take += w[i * 4 + c]; j[i * 4 + c] = 2; w[i * 4 + c] = 0; } w[i * 4 + c] += take;
    }
  }
  /* a garment is a shell with a lining. In the lighter levels the lining cut through the cloth here and there and showed
     as a dark slit on the thigh: between the hem and the hips it sits a little closer to the leg */
  function lining(g, hipY) {
    var p = g.attributes.position.array, N = g.attributes.normal.array, n = p.length / 3, lo = Infinity, R = {}, i, k;
    for (i = 0; i < n; i++) lo = Math.min(lo, p[i * 3 + 1]);
    for (i = 0; i < n; i++) for (k = -1; k < 2; k++) { var c = (p[i * 3] < 0 ? 'l' : 'r') + (Math.round(p[i * 3 + 1] / 0.06) + k), r = R[c] || (R[c] = [9, -9, 9, -9]); r[0] = Math.min(r[0], p[i * 3]); r[1] = Math.max(r[1], p[i * 3]); r[2] = Math.min(r[2], p[i * 3 + 2]); r[3] = Math.max(r[3], p[i * 3 + 2]); }
    for (i = 0; i < n; i++) {
      var y = p[i * 3 + 1]; if (y < lo + 0.05 || y > hipY - 0.1) continue;
      r = R[(p[i * 3] < 0 ? 'l' : 'r') + Math.round(y / 0.06)]; var dx = p[i * 3] - (r[0] + r[1]) / 2, dz = p[i * 3 + 2] - (r[2] + r[3]) / 2, d = Math.hypot(dx, dz) || 1;
      if ((dx * N[i * 3] + dz * N[i * 3 + 2]) / d < -0.5) { p[i * 3] -= dx / d * 0.012; p[i * 3 + 2] -= dz / d * 0.012; }
    }
  }
  function decode(o, kind, garment) {
    var g = new THREE.BufferGeometry(), q = new Uint16Array(bytes(o.p).buffer), n = o.n, P = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) for (var c = 0; c < 3; c++) P[i * 3 + c] = o.lo[c] + q[i * 3 + c] * o.sc[c];
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    var ib = bytes(o.i); g.setIndex(new THREE.BufferAttribute(o.i32 ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer), 1));
    var sj = bytes(o.j), sw = bytes(o.w); if (kind === 'f' || kind === 'm') steady(P, sj, sw, D[kind].joints);
    g.setAttribute('skinIndex', new THREE.BufferAttribute(sj, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    g.setAttribute('aAO', new THREE.BufferAttribute(bytes(o.a), 1, true));
    // region tags become four blend weights (nails, areolae, horn, lids) so they interpolate cleanly across triangles
    var t = bytes(o.t), tw = new Uint8Array(n * 4), slot = { 2: 0, 5: 1, 6: 2, 7: 3 };
    for (i = 0; i < n; i++) { var sl = slot[t[i]]; if (sl != null) tw[i * 4 + sl] = 255; }
    g.setAttribute('aTags', new THREE.BufferAttribute(tw, 4, true));
    g.computeVertexNormals(); if (garment) lining(g, D[kind].joints.hips[1]); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.25;   // poses reach beyond the bind pose
    return g;
  }
  function geometry(kind, part, lod) {
    var d = D[kind] && D[kind][part]; if (!d) return null;
    var l = Math.min(lod || 0, d.length - 1), key = kind + part + l; if (cache[key]) return cache[key];   // one decode per stored level
    return (cache[key] = decode(d[l], kind, /^cloth/.test(part)));
  }
  /* where the scanned head ends and the sculpted neck begins, relative to the middle of the head: low at the throat, higher at the nape */
  function seam(x, z) { return -0.165 + 0.055 * LG.smooth(0.12, 0.45, Math.abs(Math.atan2(x, z + 0.024)) / PI); }
  /* the body without what is hidden: the sculpted head (a scanned one takes its place) and the torso under a coat of plates */
  function trimmed(kind, lod, o) {
    var key = kind + 'body' + lod + (o.head ? 'h' : '') + (o.coat ? 'c' : '') + (o.cloth || ''); if (cache[key]) return cache[key];
    var g = geometry(kind, 'body', lod), hc = D[kind].joints.headC, hides = o.coat ? LG.Armour.hides(kind) : null, p = g.attributes.position.array, n = p.length / 3, off = new Uint8Array(n), I = g.index.array, K = [], i, hy = D[kind].joints.hips[1], hem = o.cloth === 'long' ? 0.94 : 0.74;
    for (i = 0; i < n; i++) {
      var x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      if (o.head) { if (y - hc[1] > seam(x, z) && Math.abs(x) < 0.14) off[i] = 1; }
      // legs and hips inside the drape
      if (o.cloth && !off[i] && y < hy + 0.1 && y > hy - hem + 0.07) { var wl = g.attributes.skinWeight.array, jl = g.attributes.skinIndex.array, al = 0; for (var ql = 0; ql < 4; ql++) if (jl[i * 4 + ql] >= 5 && jl[i * 4 + ql] <= 10) al += wl[i * 4 + ql]; if (al < 20) off[i] = 2; }
      if (hides && !off[i] && hides(x, y, z)) { var w = g.attributes.skinWeight.array, j = g.attributes.skinIndex.array, arm = 0; for (var q = 0; q < 4; q++) if (j[i * 4 + q] > 4) arm += w[i * 4 + q]; if (arm < 60) off[i] = 2; }
    }
    for (i = 0; i < I.length; i += 3) { var u = off[I[i]], v = off[I[i + 1]], t = off[I[i + 2]]; if ((u === 1 || v === 1 || t === 1) || (u && v && t)) continue; K.push(I[i], I[i + 1], I[i + 2]); }
    var c = new THREE.BufferGeometry(); for (var k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(K, 1) : new THREE.Uint16BufferAttribute(K, 1)); c.boundingSphere = g.boundingSphere;
    return (cache[key] = c);
  }
  /* the drape below the waist only: the choli is part of the body (see VEST) */
  function skirt(kind, part, lod) {
    var key = kind + part + lod + 's'; if (cache[key]) return cache[key]; var g = geometry(kind, part, lod), y0 = D[kind].joints.hips[1] + 0.2, P = g.attributes.position.array, I = g.index.array, K = [], i;
    for (i = 0; i < I.length; i += 3) if (P[I[i] * 3 + 1] < y0) K.push(I[i], I[i + 1], I[i + 2]);
    var c = new THREE.BufferGeometry(); for (var k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(P.length > 196600 ? new THREE.Uint32BufferAttribute(K, 1) : new THREE.Uint16BufferAttribute(K, 1)); c.boundingSphere = g.boundingSphere; return (cache[key] = c);
  }
  /* ---------------------------------------------------------------- scanned heads (lg/heads-data.js) */
  var HD = LG.HEADS, headTex = null;
  function headMaps() {
    if (headTex) return headTex; var a = new THREE.Texture(), b = new THREE.Texture(), im = new Image(), in2 = new Image(); headTex = { map: a, nrm: b, ready: null };
    a.encoding = THREE.sRGBEncoding; a.format = THREE.RGBAFormat; b.format = THREE.RGBFormat; a.anisotropy = b.anisotropy = 4;
    headTex.ready = Promise.all([[im, a, HD.map], [in2, b, HD.nrm]].map(function (q) { return new Promise(function (ok) { q[0].onload = function () { q[1].image = q[0]; q[1].needsUpdate = true; ok(); }; q[0].onerror = ok; q[0].src = q[2]; }); }));
    return headTex;
  }
  var HS = 1.06;
  function headGeo(name, lod, cap) {
    var h = HD.heads[name], key = 'head' + name + lod + (cap ? 'k' : ''); if (cache[key]) return cache[key];
    var o = h.lods[lod], q = new Uint16Array(bytes(o.p).buffer), n = o.n, P = new Float32Array(n * 3), hc = D[h.g].joints.headC, i;
    for (i = 0; i < n * 3; i++) P[i] = o.lo[i % 3] + q[i] * o.sc[i % 3];
    if (cap) for (i = 0; i < n; i++) {        // hair pressed flat under a helmet, a turban or a crown
      var x = P[i * 3], y = P[i * 3 + 1] - hc[1], z = P[i * 3 + 2] - hc[2], yy = Math.max(0, y - 0.01), r = Math.sqrt(x * x / 0.0072 + yy * yy / 0.0112 + z * z / 0.0112), k = LG.smooth(0.0, 0.045, y); if (r > 1 && z < 0.1) { var s = 1 + (1 / r - 1) * k; P[i * 3] = x * s; P[i * 3 + 2] = z * s + hc[2]; P[i * 3 + 1] = hc[1] + (y > 0.01 ? 0.01 + yy * s : y); }
      if (z < 0.03 && y > -0.05) { var rr = Math.hypot(x, z), lim = 0.104; if (rr > lim) { P[i * 3] *= lim / rr; P[i * 3 + 2] = z * lim / rr + hc[2]; } }
    }
    // a touch larger, about the chin; then the rim of the scanned neck sinks just under the sculpted one, all the way round
    for (i = 0; i < n; i++) { P[i * 3] *= HS; P[i * 3 + 1] = hc[1] - 0.1 + (P[i * 3 + 1] - hc[1] + 0.1) * HS; P[i * 3 + 2] = hc[2] + (P[i * 3 + 2] - hc[2]) * HS; }
    // the throat grows into the sculpted neck: shape, lighting and movement run over into the body's own before the seam
    var E = bytes(o.e), SJ = bytes(o.j), SW = bytes(o.w), nf = o.s || n, NN = new Int8Array(bytes(o.q).buffer), bg = geometry(h.g, 'body', 0), A = bg.attributes, low = new Uint8Array(n), bp = A.position.array, bn = A.normal.array, sel = [], k2;
    for (i = 0; i < bp.length; i += 3) { var by = bp[i + 1] - hc[1]; if (by > -0.3 && by < -0.03 && Math.abs(bp[i]) < 0.17) sel.push(i); }
    for (i = 0; i < nf; i++) {
      var X = P[i * 3], ry = P[i * 3 + 1] - hc[1], Z = P[i * 3 + 2], cut = seam(X, Z), wt = (low[i] = E[i] > 5 && ry < cut - 0.02 ? 1 : 0, 1) - LG.smooth(cut + 0.006, cut + 0.05, ry); if (E[i] < 6 && ry > cut + 0.03 && Z < 0.03) wt = 0; if (wt <= 0.01) continue;
      var bd = 9, bi = 0; for (k2 = 0; k2 < sel.length; k2++) { var si = sel[k2], ax = X - bp[si], ay = P[i * 3 + 1] - bp[si + 1], az = Z - bp[si + 2], dd = ax * ax + ay * ay * 2 + az * az; if (dd < bd) { bd = dd; bi = si; } }
      if (bd > 0.0025) continue;
      var hh = (X - bp[bi]) * bn[bi] + (P[i * 3 + 1] - bp[bi + 1]) * bn[bi + 1] + (Z - bp[bi + 2]) * bn[bi + 2], sink = -0.009 * (1 - LG.smooth(cut - 0.022, cut - 0.002, ry)), mv = (0.0006 + sink - hh) * wt, b3 = bi / 3;
      P[i * 3] += bn[bi] * mv; P[i * 3 + 1] += bn[bi + 1] * mv; P[i * 3 + 2] += bn[bi + 2] * mv;
      for (k2 = 0; k2 < 3; k2++) NN[i * 3 + k2] = Math.round(NN[i * 3 + k2] * (1 - wt) + bn[bi + k2] * 127 * wt);
      E[i] = Math.max(E[i], Math.round(wt * 255)); if (wt > 0.6) for (k2 = 0; k2 < 4; k2++) { SJ[i * 4 + k2] = A.skinIndex.array[b3 * 4 + k2]; SW[i * 4 + k2] = A.skinWeight.array[b3 * 4 + k2]; }
    }
    var g = new THREE.BufferGeometry(), ao = new Uint8Array(n).fill(255);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NN, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(o.u).buffer), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(SJ, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true)); g.setAttribute('aEdge', new THREE.BufferAttribute(E, 1, true)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1, true));
    var I0 = new Uint16Array(bytes(o.i).buffer), K = []; 
    for (i = 0; i < I0.length; i += 3) if (!(low[I0[i]] && low[I0[i + 1]] && low[I0[i + 2]])) K.push(I0[i], I0[i + 1], I0[i + 2]);
    g.setIndex(new THREE.Uint16BufferAttribute(K, 1)); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6; return (cache[key] = g);
  }
  /* tone: any skin colour goes on any face. The scan is divided by its own cheek colour, so face, neck and body are one skin */
  var HEADTONE = 'vec3 headTone(vec3 t, vec3 ref, vec3 tone, float edge){ float sk = smoothstep(0.14, 0.36, (t.r - t.b)/max(t.r, 0.001))*smoothstep(0.035, 0.13, t.r); vec3 c = mix(t*mix(0.62, 1.0, smoothstep(0.03, 0.16, t.r)), min(t/ref, vec3(1.7))*tone, sk); return mix(c, tone, edge); }';

  /* ---------------------------------------------------------------- shared shader pieces */
  var NOISE = [
    'float pH(vec3 p){ p = fract(p*0.3183099 + vec3(0.71,0.113,0.419)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float pN(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(mix(pH(i), pH(i+vec3(1,0,0)), f.x), mix(pH(i+vec3(0,1,0)), pH(i+vec3(1,1,0)), f.x), f.y),',
    '             mix(mix(pH(i+vec3(0,0,1)), pH(i+vec3(1,0,1)), f.x), mix(pH(i+vec3(0,1,1)), pH(i+vec3(1,1,1)), f.x), f.y), f.z); }',
    'vec3 pBump(vec3 surf_pos, vec3 surf_norm, float h, float fd){',      // normal from a height field via screen-space derivatives
    '  vec3 vSigmaX = dFdx(surf_pos); vec3 vSigmaY = dFdy(surf_pos); vec3 vN = surf_norm;',
    '  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX); float fDet = dot(vSigmaX, R1)*fd;',
    '  vec2 dH = vec2(dFdx(h), dFdy(h)); vec3 vGrad = sign(fDet)*(dH.x*R1 + dH.y*R2);',
    '  return normalize(abs(fDet)*surf_norm - vGrad); }'
  ].join('\n');

  // light scattered under the skin: a wrapped, red-shifted diffuse term instead of a hard terminator
  var SSS_DIRECT = [
    'void RE_Direct_Physical( const in IncidentLight directLight, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {',
    '  float nl = dot( geometry.normal, directLight.direction ); float dotNL = saturate( nl );',
    '  vec3 w = uSSS; vec3 wrapNL = saturate( ( vec3( nl ) + w ) / ( 1.0 + w ) ) / ( 1.0 + w * 0.5 );',
    '  vec3 irradiance = dotNL * directLight.color;',
    '  #ifndef PHYSICALLY_CORRECT_LIGHTS',
    '    irradiance *= PI; wrapNL *= PI;',
    '  #endif',
    '  reflectedLight.directSpecular += irradiance * BRDF_Specular_GGX( directLight, geometry.viewDir, geometry.normal, material.specularColor, material.specularRoughness );',
    '  reflectedLight.directDiffuse += wrapNL * directLight.color * BRDF_Diffuse_Lambert( material.diffuseColor );',
    '}'].join('\n');
  function patchSSS(fs) {
    var chunk = THREE.ShaderChunk.lights_physical_pars_fragment, a = chunk.indexOf('void RE_Direct_Physical('), b = chunk.indexOf('void RE_IndirectDiffuse_Physical', a);
    if (a < 0 || b < 0) return fs;
    return fs.replace('#include <lights_physical_pars_fragment>', chunk.slice(0, a) + SSS_DIRECT + '\n' + chunk.slice(b));
  }

  /* the painted face: lips, brows of individual hairs, kohl, the shadow of a shaved beard (head space, metres) */
  var FACE = [
    'float ellM(vec2 p, vec2 c, vec2 r, float soft){ vec2 d = (p - c)/r; return 1.0 - smoothstep(1.0 - soft, 1.0 + soft, length(d)); }',
    'void faceMarks(vec3 q, inout vec3 col){',
    '  uMarkK = 0.0;',
    '  if (uFour > 0.5) { float qa = floor(atan(q.x, q.z)/1.5707963 + 0.5)*1.5707963; float ca = cos(qa), sa = sin(qa); q = vec3(q.x*ca - q.z*sa, q.y, q.x*sa + q.z*ca); }',
    '  float hl = 0.064 - 4.0*q.x*q.x - max(0.0, 0.03 - q.z)*1.6;',
    '  float scalp = smoothstep(hl, hl + 0.008, q.y)*step(-0.2, q.y);',
    '  col = mix(col, uBrow*(0.7 + 0.6*pN(vec3(atan(q.x, q.z)*90.0, q.y*900.0, 2.0))), scalp*0.92);',
    '  if (q.z < 0.0 || q.y < -0.16 || q.y > 0.09) return;',
    '  float lf = 1.0 + uFem*0.18; float front = smoothstep(0.075, 0.09, q.z);',
    '  float lip = max(ellM(q.xy, vec2(0.0, -0.0605), vec2(0.0225, 0.0062*lf), 0.25), ellM(q.xy, vec2(0.0, -0.0718), vec2(0.0195, 0.0074*lf), 0.25))*front;',
    '  col = mix(col, uLip*(0.85 + 0.25*pN(q*vec3(2600.0, 300.0, 300.0))), lip*0.88);',
    '  for (int i = 0; i < 2; i++) { float k = i == 0 ? 1.0 : -1.0; vec2 e = vec2(q.x*k - 0.031, q.y);',
    '    float dx = e.x/0.019; float arch = 0.025 + (uFem > 0.5 ? 0.004 : 0.0) + 0.0045*(1.0 - dx*dx) - (uFem > 0.5 ? 0.0 : 0.002)*dx;',
    '    float th = mix(0.0052, 0.002, smoothstep(-0.6, 1.0, dx))*(1.0 - uFem*0.3);',
    '    float brow = (1.0 - smoothstep(0.85, 1.05, abs(dx)))*(1.0 - smoothstep(th*0.6, th, abs(q.y - arch)))*step(0.07, q.z);',
    '    float strands = 0.55 + 0.45*step(0.42, pN(vec3(q.x*1400.0 + q.y*700.0*k, q.y*5200.0, 1.0)));',
    '    col = mix(col, uBrow, brow*strands*0.92);',
    '    float lid = ellM(e, vec2(0.0, 0.006), vec2(0.0175, 0.0098), 0.18) - ellM(e, vec2(0.0, 0.006), vec2(0.0135, 0.0068), 0.18);',
    '    col = mix(col, vec3(0.03, 0.02, 0.02), clamp(lid, 0.0, 1.0)*(0.35 + max(uFem, uFour > 0.5 || uMark > 0.5 ? 0.8 : 0.0)*0.5)*step(0.07, q.z));',
    '  }',
    '  float jaw = smoothstep(-0.03, -0.055, q.y)*smoothstep(0.0, 0.04, q.z)*(1.0 - lip)*(1.0 - uFem);',
    '  col *= mix(vec3(1.0), vec3(0.78, 0.76, 0.8), jaw*uStub*(0.6 + 0.4*pN(q*3000.0)));',
    '  float fz = smoothstep(0.055, 0.07, q.z); uMarkK = 0.0;',
    '  if (uMark > 0.5 && uMark < 1.5) {',                                             // tripundra of sacred ash, and the third eye
    '    float band = 0.0; for (int i = 0; i < 3; i++) { float yy = 0.0385 + float(i)*0.0085 + q.x*q.x*1.2;',
    '      band = max(band, (1.0 - smoothstep(0.0013, 0.0024, abs(q.y - yy + (pN(q*700.0) - 0.5)*0.0008)))*(1.0 - smoothstep(0.028, 0.036, abs(q.x)))); }',
    '    col = mix(col, vec3(0.8, 0.79, 0.76)*(0.75 + 0.35*pN(q*1500.0)), band*fz*0.85);',
    '    vec2 te = vec2(q.x/0.0042, (q.y - 0.047)/0.0115); float eye = 1.0 - smoothstep(0.75, 1.0, length(te)); float pu = 1.0 - smoothstep(0.3, 0.55, length(te*vec2(1.0, 1.6)));',
    '    col = mix(col, mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.92, 0.7), pu), eye*fz); uMarkK = eye*fz;',
    '  } else if (uMark > 1.5) {',                                                    // urdhva pundra: the white U and the red line of Vishnu
    '    float d = q.y > 0.02 ? abs(abs(q.x) - 0.0085) : abs(length(vec2(q.x, q.y - 0.02)) - 0.0085);',
    '    float u = (1.0 - smoothstep(0.0016, 0.0026, d))*step(q.y, 0.07 - abs(q.x)*0.4)*step(0.006, q.y);',
    '    float r = (1.0 - smoothstep(0.0012, 0.002, abs(q.x)))*step(0.016, q.y)*step(q.y, 0.066);',
    '    col = mix(col, vec3(0.92, 0.9, 0.86), u*fz*0.95); col = mix(col, vec3(0.85, 0.1, 0.04), r*fz); uMarkK = r*fz*0.4;',
    '  }',
    '}'].join('\n');

  /* ---------------------------------------------------------------- skin */
  LG.People = { HEADTONE: HEADTONE, headGeo: headGeo, headMaps: headMaps, trimmed: trimmed, BONES: BONES, geometry: geometry, ready: !!LG.PEOPLE_DATA, NOISE: NOISE, FACE: FACE };
  function lin(c) { return new THREE.Color(c).convertSRGBToLinear(); }
  /* cloth worn close to the body: painted on by its place on the sculpt, so it moves with it and can never be pierced.
     1 a short choli, 2 a tunic to the hips with half sleeves. J: height of the chest joint, shoulder x and y, angle of the arm */
  var VEST = ['vec2 vestMask(vec3 p, float k, vec4 J){ float ax = abs(p.x), y = p.y - J.x; vec2 d = vec2(cos(J.w), sin(J.w)); vec2 q = vec2(ax - J.y, p.y - J.z); float along = q.x*sin(J.w) - q.y*cos(J.w); float out1 = q.x*cos(J.w) + q.y*sin(J.w);',
    '  float sl = k < 1.5 ? 0.105 : 0.165; float arm = smoothstep(J.y - 0.02, J.y + 0.015, ax - max(0.0, J.z - 0.13 - p.y)*0.3);',
    '  float neck = k < 1.5 ? (p.z > -0.02 ? 0.215 + ax*ax*9.0 : 0.255 + ax*0.35) : 9.0; if (k < 1.5) neck = min(neck, 0.4);',
    '  float lo = k < 1.5 ? 0.012 : -0.45; float dn = k < 1.5 ? neck - y : max(0.335 - y, length(vec2(ax, p.z + 0.02)) - 0.092), db = y - lo, ds = sl - along; float body = min(dn, db); float dd = mix(body, min(ds, k < 1.5 ? 1.0 : dn + 0.02), arm); float e = 0.0012 + fwidth(dd)*0.7;',
    '  float on = smoothstep(-e, e, dd); float z = 1.0 - smoothstep(0.0095, 0.0095 + e, abs(dd - 0.0125)); return vec2(on, z*on); }',
    'float vestFold(vec3 p){ return pN(vec3(p.x*16.0 + p.y*9.0, p.y*22.0, p.z*14.0))*0.7 + pN(vec3(p.x*40.0 - p.y*30.0, p.y*36.0, p.z*40.0))*0.3; }',
    'vec3 vestCloth(vec3 p, vec3 c){ float bt = smoothstep(0.17, 0.12, length(fract(vec2(atan(p.x, p.z)*9.0, p.y*26.0)) - 0.5)); return c*(0.82 + 0.3*vestFold(p))*(1.0 + 0.0*bt) + bt*vec3(0.05, 0.03, 0.008); }'].join('\n');
  LG.People.VEST = VEST;
  /* a scanned face in any skin tone */
  LG.People.headMaterial = function (o) {
    var h = HD.heads[o.face], T = headMaps(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.map, normalMap: T.nrm, roughness: 0.5, metalness: 0, skinning: true, side: THREE.DoubleSide, alphaTest: 0.42 });
    var u = { uSSS: { value: new THREE.Vector3(0.45, 0.2, 0.13) }, uRef: { value: new THREE.Vector3().fromArray(h.ref) }, uTone: { value: o.tone }, uHC: { value: new THREE.Vector3().fromArray(D[h.g].joints.headC) }, uMark: { value: o.mark || 0 } };
    m.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (k) { sh.uniforms[k] = u[k]; });
      sh.vertexShader = 'attribute float aEdge; varying float vEdge; varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEdge = aEdge; vRest = position;');
      var fs = 'uniform vec3 uSSS, uRef, uTone, uHC; uniform float uMark; varying float vEdge; varying vec3 vRest; float hSkin;\n' + NOISE + '\n' + HEADTONE + '\n' + sh.fragmentShader;
      fs = fs.replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{ vec3 t0 = diffuseColor.rgb; float bl = pN(vRest*38.0)*0.6 + pN(vRest*90.0)*0.4; hSkin = smoothstep(0.03, 0.1, t0.r); diffuseColor.rgb = headTone(t0, uRef, uTone*(0.92 + bl*0.16), vEdge);',
        '  vec3 q = vRest - uHC; if (uMark > 0.5 && q.z > 0.06) { float band = 0.0; if (uMark < 1.5) { for (int i = 0; i < 3; i++) { float yy = 0.042 + float(i)*0.0085 + q.x*q.x*1.2; band = max(band, (1.0 - smoothstep(0.0013, 0.0024, abs(q.y - yy + (pN(q*700.0) - 0.5)*0.0008)))*(1.0 - smoothstep(0.026, 0.034, abs(q.x)))); } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.7, 0.66), band*0.8); }',
        '    float dot1 = 1.0 - smoothstep(0.0042, 0.0052, length((q.xy - vec2(0.0, uMark < 1.5 ? 0.05 : 0.031)))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.012, 0.012), dot1); } }'].join('\n'));
      fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(mix(0.62, 0.5, hSkin) + (pN(vRest*60.0) - 0.5)*0.16, 0.2, 1.0);');
      sh.fragmentShader = patchSSS(fs);
    };
    m.customProgramCacheKey = function () { return 'lg-head'; }; m.userData.u = u; return m;
  };
  LG.People.skinMaterial = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: lin(o.color || 0xb07850), roughness: o.roughness || 0.52, metalness: 0, skinning: true });
    var u = {
      uSSS: { value: new THREE.Vector3(0.55, 0.24, 0.16).multiplyScalar(o.sss == null ? 1 : o.sss) },
      uLip: { value: lin(o.lip || 0x8a3e38) }, uBrow: { value: lin(o.brow || 0x140c08) }, uHorn: { value: lin(o.horn || 0xd8cbb0) },
      uPore: { value: o.pore == null ? 1 : o.pore }, uSheen: { value: o.sheen || 0 }, uWar: { value: o.warpaint || 0 },
      uHC: { value: new THREE.Vector3().fromArray(o.headC || [0, 1.73, 0.01]) }, uHS: { value: o.headS || 1 }, uFem: { value: o.female ? 1 : 0 }, uStub: { value: o.stubble == null ? 0.5 : o.stubble },
      uVest: { value: o.vest || 0 }, uVestC: { value: lin(o.vestColor || 0x7a1020) }, uVestZ: { value: lin(o.border || 0xd8a030) }, uVJ: { value: new THREE.Vector4().fromArray(o.vestJ || [1.22, 0.16, 1.51, 0.4]) }, uFour: { value: o.four ? 1 : 0 }, uHide: { value: o.hide || 0 }, uMark: { value: o.mark || 0 }, uMarkGlow: { value: new THREE.Color(o.markGlow || 0) }
    };
    m.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (k) { sh.uniforms[k] = u[k]; });
      sh.vertexShader = 'attribute float aAO; attribute vec4 aTags; varying float vAO; varying vec4 vTags; varying vec3 vRest; uniform float uVest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAO = aAO; vTags = aTags; vRest = position; if (uVest > 0.5) transformed += normal*(0.003 - aTags.y*0.006);');
      var fs = 'uniform vec3 uSSS, uLip, uBrow, uHorn, uHC, uMarkGlow; uniform vec3 uVestC, uVestZ; uniform vec4 uVJ; uniform float uVest; float vestK, vestZ; uniform float uPore, uSheen, uWar, uHS, uFem, uStub, uFour, uMark, uHide; varying float vAO; varying vec4 vTags; varying vec3 vRest; float uMarkK, hideK;\n' + NOISE + '\n' + VEST + '\n' + FACE + '\n' + sh.fragmentShader;
      fs = fs.replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{ vec4 tw = smoothstep(0.25, 0.75, vTags);',
        '  float blot = pN(vRest*38.0)*0.6 + pN(vRest*90.0)*0.4;',
        '  diffuseColor.rgb *= 0.92 + blot*0.16;',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.06,0.9,0.88), smoothstep(0.55, 0.8, pN(vRest*12.0 + 3.0))*0.5);',
        // the hide of the demon-born: mottled, darker down the back and at the hands and feet, with veins and scaly patches
        '  hideK = 0.0; if (uHide > 0.0) { float ma = pN(vRest*9.0), mb = pN(vRest*26.0 + ma*3.0), mc = pN(vRest*70.0);',
        '    float back = smoothstep(0.02, -0.09, vRest.z), ends = max(smoothstep(0.45, 0.05, vRest.y), smoothstep(0.42, 0.78, abs(vRest.x)));',
        '    float spots = smoothstep(0.52, 0.7, mb*0.7 + mc*0.3 + back*0.14); float vein = (1.0 - smoothstep(0.0, 0.05, abs(mb - 0.5)))*(1.0 - back)*0.5;',
        '    vec3 cw = diffuseColor.rgb; vec3 dk = cw*vec3(0.3, 0.27, 0.32); cw = mix(cw, cw*vec3(1.12, 1.02, 0.86) + 0.012, smoothstep(0.4, 0.8, ma)*(1.0 - back));',
        '    cw = mix(cw, dk, clamp(spots*0.6 + back*0.42 + ends*0.6, 0.0, 0.88)); cw = mix(cw, cw*vec3(0.62, 0.55, 0.72), vein);',
        '    vec2 sc = vec2(atan(vRest.x, vRest.z)*18.0, vRest.y*62.0); sc.x += step(1.0, mod(sc.y, 2.0))*0.5; vec2 cf = fract(sc) - 0.5; hideK = (1.0 - smoothstep(0.32, 0.5, length(cf*vec2(1.0, 0.9))))*clamp(back + spots*0.5, 0.0, 1.0);',
        '    cw *= mix(0.72, 1.06, mix(1.0, hideK, clamp(back + spots*0.5, 0.0, 1.0))); diffuseColor.rgb = mix(diffuseColor.rgb, cw, uHide); hideK *= uHide; }',
        '  vec3 q = (vRest - uHC)/uHS; faceMarks(q, diffuseColor.rgb);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86,0.72,0.66), tw.x*0.7);',
        '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8,0.66,0.62), tw.y);',
        '  diffuseColor.rgb = mix(diffuseColor.rgb, uHorn*(0.75 + 0.35*pN(vRest*vec3(40.0,400.0,40.0))), tw.z);',
        '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78,0.66,0.64), tw.w);',
        // cavities stay warm (blood under thin skin), not grey
        '  float ao = mix(1.0, vAO, 0.9); diffuseColor.rgb *= mix(vec3(0.42,0.2,0.17), vec3(1.0), ao);',
        '  if (uWar > 0.0) { float ax = abs(q.x), u = q.y + ax*0.55, st = 0.0;',
        '    float span = smoothstep(0.024, 0.034, ax)*(1.0 - smoothstep(0.058, 0.07, ax + pN(q*400.0)*0.006))*step(0.03, q.z);',
        '    for (int i = 0; i < 3; i++) { float c0 = -0.004 - float(i)*0.0125; st = max(st, 1.0 - smoothstep(0.0018, 0.0034, abs(u - c0 - (pN(q*300.0) - 0.5)*0.002))); }',
        '    st *= span;',
        '    float fh = step(abs(q.x), 0.006)*step(0.03, q.y)*step(q.y, 0.075)*step(0.05, q.z);',
        '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32,0.03,0.015), clamp(st + fh, 0.0, 1.0)*uWar*0.9);',
        '    float mask = (1.0 - smoothstep(0.012, 0.022, abs(q.y - 0.006)))*step(0.05, q.z)*(1.0 - smoothstep(0.05, 0.07, abs(q.x)));',
        '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02,0.015,0.012), mask*uWar*0.8); }',
        '  vestK = 0.0; vestZ = 0.0; if (uVest > 0.5) { vec2 vs = vestMask(vRest, uVest, uVJ); vestK = vs.x; vestZ = vs.y; vec3 vc = vestCloth(vRest, uVestC); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vc, uVestZ*(0.8 + 0.3*step(0.5, fract(vRest.x*90.0 + vRest.z*90.0 + vRest.y*50.0))), vestZ)*mix(0.45, 1.0, vAO), vestK); }',
        '}'].join('\n'));
      fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (pN(vRest*60.0) - 0.5)*0.18 - smoothstep(0.25, 0.75, vTags.z)*0.1, 0.2, 1.0); roughnessFactor = mix(roughnessFactor, mix(0.7, 0.3, vestZ), vestK);');
      fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.85, vestK*vestZ);');
      fs = fs.replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        '{ float px = length(fwidth(vRest)); float h = pN(vRest*520.0)*0.55*(1.0 - smoothstep(0.12, 0.45, px*520.0)) + pN(vRest*1300.0)*0.3*(1.0 - smoothstep(0.12, 0.45, px*1300.0)) + pN(vRest*140.0)*0.35*(1.0 - smoothstep(0.12, 0.45, px*140.0)); if (uHide > 0.0) h = h*1.25 + hideK*1.1 + pN(vRest*48.0)*0.9;',     // pores, fine lines, skin relief
        '  if (vestK > 0.5) { vec3 wr = vRest*900.0; h = (sin(wr.x + wr.z)*sin(wr.y*1.3)*0.4*(1.0 - smoothstep(0.2, 0.9, px*900.0)) + vestFold(vRest)*3.2); }',
        '  normal = pBump(-vViewPosition, normal, h*0.0011*uPore, faceDirection); }'].join('\n'));
      fs = fs.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= mix(1.0, vAO, 0.85); reflectedLight.indirectSpecular *= vAO;');
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uMarkGlow*uMarkK;');
      fs = patchSSS(fs);
      sh.fragmentShader = fs;
    };
    m.customProgramCacheKey = function () { return 'lg-skin'; };
    m.extensions = { derivatives: true };
    m.userData.u = u;
    return m;
  };

  /* ---------------------------------------------------------------- cloth */
  LG.People.clothMaterial = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: lin(o.color || 0x7a1020), roughness: o.roughness == null ? 0.62 : o.roughness, metalness: 0, skinning: true, side: THREE.DoubleSide });
    var u = { uZari: { value: lin(o.border || 0xd8a030) }, uHem: { value: o.hem == null ? -1 : o.hem }, uWaist: { value: o.waist == null ? -1 : o.waist }, uSilk: { value: o.silk == null ? 1 : o.silk }, uWeave: { value: o.weave || 1 }, uTiger: { value: o.tiger ? 1 : 0 } };
    m.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (k) { sh.uniforms[k] = u[k]; });
      sh.vertexShader = 'attribute float aAO; varying float vAO; varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAO = aAO; vRest = position;');
      var fs = 'uniform vec3 uZari; uniform float uHem, uWaist, uSilk, uWeave, uTiger; varying float vAO; varying vec3 vRest; float zari, fur;\n' + NOISE + '\n' + sh.fragmentShader;
      fs = fs.replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{ zari = 0.0;',
        '  if (uHem > 0.0) zari = max(zari, smoothstep(0.004, 0.0, abs(vRest.y - (uHem + 0.032)) - 0.016));',
        '  if (uWaist > 0.0) zari = max(zari, smoothstep(0.004, 0.0, abs(vRest.y - uWaist) - 0.014));',
        '  float motif = step(0.5, fract(vRest.x*90.0 + vRest.z*90.0))*0.25;',
        '  vec3 base = diffuseColor.rgb*(0.9 + pN(vRest*vec3(30.0,6.0,30.0))*0.2);',
        '  diffuseColor.rgb = mix(base, uZari*(0.85 + motif), zari);',
        '  fur = 0.0; if (uTiger > 0.5) {',                                                    // tiger hide: warm ochre, pale belly patches, broken black stripes
        '    float a = atan(vRest.x, vRest.z); float w = pN(vRest*vec3(18.0, 9.0, 18.0)); float hairs = pN(vRest*vec3(900.0, 160.0, 900.0));',
        '    float s = sin(a*13.0 + vRest.y*9.0 + w*4.0 + sin(vRest.y*40.0)*0.6);',            // narrow bands running down the hide, tapering and forking
        '    float stripe = smoothstep(0.72, 0.9, s)*smoothstep(0.2, 0.5, pN(vRest*vec3(14.0, 26.0, 14.0)) + 0.15*sin(vRest.y*90.0));',
        '    vec3 hide = mix(vec3(0.5, 0.17, 0.025), vec3(0.78, 0.36, 0.07), w); hide = mix(hide, vec3(0.86, 0.74, 0.56), smoothstep(0.7, 0.86, pN(vRest*6.0 + 2.0))*0.6);',
        '    diffuseColor.rgb = mix(hide, vec3(0.03, 0.02, 0.015), stripe)*(0.8 + hairs*0.35); zari = 0.0; fur = 1.0; }',
        '  diffuseColor.rgb *= mix(0.45, 1.0, vAO);',
        '}'].join('\n'));
      fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.28, zari), 0.85, fur);');
      fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.9, zari);');
      fs = fs.replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        '{ vec3 r = vRest*900.0*uWeave; float px = length(fwidth(vRest)); float h = (sin(r.x + r.z) * sin(r.y*1.3) )*0.5*(1.0 - smoothstep(0.2, 0.9, px*900.0*uWeave)) + pN(vRest*160.0)*0.6*(1.0 - smoothstep(0.12, 0.45, px*160.0)) + pN(vRest*vec3(26.0, 5.0, 26.0))*2.6; if (fur > 0.5) h = pN(vRest*vec3(700.0, 140.0, 700.0))*1.6;',
        '  normal = pBump(-vViewPosition, normal, h*0.0006, faceDirection); }'].join('\n'));
      fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb*fr*(0.35*uSilk*(1.0 - fur) + 0.5*fur); }');
      fs = fs.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= vAO;');
      sh.fragmentShader = fs;
    };
    m.customProgramCacheKey = function () { return 'lg-cloth'; };
    m.extensions = { derivatives: true };
    m.userData.u = u;
    return m;
  };

  /* ---------------------------------------------------------------- hair: strands, clumps and a shifted double highlight */
  LG.People.hairMaterial = function (o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ color: lin(o.color || 0x0e0a08), roughness: 0.55, metalness: 0, skinning: true });
    var u = { uHC: { value: new THREE.Vector3().fromArray(o.headC || [0, 1.73, 0.01]) }, uTint: { value: lin(o.tint || 0x5a3a22) }, uWild: { value: o.wild || 0 } };
    m.onBeforeCompile = function (sh) {
      Object.keys(u).forEach(function (k) { sh.uniforms[k] = u[k]; });
      sh.vertexShader = 'attribute float aAO; varying float vAO; varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAO = aAO; vRest = position;');
      var fs = 'uniform vec3 uHC, uTint; uniform float uWild; varying float vAO; varying vec3 vRest; float hStr;\n' + NOISE + '\n' + sh.fragmentShader;
      fs = fs.replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{ vec3 q = vRest - uHC; float a = atan(q.x, q.z);',                      // strands run from the crown outwards and down
        '  float along = length(q.xz)*40.0 + q.y*60.0; float across = a*120.0 + pN(q*30.0)*6.0*(1.0 + uWild*3.0);',
        '  hStr = pN(vec3(across, along*0.15, 0.0))*0.6 + pN(vec3(across*3.1, along*0.4, 7.0))*0.4;',
        '  float clump = pN(vec3(a*14.0, q.y*18.0, 3.0));',
        '  diffuseColor.rgb *= 0.55 + hStr*0.7 + clump*0.25; diffuseColor.rgb = mix(diffuseColor.rgb, uTint*0.25, pN(q*9.0)*0.35);',
        '  diffuseColor.rgb *= mix(0.35, 1.0, vAO); }'].join('\n'));
      fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = 0.32 + (1.0 - hStr)*0.35;');
      fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = pBump(-vViewPosition, normal, hStr*0.002, faceDirection);');
      fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { vec3 V = normalize(vViewPosition); float sh2 = pow(1.0 - abs(dot(normal, V)), 2.0); reflectedLight.directSpecular += uTint*sh2*hStr*0.25*vAO; }');
      sh.fragmentShader = fs;
    };
    m.customProgramCacheKey = function () { return 'lg-hair'; };
    m.extensions = { derivatives: true };
    return m;
  };
  /* eyes: a wet sclera with faint veins, a fibrous iris and a dark pupil, under a clear cornea */
  var eyeTex = {};
  LG.People.eyeMaterial = function (iris) {
    var key = iris || 0x3a2210;
    if (!eyeTex[key]) eyeTex[key] = LG.tex(256, 128, function (g, w, h) {
      g.fillStyle = '#e9e1d6'; g.fillRect(0, 0, w, h);
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0.2, 'rgba(255,240,235,0)'); gr.addColorStop(1, 'rgba(160,90,80,0.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(170,40,40,0.25)'; g.lineWidth = 0.6;
      for (var i = 0; i < 26; i++) { var x = Math.random() * w; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (Math.random() - 0.5) * 30, h * 0.6, x + (Math.random() - 0.5) * 40, h * (0.2 + Math.random() * 0.25)); g.stroke(); }
      var c = new THREE.Color(key), ir = 'rgb(' + (c.r * 255 | 0) + ',' + (c.g * 255 | 0) + ',' + (c.b * 255 | 0) + ')';
      g.fillStyle = '#1a1210'; g.fillRect(0, 0, w, h * 0.155);
      g.fillStyle = ir; g.fillRect(0, 0, w, h * 0.14);
      for (i = 0; i < 160; i++) { var xx = Math.random() * w; g.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,160,0.22)' : 'rgba(0,0,0,0.25)'; g.fillRect(xx, h * 0.03, 1.2, h * 0.11); }
      g.fillStyle = '#050403'; g.fillRect(0, 0, w, h * 0.055);
    });
    return new THREE.MeshStandardMaterial({ map: eyeTex[key], roughness: 0.06, metalness: 0 });
  };
  var eyeGeo = null;
  function eyeGeometry() { if (!eyeGeo) { eyeGeo = new THREE.SphereGeometry(1, 24, 16); eyeGeo.rotateX(PI / 2); } return eyeGeo; }

  /* ---------------------------------------------------------------- binding to a rig */
  function bones(J, alt, fingers) {
    var aL = alt ? alt.L : J.armL, aR = alt ? alt.R : J.armR;
    var b = [J.hips, J.spine, J.chest, J.neck, J.head, aL.upper, aL.fore, aL.hand, aR.upper, aR.fore, aR.hand, J.legL.thigh, J.legL.shin, J.legL.foot, J.legR.thigh, J.legR.shin, J.legR.foot];
    if (fingers) b.push(aL.fg, aL.tb, aR.fg, aR.tb);
    return b;
  }
  /* bind a skinned mesh to the rig in the sculpt's bind pose (arms out in an A, legs a little apart). Gods (their data
     names 21 bones) get a finger and a thumb joint in each hand, placed at the sculpt's knuckles and thumb root. alt: the
     cloned arm chains of a second pair of arms, bound in place of the first. */
  LG.People.bind = function (J, meshes, kind, alt) {
    var jd = D[kind].joints, aA = jd.aA, aL = jd.aL, fingers = (D[kind].bones || BONES).length > 17;
    if (fingers && !J.armL.fg) [[J.armL, 'L'], [J.armR, 'R']].forEach(function (a) {
      a[0].fg = new THREE.Group(); a[0].fg.name = 'lg-fg'; a[0].hand.add(a[0].fg);
      a[0].tb = new THREE.Group(); a[0].tb.name = 'lg-tb'; a[0].hand.add(a[0].tb); a[0].side = a[1];
    });
    var list = bones(J, alt, fingers);
    var saved = list.map(function (b) { return b.rotation.clone(); });
    list.forEach(function (b) { b.rotation.set(0, 0, 0); });
    list[5].rotation.z = aA; list[8].rotation.z = -aA; J.legL.thigh.rotation.z = aL; J.legR.thigh.rotation.z = -aL;
    J.root.updateMatrixWorld(true);
    if (fingers && !alt && !J._fingersSet) {
      J._fingersSet = true;
      [[J.armL, 'L'], [J.armR, 'R']].forEach(function (a) {
        var p = new THREE.Vector3();
        p.fromArray(jd['kn' + a[1]]); J.body.localToWorld(p); a[0].hand.worldToLocal(p); a[0].fg.position.copy(p);
        p.fromArray(jd['tb' + a[1]]); J.body.localToWorld(p); a[0].hand.worldToLocal(p); a[0].tb.position.copy(p);
      });
      J.root.updateMatrixWorld(true);
    }
    var sk = new THREE.Skeleton(list);
    meshes.forEach(function (m) { m.updateMatrixWorld(true); m.bind(sk, m.matrixWorld); });
    list.forEach(function (b, i) { b.rotation.copy(saved[i]); });
    J.root.updateMatrixWorld(true);
    return sk;
  };
  /* finger and thumb curl of a god's hand (radians): 0 open; ~1.2 a loose fist. thumb: [flex, opposition] */
  LG.People.curl = function (arm, fingers, thumb, thumbOpp) {
    if (!arm.fg) return;
    var k = arm.side === 'R' ? 1 : -1;
    arm.fg.rotation.set(0, 0, k * fingers);
    arm.tb.rotation.set(0, -k * (thumbOpp || 0), k * (thumb || 0));
  };
  /* the second pair of arms of a god: a sculpted pair skinned to the cloned arm chains (per.arms2) */
  LG.People.dressArms = function (per) {
    var sc = per.sculpted; if (!sc || !per.arms2 || !D[sc.kind].arms) return null;
    var alt = {};
    ['L', 'R'].forEach(function (s) {
      var up = per.arms2[s];
      alt[s] = { upper: up, fore: up.getObjectByName('lg-fa'), hand: up.getObjectByName('lg-hd'), fg: up.getObjectByName('lg-fg'), tb: up.getObjectByName('lg-tb'), side: s };
    });
    var m = LG.People.mesh(sc.kind, 'arms', 0, sc.skin); per.body.add(m);
    LG.People.bind(per, [m], sc.kind, alt);
    per.alt = alt; sc.parts.push(m);
    return m;
  };
  /* someone puts on a coat of plates: a tunic instead of skin underneath, and nothing drawn that the metal hides */
  LG.People.coated = function (per, color) {
    var sc = per.sculpted; if (!sc) return; var m = sc.parts[0]; m.userData.lods = [0, 1, 2].map(function (l) { return trimmed(sc.kind, l, { head: !!sc.face, coat: true, cloth: sc.under }); }); m.geometry = m.userData.lods[0]; m.onBeforeRender = lodSwap(m.userData.lods);
    var u = sc.skin.userData.u; u.uVest.value = 2; if (color != null) u.uVestC.value.copy(lin(color));
  };
  /* the hair lies flat under whatever is put on the head */
  LG.People.cap = function (per) { var sc = per.sculpted; if (!sc || !sc.face) return; sc.parts.forEach(function (m) { if (m.name !== 'lg-head') return; m.userData.lods = [0, 1, 2].map(function (l) { return headGeo(sc.face, l, true); }); m.geometry = m.userData.lods[0]; m.onBeforeRender = lodSwap(m.userData.lods); }); };
  /* LOD by distance: the geometry swaps for the next frame (all levels share one bind pose) */
  var _wp = new THREE.Vector3();
  function lodSwap(lv) {
    return function (r, sc, cam) {
      this.getWorldPosition(_wp); var d = _wp.distanceTo(cam.position) / Math.max(0.4, Math.tan(cam.fov * PI / 360) * 1.4);
      var g = d < 9 ? lv[0] : d < 30 ? lv[1] : lv[2]; if (this.geometry !== g) this.geometry = g;
    };
  }
  function meshOf(name, lv, mat) { var m = new THREE.SkinnedMesh(lv[0], mat); m.castShadow = true; m.receiveShadow = true; m.name = 'lg-' + name; m.userData.lods = lv; m.onBeforeRender = lodSwap(lv); return m; }
  LG.People.mesh = function (kind, part, lod, mat) {
    var g = geometry(kind, part, lod); if (!g) return null;
    var lv = [0, 1, 2].map(function (l) { return geometry(kind, part, l); }), m = new THREE.SkinnedMesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'lg-' + part;
    m.userData.lods = lv; if (lod == null) m.onBeforeRender = lodSwap(lv);
    return m;
  };

  /* Fewer draw calls: the small rigid pieces of a rig (armlets, bangles, crown parts, sash folds) that hang from the same
     joint and share a material become one mesh. Tiny merged pieces stop casting shadows. Call after all decoration. */
  LG.People.compact = function (per) {
    var groups = [];
    per.root.traverse(function (o) { if (!o.isMesh) groups.push(o); });
    var merged = 0;
    groups.forEach(function (g) {
      var by = {};
      g.children.forEach(function (m) {
        if (!m.isMesh || !m.visible || m.isSkinnedMesh || m.isInstancedMesh || m.children.length || Array.isArray(m.material)) return;
        var mt = m.material; if (mt.map || mt.vertexColors || mt.transparent || !m.geometry.attributes.normal) return;
        (by[mt.uuid] || (by[mt.uuid] = [])).push(m);
      });
      Object.keys(by).forEach(function (k) {
        var list = by[k]; if (list.length < 2) return;
        var P = [], N = [];
        list.forEach(function (m) {
          m.updateMatrix(); var gg = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); gg.applyMatrix4(m.matrix);
          var pa = gg.attributes.position.array, na = gg.attributes.normal.array;
          for (var i = 0; i < pa.length; i++) { P.push(pa[i]); N.push(na[i]); }
        });
        var mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); mg.computeBoundingSphere();
        var mm = new THREE.Mesh(mg, list[0].material); mm.castShadow = mg.boundingSphere.radius > 0.07; mm.receiveShadow = list[0].receiveShadow; mm.visible = list.some(function (m) { return m.visible; });
        list.forEach(function (m) { g.remove(m); }); g.add(mm); merged += list.length - 1;
      });
    });
    return merged;
  };

  /* Replace the primitive body of a LG.buildPerson rig with the sculpted one. Ornaments, armour, crowns, weapons, the
     braid, capes and scarves stay: they ride the same joints. o: {kind, cloth: 'mid'|'long'|'short'|null, skin, cloth color,
     border, hair color, iris, warpaint, brute} */
  LG.People.dress = function (per, o) {
    if (!LG.PEOPLE_DATA) return per;
    o = o || {};
    var kind = o.kind || (per.female ? 'f' : 'm'), jd = D[kind].joints, M = per.M, f = kind === 'f', god = kind === 'S' || kind === 'V' || kind === 'B', lod = god ? 0 : null;
    var s = f ? 0.95 : 1.0, hc = jd.headC;
    var drop = [M.skin, M.lip, M.eyeW, M.iris, M.kohl, M.leather];
    var braidSet = new Set(); (per.braid || []).forEach(function (b) { b.traverse(function (x) { braidSet.add(x); }); });
    var legs = [per.legL.thigh, per.legL.shin, per.legR.thigh, per.legR.shin, per.hips];
    var gone = [];
    per.root.traverse(function (m) {
      if (!m.isMesh || m.isSkinnedMesh) return;
      if (drop.indexOf(m.material) >= 0) gone.push(m);
      else if (m.material === M.hair && !braidSet.has(m)) gone.push(m);
      else if (m.material === M.silk && legs.indexOf(m.parent) >= 0 && o.cloth !== null) gone.push(m);
      else if (m.material === M.ash || m.material === M.kum) { if (god || (HD && kind !== 'b' && o.face !== null)) gone.push(m); else m.position.z -= 0.003; }
    });
    gone.forEach(function (m) { m.parent.remove(m); });
    var skinM = LG.People.skinMaterial({ vest: o.vest, vestColor: o.vestColor, border: o.border || (M.gold && M.gold.color.getHex()), vestJ: [jd.chest[1], jd.sh[0], jd.sh[1], jd.aA], color: o.skin || (M.skin && M.skin.color.getHex()) || 0xa86e48, lip: o.lip || (f ? 0x8e3a3c : 0x6e3a32), brow: o.brow || o.hair || 0x120c08, headC: hc, headS: s, female: f, stubble: f || kind === 'b' || god ? 0 : (o.stubble == null ? 0.55 : o.stubble), warpaint: o.warpaint, horn: o.horn, sss: o.sss, four: kind === 'B', mark: o.mark, markGlow: o.markGlow, pore: o.pore, hide: kind === 'b' ? 1 : 0 });
    var under = !god && kind !== 'b' && (o.cloth === undefined || o.cloth === 'mid' || o.cloth === 'long') ? (o.cloth || (f ? 'long' : 'mid')) : null; if (under && !D[kind]['cloth_' + under]) under = null;
    // a scanned head for men and women (the demon-born and the gods keep their sculpted ones)
    var face = HD && !god && kind !== 'b' && o.face !== null ? (o.face || (f ? 'f1' : 'm1')) : null, coat = !!(o.coat && LG.Armour), body3 = [0, 1, 2].map(function (l) { return trimmed(kind, l, { head: !!face, coat: coat, cloth: under }); });
    var parts = [face || coat ? meshOf('body', body3, skinM) : LG.People.mesh(kind, 'body', lod, skinM)];
    var hairM = LG.People.hairMaterial({ color: o.hair || (M.hair && M.hair.color.getHex()) || 0x0e0a08, tint: o.hairTint, headC: hc, wild: kind === 'b' ? 1 : (o.wild || 0) });
    var headM = null; if (face) { headM = LG.People.headMaterial({ face: face, tone: skinM.color, mark: face === 'king' || face === 'queen' ? o.faceMark : 0 }); parts.push(meshOf('head', [0, 1, 2].map(function (l) { return headGeo(face, l, o.cap); }), headM)); }
    else if (o.hairOff !== true) parts.push(LG.People.mesh(kind, 'hair', lod, hairM));
    var cl = o.cloth === undefined ? (kind === 'b' ? 'short' : f ? 'long' : 'mid') : o.cloth;
    if (cl && D[kind]['cloth_' + cl]) {
      var cm = LG.People.clothMaterial({ color: o.clothColor || (M.silk && M.silk.color.getHex()) || 0x7a1020, border: o.border || (M.gold && M.gold.color.getHex()) || 0xd8a030, hem: cl === 'short' ? -1 : jd.hips[1] - (cl === 'long' ? 0.94 : 0.74), waist: jd.hips[1] + 0.16, silk: o.silk, tiger: o.tiger });
      parts.push(f && LG.Armour ? meshOf('cloth_' + cl, [0, 1, 2].map(function (l) { return skirt(kind, 'cloth_' + cl, l); }), cm) : LG.People.mesh(kind, 'cloth_' + cl, lod, cm));
    }
    // name the arm joints so a cloned arm chain (a god's second pair of arms) can find its own
    [per.armL, per.armR].forEach(function (a) { a.upper.name = 'lg-ua'; a.fore.name = 'lg-fa'; a.hand.name = 'lg-hd'; });
    parts.forEach(function (m) { per.body.add(m); });
    // the skinned meshes are sculpted in body space: undo the rig's own body offset/scale is not needed (same group)
    LG.People.bind(per, parts, kind);
    // the rig carries the head high on a long neck (its shoulders sit low): once bound, set the head down a little so
    // the sculpted neck reads at natural length. Ornaments, crown, eyes and hair ride the head joint and follow.
    if (!per._neckSet) { per._neckSet = true; per.head.position.y -= (f ? 0.045 : kind === 'b' ? 0.04 : 0.035) + (face ? (f ? 0.02 : 0.012) : 0); }
    per.sculpted = { skin: skinM, hair: hairM, head: headM, face: face, under: under, cloth: cm || null, parts: parts, kind: kind };
    if (face && M.gold && !per.child) {        // gold in every ear: rings for the men, bells with a pearl for the women
      var eg = new THREE.Group(), ey = (hc[1] - 0.1 + (-0.034 + 0.1) * HS) - jd.head[1], ez = hc[2] + -0.004 * HS - jd.head[2]; per.head.add(eg);
      [-1, 1].forEach(function (k) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(f ? 0.007 : 0.0125, f ? 0.0014 : 0.0026, 8, 20), M.gold); ring.position.set(k * (f ? 0.0755 : 0.0835), ey - (f ? 0.004 : 0.01), ez); ring.rotation.y = PI / 2 - k * 0.25; eg.add(ring);
        if (f) { var bell = new THREE.Mesh(LG.lathe([[0.0015, 0.012], [0.004, 0.009], [0.0095, 0.0], [0.0102, -0.002], [0.007, -0.0025]], 14), M.gold); bell.position.set(k * 0.0762, ey - 0.0225, ez); eg.add(bell); if (M.pearl) { var pl = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 6), M.pearl); pl.position.set(k * 0.0762, ey - 0.0275, ez); eg.add(pl); } }
        else if (M.gem) { var gm = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 8, 6), M.gem); gm.position.set(k * 0.0835, ey - 0.0235, ez); eg.add(gm); }
      });
    }
    if (face) { per.eyes = []; if (per.braid && per.braid[0] && face !== 'queen' && face !== 'f3') per.braid[0].visible = false; return per; }     // the scan has its own eyes
    // eyes in the head joint
    var eyeM = LG.People.eyeMaterial(o.iris || (kind === 'b' ? 0xd09020 : 0x2a1608));
    if (o.glowEyes) { eyeM = eyeM.clone(); eyeM.emissive = new THREE.Color(0xffa040); eyeM.emissiveMap = eyeM.map; eyeM.emissiveIntensity = 1.8; }
    // eyes about the head centre (Brahma: a pair for each of his four faces)
    var hcL = new THREE.Vector3(hc[0], hc[1], hc[2]).sub(new THREE.Vector3(0, jd.head[1], jd.head[2])); per.eyes = [];
    for (var face = 0; face < (kind === 'B' ? 4 : 1); face++) {
      var piv = new THREE.Group(); piv.position.copy(hcL); piv.rotation.y = face * PI / 2; per.head.add(piv);
      [-1, 1].forEach(function (k) {
        var e = new THREE.Mesh(eyeGeometry(), eyeM); e.scale.setScalar(0.0116 * s);
        e.position.set(k * 0.031 * s, 0.006 * s, 0.0745 * s); e.rotation.set(o.gaze || 0, k * 0.04, 0); piv.add(e); per.eyes.push(e);
      });
    }
    if (kind === 'b') skinM.userData.u.uSSS.value.multiplyScalar(0.6);
    per.sculpted = { skin: skinM, hair: hairM, cloth: cm || null, parts: parts, kind: kind };
    return per;
  };
})();
