/* =====================================================================================
   DIGITAL WILDS · Field Guide (B) and Map (M).

   Research: every species you sight, track, carve or hunt earns research points.
     1 pt  sighted   name, land, role
     3 pts studied   habits, diet, temper, and (monsters) the elemental weakness
     6 pts mastered  everything, plus what it drops
   Monsters you have hunted count as mastered. The guide renders a live 3D portrait of each
   species with the same body and animation code the world uses.

   The map shows the lands you have walked, the camps you have found (click one to fast
   travel), your Skiprunner, monsters you have spotted or tracked, and your contract area.
   ===================================================================================== */
(function () {
  var newQ = [], newT = null;
  'use strict';
  var K = OASIS.Kit, DW = window.DW, U = OASIS.util;

  DW.Guide = function (o) {
    var ctx = o.ctx, save = o.save, eco = o.eco, hunter = o.hunter, mon = o.mon;
    var G = {}, openWhat = null, root = null, sel = null, tab = 'all', mapDirty = true, mapT = 0;
    var TOTAL = DW.SPECIES.length;

    /* ---------------------------------------------------------------- research */
    function rec(sp) { return save.guide[sp.id] || null; }
    G.level = function (sp) { var r = rec(sp); if (!r) return 0; if (sp.role === 'monster' && save.hunted[sp.id]) return 3; return r.p >= 6 ? 3 : r.p >= 3 ? 2 : 1; };
    G.count = function () { return Object.keys(save.guide).length; };
    function add(sp, n, quiet) {
      var r = rec(sp), before = G.level(sp), isNew = !r;
      if (!r) r = save.guide[sp.id] = { p: 0, t: Date.now() };
      r.p = Math.min(10, r.p + n);
      var after = G.level(sp);
      if (isNew) {
        var big = sp.role === 'monster' || sp.role === 'titan';
        if (!quiet) {   // batch sightings that land together into one line, so a herd-rich valley doesn't bury the screen in toasts
          newQ.push(sp.name);
          if (!newT) newT = setTimeout(function () { var q = newQ; newQ = []; newT = null; var txt = q.length === 1 ? U.esc(q[0]) : q.length === 2 ? U.esc(q[0]) + ' and ' + U.esc(q[1]) : U.esc(q[0]) + ', ' + U.esc(q[1]) + ' and ' + (q.length - 2) + ' more'; (DW.toast || ctx.hud.toast.bind(ctx.hud))('<b>New species</b> · ' + txt + ' · Field Guide <kbd>B</kbd>', 'good'); }, 1200);
        }
        K.oc.earn(big ? 8 : 2, 'Field Guide: ' + sp.name, 'see-' + sp.id);
        var c = G.count(); if (c % 10 === 0) K.oc.earn(15, 'Discovered ' + c + ' species', 'disc-' + c);
        if (c === TOTAL) K.oc.earn(200, 'Completed the Field Guide', 'disc-all');
      } else if (after > before && after >= 2) (DW.toast || ctx.hud.toast.bind(ctx.hud))('Field Guide: <b>' + U.esc(sp.name) + '</b> ' + (after === 2 ? 'studied' : 'mastered') + (sp.role === 'monster' && after === 2 ? ' · weakness revealed' : ''), 'good');
      if (openWhat === 'book') renderBook();
      return isNew;
    }
    G.see = function (sp, quiet) { if (rec(sp)) return false; return add(sp, 1, quiet); };
    G.study = function (sp, n) { if (n > 0) add(sp, n); else G.see(sp); };
    G.hunt = function (sp) { add(sp, 4); };

    /* ---------------------------------------------------------------- overlay shell */
    function ensure() {
      if (root) return;
      root = document.createElement('div'); root.id = 'dw-guide';
      root.innerHTML = '<div class="gx"><header><nav><button data-v="book">FIELD GUIDE <kbd>B</kbd></button><button data-v="map">MAP <kbd>M</kbd></button></nav><span class="cnt"></span><button class="x" aria-label="Close">×</button></header>' +
        '<section class="book"><div class="tabs"></div><div class="body"><div class="list"></div><div class="detail"><canvas class="pv" width="420" height="300"></canvas><div class="info"></div></div></div></section>' +
        '<section class="map"><div class="mw"><canvas class="base" width="1024" height="1024"></canvas><canvas class="ov" width="700" height="700"></canvas></div><aside class="legend"></aside></section></div>';
      document.body.appendChild(root);
      root.querySelector('.x').onclick = G.close;
      root.querySelectorAll('nav button').forEach(function (b) { b.onclick = function () { show(b.dataset.v); }; });
      root.querySelector('.tabs').onclick = function (e) { var b = e.target.closest('button[data-t]'); if (b) { tab = b.dataset.t; renderBook(); } };
      root.querySelector('.list').onclick = function (e) { var b = e.target.closest('[data-id]'); if (b) { sel = b.dataset.id; renderBook(); } };
      root.querySelector('.ov').addEventListener('click', mapClick);
      root.querySelector('.ov').addEventListener('mousemove', mapHover);
      document.addEventListener('keydown', function (e) {
        if (!openWhat) return;
        if (e.code === 'KeyB') { e.preventDefault(); openWhat === 'book' ? G.close() : show('book'); }
        else if (e.code === 'KeyM') { e.preventDefault(); openWhat === 'map' ? G.close() : show('map'); }
      });
    }
    function show(v) {
      ensure(); openWhat = v; root.className = 'on v-' + v; ctx.setUI(true);
      root.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
      root.querySelector('.cnt').textContent = 'Discovered ' + G.count() + ' / ' + TOTAL + ' species · ' + Object.keys(save.camps).length + ' / ' + DW.camps.length + ' camps';
      if (v === 'book') renderBook(); else { if (mapDirty) drawBase(); drawOverlay(); }
    }
    G.openBook = function () { show('book'); };
    /* the terrain picture, shared with the HUD chart: { canvas, px per metre } */
    G.base = function () { ensure(); if (mapDirty || Object.keys(save.biomes).length !== (G._nb || 0)) drawBase(); return { canvas: root.querySelector('.base'), ppm: BS / (HALF * 2) }; };
    G.openMap = function () { show('map'); };
    G.close = function () { if (!openWhat) return; openWhat = null; root.className = ''; ctx.setUI(false); };
    G.isOpen = function () { return !!openWhat; };
    G.update = function (dt) {
      if (openWhat === 'map') { mapT -= dt; if (mapT <= 0) { mapT = 0.5; drawOverlay(); } }
      if (openWhat === 'book' && pv.on) pvFrame(dt);
    };

    /* ---------------------------------------------------------------- the book */
    var TABS = [['all', 'All'], ['monster', 'Monsters']].concat(DW.BIOMES.map(function (b, i) { return ['b' + i, b.name.split(' ')[0]]; }));
    function inTab(sp) { return tab === 'all' ? true : tab === 'monster' ? sp.role === 'monster' : sp.biomes.indexOf(+tab.slice(1)) >= 0; }
    function hex(c) { return '#' + ('00000' + (c >>> 0).toString(16)).slice(-6); }
    function renderBook() {
      if (!root) return;
      root.querySelector('.tabs').innerHTML = TABS.map(function (t) { var list = DW.SPECIES.filter(function (s) { return t[0] === 'all' || (t[0] === 'monster' ? s.role === 'monster' : s.biomes.indexOf(+t[0].slice(1)) >= 0); }), got = list.filter(function (s) { return rec(s); }).length; return '<button data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + ' <small>' + got + '/' + list.length + '</small></button>'; }).join('');
      var list = DW.SPECIES.filter(inTab);
      root.querySelector('.list').innerHTML = list.map(function (sp) {
        var L = G.level(sp), col = sp.colors ? hex(sp.colors[0]) : '#888', acc = sp.colors ? hex(sp.colors[2] != null ? sp.colors[2] : sp.colors[0]) : '#aaa';
        return '<div data-id="' + sp.id + '" class="e l' + L + (sel === sp.id ? ' sel' : '') + (sp.role === 'monster' ? ' mon' : '') + '"><i style="background:linear-gradient(135deg,' + col + ',' + acc + ')"></i><b>' + (L ? U.esc(sp.name) : '???') + '</b><small>' + (L ? DW.ROLE_NAMES[sp.role] : DW.BIOMES[sp.biomes[0]].name) + '</small><u>' + '●●●'.slice(0, L) + '<em>' + '●●●'.slice(L) + '</em></u></div>';
      }).join('');
      if (!sel || !inTab(DW.SP[sel])) sel = (list.filter(function (s) { return rec(s); })[0] || list[0] || {}).id;
      detail(DW.SP[sel]);
    }
    function detail(sp) {
      var box = root.querySelector('.info'); if (!sp) { box.innerHTML = ''; return; }
      var L = G.level(sp), r = rec(sp), E = DW.ELEMENTS, h = '';
      if (!L) { box.innerHTML = '<h3>???</h3><p class="dim">Not yet sighted. Lives in <b>' + DW.BIOMES[sp.biomes[0]].name + '</b>' + (sp.active === 'night' ? ', mostly at night' : '') + '.</p>'; pvShow(null); return; }
      h += '<h3>' + U.esc(sp.name) + '</h3><div class="tags"><span>' + DW.ROLE_NAMES[sp.role] + '</span><span>' + sp.family + ' family</span>' + sp.biomes.map(function (b) { return '<span>' + DW.BIOMES[b].name + '</span>'; }).join('') + (sp.apex ? '<span class="apx">APEX</span>' : '') + '</div>';
      h += '<div class="bar"><i style="width:' + Math.min(100, (r.p / 6) * 100) + '%"></i></div><p class="dim">Research ' + ['', 'sighted', 'studied', 'mastered'][L] + (L < 3 ? ' · ' + (sp.role === 'monster' ? 'study its tracks, carve it or hunt it' : 'watch it, carve it') + ' to learn more' : '') + '</p>';
      try { var PR = DW.progress && DW.progress.research && DW.progress.research(sp.id); if (PR) { var pips = ''; for (var pi = 1; pi <= 5; pi++) pips += '<span style="display:inline-block;width:9px;height:9px;margin-left:3px;border-radius:2px;background:' + (PR.level >= pi ? '#f0c27c' : 'rgba(255,255,255,.14)') + '"></span>'; h += '<p class="dim">Field research ' + PR.level + '/5' + pips + ' · ' + PR.points + (PR.next ? '/' + PR.next : '') + ' pts' + (PR.unlocked && PR.unlocked.length ? ' · ' + U.esc(PR.unlocked.join(' · ')) : '') + '</p>'; } } catch (e) { }
      if (L >= 2) {
        h += '<p>' + U.esc(sp.blurb || '') + '</p><dl><dt>Diet</dt><dd>' + U.esc(sp.diet || 'Unknown') + '</dd><dt>Temper</dt><dd>' + U.esc(sp.temper || (sp.role === 'monster' ? 'aggressive' : 'docile')) + '</dd><dt>Size</dt><dd>' + sizeLabel(sp) + '</dd>' + (sp.active === 'night' ? '<dt>Active</dt><dd>at night</dd>' : '');
        if (sp.role === 'monster') h += '<dt>Rank</dt><dd>' + new Array((sp.rank || 2) + 1).join('★') + '</dd><dt>Element</dt><dd style="color:' + E[sp.element || 'none'].color + '">' + E[sp.element || 'none'].name + '</dd><dt>Weak to</dt><dd style="color:' + E[sp.weak || 'none'].color + '">' + E[sp.weak || 'none'].name + '</dd><dt>Hunted</dt><dd>' + (save.hunted[sp.id] || 0) + '</dd>';
        h += '</dl>';
      } else h += '<p class="dim">Habits unknown.</p>';
      if (L >= 3) h += '<p class="dim">Carve for: ' + ((sp.drops || []).filter(function (d) { return o.mats[d]; }).map(function (d) { return o.mats[d]; }).concat(sp.role === 'monster' ? ['Monster Hide', sp.element !== 'none' ? o.mats[sp.element] : null, sp.apex ? 'Apex Shard' : null] : []).filter(Boolean).join(', ') || 'nothing') + '</p>';
      box.innerHTML = h;
      pvShow(sp);
    }
    function sizeLabel(sp) { var s = (sp.size || 1) * (sp.len || 1); return s < 0.8 ? 'tiny' : s < 2.5 ? 'small' : s < 5 ? 'large' : s < 12 ? 'huge' : 'colossal'; }

    /* ---------------------------------------------------------------- live 3D portrait */
    var pv = { on: false };
    function pvInit() {
      if (pv.r || pv.failed) return;
      try {
        var cv = root.querySelector('.pv');
        pv.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); pv.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); pv.r.setSize(420, 300, false);
        pv.r.outputEncoding = THREE.sRGBEncoding; pv.r.toneMapping = THREE.ACESFilmicToneMapping; pv.r.toneMappingExposure = 1.1;
        pv.scene = new THREE.Scene(); pv.cam = new THREE.PerspectiveCamera(32, 420 / 300, 0.05, 400);
        pv.scene.add(new THREE.HemisphereLight(0xfff0e0, 0x3a2e28, 0.9));
        var d = new THREE.DirectionalLight(0xffe8d0, 1.6); d.position.set(3, 5, 4); pv.scene.add(d);
        var r2 = new THREE.DirectionalLight(0x9ad8ff, 0.7); r2.position.set(-4, 2, -3); pv.scene.add(r2);
        var g = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })); g.rotation.x = -Math.PI / 2; pv.scene.add(g); pv.shadow = g;
        pv.pools = {}; pv.t = 0;
      } catch (e) { pv.failed = true; }
    }
    function pvShow(sp) {
      pvInit(); var cv = root.querySelector('.pv');
      if (pv.failed || !sp || sp.plan === 'special') { pv.on = false; cv.style.opacity = sp && sp.plan === 'special' ? 0 : 0.0; if (pv.r) pv.r.clear(); return; }
      cv.style.opacity = 1;
      Object.keys(pv.pools).forEach(function (k) { pv.pools[k].mesh.visible = false; });
      if (!pv.pools[sp.id]) pv.pools[sp.id] = DW.Creatures.pool(pv.scene, sp, 1);
      var P = pv.pools[sp.id]; P.mesh.visible = true; pv.sp = sp; pv.P = P; pv.on = true; pv.yaw = 0.7;
      var b = DW.Creatures.build(sp), s = sp.size || 1, hgt = Math.max(0.3, b.height * s), len = 0;
      b.cols.forEach(function (c) { len = Math.max(len, Math.abs(c.z) + c.r); }); len *= s;
      var R = Math.max(hgt, len * 1.1, 0.5); pv.R = R; pv.hgt = hgt;
      pv.lift = sp.role === 'school' ? hgt * 0.6 : sp.role === 'drift' || sp.role === 'swarm' ? hgt * 0.4 : 0;
      pv.shadow.scale.setScalar(R * 0.9);
      pvFrame(0);
    }
    function pvFrame(dt) {
      if (!pv.on || !pv.r) return;
      pv.t += dt; pv.yaw += dt * 0.35;
      var sp = pv.sp, s = sp.size || 1, R = pv.R, flying = sp.role === 'flock' || sp.role === 'drift' || sp.role === 'swarm';
      pv.P.begin();
      pv.P.put({ pos: new THREE.Vector3(0, pv.lift, 0), yaw: pv.yaw, pitch: 0, roll: 0, scale: s, phase: pv.t * (flying ? 6 : sp.plan === 'serpent' || sp.plan === 'fish' ? 2.5 : 3), gait: flying ? 0 : sp.plan === 'floater' ? 0 : 0.35, look: Math.sin(pv.t * 0.6) * 0.25, jaw: Math.max(0, Math.sin(pv.t * 0.9)) * 0.4, flash: 0, brk: 0, turn: 0, wing: flying ? 1 : 0, tint: 1, lift: 0 });
      pv.P.end(pv.t);
      pv.cam.position.set(R * 1.45, pv.hgt * 0.8 + R * 0.35, R * 1.75); pv.cam.lookAt(0, pv.hgt * 0.45 + pv.lift, 0);
      pv.r.render(pv.scene, pv.cam);
    }

    /* ---------------------------------------------------------------- the map */
    var HALF = 1400, MS = 700, BS = 1024;
    function w2m(x, z) { return [(x + HALF) / (HALF * 2) * MS, (z + HALF) / (HALF * 2) * MS]; }
    function m2w(px, pz) { return [px / MS * HALF * 2 - HALF, pz / MS * HALF * 2 - HALF]; }
    function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
    function drawBase() {
      mapDirty = false;
      var cv = root.querySelector('.base'), g = cv.getContext('2d'), img = g.createImageData(BS, BS), d = img.data, cols = DW.BIOMES.map(function (b) { return rgb(b.map); }), sc = BS / MS;
      G._nb = Object.keys(save.biomes).length;
      var known = DW.BIOMES.map(function (b) { return !!save.biomes[b.id]; });
      for (var j = 0; j < BS; j++) for (var i = 0; i < BS; i++) {
        var w = m2w((i + 0.5) / sc, (j + 0.5) / sc), x = w[0], z = w[1], h = DW.height(x, z), bi = DW.biomeAt(x, z), c = cols[bi];
        var hx = DW.height(x + 4, z) - DW.height(x - 4, z), hz = DW.height(x, z + 4) - DW.height(x, z - 4);
        var shade = Math.max(0.35, Math.min(1.35, 0.95 - (hx * 0.7 + hz * 0.5) * 0.06 + h * 0.0012));
        var r = c[0] * shade, gg = c[1] * shade, b = c[2] * shade;
        if (h < DW.WATER) { var dd = Math.min(1, (DW.WATER - h) / 8); r = 40 - dd * 20; gg = 90 - dd * 30; b = 120 - dd * 20; }
        var lv = DW.lava(x, z); if (lv > 0.05) { r = r + (255 - r) * lv; gg = gg + (110 - gg) * lv; b = b * (1 - lv); }
        if (!DW.inBounds(x, z)) { r *= 0.45; gg *= 0.45; b *= 0.5; }
        if (!known[bi]) { var v = (r + gg + b) / 3 * 0.32; r = v * 0.9; gg = v * 0.95; b = v * 1.15; if ((i + j) % 13 === 0) { r += 14; gg += 14; b += 18; } }
        var k = (j * BS + i) * 4; d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.font = '600 ' + Math.round(13 * sc) + 'px "Space Grotesk", sans-serif'; g.textAlign = 'center';
      DW.BIOMES.forEach(function (b) { var p = w2m(b.c[0] * 0.92, b.c[1] * 0.92 + (b.c[1] === 0 && b.c[0] === 0 ? 120 : 0)); p[0] *= sc; p[1] *= sc; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(save.biomes[b.id] ? b.name.toUpperCase() : '? ? ?', p[0] + 1, p[1] + 1); g.fillStyle = save.biomes[b.id] ? 'rgba(255,245,230,.9)' : 'rgba(200,200,220,.45)'; g.fillText(save.biomes[b.id] ? b.name.toUpperCase() : '? ? ?', p[0], p[1]); });
    }
    var marks = [];
    function drawOverlay() {
      var cv = root.querySelector('.ov'), g = cv.getContext('2d'); g.clearRect(0, 0, MS, MS); marks = [];
      if (Object.keys(save.biomes).length !== (G._nb || 0)) drawBase();
      // contract area
      if (save.contract) { var cm = eco.monsterBySp(save.contract.id); if (cm) { var cp = w2m(cm.home.x, cm.home.z); g.strokeStyle = 'rgba(255,211,110,.9)'; g.setLineDash([6, 5]); g.lineWidth = 2; g.beginPath(); g.arc(cp[0], cp[1], 38, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(255,211,110,.12)'; g.fill(); label(g, cp[0], cp[1] - 44, 'CONTRACT · ' + cm.sp.name.toUpperCase(), '#ffd36e'); } }
      // titans you have seen
      eco.titans.forEach(function (a) { if (!rec(a.sp)) return; var p = w2m(a.pos.x, a.pos.z); dot(g, p, 6, '#e8dcc4'); label(g, p[0], p[1] - 10, a.sp.name, '#e8dcc4'); });
      // monsters: spotted nearby, tracked, or the Vharkhal when seen
      eco.monsters.forEach(function (m) { if (m.dormant || !m.alive || !(m.tracked > 0 || (m.spotted && m.pos.distanceTo(hunter.pos) < 400))) return; var p = w2m(m.pos.x, m.pos.z); dot(g, p, 6, DW.ELEMENTS[m.sp.element].color, true); label(g, p[0], p[1] - 11, m.sp.name, '#ffd2a8'); });
      if (o.mapExtras) o.mapExtras(g, w2m, MS / (HALF * 2), MS, MS);
      // camps
      DW.camps.forEach(function (c) {
        var p = w2m(c.x, c.z), got = !!save.camps[c.id];
        g.fillStyle = got ? '#7df9ff' : 'rgba(255,255,255,.25)'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(p[0], p[1] - 9); g.lineTo(p[0] + 8, p[1] + 6); g.lineTo(p[0] - 8, p[1] + 6); g.closePath(); g.stroke(); g.fill();
        if (got) { label(g, p[0], p[1] + 20, c.name, '#bff6ff'); marks.push({ x: p[0], y: p[1], camp: c }); }
      });
      // you + Skiprunner
      var bp = o.bird; var hp = w2m(hunter.pos.x, hunter.pos.z), yaw = hunter.yaw || 0;
      g.save(); g.translate(hp[0], hp[1]); g.rotate(-yaw + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.stroke(); g.fill(); g.restore();
      var legend = root.querySelector('.legend');
      legend.innerHTML = '<h4>' + (DW.BIOMES[DW.biomeAt(hunter.pos.x, hunter.pos.z)].name) + '</h4><p>' + DW.time.label() + ' · ' + DW.weather.phase + '</p>' +
        '<ul><li><i class="c"></i>Camp (click to fast travel)</li><li><i class="v"></i>Vharkhal search area: study its tracks to shrink it</li><li><i class="b"></i>Roar bearing: where you heard it</li><li><i class="m"></i>Monster you have spotted or tracked</li><li><i class="k"></i>Contract area</li><li><i class="p"></i>You</li></ul>' +
        '<p class="dim">' + (o.vhText ? o.vhText() : '') + '</p><p class="dim">Lands you have not walked stay dark. Nothing is marked until you have seen it, heard it or read its tracks.</p><p class="hov"></p>';
    }
    function dot(g, p, r, col, ring) { g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke(); g.fill(); if (ring) { g.strokeStyle = col; g.globalAlpha = 0.5; g.beginPath(); g.arc(p[0], p[1], r + 5 + Math.sin(Date.now() / 200) * 2, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    function label(g, x, y, t, col) { g.font = '600 11px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(t, x + 1, y + 1); g.fillStyle = col; g.fillText(t, x, y); }
    function evPos(e) { var cv = e.currentTarget, r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * MS, (e.clientY - r.top) / r.height * MS]; }
    function campAt(e) { var p = evPos(e), best = null; marks.forEach(function (m) { if (Math.hypot(m.x - p[0], m.y - p[1]) < 16) best = m.camp; }); return best; }
    function mapHover(e) { var c = campAt(e); e.currentTarget.style.cursor = c ? 'pointer' : 'default'; var h = root.querySelector('.hov'); if (h) h.innerHTML = c ? 'Fast travel to <b>' + c.name + '</b>' : ''; }
    function mapClick(e) { var c = campAt(e); if (c && o.travel(c)) G.close(); }
    return G;
  };
})();
