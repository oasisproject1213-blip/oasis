/* OASIS.Kit.Physics: rigid bodies, drivable vehicles, walking characters and falling bodies, on Rapier (Apache-2.0). Opt-in, three r128.
 *
 *   <script src="../../lib/rapier/rapier3d.js"></script> <script src="../../os/kit/physics.js"></script>
 *   OASIS.Kit.Physics({gravity: -9.81}).then(function (P) {
 *     P.ground(function (x, z) { return heightAt(x, z); }, [x0, z0, x1, z1], 2);   terrain, one sample every 2 m
 *     P.solid(mesh);                          any static mesh as an exact collider (world transform applied)
 *     P.box(mesh, {mass: 20});                a movable crate that drives this Object3D. Also P.ball
 *     var car = P.car(object3d, {mass: 1400, half: [.9,.45,2.1], wheels: [{at: [.8,-.3,1.3], r: .34, mesh: m, steer: true}, ...]});
 *     car.drive(throttle, steer, brake, dt)   throttle -1..1, steer -1..1 (positive turns left), brake 0..1. car.speed is m/s forward (+z)
 *     var w = P.walker({radius: .35, height: 1.8, at: vec3});  w.move(desiredDelta, dt) -> applies slopes, steps and walls
 *     var rag = P.ragdoll(characterRoot, {impulse: vec3, at: 'spine_03'});   needs motion.js for bone matching
 *     P.step(dt);                             once per frame, fixed 60 Hz inside, objects are interpolated
 *   });
 * Code: OASIS. */
(function () {
  'use strict';
  var O = window.OASIS = window.OASIS || {}, K = O.Kit = O.Kit || {}, T = window.THREE, V = T.Vector3, Q = T.Quaternion, H = 1 / 60, ready = null;

  K.Physics = function (opt) {
    opt = opt || {}; var R = window.RAPIER; if (!R) return Promise.reject(new Error('Physics: load lib/rapier/rapier3d.js first'));
    ready = ready || Promise.resolve(R.init());
    return ready.then(function () { return make(R, opt); });
  };

  function make(R, opt) {
    var world = new R.World({ x: 0, y: opt.gravity === undefined ? -9.81 : opt.gravity, z: 0 }), links = [], cars = [], rags = [], acc = 0; world.timestep = H;
    var iq = new Q(), iv = new V(), m4 = new T.Matrix4(), one = new V(1, 1, 1);
    function setWorld(o, p, q) { if (o.parent) { o.parent.updateWorldMatrix(true, false); m4.copy(o.parent.matrixWorld).invert(); var s = o.scale.clone(), M = new T.Matrix4().compose(p, q, one).premultiply(m4), d = new V(); M.decompose(o.position, o.quaternion, d); o.scale.copy(s); } else { o.position.copy(p); o.quaternion.copy(q); } }
    function link(o, body) { var t = body.translation(), r = body.rotation(), l = { o: o, b: body, p0: new V(t.x, t.y, t.z), q0: new Q(r.x, r.y, r.z, r.w), p1: new V(t.x, t.y, t.z), q1: new Q(r.x, r.y, r.z, r.w) }; links.push(l); return l; }
    function bodyAt(o, o2) { o.updateWorldMatrix(true, false); var p = new V(), q = new Q(), s = new V(); o.matrixWorld.decompose(p, q, s); var d = (o2 && o2.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); if (o2 && o2.ccd) d.setCcdEnabled(true); return world.createRigidBody(d); }
    function finish(c, o) { if (o.mass) c.setMass(o.mass); c.setFriction(o.friction === undefined ? .7 : o.friction); c.setRestitution(o.bounce || 0); return c; }

    var P = {
      world: world, R: R,
      ground: function (h, area, cell) {
        cell = cell || 2; var nx = Math.ceil((area[2] - area[0]) / cell), nz = Math.ceil((area[3] - area[1]) / cell), sx = (area[2] - area[0]) / nx, sz = (area[3] - area[1]) / nz, v = new Float32Array((nx + 1) * (nz + 1) * 3), ix = new Uint32Array(nx * nz * 6), i = 0, a, b;
        for (b = 0; b <= nz; b++) for (a = 0; a <= nx; a++) { v[i++] = area[0] + a * sx; v[i++] = h(area[0] + a * sx, area[1] + b * sz); v[i++] = area[1] + b * sz; }
        for (i = 0, b = 0; b < nz; b++) for (a = 0; a < nx; a++) { var e = b * (nx + 1) + a; ix[i++] = e; ix[i++] = e + nx + 1; ix[i++] = e + 1; ix[i++] = e + 1; ix[i++] = e + nx + 1; ix[i++] = e + nx + 2; }
        return world.createCollider(R.ColliderDesc.trimesh(v, ix).setFriction(1));
      },
      solid: function (mesh) {
        mesh.updateWorldMatrix(true, false); var g = mesh.geometry, p = g.attributes.position, v = new Float32Array(p.count * 3), ix, i, t = new V();
        for (i = 0; i < p.count; i++) { t.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); v[i * 3] = t.x; v[i * 3 + 1] = t.y; v[i * 3 + 2] = t.z; }
        if (g.index) ix = new Uint32Array(g.index.array); else { ix = new Uint32Array(p.count); for (i = 0; i < p.count; i++) ix[i] = i; }
        return world.createCollider(R.ColliderDesc.trimesh(v, ix));
      },
      box: function (o, c) { c = c || {}; var b = bodyAt(o, c), h = c.half; if (!h) { o.geometry.computeBoundingBox(); var s = o.geometry.boundingBox.getSize(new V()).multiply(o.getWorldScale(new V())); h = [s.x / 2, s.y / 2, s.z / 2]; } finish(world.createCollider(R.ColliderDesc.cuboid(h[0], h[1], h[2]), b), c); if (!c.fixed) link(o, b); return b; },
      ball: function (o, c) { c = c || {}; var b = bodyAt(o, c), r = c.radius; if (!r) { o.geometry.computeBoundingSphere(); r = o.geometry.boundingSphere.radius * o.getWorldScale(new V()).x; } finish(world.createCollider(R.ColliderDesc.ball(r), b), c); if (!c.fixed) link(o, b); return b; },

      car: function (o, c) {
        var b = bodyAt(o, { ccd: true }), half = c.half || [.9, .45, 2.1], mass = c.mass || 1400; b.setAngularDamping(.6); b.setLinearDamping(.05);
        // the weight sits low so it corners instead of rolling over
        world.createCollider(R.ColliderDesc.cuboid(half[0], half[1], half[2]).setMassProperties(mass, { x: 0, y: -half[1] * 1.1, z: 0 }, { x: mass * (half[1] * half[1] + half[2] * half[2]) / 3, y: mass * (half[0] * half[0] + half[2] * half[2]) / 3, z: mass * (half[0] * half[0] + half[1] * half[1]) / 3 }, { x: 0, y: 0, z: 0, w: 1 }).setFriction(.3), b);
        var vc = world.createVehicleController(b), rest = c.suspension || .3; vc.indexUpAxis = 1; vc.setIndexForwardAxis = 2;
        c.wheels.forEach(function (w, i) {
          vc.addWheel({ x: w.at[0], y: w.at[1] + rest * .5, z: w.at[2] }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, rest, w.r);
          vc.setWheelSuspensionStiffness(i, c.stiffness || 32); vc.setWheelSuspensionCompression(i, 2.6); vc.setWheelSuspensionRelaxation(i, 3.4); vc.setWheelMaxSuspensionTravel(i, rest); vc.setWheelMaxSuspensionForce(i, mass * 30); vc.setWheelFrictionSlip(i, w.grip || c.grip || 2.2); vc.setWheelSideFrictionStiffness(i, 1);
        });
        var S = { throttle: 0, steer: 0, brake: 0, a: 0 }, driven = c.wheels.filter(function (w) { return c.drive === 'front' ? w.steer : c.drive === 'all' ? true : !w.steer; }).length || 1, power = c.power || mass * 7.5, top = c.top || 55;
        var car = {
          body: b, controller: vc, speed: 0, grounded: 0,
          drive: function (t, s, br) { S.throttle = t || 0; S.steer = s || 0; S.brake = br || 0; },
          tick: function () {
            var q = b.rotation(), l = b.linvel(); iv.set(l.x, l.y, l.z).applyQuaternion(iq.set(q.x, q.y, q.z, q.w).invert()); var v = car.speed = iv.z;
            var lock = (c.lock || .55) / (1 + Math.abs(v) * .055), want = S.steer * lock; S.a += Math.max(-.045, Math.min(.045, want - S.a));
            var rev = S.throttle * v < -1, F = rev ? 0 : S.throttle * power * Math.max(0, 1 - Math.abs(v) / (S.throttle < 0 ? top * .3 : top)); car.grounded = 0;
            c.wheels.forEach(function (w, i) {
              var on = c.drive === 'front' ? w.steer : c.drive === 'all' ? true : !w.steer;
              vc.setWheelEngineForce(i, on ? F / driven : 0); vc.setWheelSteering(i, w.steer ? S.a : 0);
              vc.setWheelBrake(i, (rev ? Math.abs(S.throttle) : S.brake) * mass * .035 + (S.throttle ? 0 : mass * .0012)); if (vc.wheelIsInContact(i)) car.grounded++;
            });
            vc.updateVehicle(H, undefined, undefined, function (k) { return k.parent() !== b; });
            var down = -Math.min(9000, v * v * mass * .0009); if (car.grounded) b.applyImpulse(iv.set(0, down * H, 0).applyQuaternion(iq.set(q.x, q.y, q.z, q.w)), true);
          },
          show: function () { c.wheels.forEach(function (w, i) { if (!w.mesh) return; w.mesh.position.set(w.at[0], w.at[1] + rest * .5 - (vc.wheelSuspensionLength(i) === null ? rest : vc.wheelSuspensionLength(i)), w.at[2]); w.mesh.rotation.set(vc.wheelRotation(i) || 0, vc.wheelSteering(i) || 0, 0, 'YXZ'); }); },
          teleport: function (p, yaw) { b.setTranslation(p, true); b.setRotation(new Q().setFromAxisAngle(new V(0, 1, 0), yaw || 0), true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); },
          remove: function () { cars.splice(cars.indexOf(car), 1); drop(b); world.removeVehicleController(vc); world.removeRigidBody(b); }
        };
        cars.push(car); link(o, b); return car;
      },

      walker: function (c) {
        c = c || {}; var r = c.radius || .35, h = c.height || 1.8, at = c.at || new V(), b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + h / 2, at.z)), col = world.createCollider(R.ColliderDesc.capsule(h / 2 - r, r), b), cc = world.createCharacterController(.02);
        cc.enableAutostep(c.step || .4, .2, true); cc.enableSnapToGround(.4); cc.setMaxSlopeClimbAngle((c.slope || 50) * Math.PI / 180); cc.setApplyImpulsesToDynamicBodies(true); cc.setCharacterMass(c.mass || 80);
        return { body: b, collider: col, position: at.clone(), grounded: false, move: function (d) { cc.computeColliderMovement(col, this.grounded && d.y < 0 ? { x: d.x, y: 0, z: d.z } : d);    /* a downward pull stops Rapier's auto-step, so on the ground the snap does that job */ var m = cc.computedMovement(), t = b.translation(), n = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z }; b.setTranslation(n, true); this.grounded = cc.computedGrounded(); this.position.set(n.x, n.y - h / 2, n.z); return this.position; }, remove: function () { world.removeCharacterController(cc); world.removeRigidBody(b); } };
      },

      ragdoll: function (root, c) {
        c = c || {}; var by = {}, names = c.map || K.Motion.matched('human', root); root.updateMatrixWorld(true); root.traverse(function (n) { if (!by[n.name]) by[n.name] = n; });
        var B = function (k) { return by[names[k]]; }, W = function (n) { return n.getWorldPosition(new V()); }, mass = c.mass || 75, parts = {};
        var spec = [['pelvis', 'spine_02', .13, .2], ['spine_03', 'neck_01', .15, .26, 'pelvis'], ['head', null, .1, .07, 'spine_03']];
        ['l', 'r'].forEach(function (s) { spec.push(['upperarm_' + s, 'lowerarm_' + s, .045, .03, 'spine_03'], ['lowerarm_' + s, 'hand_' + s, .038, .025, 'upperarm_' + s, 1], ['thigh_' + s, 'calf_' + s, .07, .1, 'pelvis'], ['calf_' + s, 'foot_' + s, .05, .05, 'thigh_' + s, -1]); });
        var left = W(B('upperarm_l')).sub(W(B('upperarm_r'))).normalize(), hinge = c.hinge || left;
        var group = (0x0002 << 16) | 0xFFFD;                                                    // limbs ignore each other, hit everything else
        spec.forEach(function (s) {
          var bone = B(s[0]); if (!bone) return; var a = W(bone), e = s[1] && B(s[1]) ? W(B(s[1])) : a.clone().add(new V(0, .18, 0).applyQuaternion(root.getWorldQuaternion(new Q()))), d = e.clone().sub(a), len = d.length(), q = new Q().setFromUnitVectors(new V(0, 1, 0), d.clone().normalize()), mid = a.clone().addScaledVector(d, .5);
          var body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(mid.x, mid.y, mid.z).setLinearDamping(.15).setAngularDamping(3.5));
          var col = world.createCollider(R.ColliderDesc.capsule(Math.max(.02, len / 2 - s[2] * .6), s[2]).setRotation(q).setMass(mass * s[3]).setFriction(.9).setCollisionGroups(group), body), bq = bone.getWorldQuaternion(new Q());
          if (c.velocity) body.setLinvel(c.velocity, true);
          var p = parts[s[0]] = { bone: bone, body: body, off: bq, at: a.clone().sub(mid), mid: mid, dir: d.clone().normalize() };    // body frames start world-aligned, so joint angle 0 is the pose at the moment of falling
          var up = s[4] && parts[s[4]]; if (!up) return;
          var la = a.clone().sub(up.mid), lb = p.at, j;
          if (s[5]) {
            // elbows and knees fold one way only
            var bent = Math.atan2(new V().crossVectors(up.dir, p.dir).dot(hinge), up.dir.dot(p.dir));
            j = world.createImpulseJoint(R.JointData.revoluteWithAxes(la, lb, hinge, hinge), up.body, body, true); var lo = s[5] > 0 ? -2.4 : -.05, hi = s[5] > 0 ? .05 : 2.4; j.setLimits(Math.min(lo - bent, -.02), Math.max(hi - bent, .02));
          } else {
            j = world.createImpulseJoint(R.JointData.spherical(la, lb), up.body, body, true);
            var stiff = s[0] === 'spine_03' ? 260 : s[0] === 'head' ? 30 : s[0].charAt(0) === 't' ? 24 : 5, X = R.JointAxis; if (X && j.configureMotorPosition) [X.AngX, X.AngY, X.AngZ].forEach(function (ax) { if (ax !== undefined) j.configureMotorPosition(ax, 0, stiff, stiff * .12); });
          }
          j.setContactsEnabled(false);
        });
        var rag = { parts: parts, age: 0, still: false, remove: function () { var i = rags.indexOf(rag); if (i >= 0) rags.splice(i, 1); for (var k in parts) world.removeRigidBody(parts[k].body); }, order: spec.map(function (s) { return parts[s[0]]; }).filter(Boolean) };
        if (c.impulse) { var hit = parts[c.at || 'spine_03'] || parts.pelvis; hit.body.applyImpulse(c.impulse, true); }
        rags.push(rag); return rag;
      },

      ray: function (from, dir, max) { var r = new R.Ray(from, dir), h = world.castRayAndGetNormal(r, max || 1000, true); return h ? { distance: h.timeOfImpact, normal: h.normal, collider: h.collider } : null; },
      remove: function (body) { drop(body); world.removeRigidBody(body); },
      step: function (dt) {
        acc = Math.min(acc + dt, H * 5);
        while (acc >= H) {
          links.forEach(function (l) { l.p0.copy(l.p1); l.q0.copy(l.q1); }); cars.forEach(function (c) { c.tick(); }); world.step(); acc -= H;
          links.forEach(function (l) { var t = l.b.translation(), r = l.b.rotation(); l.p1.set(t.x, t.y, t.z); l.q1.set(r.x, r.y, r.z, r.w); });
        }
        var k = acc / H; links.forEach(function (l) { if (l.b.isSleeping()) return; setWorld(l.o, iv.lerpVectors(l.p0, l.p1, k).clone(), iq.copy(l.q0).slerp(l.q1, k).clone()); });
        cars.forEach(function (c) { c.show(); });
        rags.forEach(function (g) {
          g.age += dt; g.still = g.order.every(function (p) { return p.body.isSleeping(); });
          g.order.forEach(function (p, i) { var t = p.body.translation(), r = p.body.rotation(), q = new Q(r.x, r.y, r.z, r.w); if (!i) setWorld(p.bone, p.at.clone().applyQuaternion(q).add(t), q.multiply(p.off)); else { p.bone.parent.updateWorldMatrix(true, false); p.bone.quaternion.copy(p.bone.parent.getWorldQuaternion(new Q()).invert().multiply(q.multiply(p.off))); } p.bone.updateMatrixWorld(true); });
        });
      },
      free: function () { world.free(); }
    };
    function drop(b) { for (var i = links.length; i--;) if (links[i].b === b) links.splice(i, 1); }
    return P;
  }
})();
