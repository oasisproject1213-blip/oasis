/* =====================================================================================
   OASIS CITY · speed: less work per picture without changing the picture. Loaded after look.js.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC; if (!C || typeof ren === 'undefined') return;
  C.ownGeo = function (scene) {
    var seen = new Set(); scene.traverse(function (o) { if (!o.isInstancedMesh) return; if (seen.has(o.geometry)) o.geometry = C.ownGeo.of(o.geometry); else { seen.add(o.geometry); o.geometry = C.ownGeo.of(o.geometry); } });
  };
  C.ownGeo.of = function (g) {
    var h = new THREE.BufferGeometry(); for (var k in g.attributes) h.attributes[k] = g.attributes[k];
    h.index = g.index; h.groups = g.groups; h.drawRange = g.drawRange; h.morphAttributes = g.morphAttributes; h.morphTargetsRelative = g.morphTargetsRelative; if (!g.boundingSphere) g.computeBoundingSphere(); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; h.userData = g.userData; h.name = g.name; return h;
  };
  /* three.js describes the buffers of every instanced set to the graphics card again on each draw, although the card
     remembers them (a "vertex array"): thousands of calls in each frame that change nothing. Here a call that repeats
     what is already set is left out; the picture cannot change. The joints of a figure are written into their texture
     in place instead of making the texture anew. */
  C.quietGL = function (gl) {
    if (gl.ocQuiet || typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return; gl.ocQuiet = true;
    var P = WebGL2RenderingContext.prototype, AB = gl.ARRAY_BUFFER, EB = gl.ELEMENT_ARRAY_BUFFER, T2 = gl.TEXTURE_2D, vao = null, want, real, unit = -1, units = [];
    var known = new WeakMap(), texs = new WeakMap(), count = C.quietGL.n = { sent: 0, kept: 0 };
    function sync() { if (want !== real) { P.bindBuffer.call(gl, AB, want); real = want; } }
    function reset() { vao = null; want = real = undefined; unit = -1; slot = -1; units = []; known = new WeakMap(); texs = new WeakMap(); }
    gl.canvas.addEventListener('webglcontextrestored', reset, true);
    gl.bindVertexArray = function (v) { P.bindVertexArray.call(gl, v); vao = v ? known.get(v) : null; if (v && !vao) known.set(v, vao = { a: [], d: [], e: undefined }); };
    gl.bindBuffer = function (t, b) {
      if (t === AB) { want = b; if (real === undefined) sync(); return; }
      if (t === EB && vao) { if (vao.e === b) return; vao.e = b; }
      P.bindBuffer.call(gl, t, b);
    };
    ['bufferData', 'bufferSubData', 'getBufferSubData', 'getBufferParameter'].forEach(function (k) { gl[k] = function (t) { if (t === AB) sync(); return P[k].apply(gl, arguments); }; });
    gl.deleteBuffer = function (b) { if (b === want) want = null; if (b === real) real = null; if (vao && vao.e === b) vao.e = undefined; P.deleteBuffer.call(gl, b); };
    function pointer(k, whole) {
      gl[k] = function (i, n, type, c, d, e) {
        var norm = whole ? 2 : c ? 1 : 0, st = whole ? c : d, off = whole ? d : e, q = vao && vao.a[i];
        if (q && q.b === want && q.n === n && q.t === type && q.k === norm && q.s === st && q.o === off) { count.kept++; return; }
        sync(); count.sent++; if (vao) vao.a[i] = { b: want, n: n, t: type, k: norm, s: st, o: off };
        if (whole) P[k].call(gl, i, n, type, c, d); else P[k].call(gl, i, n, type, c, d, e);
      };
    }
    pointer('vertexAttribPointer', false); pointer('vertexAttribIPointer', true);
    gl.vertexAttribDivisor = function (i, n) { if (vao) { if (vao.d[i] === n) return; vao.d[i] = n; } P.vertexAttribDivisor.call(gl, i, n); };
    var slot = -1; function seat() { if (slot !== unit && unit >= 0) { P.activeTexture.call(gl, unit); slot = unit; } }                    // the slot is only told when something is put into it
    gl.activeTexture = function (u) { unit = u; };
    gl.bindTexture = function (t, x) { if (t === T2 && unit >= 0) units[unit] = x; seat(); P.bindTexture.call(gl, t, x); };
    ['texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'compressedTexImage3D', 'compressedTexSubImage3D', 'texStorage2D', 'texStorage3D', 'copyTexImage2D', 'copyTexSubImage2D', 'copyTexSubImage3D', 'generateMipmap', 'getTexParameter'].forEach(function (k) { gl[k] = function () { seat(); return P[k].apply(gl, arguments); }; });
    function info(t) { var x = t === T2 && unit >= 0 ? units[unit] : null; if (!x) return null; var q = texs.get(x); if (!q) texs.set(x, q = { p: {}, w: 0 }); return q; }
    gl.texParameteri = function (t, k, v) { var q = info(t); if (q) { if (q.p[k] === v) return; q.p[k] = v; } seat(); P.texParameteri.call(gl, t, k, v); };
    gl.texParameterf = function (t, k, v) { var q = info(t); if (q) q.p[k] = undefined; seat(); P.texParameterf.call(gl, t, k, v); };
    gl.texImage2D = function (t, level, inner, w, h, border, format, type, data) {
      seat(); var q = info(t);
      if (q) {
        var small = arguments.length === 9 && level === 0 && type === gl.FLOAT && w <= 64 && h <= 64 && data && data.BYTES_PER_ELEMENT === 4;
        if (small && q.w === w && q.h === h && q.i === inner && q.f === format) { P.texSubImage2D.call(gl, t, 0, 0, 0, w, h, format, type, data); return; }
        if (level === 0) { q.w = small ? w : 0; q.h = h; q.i = inner; q.f = format; }
      }
      return P.texImage2D.apply(gl, arguments);
    };
  };
  /* Every block of the city knows its own size, so each camera (the view, the mirrors, the shadow light) leaves out the blocks it cannot see.
     Before, everything within 300 m was drawn all round, also behind the player. A block whose largest piece is
     smaller than half a pixel on the screen is left out as well. */
  C.fitTiles = function () {
    var M = new THREE.Matrix4(), v = new THREE.Vector3(), n = 0;
    TILES.forEach(function (t) {
      var m = t.m, g = m.geometry, a = m.instanceMatrix.array, big = 0; if (!g.boundingSphere) g.computeBoundingSphere();
      if (m.userData.stat && t.fit || m.matrixWorld.elements[12] || m.matrixWorld.elements[14]) return;
      for (var i = 0; i < m.count; i++) { var o = i * 16; big = Math.max(big, a[o] * a[o] + a[o + 1] * a[o + 1] + a[o + 2] * a[o + 2], a[o + 4] * a[o + 4] + a[o + 5] * a[o + 5] + a[o + 6] * a[o + 6], a[o + 8] * a[o + 8] + a[o + 9] * a[o + 9] + a[o + 10] * a[o + 10]); }
      t.big = Math.sqrt(big) * (g.boundingSphere.radius + g.boundingSphere.center.length()); t.fit = 1;
      g.boundingSphere = new THREE.Sphere(t.c.clone(), t.r); m.frustumCulled = true; n++;
    });
    var tc = tileCull;
    tileCull = function () {
      var r = tc.apply(this, arguments), px = ren.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)), p = cam.position;
      for (var i = 0; i < TILES.length; i++) { var t = TILES[i]; if (!t.m.visible || !t.big) continue; var d = Math.hypot(t.c.x - p.x, t.c.y - p.y, t.c.z - p.z) - t.r; if (d > 300 && t.big * px < d * 0.5) t.m.visible = false; }
      return r;
    };
    return n;
  };
  /* The game lets at most 1/20 s pass per picture, so on a slow moment the whole world went into slow motion and the car felt heavy.
     Now the missing time is played in extra small steps, so cars, people and controls keep their real speed at any frame rate. */
  C.realTime = function () {
    var t0 = CIN.tick, last = 0; C.extra = 0;
    CIN.tick = function (d) {
      var n = performance.now(), gap = Math.min(0.3, (n - last) / 1000), i; last = n;
      if (run && !document.hidden && d >= 0.0499 && gap > d) { // one longer step down to 10 pictures a second, below that a second one
        var k = Math.ceil(gap / 0.1 - 0.05), part = gap / k; for (i = 1; i < k; i++) { step(t0.call(this, part)); C.extra++; } return t0.call(this, part); }
      return t0.apply(this, arguments);
    };
  };
  /* Every picture three.js works out the place of all 7,000 objects anew from position, turn and size, although nearly all of them
     stand still. An object whose numbers are the same as last time keeps its place; whatever moves takes all its parts along as before. */
  (function () {
    var O = THREE.Object3D.prototype, um = O.updateMatrix, moves = C.moves = { n: 0 };
    O.updateMatrix = function () {
      var p = this.position, q = this.quaternion, s = this.scale, c = this.ocAt;
      if (c === undefined) this.ocAt = [p.x, p.y, p.z, q._x, q._y, q._z, q._w, s.x, s.y, s.z];
      else if (c[0] === p.x && c[1] === p.y && c[2] === p.z && c[3] === q._x && c[4] === q._y && c[5] === q._z && c[6] === q._w && c[7] === s.x && c[8] === s.y && c[9] === s.z) { if (this.ocIn !== this.parent) { this.ocIn = this.parent; this.matrixWorldNeedsUpdate = true; } return; }
      else { c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q._x; c[4] = q._y; c[5] = q._z; c[6] = q._w; c[7] = s.x; c[8] = s.y; c[9] = s.z; }
      this.ocIn = this.parent; moves.n++; this.ocV = (this.ocV | 0) + 1; um.call(this);
    };
  })();
  /* The city's own settings (time, rain, light, sky colours ...) are the same for every material, but three.js compares and sends them
     again for each one. Here a program gets them once per picture; only pictures (textures) still have to be put in their places each time. */
  C.onceEach = function () {
    var p = ren.info.programs[0], K = p && p.getUniforms().constructor; if (!K || K.oc) return; K.oc = K.upload; var mine = new Set(), turn = 1, r0 = ren.render; for (var k in C.U) mine.add(C.U[k]);
    K.upload = function (gl, seq, vals, tex) { for (var i = 0, n = seq.length; i < n; i++) { var u = seq[i], v = vals[u.id]; if (v.needsUpdate === false) continue; if (u.oc === undefined) u.oc = u.setValue.length > 2 ? -1 : 0; if (u.oc >= 0 && mine.has(v)) { if (u.oc === turn) continue; u.oc = turn; } u.setValue(gl, v.value, tex); } };
    C.sameTurn = function () { turn++; };
    ren.render = function () { turn++; try { return r0.apply(this, arguments); } finally { turn++; } };
  };
  /* three.js keeps its notes about each material and picture in a lookup table it searches thousands of times per picture;
     here the note hangs on the thing itself. */
  C.notes = function () {
    var P = ren.properties, g0 = P.get, r0 = P.remove, d0 = P.dispose; if (P.oc) return; P.oc = 1;
    P.get = function (o) { var q = o.ocP; if (q !== undefined) return q; q = g0.call(P, o); Object.defineProperty(o, 'ocP', { value: q, writable: true, configurable: true, enumerable: false }); return q; };
    P.remove = function (o) { if (o.ocP !== undefined) o.ocP = undefined; return r0.call(P, o); };
    P.dispose = function () { P.get = g0; return d0.call(P); };
  };
  /* The detailed car near the player has its own paint and glass. The game threw those two away and built them anew each time such a
     car came close or changed its level of detail, a freeze of one to two seconds each time on a laptop. One of each is made with the
     rest of the city and kept, so the next car finds them ready. */
  function heroKinds() {
    if (typeof HV === 'undefined' || !HV.paintMat) return; var g = new THREE.Group(), e = new THREE.BufferGeometry(); ['position', 'normal'].forEach(function (k) { e.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3)); }); e.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    var paint = new THREE.MeshPhysicalMaterial({ clearcoat: 1, metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide }), pm = HV.paintMat(paint), glass = HV.paintMat(paint, 'g', pm); g.add(new THREE.Mesh(e, pm), new THREE.Mesh(e, glass)); g.visible = false; g.name = 'detailed car kinds'; g.userData.live = 1; sc.add(g);
  }
  /* Hands every shader program of the city to the driver at once and lets it build them side by side, instead of
     one after another with a wait each (three.js r128's way: the two-minute start). Then three.js gets its tables. */
  C.prepare = function (done) {
    var gl = ren.getContext(), par = gl.getExtension('KHR_parallel_shader_compile'), progs = ren.info.programs, before = progs.slice(), props = ren.properties, mats = [], seen = new Set(), none = new THREE.BufferGeometry(), t0 = performance.now(), tip = document.querySelector('#oasis-loader .tip');
    var sv = { up: gl.useProgram, own: Object.prototype.hasOwnProperty.call(gl, 'useProgram'), gpp: gl.getProgramParameter, rbd: ren.renderBufferDirect, get: props.get, check: ren.debug.checkShaderErrors, on: C.batch && C.batch.cull };
    try {
      if (C.join) C.join.warm();
      heroKinds();
      ren.debug.checkShaderErrors = false;
      gl.getProgramParameter = function (p, n) { return n === 35718 || n === 35721 ? 0 : sv.gpp.call(gl, p, n); };
      var mute = []; for (var fn in gl) if (/^uniform(\d|Matrix)/.test(fn)) mute.push(fn); mute.forEach(function (n) { gl[n] = function () {}; });   // and nothing may be written into a program that is not in use
      gl.useProgram = function () {};                                  // using a program that is still being built makes the whole driver wait for it
      props.get = function (o) { if (o && o.isMaterial && !seen.has(o)) { seen.add(o); mats.push(o); } return sv.get.call(props, o); };
      ren.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) { return sv.rbd.call(ren, cam, scene, none, mat, obj, grp); };
      step(0); view(0); tileCull(); comp.render(0);
      ren.setRenderTarget(comp.readBuffer); ren.compile(sc, cam); ren.setRenderTarget(null);
    } catch (e) { (C.log = C.log || []).push('prepare: ' + e.message); }
    (mute || []).forEach(function (n) { delete gl[n]; }); if (sv.own) gl.useProgram = sv.up; else delete gl.useProgram; gl.getProgramParameter = sv.gpp; ren.renderBufferDirect = sv.rbd; props.get = sv.get;
    var fresh = progs.filter(function (p) { return before.indexOf(p) < 0; }), queued = performance.now() - t0;
    function finish() {
      var seq = null; progs.forEach(function (p) { if (!p.program) return; var U = p.getUniforms(), R = new U.constructor(gl, p.program); seq = U.constructor.seqWithValue; U.seq.length = 0; Array.prototype.push.apply(U.seq, R.seq); for (var k in R.map) U.map[k] = R.map[k];
        var A = p.getAttributes(), n = gl.getProgramParameter(p.program, 35721); for (var i = 0; i < n; i++) { var a = gl.getActiveAttrib(p.program, i).name; A[a] = gl.getAttribLocation(p.program, a); }
        if (!gl.getProgramParameter(p.program, 35714)) { (C.log = C.log || []).push('shader ' + p.name); console.error('shader', p.name, gl.getProgramInfoLog(p.program)); } });
      mats.forEach(function (m) { var q = props.get(m); if (seq && q && q.currentProgram && q.uniforms ) q.uniformsList = seq(q.currentProgram.getUniforms().seq, q.uniforms); });
      ren.debug.checkShaderErrors = sv.check; ren.resetState(); none.dispose(); if (C.rebake) C.rebake();
    }
    (function poll() {
      var ready = 0; fresh.forEach(function (p) { if (!par || !p.program || gl.getProgramParameter(p.program, 0x91B1)) ready++; });
      if (tip) tip.textContent = 'Lighting the city ' + Math.round(100 * ready / Math.max(1, fresh.length)) + '%';
      if (ready < fresh.length && performance.now() - t0 < 100000) return setTimeout(poll, 60);
      try { finish(); } catch (e) { (C.log = C.log || []).push('prepare end: ' + e.message); }
      try { C.notes(); C.onceEach(); } catch (e) { (C.log = C.log || []).push('once: ' + e.message); }
      C.prepared = { programs: fresh.length, queued: Math.round(queued), ms: Math.round(performance.now() - t0) }; done(); setTimeout(C.tidy, 6000); setInterval(C.tidy, 30000);
    })();
  };
  try { C.quietGL(ren.getContext()); C.ownGeo(sc); C.fitTiles(); C.realTime(); } catch (e) { (C.log = C.log || []).push('speed: ' + e.message); }
  C.preparing = true; window.addEventListener('load', function () { try { C.prepare(C.release); } catch (e) { (C.log = C.log || []).push('prepare: ' + e.message); C.release(); } });
})();
