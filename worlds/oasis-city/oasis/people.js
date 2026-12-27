/* =====================================================================================
   OASIS CITY · people: scanned-quality bodies (Microsoft Rocketbox, MIT) with motion-captured clips, skinned on the graphics card.
   They take over the drawing of the game's own crowd: the game keeps deciding who stands, walks, talks, sits and runs.
   Bodies load after the city is up; until then (or if they fail) the classic figures are drawn.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, NB = 52, TW = NB * 2;
  var MALE = [], FEMALE = [], CAST_ONLY = { Chef_Female_01: 1, Medical_Female_02: 1, Security_Male_01: 1, Male_Child_01: 1, Police_Male_02: 1 };

  function qmul(a, b, o) { var ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; }
  function qrot(q, x, y, z, o) { var X = q[0], Y = q[1], Z = q[2], W = q[3], tx = 2 * (Y * z - Z * y), ty = 2 * (Z * x - X * z), tz = 2 * (X * y - Y * x); o[0] = x + W * tx + Y * tz - Z * ty; o[1] = y + W * ty + Z * tx - X * tz; o[2] = z + W * tz + X * ty - Y * tx; return o; }

  C.loadPeople = function () { // decode the geometry and start decoding the pictures; resolves when textures are ready
    var all = [], bodies = C.bodies = {}, an = OCA.anims, ab = C.bytes(an.bin), clips = C.clips = { m: {}, f: {} }, jobs = [];
    ['m', 'f'].forEach(function (g) { var row = 0; an.clips[g].forEach(function (c) { clips[g][c.n] = { row: row, f: c.f, fps: c.fps, v: c.v, o: c.o, dur: c.f / c.fps }; row += c.f; }); clips[g]._rows = row; });
    function i16(o, n) { return new Int16Array(ab, o, n); } // offsets are in bytes
    C.addBody = function (a) { var jobs = [];
      var b = C.bytes(a.bin), B = { name: a.name, g: a.g, par: a.par, head: a.head, lods: [] }; bodies[a.name] = B; all.push(B); if (!CAST_ONLY[a.name]) (a.g === 'm' ? MALE : FEMALE).push(a.name);
      a.lods.forEach(function (l) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, l.P, l.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, l.N, l.v * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, l.U, l.v * 2), 2, true)); g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(b, l.J, l.v * 4), 4)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(b, l.W, l.v * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, l.T, l.t * 3), 1)); B.lods.push(g); });
      var rq = a.rest.map(function (r) { var m = new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1), q = new THREE.Quaternion().setFromRotationMatrix(m); return [-q.x, -q.y, -q.z, q.w]; });   // inverse rest
      var cl = clips[a.g], rows = cl._rows, data, H = THREE.DataUtils.toHalfFloat, D = [], POS = [], t3 = [0, 0, 0], ra = [0, 0, 0, 0], scale = a.head[0][1] / (a.g === 'm' ? 0.92 : 0.89); for (var i = 0; i < NB; i++) { D.push([0, 0, 0, 1]); POS.push([0, 0, 0]); }
      // the clip's own standing height, so every body has its feet on the floor
      B.scale = scale; var idle = an.clips[a.g][0], iq = i16(idle.o, idle.f * (NB * 4 + 3)), py = iq[idle.f * NB * 4 + 1] / 8000; scale = a.head[0][1] / py; B.ks = scale;
      function fill() { var data = new Uint16Array(TW * rows * 4), scale = B.ks; an.clips[a.g].forEach(function (c) { var s = i16(c.o, c.f * (NB * 4 + 3)), po = c.f * NB * 4, r0 = cl[c.n].row; for (var f = 0; f < c.f; f++) for (var j = 0; j < NB; j++) { var q = (f * NB + j) * 4; ra[0] = s[q] / 32767; ra[1] = s[q + 1] / 32767; ra[2] = s[q + 2] / 32767; ra[3] = s[q + 3] / 32767; qmul(ra, rq[j], D[j]); var p = a.par[j], h = a.head[j], P = POS[j]; if (p < 0) { P[0] = s[po + f * 3] / 8000 * scale; P[1] = s[po + f * 3 + 1] / 8000 * scale; P[2] = s[po + f * 3 + 2] / 8000 * scale; } else { var hp = a.head[p]; qrot(D[p], h[0] - hp[0], h[1] - hp[1], h[2] - hp[2], t3); P[0] = POS[p][0] + t3[0]; P[1] = POS[p][1] + t3[1]; P[2] = POS[p][2] + t3[2]; }
          qrot(D[j], h[0], h[1], h[2], t3); var o = ((r0 + f) * TW + j * 2) * 4; data[o] = H(D[j][0]); data[o + 1] = H(D[j][1]); data[o + 2] = H(D[j][2]); data[o + 3] = H(D[j][3]); data[o + 4] = H(P[0] - t3[0]); data[o + 5] = H(P[1] - t3[1]); data[o + 6] = H(P[2] - t3[2]); data[o + 7] = 0; } }); return data; }
      data = fill(); B.steps = function () { return B._st || (B._st = fill()); };   // the card keeps the table; whoever wears something on a joint gets it worked out again
      var bt = B.bones = new THREE.DataTexture(data, TW, rows, THREE.RGBAFormat, THREE.HalfFloatType); bt.minFilter = bt.magFilter = THREE.NearestFilter; bt.needsUpdate = bt.ocFree = true; data = null; C.toCard(bt);
      function tex(k, srgb) { var t = B[k] = new THREE.Texture(); t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.format = srgb ? THREE.RGBAFormat : THREE.RGBFormat; if (srgb) t.encoding = THREE.sRGBEncoding; jobs.push(C.image(a[k]).then(function (im) { t.image = im; t.needsUpdate = true; a[k] = null; })); } tex('c', 1); tex('n'); a.bin = null;
      return Promise.all(jobs);
    };
    C.MALE = MALE; C.FEMALE = FEMALE;
  };

  /* i1: x,y,z,yaw  i2: rowA0,rowA1,fracA,blend  i3: rowB0,rowB1,fracB,scale  i4: lean pitch, roll, tint, wet */
  var VP = 'attribute vec4 i1, i2, i3, i4, aJ, aW; uniform highp sampler2D tBone; varying vec2 vPu; varying vec3 vPi;\nvec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\nvoid bone(float row, int j, float w, vec3 p, vec3 n, inout vec3 op, inout vec3 on){ ivec2 c = ivec2(j * 2, int(row + 0.5)); vec4 q = texelFetch(tBone, c, 0); vec3 t = texelFetch(tBone, c + ivec2(1, 0), 0).xyz; op += (qr(q, p) + t) * w; on += qr(q, n) * w; }\nvoid pose(float r0q, float r1q, float f, vec3 p, vec3 n, inout vec3 op, inout vec3 on, float W){ for (int k = 0; k < NBW; k++) { float w = aW[k] * W; if (w < 0.004) continue; int j = int(aJ[k] + 0.5);\n#ifdef LERP\n bone(r0q, j, w * (1.0 - f), p, n, op, on); bone(r1q, j, w * f, p, n, op, on);\n#else\n bone(f < 0.5 ? r0q : r1q, j, w, p, n, op, on);\n#endif\n } }\nvec3 rotY(vec3 v, float a){ float s = sin(a), c = cos(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }\nvec3 gP, gN; void skin(vec3 p, vec3 n){ gP = gN = vec3(0.0);\n#ifdef LERP\n pose(i2.x, i2.y, i2.z, p, n, gP, gN, 1.0 - i2.w); if (i2.w > 0.003) pose(i3.x, i3.y, i3.z, p, n, gP, gN, i2.w);\n#else\n if (i2.w > 0.5) pose(i3.x, i3.y, i3.z, p, n, gP, gN, 1.0); else pose(i2.x, i2.y, i2.z, p, n, gP, gN, 1.0);\n#endif\n float ws = dot(aW, vec4(1.0));\n#if NBW == 2\n ws = aW.x + aW.y;\n#endif\n gP /= max(ws, 0.01); vec3 c0 = vec3(0.0, 0.95, 0.0); gP -= c0; float s = sin(i4.x), c = cos(i4.x); gP = vec3(gP.x, c * gP.y - s * gP.z, s * gP.y + c * gP.z); gN = vec3(gN.x, c * gN.y - s * gN.z, s * gN.y + c * gN.z); s = sin(i4.y); c = cos(i4.y); gP = vec3(c * gP.x - s * gP.y, s * gP.x + c * gP.y, gP.z); gN = vec3(c * gN.x - s * gN.y, s * gN.x + c * gN.y, gN.z); gP += c0; gP = rotY(gP * i3.w, i1.w) + i1.xyz; gN = normalize(rotY(gN, i1.w)); }\n';

  C.People = function (scene) {
    var X = { list: [] }, LODN = [14, 26, 60], pools = {};
    function pool(name, look) {
      var B = C.bodies[name], ps = B.lods.map(function (src, l) {
        var g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (var k in src.attributes) g.attributes[k] = src.attributes[k]; var n = look ? 2 : LODN[l], at = {}; ['i1', 'i2', 'i3', 'i4'].forEach(function (k) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); at[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at[k]); }); g.instanceCount = 0;
        var df = { NBW: l < 2 ? 4 : 2 }; if (l < 2) df.LERP = 1; var u = { tBone: { value: B.bones }, tCol: { value: B.c }, tNor: { value: B.n } }; if (look) { df.AV = 1; for (var lu in look.u) u[lu] = look.u[lu]; u.avM = { value: C.bodyTone(B) }; u.avH = { value: new THREE.Vector4(B.head[4][1], B.head[5][1], B.head[5][2], B.head[1][1]) }; } var AK = look ? 'pplA' : 'ppl';
        var m = C.lit(new THREE.MeshStandardMaterial({ color: 0xffffff, side: l < 2 ? THREE.DoubleSide : THREE.FrontSide }), { key: AK + l, uniforms: u, vpars: VP + (look ? 'varying vec3 vPr;\n' : ''), normalV: 'skin(position, normal); objectNormal = gN;', vert: 'transformed = gP; vPu = uv; vPi = vec3(i4.z, i4.w, gP.y - i1.y);' + (look ? ' vPr = position;' : ''),
          fpars: 'uniform sampler2D tCol, tNor; varying vec2 vPu; varying vec3 vPi;' + (look ? C.AV_PARS : ''),
          diffuse: ['float cyb = fract(vPi.x * 47.0); vec4 tc = texture2D(tCol, vPu); if (vPu.x > 0.84 && tc.a < 0.42) discard; vec3 lc = pow(tc.rgb, vec3(2.2));', 'float mx = max(lc.r, max(lc.g, lc.b)), sat = (mx - min(lc.r, min(lc.g, lc.b))) / max(mx, 0.001); float skin_ = smoothstep(0.0, 0.05, lc.r - lc.b) * smoothstep(0.25, 0.4, sat) * step(lc.b, lc.g) * step(lc.g, lc.r) * smoothstep(0.02, 0.10, lc.r);',
            'lc = mix(lc, lc * (0.72 + 0.56 * vPi.x), 1.0 - skin_); diffuseColor.rgb = lc; cityRough = mix(0.82, 0.50, skin_); cityRough = mix(cityRough, cityRough * 0.55, uRain * smoothstep(0.7, 1.6, vPi.z)); cityAO = mix(0.6, 1.0, smoothstep(0.0, 0.5, vPi.z));', 'cityEm = lc * skin_ * uBounce * 0.10; if (cyb > 0.45) { vec3 nc = cyb > 0.8 ? vec3(0.0, 0.8, 1.0) : cyb > 0.62 ? vec3(1.0, 0.05, 0.5) : vec3(1.0, 0.55, 0.05); float sole = smoothstep(0.035, 0.02, vPi.z), belt = cyb > 0.7 ? smoothstep(0.012, 0.004, abs(vPi.z - 1.0)) * (1.0 - skin_) : 0.0; cityEm += nc * (sole * 2.2 + belt * 1.6) * mix(0.2, 1.0, uNight); }', look ? C.AV_FRAG : ''].join('\n'),
          normal: l < 2 ? 'if (length(vViewPosition) < 14.0) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(vPu), st1 = dFdy(vPu); vec3 S = normalize(q0 * st1.t - q1 * st0.t + 1e-9), T = normalize(-q0 * st1.s + q1 * st0.s + 1e-9); vec3 mn = texture2D(tNor, vPu).xyz * 2.0 - 1.0; mn.xy *= 0.9 * smoothstep(14.0, 8.0, length(vViewPosition)); float hd = sign(st0.x * st1.y - st1.x * st0.y); vec3 nn = normalize(S * hd * mn.x + T * hd * mn.y + normal * max(mn.z, 0.3)); if (dot(nn, nn) > 0.5) normal = nn; }' : '' });
        m.defines = Object.assign({}, m.defines, df, { CITY_AO: 1 }); m.extensions = { derivatives: true };
        var d = C.depth({ key: AK + l, uniforms: u, vpars: VP, vert: 'skin(position, normal); transformed = gP;' }); d.defines = Object.assign({}, d.defines, df);
        var me = new THREE.Mesh(g, m); me.frustumCulled = false; me.castShadow = l < 2; me.receiveShadow = true; me.customDepthMaterial = d; me.visible = false; scene.add(me); return { m: me, g: g, at: at, n: 0, max: n };
      }); return ps;
    }
    var cam = new THREE.Vector3(), cf = new THREE.Vector3(), fov = 1;
    X.begin = function (camera) { cam.copy(camera.position); camera.getWorldDirection(cf); fov = camera.fov / 62; for (var k in pools) pools[k].forEach(function (p) { p.n = 0; }); };
    /* a: {body,x,y,z,yaw,clip,t,clipB,tB,mix,scale,pitch,roll,tint} */
    X.add = function (a) {
      var dx = a.x - cam.x, dz = a.z - cam.z, dy = a.y - cam.y, d = Math.sqrt(dx * dx + dz * dz + dy * dy) * fov; if (d > 210 && !a.always) return; if (d > 14 && !a.always && dx * cf.x + dz * cf.z + dy * cf.y < -3) return; var B = C.bodies[a.body], pk = a.look ? a.body + '#' + a.look.id : a.body, ps = pools[pk] || (pools[pk] = pool(a.body, a.look)), l = d < 13 || a.hero ? 0 : d < 38 ? 1 : 2, p = ps[l]; while (p.n >= p.max && l < 2) p = ps[++l]; if (p.n >= p.max) return;
      var cl = C.clips[B.g], o = p.n * 4, c = cl[a.clip] || cl.idle, f = ((a.t * c.fps) % c.f + c.f) % c.f, f0 = Math.min(c.f - 1, Math.floor(f));
      p.at.i1.array[o] = a.x; p.at.i1.array[o + 1] = a.y; p.at.i1.array[o + 2] = a.z; p.at.i1.array[o + 3] = a.yaw; var i2 = p.at.i2.array; i2[o] = c.row + f0; i2[o + 1] = c.row + (f0 + 1) % c.f; i2[o + 2] = f - f0; i2[o + 3] = a.mix || 0; var i3 = p.at.i3.array; if (a.mix > 0.002) { var e = cl[a.clipB] || cl.idle, h = ((a.tB * e.fps) % e.f + e.f) % e.f, h0 = Math.min(e.f - 1, Math.floor(h)); i3[o] = e.row + h0; i3[o + 1] = e.row + (h0 + 1) % e.f; i3[o + 2] = h - h0; } i3[o + 3] = a.scale || 1; var i4 = p.at.i4.array; i4[o] = a.pitch || 0; i4[o + 1] = a.roll || 0; i4[o + 2] = a.tint == null ? 0.5 : a.tint; i4[o + 3] = 0; p.n++; if (a.look) a.look.place(a, B, cl);
    };
    var first = null, shown = 0; // the first body is drawn once in all three degrees of detail with nobody in it, so the first person to come close doesn't stop the game while their shader is built
    X.end = function () { if (!first) for (var j in pools) { first = pools[j]; break; } var warm = first && shown < 4 && ++shown; for (var k in pools) pools[k].forEach(function (p) { if (warm && !p.n && pools[k] === first) { p.g.instanceCount = 1; p.m.visible = true; return; } p.g.instanceCount = p.n; p.m.visible = p.n > 0; if (p.n) for (var a in p.at) { p.at[a].updateRange.count = p.n * 4; p.at[a].needsUpdate = true; } }); };
    X.drop = function (look) { Object.keys(pools).forEach(function (k) { if (k.split('#')[1] !== String(look.id)) return; pools[k].forEach(function (p) { sc.remove(p.m); p.g.index = null; p.g.attributes = { i1: p.at.i1, i2: p.at.i2, i3: p.at.i3, i4: p.at.i4 }; p.g.dispose(); p.m.material.dispose(); p.m.customDepthMaterial.dispose(); }); delete pools[k]; }); sc.remove(look.head); sc.remove(look.back); var i = C.looks.indexOf(look); if (i >= 0) C.looks.splice(i, 1); };   // somebody left the city
    X.warm = function () { Object.keys(C.bodies).forEach(function (n) { pools[n] = pools[n] || pool(n); }); };

    /* one animated person: play(clip) cross-fades; walk speed drives the step rate so feet do not slide */
    X.actor = function (body, x, y, z, yaw) {
      var a = { body: body, x: x, y: y, z: z, yaw: yaw || 0, clip: 'idle', t: Math.random() * 5, clipB: 'idle', tB: 0, mix: 0, scale: 1, pitch: 0, roll: 0, rate: 1, fade: 0.25, tint: Math.random() };
      a.play = function (n, fade) { var cl = C.clips[C.bodies[a.body].g]; if (!cl[n]) n = 'idle'; if (a.goal === n) return; if (a.mix > 0) { if (a.mix > 0.5) { a.clip = a.clipB; a.t = a.tB; } a.mix = 0; } a.goal = n; if (a.clip === n) { return; } var oc = cl[a.clip], nc = cl[n]; a.clipB = n; a.tB = oc.v && nc.v ? a.t / oc.dur * nc.dur : 0; a.mix = 0.001; a.fade = fade || 0.25; }; a.goal = 'idle';
      a.loco = function (v, style) { var n, cl = C.clips[C.bodies[a.body].g]; if (v < 0.15) { a.rate = 1; a.play(style && style.idle || 'idle'); return; } n = v < 1.75 ? (style && style.walk || 'walk2') : v < 2.1 ? 'walkfast' : v < 4.6 ? 'run' : 'sprint'; a.play(n, 0.2); a.rate = v / (cl[n].v * a.scale || 1); };
      a.step = function (dt) { a.t += dt * (C.clips[C.bodies[a.body].g][a.clip].v || a.mix === 0 ? a.rate : 1); if (a.mix > 0) { a.tB += dt * a.rate; a.mix += dt / a.fade; if (a.mix >= 1) { a.clip = a.clipB; a.t = a.tB; a.mix = 0; } } };
      return a;
    };
    return X;
  };


  /* ---------- hand-over ---------- */
  function script(u) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = function () { no(new Error('missing ' + u)); }; document.head.appendChild(s); }); }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  var ACT = { phone: 'text', cup: 'drink', cig: 'idle2', bowl: 'drink' };
  C.startPeople = function () {
    var HN = null, old = pedDraw, X = null, dt = 0.016, acc = 0; C.peopleReady = false;
    C.ticks.push(function (d) { acc += d; if (X) X.end(); if (HN) { HN.gun.count = HN.g; HN.umb.count = HN.pole.count = HN.u; HN.g = HN.u = 0; HN.gun.instanceMatrix.needsUpdate = HN.umb.instanceMatrix.needsUpdate = HN.pole.instanceMatrix.needsUpdate = true; } });
    var a = script('assets/anims.js').then(function () { C.loadPeople(); });
    [1, 2, 3, 4].forEach(function (n) { a = a.then(function () { return script('assets/people' + n + '.js'); }).then(function () { var L = OCA['people' + n], q = Promise.resolve(); delete OCA['people' + n]; L.forEach(function (b) { q = q.then(function () { return C.addBody(b); }).then(function () { return wait(30); }); }); return q; }).then(function () { if (n === 1) go(); }); });
    a.catch(function (e) { C.log.push('people: ' + e.message); });
    function body(p, i) { var f = p.f || {}, L = f.fem ? C.FEMALE : C.MALE, n = p.cm === 'cop' || (f.a === 9) ? 'Police_Male_02' : null; if (i === 150) n = C.avatar && C.bodies[C.avatar.d.body] ? C.avatar.d.body : f.fem ? 'Female_Adult_08' : 'Male_Adult_12'; if (n && C.bodies[n]) return n; if (!L.length) L = C.MALE.length ? C.MALE : C.FEMALE; return L[Math.floor(Math.random() * L.length)]; }
    function go() {
      X = C.people = C.People(sc); C.peopleReady = true; var frame = -1;
      pedDraw = function (p, i) {
        if (frame !== C.tickN) { frame = C.tickN; dt = Math.min(0.1, acc); acc = 0; X.begin(cam); HN.g = HN.u = 0; }
        var dd = Math.hypot(p.x - pl.x, p.z - pl.z); if (dd > 200) return; p.lv = dd < 60 ? 2 : 1;
        var A = p._a; if (!A || i === 150 && p._av !== C.avatarRev || p._f !== p.pc || p._sx !== (p.f && p.f.fem) || p._hc !== (p.f && p.f.a)) { A = p._a = X.actor(body(p, i), 0, 0, 0, 0); p._f = p.pc; p._sx = p.f && p.f.fem; p._hc = p.f && p.f.a; A.sc = 0.96 + Math.random() * 0.08; A.gs = p.sp || 1.2; A.back = 1; A.px = p.x; A.pz = p.z; A.w = ['walk', 'walk2', 'walkcool', 'walk2', 'walkfast'][Math.floor(Math.random() * 5)]; if (i === 150) { p._av = C.avatarRev; A.w = 'walk2'; A.sc = 1; A.tint = 0.49; if (C.avatar && C.bodies[C.avatar.d.body]) { A.look = C.avatar; A.sc = C.avatar.d.h; A.tint = 0.1; } } }
        /* the step rate comes from the ground really covered, so feet stay planted at any speed */
        if (dt > 0.0005) { var mx = p.x - A.px, mz = p.z - A.pz, gv = Math.hypot(mx, mz) / dt; if (gv < 14) { A.gs += (gv - A.gs) * Math.min(1, dt * 10); if (gv > 0.2) A.back = mx * Math.sin(A.yaw) + mz * Math.cos(A.yaw) < 0 && i === 150 ? -1 : 1; } A.px = p.x; A.pz = p.z; }
        var dead = p.dead > 0, h = p.hh != null ? p.hh : p.pa ? (p.sg > 0 ? Math.PI : 0) : (p.sg > 0 ? Math.PI / 2 : 3 * Math.PI / 2), mv = !dead && p.go && !p.idle, yaw = Math.PI - h, pr = p.L && p.L.pr;
        var dy = ((yaw - A.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; A.yaw = Math.abs(dy) > 2.5 || dd > 80 ? yaw : A.yaw + dy * Math.min(1, dt * 9); A.x = p.x; A.y = (p.by || 0); A.z = p.z; A.scale = A.sc * (p.sc || 1) * (dd > 176 ? Math.max(0.01, (200 - dd) / 24) : 1); A.pitch = A.roll = 0;
        if (dead || p.lie) { var fl = dead ? Math.min(1, p.fall || 0) : 1; A.pitch = -1.5 * fl; A.y -= 0.82 * fl; A.play('idle', 0.1); A.rate = dead ? 0.02 : 0.4; }
        else if ((p.gn || i === 150 && onFoot && wpn >= 0 && !inShop) && !mv) { A.rate = 1; A.play('photo', 0.15); }
        else if (!mv && !p.sit && !p.pz && !p.chat && S.rain && !inShop && !UG && i !== 150 && !p.cm && i % 5 < 2 && dd < 90) { A.rate = 1; A.play('umbrella', 0.3); }
        else if (mv) { A.loco(Math.max(0.3, A.gs), { walk: A.w }); A.rate *= A.back; }
        else { var c = p.sit ? 'sit' : p.pz === 4 || p.pz === 6 && !p.go ? 'crouch' : p.pz === 3 || p.pz === 17 || p.pz === 19 ? 'cheer' : p.pz === 18 ? 'dance' : p.pz === 16 ? 'wave' : p.pz === 1 || p.pz === 11 ? 'photo' : p.chat ? (i & 1 ? 'talk' : 'listen') : ACT[pr] || (p.f && p.f.phone ? 'phone' : ['idle', 'idle2', 'look', 'idle'][i & 3]); A.rate = 1; A.play(c, 0.3); }
        A.hero = i === 150; A.step(dt); X.add(A); var gun = !dead && !p.lie && (p.gn || i === 150 && onFoot && wpn >= 0 && !inShop); if (gun || (S.rain && !inShop && !UG && !dead && !p.lie && !p.sit && i !== 150 && !p.cm && i % 5 < 2 && dd < 90)) held(A, gun, i);
      };
    }
    /* things in hand: a pistol for anyone armed, umbrellas in the rain */
    HN = (function () {
      var g = new THREE.BoxGeometry(0.035, 0.05, 0.24), k = new THREE.BoxGeometry(0.032, 0.13, 0.05), G; k.rotateX(0.2); k.translate(0, -0.075, 0.085);
      G = new THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach(function (n) { var a = g.toNonIndexed().attributes[n], b = k.toNonIndexed().attributes[n], c = new Float32Array(a.array.length + b.array.length); c.set(a.array); c.set(b.array, a.array.length); G.setAttribute(n, new THREE.BufferAttribute(c, a.itemSize)); });
      var u = new THREE.SphereGeometry(0.62, 10, 4, 0, Math.PI * 2, 0, 0.95), P = new THREE.CylinderGeometry(0.008, 0.008, 0.95, 5); u.translate(0, -0.36, 0);
      function I(geo, m, n) { var x = new THREE.InstancedMesh(geo, m, n); x.count = 0; x.frustumCulled = false; sc.add(x); return x; }
      var H = { g: 0, u: 0, gun: I(G, new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.35, metalness: 0.8 }), 60), umb: I(u, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 0.62 }), 60), pole: I(P, new THREE.MeshStandardMaterial({ color: 0x909498, roughness: 0.3, metalness: 0.8 }), 60) };
      var c = new THREE.Color(), pal = [0xdfeaf2, 0xdfeaf2, 0xdfeaf2, 0x101216, 0xff4fb8, 0x35d8ff, 0x16181e, 0xffc23d]; for (var i = 0; i < 60; i++) H.umb.setColorAt(i, c.setHex(pal[i % 8]).convertSRGBToLinear()); return H;
    })();
    var hm = new THREE.Object3D();
    function held(A, gun, i) {
      var k = A.scale, y = A.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -fz, rz = fx; hm.rotation.set(0, y + Math.PI, 0); hm.scale.setScalar(k);
      if (gun) { if (HN.g >= 60) return; hm.position.set(A.x + (fx * 0.50 + rx * 0.05) * k, A.y + 1.42 * k, A.z + (fz * 0.50 + rz * 0.05) * k); hm.updateMatrix(); HN.gun.setMatrixAt(HN.g++, hm.matrix); return; }
      if (HN.u >= 60) return; hm.position.set(A.x + (fx * 0.10 + rx * 0.16) * k, A.y + 2.18 * k, A.z + (fz * 0.10 + rz * 0.16) * k); hm.rotation.x = 0.08; hm.updateMatrix(); HN.umb.setMatrixAt(HN.u, hm.matrix); hm.position.y -= 0.42 * k; hm.updateMatrix(); HN.pole.setMatrixAt(HN.u++, hm.matrix);
    }
  };
})();
