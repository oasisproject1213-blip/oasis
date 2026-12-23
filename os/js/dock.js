/* =====================================================================================
   THE MÖBIUS DOCK  ·  OASIS's replacement for a taskbar
   World cards ride around the holographic Möbius strip. Scroll / drag / swipe / arrow keys spin it.
   - Momentum: wheel and flicks add velocity that bleeds off with frame-rate-independent friction.
   - Magnetic detents: once it slows down, a slightly under-damped spring pulls the nearest card
     to the front, so it always settles on a card with a tiny satisfying overshoot.
   - Every snap: pitch-climbing pop, FOV punch, particle burst, haptic tick, colour shift by speed.
   - Infinite: cards are recycled around the ring; nothing is ever created while scrolling.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var U = OASIS.util;

  OASIS.Dock = function (stage, worlds) {
    var scene = stage.scene, camera = stage.camera;
    var N = worlds.length, STEP = Math.PI * 2 / N;
    var RING = 3.0, CARD_W = 0.98, CARD_H = CARD_W * 760 / 560, CARD_R = RING + 0.95;
    var TILT_X = 0.2, TILT_Z = -0.34;      // the dock ring is tilted on a diagonal: more dynamic than a flat band
    var reduced = function () { return OASIS.settings.get('reducedMotion'); };

    /* ---------- the strip ---------- */
    var look = OASIS.makeDockLook ? OASIS.makeDockLook(stage) : { material: OASIS.makeMobiusMaterial() };   // how the background lights it: dock-look.js
    var stripMat = look.material;
    var stripW = 0;
    var strip = new THREE.Mesh(new THREE.BufferGeometry(), stripMat);
    var aura = new THREE.Mesh(new THREE.BufferGeometry(), OASIS.makeMobiusAuraMaterial(stripMat));   // the glow halo
    aura.renderOrder = 0.5; aura.visible = false; strip.add(aura);   // the halo read as a flat ghost sheet edge-on: bloom gives the glow now
    function buildStrip() {   // dense mesh: 960 x 28 keeps the twist silky even at 4K
      var w = 0.62 * (OASIS.settings.get('mobiusWidth') || 1); if (w === stripW) return; stripW = w;
      strip.geometry.dispose(); strip.geometry = OASIS.makeMobiusBandGeometry(RING, w, w * 0.075, stage.light ? 640 : 960, stage.light ? 14 : 28);
      aura.geometry.dispose(); aura.geometry = OASIS.makeMobiusGeometry(RING, w * 2.0, 480, 12); if (look.build) look.build(RING, w);
    }
    buildStrip();
    OASIS.on('settings', function (s) { if (s.key === 'mobiusWidth' || s.key === '*') buildStrip(); });
    var stripPivot = new THREE.Group();      // pose (boot logo pose <-> dock pose)
    var stripSpin = new THREE.Group();       // spins with scrolling
    stripSpin.add(strip); if (look.sea) stripSpin.add(look.sea); stripPivot.add(stripSpin); scene.add(stripPivot);

    /* ---------- cards ---------- */
    var dockRoot = new THREE.Group(); scene.add(dockRoot);
    var cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
    var cards = worlds.map(function (w, i) {
      var tex = new THREE.CanvasTexture(OASIS.makeCard(w));
      tex.anisotropy = stage.renderer.capabilities.getMaxAnisotropy();
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
      var m = new THREE.Mesh(cardGeo, mat);
      m.userData = { index: i, world: w };
      m.renderOrder = 2;
      dockRoot.add(m);
      return m;
    });

    function roundPlane(w, h, r) {   // same corners as the card art, so the edge follows it all the way round
      var s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
      var g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position, u = g.attributes.uv; for (var i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g;
    }
    // thin holographic edge behind the focused card (kept slim and steady: it marks focus, nothing more)
    var frameMat = OASIS.makeHoloFrameMaterial();
    var frame = new THREE.Mesh(roundPlane(CARD_W * 1.035, CARD_H * 1.026, 0.075), frameMat);
    frame.renderOrder = 1; dockRoot.add(frame);
    // soft reflection pool under the dock
    var poolMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false });
    var pool = new THREE.Mesh(new THREE.CircleGeometry(RING * 1.25, 64), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.y = -CARD_H * 0.62; dockRoot.add(pool);

    /* ---------- particles (fixed pool, additive) ---------- */
    var PN = 900, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN);
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    var dot = document.createElement('canvas'); dot.width = dot.height = 64;
    var dctx = dot.getContext('2d'), rg = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.3, 'rgba(255,255,255,.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    dctx.fillStyle = rg; dctx.fillRect(0, 0, 64, 64);
    var pMat = new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    var points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
    for (var k = 0; k < PN; k++) pPos[k * 3 + 1] = -999;
    var pNext = 0, tmpC = new THREE.Color();
    function burst(origin, n, speed, hue0) {
      if (OASIS.settings.get('particles') === false) return;
      for (var i = 0; i < n; i++) {
        var j = pNext; pNext = (pNext + 1) % PN;
        var a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * Math.PI, s = speed * (0.4 + Math.random() * 0.8);
        pPos[j * 3] = origin.x + (Math.random() - 0.5) * CARD_W; pPos[j * 3 + 1] = origin.y + (Math.random() - 0.5) * CARD_H; pPos[j * 3 + 2] = origin.z;
        pVel[j * 3] = Math.cos(a) * Math.cos(b) * s; pVel[j * 3 + 1] = Math.sin(b) * s + 0.4; pVel[j * 3 + 2] = Math.sin(a) * Math.cos(b) * s * 0.5 + 0.6;
        pLife[j] = 1;
        tmpC.setHSL((hue0 + Math.random() * 0.2) % 1, 0.35, 0.8);
        pCol[j * 3] = tmpC.r; pCol[j * 3 + 1] = tmpC.g; pCol[j * 3 + 2] = tmpC.b;
      }
    }
    function emit(p, vx, vy, vz, h, life) {
      if (OASIS.settings.get('particles') === false) return;
      var j = pNext; pNext = (pNext + 1) % PN;
      pPos[j * 3] = p.x; pPos[j * 3 + 1] = p.y; pPos[j * 3 + 2] = p.z; pVel[j * 3] = vx; pVel[j * 3 + 1] = vy; pVel[j * 3 + 2] = vz; pLife[j] = life || 1;
      tmpC.setHSL(h % 1, 0.4, 0.75); pCol[j * 3] = tmpC.r * 1.2; pCol[j * 3 + 1] = tmpC.g * 1.2; pCol[j * 3 + 2] = tmpC.b * 1.2;
    }
    function updateParticles(dt) {
      for (var i = 0; i < PN; i++) {
        if (pLife[i] <= 0) continue;
        pLife[i] -= dt * 0.9;
        pVel[i * 3 + 1] -= dt * 1.2;
        pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        var f = Math.max(0, pLife[i]); pCol[i * 3] *= 0.985; pCol[i * 3 + 1] *= 0.985; pCol[i * 3 + 2] *= 0.985;
        if (f <= 0) pPos[i * 3 + 1] = -999;
      }
      pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    }

    /* ---------- motion state ---------- */
    var pos = 0, vel = 0, target = null, dragging = false, focused = 0;
    var fovBase = 38, fovKick = 0, hue = 0, speedSm = 0;
    var idleSpin = 0;
    var intro = 0;           // 0 = boot logo pose, 1 = dock pose
    var enabled = false;     // input ignored until the boot sequence hands over
    var mouse = { x: 0, y: 0, sx: 0, sy: 0 };

    function wrapD(d) { d = ((d % N) + N) % N; return d > N / 2 ? d - N : d; }
    function indexAt(p) { return ((Math.round(p) % N) + N) % N; }

    function go(delta) { target = Math.round(target == null ? pos : target) + delta; }
    function goTo(i) { var d = wrapD(i - pos); target = Math.round(pos + d); }

    /* ---------- input ---------- */
    var el = stage.renderer.domElement;
    el.addEventListener('wheel', function (e) {
      if (!enabled || OASIS.ui && OASIS.ui.modalOpen()) return;
      e.preventDefault();
      var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      var dx = e.deltaMode === 0 ? e.deltaX : e.deltaX * 16;
      d = Math.abs(dx) > Math.abs(d) ? dx : d;
      target = null;
      vel = U.clamp(vel + d * 0.0105, -14, 14);
    }, { passive: false });

    var dragX = 0, dragT = 0, dragV = 0, downX = 0, downY = 0, moved = false;
    el.addEventListener('pointerdown', function (e) {
      if (!enabled) return;
      dragging = true; moved = false; target = null; vel = 0;
      dragX = downX = e.clientX; downY = e.clientY; dragT = performance.now(); dragV = 0;
      el.setPointerCapture(e.pointerId);
    });
    var ptr = { x: -1, y: -1, in: false };
    el.addEventListener('pointerenter', function () { ptr.in = true; });
    el.addEventListener('pointerleave', function () { ptr.in = false; });
    el.addEventListener('pointermove', function (e) {
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true;
      mouse.x = e.clientX / window.innerWidth * 2 - 1; mouse.y = e.clientY / window.innerHeight * 2 - 1;
      if (!dragging) { hoverTest(e); return; }
      var now = performance.now(), dx = e.clientX - dragX, perItem = Math.max(160, window.innerWidth * 0.22);
      if (Math.abs(e.clientX - downX) > 6) moved = true;
      pos -= dx / perItem;
      var dt = Math.max(1, now - dragT) / 1000;
      dragV = U.lerp(dragV, -dx / perItem / dt, 0.35);
      dragX = e.clientX; dragT = now;
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      if (!moved) { clickAt(e); return; }
      vel = U.clamp(dragV, -16, 16);
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', function () { dragging = false; });

    window.addEventListener('keydown', function (e) {
      if (!enabled || (OASIS.ui && OASIS.ui.modalOpen())) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { go(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { go(-1); e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') { activate(focused); e.preventDefault(); }
      else if (e.key === 'Home') { goTo(0); }
    });

    var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hovered = -1;
    function pick(e) {
      ndc.set(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var hit = ray.intersectObjects(cards.filter(function (c) { return c.visible && c.material.opacity > 0.3; }), false)[0];
      return hit ? hit.object.userData.index : -1;
    }
    function hoverTest(e) {
      if (!enabled) return;
      var i = pick(e);
      el.style.cursor = i >= 0 ? 'pointer' : 'grab'; OASIS.cursorHot = i >= 0;
      if (i !== hovered && i >= 0 && i !== focused) OASIS.sound.hover();
      hovered = i;
    }
    function clickAt(e) {
      var i = pick(e);
      if (i < 0) return;
      if (i === focused) activate(i); else goTo(i);
    }

    function activate(i) {
      var w = worlds[i];
      var c = cards[i];
      burst(c.position, 60, 2.0, hue);
      fovKick = reduced() ? 0 : -5;
      OASIS.haptic(30);
      OASIS.emit('activate', w);
    }

    /* ---------- per-frame ---------- */
    var front = new THREE.Vector3();
    /* ---------- overdrive: rest the cursor on the strip for 7 s ---------- */
    var hoverStrip = 0, offT = 0, boostT = -1, boost = 0, cool = 0, spinBoost = 0;
    var sp = new THREE.Vector3(), se = new THREE.Vector3(), surge = document.createElement('div');
    surge.id = 'mobius-surge'; document.body.appendChild(surge);
    OASIS.mobiusState = { hue: 0, boost: 0, charge: 0, shift: 0 };
    function overStrip() {
      if (!ptr.in || hovered >= 0 || dragging) return false;
      strip.updateMatrixWorld(true);
      var W = window.innerWidth, H = window.innerHeight, best = 1e9, hw = 0;
      for (var i = 0; i < 160; i++) {
        var u = i / 160 * Math.PI * 2;
        OASIS.mobiusPoint(RING, u, 0, sp).applyMatrix4(strip.matrixWorld).project(camera);
        if (sp.z > 1) continue;
        var x = (sp.x * 0.5 + 0.5) * W, y = (-sp.y * 0.5 + 0.5) * H, d = Math.hypot(x - ptr.x, y - ptr.y);
        if (d < best) {
          best = d;
          OASIS.mobiusPoint(RING, u, stripW, se).applyMatrix4(strip.matrixWorld).project(camera);
          hw = Math.hypot((se.x * 0.5 + 0.5) * W - x, (-se.y * 0.5 + 0.5) * H - y);
        }
      }
      return best < Math.max(14, hw + 8);
    }
    function overdrive(dt, t) {
      var modal = OASIS.ui && OASIS.ui.modalOpen && OASIS.ui.modalOpen();
      var over = enabled && !modal && intro > 0.95 && boostT < 0 && overStrip();
      if (over) { hoverStrip += dt; offT = 0; } else { offT += dt; if (offT > 0.4) hoverStrip = Math.max(0, hoverStrip - dt * 6); }
      cool -= dt;
      if (boostT < 0 && hoverStrip >= 7 && cool <= 0) {
        boostT = 0; hoverStrip = 0;
        if (OASIS.sound.surge) OASIS.sound.surge();
        surge.classList.remove('on'); void surge.offsetWidth; surge.classList.add('on');
        OASIS.haptic && OASIS.haptic([20, 40, 60]);
        fovKick -= reduced() ? 0 : 4;
        OASIS.emit('mobius-overdrive', true);
      }
      if (boostT >= 0) {
        boostT += dt;
        boost = boostT < 0.35 ? U.easeInOut(boostT / 0.35) : boostT < 3.3 ? 1 : Math.max(0, 1 - (boostT - 3.3) / 0.7);
        // a storm of light pours off the band
        var n = reduced() ? 2 : Math.round(26 * boost);
        for (var k = 0; k < n; k++) {
          var u = Math.random() * Math.PI * 2, v = (Math.random() * 2 - 1) * stripW;
          OASIS.mobiusPoint(RING, u, v, sp).applyMatrix4(strip.matrixWorld);
          se.copy(sp).sub(stripPivot.position).normalize().multiplyScalar(0.6 + Math.random() * 1.8);
          emit(sp, se.x, se.y + 0.4 + Math.random(), se.z, hue + u / 6.28 + Math.random() * 0.1, 0.8 + Math.random() * 0.5);
        }
        if (boostT > 4) { boostT = -1; boost = 0; cool = 2.5; OASIS.emit('mobius-overdrive', false); }
      }
      var charge = boostT < 0 ? U.clamp((hoverStrip - 1.5) / 5.5, 0, 1) : 0;
      spinBoost += dt * boost * 2.4;
      OASIS.mobiusState.boost = boost; OASIS.mobiusState.charge = charge;
      stage.bloomBoost = boost + charge * 0.2;
      return charge;
    }
    stage.updaters.push(function (dt, t) {
      // physics
      if (!dragging) {
        var speed = Math.abs(vel);
        if (target == null && speed > 1.1) {
          pos += vel * dt;
          vel *= Math.exp(-dt * 2.6);
        } else {
          var goal = target == null ? Math.round(pos + vel * 0.12) : target;
          if (target == null) target = goal;
          var k = 70, c = 2 * Math.sqrt(k) * 0.72;   // under-damped: a little overshoot, then rest
          vel += ((goal - pos) * k - vel * c) * dt;
          pos += vel * dt;
          if (Math.abs(goal - pos) < 0.0008 && Math.abs(vel) < 0.002) { pos = goal; vel = 0; }
        }
      }
      // snap detection
      var idx = indexAt(pos);
      if (idx !== focused) {
        focused = idx;
        if (enabled) {
          OASIS.sound.tick(Math.min(8, Math.abs(vel)));
          OASIS.haptic(6);
          if (!reduced()) fovKick += 1.6 + Math.min(2, Math.abs(vel) * 0.15);
          front.set(0, 0, RING + 0.14);
          burst(front, 16, 1.1, hue);
        }
        OASIS.emit('focus', { index: idx, world: worlds[idx] });
      }
      // colours shift with speed
      speedSm = U.damp(speedSm, Math.abs(dragging ? dragV : vel), 6, dt);
      hue = (hue + dt * (0.02 + speedSm * 0.05)) % 1;
      stripMat.uniforms.uTime.value = t;
      stripMat.uniforms.uHue.value = hue;
      var charge = overdrive(dt, t);
      stripMat.uniforms.uGlow.value = (0.9 + Math.min(0.25, speedSm * 0.04) + charge * 0.25 + boost * 0.25) * (OASIS.settings.get('mobiusGlow') || 1) * (stage.dayDim || 1);
      stripMat.uniforms.uBoost.value = boost;
      OASIS.driveMobius(stripMat, t); if (look.update) look.update(dt);
      OASIS.mobiusState.hue = hue; OASIS.mobiusState.shift = stripMat.uniforms.uShift.value; OASIS.mobiusState.mode = stripMat.uniforms.uMode.value; OASIS.mobiusState.time = t;
      OASIS.driveMobius(frameMat, t + 1.5);
      frameMat.uniforms.uTime.value = t * 1.6;
      frameMat.uniforms.uHue.value = hue + 0.3;
      stage.wallMat.uniforms.uVel.value = U.damp(stage.wallMat.uniforms.uVel.value, speedSm * 0.15, 3, dt);

      // poses: boot logo (tilted, big, spinning) -> dock ring
      var e = U.easeInOut(U.clamp(intro, 0, 1));
      var flat = reduced() ? 0.35 : 1;
      stripPivot.position.set(0, U.lerp(0.32, 0.62, e), U.lerp(0.6, 0, e));
      stripPivot.rotation.set(U.lerp(0.62, TILT_X, e), U.lerp(0.5, 0, e), U.lerp(-0.32, TILT_Z, e));
      var pulse = boost * (1 + Math.sin(t * 9) * 0.35) * 0.05;
      var sc = U.lerp(0.5, 1, e) * (1 + pulse + charge * 0.015 * Math.sin(t * 6));
      stripPivot.scale.set(sc, sc * U.lerp(1, flat, e), sc);
      idleSpin += dt * 0.05 * (OASIS.settings.get('mobiusSpin') || 0) * (reduced() ? 0 : 1);
      stripSpin.rotation.y = U.lerp(t * 0.22, -pos * STEP + idleSpin + spinBoost, e);
      stripMat.uniforms.uOpacity.value = 1;
      stripPivot.updateMatrix();

      // cards around the ring
      for (var i = 0; i < N; i++) {
        var card = cards[i], d = wrapD(i - pos), ad = Math.abs(d), th = d * STEP;
        // cards orbit just outside the band, on the same tilted ring, but stay upright and readable
        var r = CARD_R + (1 - Math.min(1, ad)) * 0.35;
        var bob = reduced() ? 0 : Math.sin(t * 1.3 + i) * 0.03;
        card.position.set(Math.sin(th) * r, 0, Math.cos(th) * r).applyMatrix4(stripPivot.matrix);
        card.position.y += bob + CARD_H * 0.08;
        card.rotation.set(-0.08, th * 0.7, 0);
        var s = U.lerp(1.0, 0.74, Math.min(1, ad));
        card.scale.setScalar(s);
        var vis = (1 - U.clamp((ad - 1.55) / 0.9, 0, 1)) * U.clamp((intro - 0.55 - Math.min(ad, 3) * 0.08) / 0.3, 0, 1);
        card.material.opacity = vis * U.lerp(1, 0.55, U.clamp(ad - 0.2, 0, 1));
        card.visible = vis > 0.01;
        card.renderOrder = 10 - Math.round(ad * 2);
      }
      // focus frame follows the front-most card
      var fc = cards[focused];
      frame.position.copy(fc.position);
      frame.rotation.copy(fc.rotation); frame.translateZ(-0.01);
      frame.scale.copy(fc.scale);
      frameMat.uniforms.uOpacity.value = fc.material.opacity * 0.7;
      frame.visible = fc.visible;
      pool.material.opacity = (look.sea || stage.wallMat.uniforms.uMode.value > 4.5 ? 0.0 : 0.05) * U.clamp(intro, 0, 1);

      // camera: gentle parallax + FOV punch spring
      mouse.sx = U.damp(mouse.sx, reduced() ? 0 : mouse.x, 3, dt); mouse.sy = U.damp(mouse.sy, reduced() ? 0 : mouse.y, 3, dt);
      camera.position.set(mouse.sx * 0.35, U.lerp(0.6, 1.05, e) - mouse.sy * 0.18, RING + U.lerp(6.6, 7.7, e));
      camera.lookAt(0, U.lerp(0.25, -0.12, e), U.lerp(0, RING * 0.42, e));
      fovKick = U.damp(fovKick, 0, 9, dt);
      camera.fov = fovBase + fovKick; camera.updateProjectionMatrix();

      updateParticles(dt);
    });

    return {
      setIntro: function (k) { intro = k; },
      enable: function () { enabled = true; el.style.cursor = 'grab'; },
      next: function () { go(1); }, prev: function () { go(-1); },
      goTo: goTo, activate: function () { activate(focused); },
      focused: function () { return focused; },
      burst: function (n) { burst(cards[focused].position, n || 80, 2, hue); }
    };
  };
})(window.OASIS);
