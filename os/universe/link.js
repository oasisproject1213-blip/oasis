/* =====================================================================================
   WORLD LINK  ·  what the living universe does inside a kit world, with no work from the world
   Wraps K.start (this file loads before the world's own scripts), then:
     - O opens the Atlas; a gateway can be opened in front of you and walked through
     - arriving through a gateway leaves the door closing behind you
     - live events, deeds, letters and chapters show as quiet notes, never more than two at once
     - live events raise what a world pays; fortune adds a little on top
     - remembers a small picture of what you last saw, for gateways, the Atlas and the home screen

   Quiet mode (OASIS.linkQuiet = true before this file loads): for a world whose picture and frame time must not
   change at all. Nothing is wrapped, nothing enters the 3D scene, nothing runs per frame. The world calls
   U.join(ctx, {busy(), hush(), leave()}) once its player is in play and gets notes, the Atlas, pay and travel.
   While asleep() returns true there are no notes and no extra pay; call U.greet() when it wakes.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var K = OASIS.Kit, U = OASIS.universe, T = OASIS.traveller, esc = OASIS.util.esc, doc = document;
  var ctx = null, here = null, gate = null, standing = null, prev = new THREE.Vector3(), cur = new THREE.Vector3(), leaving = false, shotAt = 0, wantShot = null, last = null;
  var quiet = !!OASIS.linkQuiet, host = {};          // host: what a quiet world tells us
  var from = OASIS.gateFrom || null; if (!quiet) try { from = JSON.parse(sessionStorage.getItem('oasis.gate') || 'null'); sessionStorage.removeItem('oasis.gate'); } catch (e) {}
  if (from && !quiet && Date.now() - from.at > 180000) from = null;

  /* ---------------------------------------------------------------- the crossing: loader dressed as the inside of a gateway */
  function tunnel(id, over) {
    var el = doc.createElement('div'), w = U.WORLDS[id] || {}; el.className = 'uni-tunnel' + (over ? ' over' : ''); el.style.setProperty('--a', w.hue || '#8cb8ff'); el.style.setProperty('--b', w.hue2 || '#fff');
    var v = OASIS.views.get(id); el.innerHTML = '<div class="pic"' + (v ? ' style="background-image:url(' + v + ')"' : '') + '></div>' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return '<i style="animation-delay:' + (-i * 0.6) + 's"></i>'; }).join('') + '<div class="core"></div>'; return el;
  }
  var loader = doc.getElementById('oasis-loader');
  if (loader && from && !quiet) { loader.classList.add('uni-arriving'); loader.insertBefore(tunnel(from.to), loader.firstChild); }

  /* your progress goes to your O-Account while you play (os/js/account-sync.js). Quiet worlds are left alone: theirs goes from the home screen */
  if (!quiet && !OASIS.sync) { var sy = doc.createElement('script'); sy.src = doc.currentScript.src.replace(/universe\/link\.js.*$/, 'js/account-sync.js'); doc.head.appendChild(sy); }

  /* ---------------------------------------------------------------- notes */
  var box = null, queue = [], showing = 0, later = 0;
  function asleep() { return !!(host.asleep && host.asleep()); }
  function notice(n) { if (asleep()) return; queue.push(n); pump(); }
  /* where notes go: the first free space down the right edge, else the left, measured against whatever this world has
     on screen right now (minimaps, meters, quest text). Runs only when a note appears. U.notesAt = {top, right|left} overrides. */
  function paints(e, cs) {
    if (/^(CANVAS|IMG|svg|VIDEO|INPUT|BUTTON|KBD)$/.test(e.tagName)) return true; if (cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0) return true;
    var b = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor), a = b ? b[1].split(/[,/]\s*/) : []; if (b && (a.length < 4 || parseFloat(a[3]) > 0.03)) return true;
    for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false;
  }
  function blocks(x0, x1) {
    var out = [], max = innerWidth * innerHeight * 0.4;
    (function walk(p) {
      for (var e = p.firstElementChild; e; e = e.nextElementSibling) {
        if (e === box || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(e.tagName)) continue; var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        var q = e.getBoundingClientRect(), big = q.width * q.height > max;
        if (!big && q.width > 2 && q.height > 2 && q.right > x0 && q.left < x1 && q.bottom > 0 && q.top < innerHeight && paints(e, cs)) { out.push([q.top - 10, q.bottom + 10]); continue; }
        if (e.tagName !== 'svg') walk(e);
      }
    })(doc.body);
    return out.sort(function (a, b) { return a[0] - b[0]; });
  }
  function gap(x0, x1, need) {
    var y = 20, end = innerHeight - 90; blocks(x0, x1).forEach(function (b) { if (b[0] - y < need && b[1] > y) y = b[1]; }); return y + need <= end ? y : -1;
  }
  function place() {
    var at = U.notesAt, st = box.style, left = false, top;
    if (at) { left = at.left != null; top = at.top; } else { var h = 178; top = gap(innerWidth - 330, innerWidth, h); if (top < 0) { top = gap(0, 330, h); left = top >= 0; } if (top < 0) top = 74; }
    st.top = Math.round(top) + 'px'; st.left = left ? (at && at.left != null ? at.left : 24) + 'px' : 'auto'; st.right = left ? 'auto' : (at && at.right != null ? at.right : 24) + 'px'; box.classList.toggle('left', left);
  }
  function pump() {
    if (!ctx || showing >= 2 || !queue.length || doc.hidden) return;
    if (ctx.uiMode || ctx.paused || (host.hush && host.hush())) { clearTimeout(later); later = setTimeout(pump, 900); return; }      // never on top of a title card, a conversation or a menu
    if (!box) { box = doc.createElement('div'); box.className = 'uni-notes' + (quiet ? ' quiet' : ''); doc.body.appendChild(box); }
    if (!showing) place();
    var n = queue.shift(), el = doc.createElement('div'); el.className = 'uni-note'; if (n.hue) el.style.setProperty('--c', n.hue);
    el.innerHTML = '<b>' + esc(n.t) + '</b>' + (n.x ? '<span>' + esc(n.x) + '</span>' : '') + (n.k ? '<em>' + (n.plain ? '' : '<kbd>O</kbd>') + esc(n.k) + '</em>' : ''); box.appendChild(el); showing++;
    requestAnimationFrame(function () { el.classList.add('on'); });
    setTimeout(function () { el.classList.remove('on'); setTimeout(function () { el.remove(); showing--; pump(); }, 500); }, n.ms || 6500);
  }
  doc.addEventListener('visibilitychange', pump);
  U.notice = notice;
  OASIS.on('universe', function (e) {
    if (e.type === 'event-start' && e.event && e.event.world === here) notice({ t: e.event.title, x: e.event.text, hue: U.WORLDS[here].hue, ms: 9000, k: host.rite ? host.rite(e.event) : '', plain: 1 });
    else if (e.type === 'chapter-ready') notice({ t: 'The seam pulls tight', x: '"' + e.title + '" is ready to be woven.', k: 'Open the Atlas', hue: '#e8d6a8', ms: 9000 });
    else if (e.type === 'letter-ready') notice({ t: 'A letter can be answered', x: e.letter.goal + ', for ' + e.letter.name, k: 'Open the Atlas' });
    else if (e.type === 'level') notice({ t: 'Resonance ' + e.level, x: 'Every world knows you a little better.' });
    else if (e.type === 'crossing-ready') notice({ t: 'The strip is turning over', x: 'You have filled this rung. A crossing is waiting on the Underside.', k: 'Open the Atlas', hue: '#c79bff', ms: 10000 });
  });

  /* ---------------------------------------------------------------- pay: live events and fortune */
  var earn = OASIS.wallet.earn;
  OASIS.wallet.earn = function (n, why, world, key) {
    var tx = earn(n, why, world, key);
    if (tx && here && U.canon(world) === here && !asleep()) { var x = Math.floor(n * (Math.min(1.8, U.mods(here).bounty) - 1 + U.boons().fortune)); if (x > 0) earn(x, 'Live event and fortune bonus', 'oasis'); }
    return tx;
  };

  /* ---------------------------------------------------------------- remembering what you saw */
  var sc = doc.createElement('canvas'); sc.width = 480; sc.height = 270;
  function snap(canvas) {
    try {
      var g = sc.getContext('2d'), a = canvas.width / canvas.height, b = 480 / 270, w = canvas.width, h = canvas.height, sx = 0, sy = 0; if (a > b) { sx = (w - h * b) / 2; w = h * b; } else { sy = (h - w / b) / 2; h = w / b; }
      g.drawImage(canvas, sx, sy, w, h, 0, 0, 480, 270);
      var d = g.getImageData(0, 0, 480, 270).data, s = 0, m = 0, n = 0; for (var i = 0; i < d.length; i += 3868) { var l = d[i] + d[i + 1] + d[i + 2]; s += l; m = Math.max(m, l); n++; }
      if (s / n < 24 || m < 90) return;                                                   // too dark to be worth remembering
      OASIS.views.set(here, sc.toDataURL('image/jpeg', 0.72));
    } catch (e) {}
  }

  /* ---------------------------------------------------------------- opening a gateway in front of the player */
  var ray = new THREE.Raycaster(), dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function body(out) { var p = U.playerPos && U.playerPos(); return out.copy(p || ctx.camera.position); }
  function solid(m) { return m.visible && !m.isPoints && !m.isSprite && !m.isLine && m.name !== 'oasis-gateway' && m.material && !m.material.transparent; }
  function hits(o, d, far) {      // instanced crowds of thousands are skipped: this only needs ground and walls
    ray.set(o, d); ray.far = far; var L = []; ctx.scene.traverseVisible(function (m) { if (m.isMesh && solid(m) && !(m.isInstancedMesh && m.count > 400) && !(m.parent && m.parent.name === 'oasis-gateway') && m.geometry && m.geometry.attributes.position && m.geometry.attributes.position.count < 400000) L.push(m); });
    try { return ray.intersectObjects(L, false)[0] || null; } catch (e) { return null; }
  }
  function gatewayTo(id) {
    if (!ctx || leaving) return false; if (gate) { gate.dispose(); gate = null; }
    ctx.camera.getWorldDirection(dir); var flat = dir.clone().setY(0); if (flat.lengthSq() < 0.01) flat.set(0, 0, -1); flat.normalize();
    body(cur); var gnd = hits(cur.clone().add(new THREE.Vector3(0, 1.5, 0)), up.clone().negate(), 60), alt = gnd ? gnd.distance - 1.5 : 99, fast = last ? last.speed : 0;
    var big = alt > 12 || fast > 14, dist = big ? 70 : 8, r = big ? 9 : 1.75;
    if (!big) { var wall = hits(cur.clone().add(new THREE.Vector3(0, 0.2, 0)), flat, dist + 3); if (wall && wall.distance < dist + 1.5) dist = Math.max(3.4, wall.distance - 1.8); }
    var p = cur.clone().addScaledVector(big ? dir : flat, dist), y = p.y - r * 1.1;
    if (!big) { var g2 = hits(p.clone().add(new THREE.Vector3(0, 4, 0)), up.clone().negate(), 24); y = g2 ? g2.point.y : cur.y - 1.7; }
    gate = OASIS.Gateway(ctx.scene, { to: id, radius: r }).place(p.x, y, p.z, Math.atan2(-flat.x, -flat.z)); gate.life = 120; setTimeout(function (g) { if (g === gate) g.open(); }, 180, gate);      // the picture of this world is taken first
    body(prev);
    wantShot = 'now'; if (K.audio && K.audio.success) K.audio.success();
    notice({ t: 'A gateway to ' + U.WORLDS[id].name, x: big ? 'Fly through it.' : 'Walk through it when you are ready.', hue: U.WORLDS[id].hue, ms: 5000 }); return true;
  }
  if (!quiet) U.openGateway = gatewayTo;
  /* a permanent gate a world places near its spawn; it leads wherever the news is, and changes with it */
  function busiest() { var e = U.events().filter(function (x) { return x.world !== here && U.open(x.world); })[0]; return e ? e.world : U.WORLDS[here].lanes.filter(function (x) { return U.open(x); })[0]; }
  var wantStanding = null;
  U.gate = function (o) { wantStanding = o; if (ctx) stand(); };
  /* a hall of gates: [{to, x, y, z, yaw, radius}], each one always open to its own world (OASIS CITY's arrival hall) */
  var hall = [], wantHall = null;
  U.gates = function (list) { wantHall = list || []; if (ctx) buildHall(); };
  function buildHall() { hall.forEach(function (g) { g.dispose(); }); hall = wantHall.filter(function (o) { return U.open(o.to) && o.to !== here; }).map(function (o) { var g = OASIS.Gateway(ctx.scene, { to: o.to, radius: o.radius || 1.9 }).place(o.x, o.y, o.z, o.yaw || 0).open(); g.at = new THREE.Vector3(o.x, o.y, o.z); return g; }); }
  /* how you got here: 'opening' (first arrival, from the opening flight), a world id (you came through its gate), or null.
     Ready before the world's own scripts run, so a world can choose where you appear. */
  U.arrivedFrom = from ? from.from || null : null;
  function stand() { var o = wantStanding; if (standing) standing.dispose(); standing = OASIS.Gateway(ctx.scene, { to: o.to || busiest(), radius: o.radius || 1.9 }).place(o.x, o.y, o.z, o.yaw || 0).open(); }

  function entry(id) { var m = OASIS.worlds && OASIS.worlds.get(id); return (U.WORLDS[id] || {}).entry || (m && m.entry) || 'worlds/' + id + '/index.html'; }
  function travel(id) {
    if (leaving) return; leaving = true; if (host.leave) host.leave();
    try { sessionStorage.setItem('oasis.returning', '1'); sessionStorage.setItem('oasis.gate', JSON.stringify({ from: here, to: id, at: Date.now() })); } catch (e) {}
    var t = tunnel(id, true); doc.body.appendChild(t); requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { location.href = (K.root || '../../') + entry(id); }, 620);
  }
  U.travel = travel;

  function tick(dt) {
    body(cur);
    var sp = dt > 0 ? cur.distanceTo(prev) / dt : 0; last = last || { speed: 0 }; last.speed += (Math.min(sp, 400) - last.speed) * Math.min(1, dt * 2);
    [gate, standing].concat(hall).forEach(function (g) {
      if (!g) return; if (g.at) { var far = g.at.distanceToSquared(cur) > 8100; if (g.root) g.root.visible = !far; if (far) return; } if (!g.update(dt) && g === gate && g.life < 0) { g.dispose(); gate = null; return; }
      if (g.arrival) return; if (g.crossed(prev, cur) || (U.playerPos && g.crossed(g.pc || ctx.camera.position, ctx.camera.position))) travel(g.to); (g.pc = g.pc || new THREE.Vector3()).copy(ctx.camera.position);
    });
    if (gate) { gate.life -= dt; if (gate.life < 0) gate.close(); }
    prev.copy(cur);
    if ((shotAt -= dt) < 0) { shotAt = 150; wantShot = 'now'; }
  }

  /* ---------------------------------------------------------------- hooking the kit */
  var start = K.start;
  if (!quiet) K.start = function (o) {
    here = U.canon(o.id); if (!U.WORLDS[here]) return start(o);
    var ou = o.update, or = o.ready;
    o.update = function (dt, t, c) { ou(dt, t, c); if (ctx) tick(dt); };
    o.ready = function (c) { if (or) or(c); ready(c || ctx); };
    var c = start(o), rend = c.stage.render;
    c.stage.render = function (dt, now) { rend(dt, now); if (wantShot && dt > 0 && !c.paused && !(gate && gate.amount > 0.1)) { wantShot = null; snap(c.stage.renderer.domElement); } };
    c.universe = U; return c;
  };
  /* quiet worlds: take the picture right after the game's own frame, while it is still in the canvas */
  U.snap = function () { if (ctx && quiet) requestAnimationFrame(function () { snap(ctx.stage.renderer.domElement); }); };
  U.join = function (c, o) { if (!quiet || ctx) return; host = o || {}; here = U.canon(K.world.id); if (U.WORLDS[here]) ready(c); };
  function ready(c) {
    ctx = c; shotAt = 14; if (!quiet) body(prev); var first = T.arrive(here, !!from), w = U.world(here);
    if (!quiet) { if (wantStanding) stand(); if (wantHall) buildHall(); }
    if (!quiet && from && from.from && U.WORLDS[from.from]) {     // the door you came through, closing behind you
      ctx.camera.getWorldDirection(dir).setY(0).normalize(); var p = prev.clone().addScaledVector(dir, -3.2), g = hits(p.clone().add(new THREE.Vector3(0, 3, 0)), up.clone().negate(), 20);
      gate = OASIS.Gateway(ctx.scene, { to: from.from, radius: 1.75 }).place(p.x, g ? g.point.y : prev.y - 1.7, p.z, Math.atan2(dir.x, dir.z)).open(); gate.arrival = true; gate.life = 7;
    }
    var greeted = false;
    U.greet = function () {
      if (greeted || asleep()) return; greeted = true; var ev = U.world(here).event;
      if (quiet && from && U.WORLDS[from.from] && Date.now() - from.at < 180000) notice({ t: 'You have come from ' + U.WORLDS[from.from].name, x: 'The door closed behind you without a sound.', hue: U.WORLDS[from.from].hue, ms: 6000 });
      if (ev) notice({ t: ev.title, x: ev.text, hue: U.WORLDS[here].hue, ms: 9000, k: host.rite ? host.rite(ev) : '', plain: 1 });
      else if (first) notice({ t: 'You are being remembered', x: 'What you do here now follows you into every other world.', k: 'Open the Atlas', ms: 8000 });
      else notice({ t: U.WORLDS[here].name + ' is ' + w.mood, x: (U.residents(here)[0] ? U.residents(here)[0].name + ' ' + U.residents(here)[0].line + '.' : ''), ms: 6000 });
      var h = T.hold(here); if (h && h.owned && h.pressed) notice({ t: h.name + ' is pressed', x: 'One good deed here will steady it.', hue: '#ff8a7a', ms: 8000 });
    };
    setTimeout(U.greet, 7000);
  }
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyO' || e.altKey || e.ctrlKey || e.metaKey || e.repeat || !ctx || !OASIS.shell || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) || ctx.hud.choicesOpen() || (host.busy && host.busy())) return;
    e.preventDefault(); if (ctx.pause && ctx.pause.open) ctx.pause.close(); OASIS.shell.toggle('atlas');
  });
})(window.OASIS);
