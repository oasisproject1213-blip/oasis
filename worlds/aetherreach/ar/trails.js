/* =====================================================================================
   AETHERREACH · trails: camera-facing ribbon trails (cloak wingtips, skiff wingtips) and
   wind wisps: rings of bright air you fly through for a burst of speed and cloak charge.
   Loads after flight.js. Each trail is one small dynamic mesh, wisps are one InstancedMesh.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, U = OASIS.util, AR = window.AR, V3 = THREE.Vector3, PI = Math.PI;

  /* ---------------------------------------------------------------- ribbon trail */
  var trailMat = null;
  function getTrailMat() {
    if (trailMat) return trailMat;
    trailMat = new THREE.ShaderMaterial({
      uniforms: { uNight: AR.U.uNight },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float aA; attribute vec3 aC; varying float vA; varying vec3 vC; varying float vS; attribute float aS; void main(){ vA = aA; vC = aC; vS = aS; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uNight; varying float vA; varying vec3 vC; varying float vS; void main(){ float e = 1.0 - abs(vS); e = e*e; gl_FragColor = vec4(vC * vA * e * (0.55 + uNight*0.6), 1.0); }'
    });
    return trailMat;
  }
  /* AR.Trail(scene, n, width, color): call push(point, on) each frame, then draw(camPos) */
  AR.Trail = function (scene, n, width, color) {
    n = n || 40;
    var pts = [], pos = new Float32Array(n * 2 * 3), al = new Float32Array(n * 2), sd = new Float32Array(n * 2), cc = new Float32Array(n * 2 * 3), idx = [];
    var c = new THREE.Color(color || 0xffffff);
    for (var i = 0; i < n; i++) { sd[i * 2] = -1; sd[i * 2 + 1] = 1; cc.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6); pts.push({ p: new V3(), a: 0 }); }
    for (var j = 0; j < n - 1; j++) { var k = j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(al, 1));
    g.setAttribute('aS', new THREE.BufferAttribute(sd, 1)); g.setAttribute('aC', new THREE.BufferAttribute(cc, 3)); g.setIndex(idx);
    var mesh = new THREE.Mesh(g, getTrailMat()); mesh.frustumCulled = false; mesh.renderOrder = 9; scene.add(mesh);
    var head = 0, live = 0, acc = 0, side = new V3(), seg = new V3(), view = new V3();
    var T = {
      mesh: mesh, width: width || 0.25, strength: 1,
      push: function (p, on, dt) {
        acc += dt;
        // fade everything
        for (var i = 0; i < n; i++) pts[i].a = Math.max(0, pts[i].a - dt * 1.4);
        if (acc < 1 / 45) { pts[head].p.copy(p); pts[head].a = on ? T.strength : 0; return; }
        acc = 0; head = (head + 1) % n; pts[head].p.copy(p); pts[head].a = on ? T.strength : 0; live = Math.min(n, live + 1);
      },
      draw: function (cam) {
        var any = false;
        for (var i = 0; i < n; i++) {
          var q = pts[(head - i + n * 2) % n], q2 = pts[(head - i - 1 + n * 2) % n];
          seg.subVectors(q.p, q2.p); view.subVectors(cam, q.p);
          side.crossVectors(seg, view); var L = side.length(); if (L < 1e-5) side.set(0, 1, 0); else side.multiplyScalar(1 / L);
          var age = i / (n - 1), w = T.width * (1 - age * 0.7), a = q.a * (1 - age);
          if (i >= live) a = 0; if (a > 0.003) any = true;
          var o = i * 6;
          pos[o] = q.p.x - side.x * w; pos[o + 1] = q.p.y - side.y * w; pos[o + 2] = q.p.z - side.z * w;
          pos[o + 3] = q.p.x + side.x * w; pos[o + 4] = q.p.y + side.y * w; pos[o + 5] = q.p.z + side.z * w;
          al[i * 2] = al[i * 2 + 1] = a;
        }
        mesh.visible = any;
        if (any) { g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true; }
      },
      reset: function (p) { for (var i = 0; i < n; i++) { pts[i].p.copy(p); pts[i].a = 0; } live = 0; }
    };
    return T;
  };

  /* ---------------------------------------------------------------- wind wisps */
  AR.wisps = [];
  AR.buildWisps = function (scene) {
    var r = K.rng(909), list = AR.wisps;
    function add(x, y, z, dx, dy, dz) { var d = new V3(dx, dy, dz).normalize(); list.push({ p: new V3(x, y, z), d: d, t: 0, ph: r() * 6 }); }
    // chains along the wind rivers (a little outside them, so they pull you toward the current)
    AR.rivers.forEach(function (R) { for (var k = 0; k < 7; k++) { var t = (k + 0.5) / 7, p = R.curve.getPointAt(t), d = R.curve.getTangentAt(t); add(p.x + (r() - 0.5) * 30, p.y + 10 + r() * 10, p.z + (r() - 0.5) * 30, d.x, d.y, d.z); } });
    // arcs around the rims of the named isles: a lap of rings you can chain
    AR.isles.forEach(function (I) {
      if (!I.name || I.r < 50) return;
      var n = I.r > 150 ? 6 : 4, a0 = r() * PI * 2, dir = r() < 0.5 ? 1 : -1;
      for (var k = 0; k < n; k++) {
        var a = a0 + dir * k * 0.42, R = I.edgeR(a) + 26 + r() * 10, x = I.x + Math.cos(a) * R, z = I.z + Math.sin(a) * R, y = I.y - 8 - k * 7;
        add(x, y, z, -Math.sin(a) * dir, -0.15, Math.cos(a) * dir);
      }
    });
    // a ladder of rings up each thermal's edge
    AR.thermals.forEach(function (th) { for (var k = 0; k < 3; k++) { var y = th.bottom + (th.top - th.bottom) * (0.3 + k * 0.25), a = k * 2.1; add(th.x + Math.cos(a) * th.r * 1.25, y, th.z + Math.sin(a) * th.r * 1.25, -Math.sin(a), 0.2, Math.cos(a)); } });
    var geo = new THREE.TorusBufferGeometry(3.2, 0.16, 6, 40);
    var mat = new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    var inner = new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    var m = new THREE.InstancedMesh(geo, mat, list.length), m2 = new THREE.InstancedMesh(new THREE.CircleBufferGeometry(3.1, 28), inner, list.length);
    m.frustumCulled = false; m2.frustumCulled = false; m.renderOrder = 7; m2.renderOrder = 7; scene.add(m); scene.add(m2);
    AR.wispMesh = { ring: m, disc: m2 };
    AR.updateWisps(0, 0);
  };
  var wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), ws = new V3(), wz = new V3(0, 0, 1), wq2 = new THREE.Quaternion();
  AR.updateWisps = function (dt, t) {
    if (!AR.wispMesh) return;
    for (var i = 0; i < AR.wisps.length; i++) {
      var w = AR.wisps[i]; w.t = Math.max(0, w.t - dt);
      var s = w.t <= 0 ? 1 + Math.sin(t * 2.4 + w.ph) * 0.06 : w.t > 24.4 ? 1 + (25 - w.t) * 2.5 : 0.0001;
      wq.setFromUnitVectors(wz, w.d); wq2.setFromAxisAngle(wz, t * 0.8 + w.ph); wq.multiply(wq2);
      ws.setScalar(s); wm.compose(w.p, wq, ws);
      AR.wispMesh.ring.setMatrixAt(i, wm); AR.wispMesh.disc.setMatrixAt(i, wm);
    }
    AR.wispMesh.ring.instanceMatrix.needsUpdate = true; AR.wispMesh.disc.instanceMatrix.needsUpdate = true;
    AR.wispMesh.ring.material.opacity = 0.55 + AR.U.uNight.value * 0.35;
  };
  /* returns the wisp the point p passed through this frame, or null */
  AR.hitWisp = function (p, rad) {
    for (var i = 0; i < AR.wisps.length; i++) {
      var w = AR.wisps[i]; if (w.t > 0) continue;
      var dx = p.x - w.p.x, dy = p.y - w.p.y, dz = p.z - w.p.z;
      if (dx * dx + dy * dy + dz * dz < (3.6 + rad) * (3.6 + rad)) { w.t = 25; return w; }
    }
    return null;
  };
})();
