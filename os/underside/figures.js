/* =====================================================================================
   THE UNDERSIDE · everyone in it. Built from merged primitives on a small skeleton and posed by code.
   US.Traveller, US.Husk, US.Hound, US.Skein, US.Warden all return { root, pose(state, dt), mat }.
   ===================================================================================== */
(function (US) {
  'use strict';
  var P = US.paint, J = US.join, G3 = THREE;
  function cap(r0, r1, len, e, m) { var g = new G3.CylinderGeometry(r0, r1, len, 12, 2); g.translate(0, -len / 2, 0); var a = new G3.SphereGeometry(r0, 12, 8), b = new G3.SphereGeometry(r1, 12, 8); b.translate(0, -len, 0); return J([P(g, e, m), P(a, e, m), P(b, e, m)]); }
  function sph(r, sx, sy, sz, x, y, z, e, m) { var g = new G3.SphereGeometry(r, 18, 14); g.scale(sx, sy, sz); g.translate(x || 0, y || 0, z || 0); return P(g, e, m); }
  function lathe(pts, e, m, seg) { var g = new G3.LatheGeometry(pts.map(function (p) { return new G3.Vector2(p[0], p[1]); }), seg || 20); g.computeVertexNormals(); return P(g, e, m); }
  function plate(w, h, d, x, y, z, e, m, rx, rz) { var g = new G3.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return P(g, e, m); }
  function cloth(w0, w1, len, curve) {   // hangs from y = 0; vertex colour b = how freely it moves
    var g = new G3.PlaneGeometry(1, 1, 14, 16), p = g.attributes.position, n = p.count, c = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { var x = p.getX(i) * 2, t = .5 - p.getY(i), w = w0 + (w1 - w0) * t, a = x * curve * (1 - t * .25), rag = t > .97 ? Math.sin(x * 23) * .05 + Math.sin(x * 9) * .05 : 0; p.setXYZ(i, Math.sin(a) * w, -t * len + rag, -Math.cos(a) * w * .72 + .05 - t * .1 + Math.sin(x * 11) * .02 * t); c[i * 3] = t > .95 ? .5 : 0; c[i * 3 + 1] = .12; c[i * 3 + 2] = t; }
    g.computeVertexNormals(); g.setAttribute('color', new G3.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
  }
  function blade(len, w, e) { var s = new G3.Shape(); s.moveTo(-w, 0); s.lineTo(-w * .82, len * .86); s.lineTo(0, len); s.lineTo(w * .82, len * .86); s.lineTo(w, 0); s.closePath(); var g = new G3.ExtrudeGeometry(s, { depth: w * .16, bevelEnabled: true, bevelThickness: w * .22, bevelSize: w * .3, bevelSegments: 1 }); g.translate(0, .14, -w * .08); var core = new G3.BoxGeometry(w * .22, len * .8, w * .85); core.translate(0, len * .45 + .14, 0); return J([P(g, 0, 1), P(core, e, 1), plate(w * 6, .06, .08, 0, .12, 0, .1, .9), P(new G3.CylinderGeometry(.022, .026, .26, 8).translate(0, -.02, 0), 0, .2), sph(.045, 1, 1, 1, 0, -.17, 0, .8, .9)]); }

  function facet(g) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; }
  function pauldron(k, d, m) {   // three overlapping lames, tilted off the shoulder
    var L = []; for (var i = 0; i < 3; i++) { var g = facet(new G3.SphereGeometry(.105 * k * (1 - i * .10), 9, 4, 0, TAU2, 0, 1.15)); g.scale(1.05, .62, 1.12); g.rotateZ(-d * (.38 + i * .30)); g.translate(d * (.012 + i * .026), .03 - i * .052, 0); L.push(P(g, i === 0 ? .02 : 0, m)); }
    return J(L);
  }
  function cuirass(k, m) {       // keeled breastplate with a ridge and two lower bands
    var g = new G3.BufferGeometry(), w = .165 * k, z = .075 * k, y = [.10, .27, .405], W = [.70, 1, .82], D = [.095, .15, .085], v = [], q = [];
    for (var i = 0; i < 3; i++) q.push([[-w * W[i], y[i], z * .55], [-w * W[i] * .5, y[i] - .012, z * .5 + D[i] * k * .72], [0, y[i] - .03, z * .5 + D[i] * k], [w * W[i] * .5, y[i] - .012, z * .5 + D[i] * k * .72], [w * W[i], y[i], z * .55]]);
    for (i = 0; i < 2; i++) for (var j = 0; j < 4; j++) { var a = q[i][j], b = q[i][j + 1], c = q[i + 1][j], e = q[i + 1][j + 1]; v.push.apply(v, a.concat(b, e, a, e, c)); }
    g.setAttribute('position', new G3.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return J([P(g, 0, m), plate(.24 * k, .035, .17 * k, 0, .085, .012, 0, m), plate(.215 * k, .035, .155 * k, 0, .04, .010, 0, m)]);
  }
  var TAU2 = Math.PI * 2;
  /* a humanoid. o: { h height, arm, bulk, col, em, hood, crown, cape, lantern, blade:{len,w,e} } */
  function humanoid(G, o) {
    var mat = US.inkMaterial(G, { col: o.col, em: o.em, emk: o.emk || 2.4, side: G3.DoubleSide }), b = {}, root = new G3.Group(), k = o.bulk || 1, aL = o.arm || 1, scale = (o.h || 1.8) / 1.8;
    function bone(n, par, x, y, z) { var g = new G3.Group(); g.position.set(x, y, z); (par ? b[par] : root).add(g); b[n] = g; return g; }
    function skin(n, geo) { var m = new G3.Mesh(geo, mat); m.frustumCulled = false; b[n].add(m); return m; }
    bone('hips', null, 0, .96, 0); bone('chest', 'hips', 0, .16, 0); bone('head', 'chest', 0, .52, .01);
    [['L', 1], ['R', -1]].forEach(function (q) { var s = q[0], d = q[1]; bone('arm' + s, 'chest', d * .23 * k, .40, 0); bone('fore' + s, 'arm' + s, 0, -.29 * aL, 0); bone('hand' + s, 'fore' + s, 0, -.27 * aL, 0); bone('leg' + s, 'hips', d * .105 * k, -.04, 0); bone('shin' + s, 'leg' + s, 0, -.44, 0); bone('foot' + s, 'shin' + s, 0, -.43, 0);
      skin('arm' + s, J([cap(.066 * k, .052 * k, .29 * aL, 0, .3), pauldron(k, d, o.armour || .5)]));
      skin('fore' + s, J([cap(.052 * k, .038 * k, .27 * aL, 0, .3), plate(.09 * k, .2 * aL, .1 * k, 0, -.13 * aL, .012, 0, o.armour || .6), plate(.012, .16 * aL, .012, 0, -.13 * aL, .066 * k, .8, .8)]));
      skin('hand' + s, J([sph(.045 * k, .8, 1.25, 1, 0, -.045, 0, 0, .3)]));
      skin('leg' + s, J([cap(.088 * k, .064 * k, .44, 0, .25), plate(.13 * k, .22, .13 * k, 0, -.18, .02, 0, o.armour || .5)]));
      skin('shin' + s, J([cap(.06 * k, .042 * k, .42, 0, .25), sph(.062 * k, 1, 1, 1, 0, 0, .02, 0, .7), plate(.09 * k, .3, .05, 0, -.2, .045, 0, o.armour || .6), plate(.012, .2, .012, 0, -.2, .075, .6, .8)]));
      skin('foot' + s, J([sph(.055 * k, .9, .62, 2.1, 0, -.005, .055, 0, .4)])); });
    skin('hips', J([lathe([[.0, -.13], [.13 * k, -.10], [.155 * k, .0], [.128 * k, .13], [0, .16]], 0, .3), plate(.30 * k, .045, .25 * k, 0, .06, 0, 0, .7), plate(.05, .05, .02, 0, .06, .135 * k, 1, .9)]));
    var tor = [lathe([[0, -.02], [.125 * k, 0], [.155 * k, .14], [.20 * k, .30], [.185 * k, .40], [.08, .47], [0, .49]], 0, .4)]; tor[0].scale(1.12, 1, .78); tor.push(cuirass(k, o.armour || .55), plate(.014, .24, .014, 0, .25, .168 * k, .9, .9), cap(.052, .05, .12, 0, .2).translate(0, .55, 0)); skin('chest', J(tor));
    if (o.lantern) skin('chest', J([sph(.085, 1, 1.25, .8, 0, .25, .12 * k, 3, .5)]));
    if (o.hood) { var hd = new G3.SphereGeometry(.155, 26, 20, 0, 6.2832, 0, 2.35), hp = hd.attributes.position; for (var i = 0; i < hp.count; i++) { var x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); if (z > .05 && y < .115) { var f = Math.min(1, (z - .05) / .07); z -= f * .10 * (1 - Math.min(1, Math.abs(x) / .15) * .4); } if (z < 0) { z *= 1.25; y += -z * .12; } hp.setXYZ(i, x * .95, y * 1.16 + .10, z + .02); } hd.computeVertexNormals(); skin('head', J([P(hd, 0, .12), sph(.098, .92, 1.12, .85, 0, .09, .0, 0, .05), sph(.0115, 1.8, .7, .6, .036, .105, .086, 4, .5), sph(.0115, 1.8, .7, .6, -.036, .105, .086, 4, .5), lathe([[.10, -.05], [.21, -.02], [.17, .05], [.10, .08]], 0, .12)])); }
    else if (o.crown) { var cr = [P(facet(new G3.CylinderGeometry(.118, .098, .23, 8).translate(0, .09, 0)), 0, .75), P(facet(new G3.ConeGeometry(.118, .09, 8).translate(0, .25, 0)), 0, .75), plate(.012, .10, .02, 0, .045, .112, 2, .5), plate(.15, .013, .02, 0, .118, .108, 4, .5)]; for (i = 0; i < 9; i++) { var an = i / 9 * 6.283, sp = plate(.022, .16 + (i % 2) * .12, .022, 0, .1, 0, .7, .9); sp.rotateX(-.25); sp.translate(0, .19, .13); sp.rotateY(an); cr.push(sp); } cr.push(P(new G3.TorusGeometry(.142, .014, 6, 30).rotateX(1.5708).translate(0, .2, 0), .9, .9)); skin('head', J(cr)); }
    else skin('head', J([sph(.095, .8, 1.4, .95, 0, .09, .01, 0, .6), plate(.008, .17, .01, 0, .09, .1, 2.5, .4)]));
    if (o.cape) { var cm = new G3.Mesh(cloth(.27 * k, .52 * k, o.cape, 1.25), mat); cm.position.set(0, .45, -.03); cm.frustumCulled = false; b.chest.add(cm); }
    if (o.blade) { bone('sword', 'handR', 0, -.05, .02); skin('sword', blade(o.blade.len, o.blade.w, o.blade.e)); b.sword.rotation.set(1.75, 0, 0); }
    root.scale.setScalar(scale); root.userData.k = scale;
    /* pose: damped joint targets. t = { hips:[rx,ry,rz], ... , y: hip offset } */
    var cur = {}; function pose(t, rate, dt) { var a = 1 - Math.exp(-dt * rate); for (var n in b) { if (n === 'sword') continue; var w = t[n] || Z, c = cur[n] || (cur[n] = [0, 0, 0]); c[0] += (w[0] - c[0]) * a; c[1] += (w[1] - c[1]) * a; c[2] += (w[2] - c[2]) * a; b[n].rotation.set(c[0], c[1], c[2]); } var y = .96 + (t.y || 0); b.hips.position.y += (y - b.hips.position.y) * a; }
    return { root: root, b: b, mat: mat, pose: pose, scale: scale };
  }
  var Z = [0, 0, 0];

  /* locomotion and actions as poses. All angles in radians; +x on a limb swings it backward. */
  US.poses = {
    idle: function (t) { var q = Math.sin(t * 1.7); return { chest: [.05 + q * .015, 0, 0], head: [-.03, Math.sin(t * .6) * .12, 0], armL: [.08, 0, .16], foreL: [-.35, 0, 0], armR: [.05, 0, -.20], foreR: [-.30, 0, 0], legL: [-.06, 0, .05], shinL: [.10, 0, 0], legR: [.05, 0, -.05], shinR: [.10, 0, 0], y: -.015 + q * .006 }; },
    run: function (ph, k) { var s = Math.sin(ph), c = Math.cos(ph), up = Math.abs(c); return { hips: [.10 + k * .16, s * .10, 0], chest: [.10 + k * .12, -s * .2, 0], head: [-.16 - k * .16, 0, 0], armL: [s * .95 * k, 0, .14], foreL: [-1.1 * k - .2, 0, 0], armR: [-s * .75 * k + .25, 0, -.18], foreR: [-.9 * k, 0, 0], legL: [-s * 1.05 * k, 0, 0], shinL: [Math.max(.1, .75 + c * .95) * k, 0, 0], legR: [s * 1.05 * k, 0, 0], shinR: [Math.max(.1, .75 - c * .95) * k, 0, 0], y: -.05 * k + up * .05 * k }; },
    air: function (v) { return { hips: [.15, 0, 0], chest: [.1, 0, 0], armL: [.3, 0, .8], foreL: [-.4, 0, 0], armR: [.2, 0, -.8], foreR: [-.4, 0, 0], legL: [-.7, 0, 0], shinL: [1.2, 0, 0], legR: [.3 - v * .02, 0, 0], shinR: [.7, 0, 0] }; },
    dash: function () { return { hips: [.75, 0, 0], chest: [.3, 0, 0], head: [-.7, 0, 0], armL: [1.2, 0, .3], armR: [1.1, 0, -.4], legL: [-.9, 0, 0], shinL: [1.3, 0, 0], legR: [.8, 0, 0], shinR: [.5, 0, 0], y: -.28 }; },
    // k: 0..1 through the swing. dir 1 right-to-left, -1 left-to-right, 0 overhead
    swing: function (k, dir) { var a = k < .3 ? k / .3 : 1, s = k < .3 ? 0 : Math.min(1, (k - .3) / .22); if (dir === 0) return { hips: [.05 + s * .35, 0, 0], chest: [-.35 * a + s * .95, 0, 0], head: [-.1, 0, 0], armR: [-2.9 * a + s * 2.3, 0, -.15], foreR: [-.9 * a + s * .8, 0, 0], armL: [-2.7 * a + s * 2.2, 0, .1], foreL: [-1.0 * a + s * .8, 0, 0], legL: [-.6 * s, 0, 0], shinL: [.5, 0, 0], legR: [.55 * s, 0, 0], shinR: [.3, 0, 0], y: -.08 - s * .12 };
      return { hips: [.12, dir * (-.35 * a + s * .75), 0], chest: [.15, dir * (-.75 * a + s * 1.55), 0], head: [0, dir * (.6 * a - s * 1.1), 0], armR: [-1.35, 0, dir > 0 ? -1.25 * a + s * 2.0 : .9 * a - s * 2.0], foreR: [-.45 * a + s * .3, 0, 0], armL: [.4, 0, .5], foreL: [-.8, 0, 0], legL: [-.5 * s, 0, 0], shinL: [.35, 0, 0], legR: [.5 * s, 0, 0], shinR: [.35, 0, 0], y: -.09 }; },
    kneel: function () { return { hips: [.3, 0, 0], chest: [.25, 0, 0], head: [-.1, 0, 0], armL: [-1.3, 0, -.3], foreL: [-1.4, 0, 0], armR: [-.9, 0, -.1], foreR: [-.5, 0, 0], legL: [-1.45, 0, 0], shinL: [1.6, 0, 0], legR: [.25, 0, 0], shinR: [1.5, 0, 0], y: -.40 }; },
    raise: function () { return { chest: [-.25, 0, 0], head: [-.45, 0, 0], armL: [-2.7, 0, .5], foreL: [-.2, 0, 0], armR: [-2.7, 0, -.5], foreR: [-.2, 0, 0], legL: [-.15, 0, .1], legR: [.15, 0, -.1], y: .02 }; },
    hurt: function () { return { hips: [-.25, 0, 0], chest: [-.4, .3, 0], head: [.4, 0, 0], armL: [-.5, 0, .9], armR: [-.4, 0, -.9], foreL: [-.7, 0, 0], foreR: [-.6, 0, 0], legL: [-.4, 0, 0], shinL: [.4, 0, 0], legR: [.3, 0, 0], shinR: [.3, 0, 0] }; },
    lurch: function (ph) { var s = Math.sin(ph), c = Math.cos(ph); return { hips: [.25, s * .15, s * .10], chest: [.45, 0, -s * .15], head: [-.1 + s * .2, 0, c * .3], armL: [-.4 + s * .4, 0, .15], foreL: [-.3, 0, 0], armR: [-.5 - s * .4, 0, -.15], foreR: [-.3, 0, 0], legL: [-s * .6, 0, 0], shinL: [.4 + c * .35, 0, 0], legR: [s * .6, 0, 0], shinR: [.4 - c * .35, 0, 0], y: -.09 }; },
    claw: function (k) { var a = Math.min(1, k * 1.8), s = Math.max(0, Math.min(1, (k - .72) / .14)); return { hips: [.1 + s * .4, 0, 0], chest: [-.3 * a + s * 1.0, 0, 0], head: [-.4, 0, 0], armL: [-2.4 * a + s * 1.7, 0, .5 - s * .8], foreL: [-.7 * a + s * .5, 0, 0], armR: [-2.4 * a + s * 1.7, 0, -.5 + s * .8], foreR: [-.7 * a + s * .5, 0, 0], legL: [-.4 * s, 0, 0], shinL: [.4, 0, 0], legR: [.4, 0, 0], shinR: [.4, 0, 0], y: -.12 }; }
  };

  US.Traveller = function (G, hue) { return humanoid(G, { h: 1.82, col: '#1a1c26', em: hue, hood: true, cape: 1.12, armour: .75, blade: { len: 1.12, w: .036, e: 3 } }); };
  US.Ally = function (G, hue) { return humanoid(G, { h: 2.7, bulk: 1.3, col: '#2a2c36', em: hue, crown: true, cape: 1.2, armour: .8, emk: 3, blade: { len: 1.5, w: .07, e: 1.5 } }); };
  US.Husk = function (G, hue) { return humanoid(G, { h: 2.02, arm: 1.32, bulk: .84, col: '#0d0d13', em: hue, lantern: true, armour: .35, emk: 2.0 }); };
  US.Warden = function (G, hue, rung) { return humanoid(G, { h: 4.3 + rung * .12, bulk: 1.5, arm: 1.12, col: '#14141b', em: hue, crown: true, cape: 1.25, armour: .9, emk: 2.1, blade: { len: 1.72, w: .085, e: 2 } }); };
  US.Hound = function (G, hue) {
    var mat = US.inkMaterial(G, { col: '#0f0f15', em: hue, emk: 2.4 }), root = new G3.Group(), body = new G3.Group(), legs = []; root.add(body); body.position.y = .72;
    var torso = J([sph(.27, .85, 1, 1.7, 0, .02, .18, 0, .4), sph(.2, .85, .9, 1.7, 0, .0, -.32, 0, .4), sph(.11, .8, 1, 1.9, 0, .16, .62, 0, .4), plate(.02, .03, 1.0, 0, .25, 0, 1.2, .5)].concat([0, 1, 2, 3, 4, 5].map(function (i) { var g = new G3.ConeGeometry(.045, .26, 5); g.rotateX(-.7); g.translate(0, .33 - Math.abs(i - 2) * .02, .34 - i * .19); return P(g, .25, .5); }))); body.add(new G3.Mesh(torso, mat));
    var head = new G3.Group(); head.position.set(0, .24, .78); body.add(head); head.add(new G3.Mesh(J([sph(.13, .8, .8, 1.5, 0, .02, .08, 0, .5), sph(.018, 1.6, 1, 1, .07, .06, .20, 4, .5), sph(.018, 1.6, 1, 1, -.07, .06, .20, 4, .5)]), mat)); var jaw = new G3.Group(); jaw.position.set(0, -.03, .02); jaw.add(new G3.Mesh(J([sph(.09, .7, .35, 1.8, 0, -.02, .12, 0, .4), plate(.09, .012, .2, 0, .008, .13, 1.6, .5)]), mat)); head.add(jaw);
    [[.17, .42], [-.17, .42], [.15, -.5], [-.15, -.5]].forEach(function (q) { var g = new G3.Group(), k = new G3.Group(); g.position.set(q[0], .0, q[1]); g.add(new G3.Mesh(cap(.075, .045, .36, 0, .3), mat)); k.position.y = -.36; k.add(new G3.Mesh(cap(.042, .025, .36, 0, .3), mat)); g.add(k); body.add(g); legs.push([g, k]); });
    var tail = new G3.Mesh(P(new G3.ConeGeometry(.05, .8, 6).rotateX(-1.9).translate(0, .15, -1.0), .1, .3), mat); body.add(tail); root.traverse(function (m) { m.frustumCulled = false; });
    return { root: root, mat: mat, scale: 1, gait: function (ph, k, crouch) { body.position.y = .72 - crouch * .22 + Math.abs(Math.sin(ph)) * .08 * k; body.rotation.x = Math.sin(ph) * .10 * k + crouch * .18; legs.forEach(function (l, i) { var q = ph + (i < 2 ? 0 : 2.4) + (i % 2) * .5; l[0].rotation.x = Math.sin(q) * .95 * k - crouch * .5; l[1].rotation.x = (i < 2 ? .25 : .4) + Math.max(0, Math.cos(q)) * .8 * k + crouch * .9; }); jaw.rotation.x = .15 + crouch * .5; tail.rotation.y = Math.sin(ph * .7) * .4; } };
  };
  US.Skein = function (G, hue) {
    var mat = US.inkMaterial(G, { col: '#16161e', em: hue, emk: 2.6 }), root = new G3.Group(), a = new G3.Mesh(P(new G3.TorusKnotGeometry(.42, .07, 150, 9, 2, 5), .06, .95), mat), c = new G3.Mesh(P(new G3.IcosahedronGeometry(.17, 2), 2.4, .5), mat), r = new G3.Mesh(P(new G3.TorusGeometry(.78, .012, 6, 60), 1.5, .5), mat); root.add(a, c, r); root.traverse(function (m) { m.frustumCulled = false; });
    return { root: root, mat: mat, scale: 1, spin: function (t, k) { a.rotation.set(t * .7, t * .9, 0); r.rotation.set(Math.sin(t) * .6 + 1.2, t * 1.4, 0); c.scale.setScalar(1 + k * 1.1 + Math.sin(t * 6) * .06); a.scale.setScalar(1 - k * .25); } };
  };
})(window.US);
