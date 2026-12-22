/* =====================================================================================
   THE LAND OF THE GODS · interface. Quiet by default: the world is the star.

   Always on screen (small, at the edges): the objective, Path-to-the-Trishul progress,
   health and tejas, the weapon in hand and the astra ready on F, a compass.
   On demand: M map (click a territory for details and fast travel), Tab armoury,
   H royal court (dynasty, kingdom, army), J chronicle (quests). Popups explain every
   new control and event once and wait for the player.
   ===================================================================================== */
(function () {
  'use strict';
  var LG = window.LG, K = OASIS.Kit, esc = OASIS.util.esc;
  var UI = LG.UI = {};
  var root, els = {}, game = null, openPanel = null;

  function h(tag, cls, html, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; (parent || root).appendChild(e); return e; }

  UI.init = function (g) {
    game = g;
    root = h('div', 'lg-ui', null, document.body);
    els.obj = h('div', 'lg-obj', '<small></small><b></b><span></span>');
    els.prog = h('div', 'lg-prog', '<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="bg"/><circle cx="22" cy="22" r="19" class="fg"/></svg><div><small>path to the trishul</small><b>0%</b></div>');
    els.vit = h('div', 'lg-vit', '<div class="who"><b></b><small></small></div><div class="bar hp"><i></i><u></u></div><div class="bar tj"><i></i></div>');
    els.wep = h('div', 'lg-wep', '<div class="main"><img alt=""><div><small></small><b></b></div></div><div class="astra"><kbd>F</kbd><img alt=""><div><small></small><b></b></div></div><div class="slots"></div>');
    els.boss = h('div', 'lg-boss', '<small></small><div><i></i><u></u></div>');
    els.battle = h('div', 'lg-battle', '<div class="side a"><b></b><small>your army</small></div><div class="vs">⚔</div><div class="side f"><b></b><small>enemy</small></div>');
    els.ret = h('div', 'lg-ret', '');
    els.cross = h('div', 'lg-cross', '');
    els.nums = h('div', 'lg-nums', '');
    els.combo = h('div', 'lg-combo', '<b></b><small>hits</small>');
    els.banner = h('div', 'lg-banner', '<small></small><b></b><span></span>');
    els.pop = h('div', 'lg-pop', '');
    els.panel = h('div', 'lg-panel', '');
    els.keys = h('div', 'lg-keys', '<span><kbd>M</kbd>map</span><span><kbd>Tab</kbd>armoury</span><span><kbd>H</kbd>court</span><span><kbd>J</kbd>chronicle</span>');
    els.panel.addEventListener('click', onPanelClick);
  };
  UI.show = function (on) { root.classList.toggle('on', on); };

  /* ---------------------------------------------------------------- HUD bits */
  var last = {};
  function setOnce(key, v, fn) { if (last[key] === v) return; last[key] = v; fn(v); }
  UI.objective = function (chapter, text, dist) {
    setOnce('objc', chapter, function () { els.obj.querySelector('small').textContent = chapter || ''; });
    setOnce('objt', text, function () { els.obj.querySelector('b').textContent = text || ''; els.obj.classList.toggle('on', !!text); els.obj.classList.remove('pulse'); void els.obj.offsetWidth; els.obj.classList.add('pulse'); });
    setOnce('objd', dist == null ? '' : Math.round(dist / 5) * 5, function (v) { els.obj.querySelector('span').textContent = v === '' ? '' : v + ' m'; });
  };
  UI.progress = function (p) {
    setOnce('prog', Math.round(p * 100), function (v) { els.prog.querySelector('b').textContent = v + '%'; els.prog.querySelector('.fg').style.strokeDashoffset = (119.4 * (1 - v / 100)).toFixed(1); });
  };
  UI.vitals = function (name, title, hp, hpMax, tj, tjMax) {
    setOnce('who', name + title, function () { els.vit.querySelector('.who b').textContent = name; els.vit.querySelector('.who small').textContent = title; });
    els.vit.querySelector('.hp i').style.transform = 'scaleX(' + Math.max(0, hp / hpMax).toFixed(3) + ')';
    var g = els.vit.querySelector('.hp u'); last.ghost = Math.max(hp / hpMax, (last.ghost || 1) - 0.006); g.style.transform = 'scaleX(' + last.ghost.toFixed(3) + ')';
    els.vit.querySelector('.tj i').style.transform = 'scaleX(' + Math.max(0, tj / tjMax).toFixed(3) + ')';
    els.vit.classList.toggle('low', hp / hpMax < 0.3);
  };
  UI.weapon = function (id, astra, tejas, slots) {
    setOnce('wep', id, function () { var w = LG.WEAPONS[id]; if (!w) return; els.wep.querySelector('.main img').src = LG.weaponIcon(id); els.wep.querySelector('.main small').textContent = LG.RARITY[w.rar].name + ' · ' + w.god; els.wep.querySelector('.main small').style.color = LG.RARITY[w.rar].color; els.wep.querySelector('.main b').textContent = w.name; els.wep.classList.remove('swap'); void els.wep.offsetWidth; els.wep.classList.add('swap'); });
    setOnce('ast', astra, function () { var a = els.wep.querySelector('.astra'); if (!astra) { a.style.display = 'none'; return; } a.style.display = ''; var w = LG.WEAPONS[astra]; a.querySelector('img').src = LG.weaponIcon(astra); a.querySelector('b').textContent = w.name; a.querySelector('small').textContent = (w.cost || 40) + ' tejas'; });
    if (astra) els.wep.querySelector('.astra').classList.toggle('ready', tejas >= (LG.WEAPONS[astra].cost || 40));
    setOnce('slots', (slots || []).join(','), function () { els.wep.querySelector('.slots').innerHTML = (slots || []).map(function (s, i) { return s ? '<span class="' + (s === id ? 'on' : '') + '"><kbd>' + (i + 1) + '</kbd><img src="' + LG.weaponIcon(s) + '" alt=""></span>' : ''; }).join(''); });
    els.wep.querySelectorAll('.slots span').forEach(function (e, i) { e.classList.toggle('on', slots[i] === id); });
  };
  UI.boss = function (name, frac) {
    els.boss.classList.toggle('on', name != null);
    if (name == null) return;
    setOnce('bossn', name, function () { els.boss.querySelector('small').textContent = name; });
    els.boss.querySelector('i').style.transform = 'scaleX(' + Math.max(0, frac).toFixed(3) + ')';
    last.bg = Math.max(frac, (last.bg || 1) - 0.004); els.boss.querySelector('u').style.transform = 'scaleX(' + last.bg.toFixed(3) + ')';
  };
  UI.battle = function (a, f) { els.battle.classList.toggle('on', a != null); if (a == null) return; els.battle.querySelector('.a b').textContent = a; els.battle.querySelector('.f b').textContent = f; };
  UI.reticle = function (x, y, on, boss) { els.ret.style.display = on ? 'block' : 'none'; if (on) els.ret.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)'; els.ret.classList.toggle('boss', !!boss); };
  UI.cross = function (on) { els.cross.style.display = on ? 'block' : 'none'; };
  UI.keys = function (on) { els.keys.classList.toggle('on', on); };
  var comboT = 0;
  UI.combo = function (n) { if (n < 3) { els.combo.classList.remove('on'); return; } els.combo.querySelector('b').textContent = n; els.combo.classList.add('on'); els.combo.classList.remove('bump'); void els.combo.offsetWidth; els.combo.classList.add('bump'); };
  UI.num = function (x, y, n, kind) {
    var e = document.createElement('div'); e.className = 'n ' + (kind || ''); e.textContent = typeof n === 'number' ? Math.round(n) : n;
    e.style.left = x + 'px'; e.style.top = y + 'px'; els.nums.appendChild(e); setTimeout(function () { e.remove(); }, 900);
  };
  /* a cinematic banner: chapter titles, territory conquered, weapon acquired */
  var bannerT = 0;
  UI.banner = function (small, big, sub, ms, cls) {
    var b = els.banner; b.className = 'lg-banner ' + (cls || ''); b.querySelector('small').textContent = small || ''; b.querySelector('b').textContent = big || ''; b.querySelector('span').textContent = sub || '';
    void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(function () { b.classList.remove('on'); }, ms || 4200);
  };

  /* ---------------------------------------------------------------- popups (instructions) */
  var popQ = [], popOpen = false;
  UI.popup = function (title, html, cb, o) {
    popQ.push({ title: title, html: html, cb: cb, o: o || {} });
    if (!popOpen) nextPop();
  };
  function nextPop() {
    var p = popQ.shift(); if (!p) { popOpen = false; els.pop.classList.remove('on'); if (game) game.setUI(false, 'pop'); return; }
    popOpen = true; if (game) game.setUI(true, 'pop');
    els.pop.innerHTML = '<div class="card ' + (p.o.cls || '') + '"><small>' + esc(p.o.kicker || 'guidance') + '</small><h3>' + esc(p.title) + '</h3><div class="body">' + p.html + '</div><button class="go">' + esc(p.o.button || 'Continue') + ' <kbd>Enter</kbd></button></div>';
    els.pop.classList.add('on');
    // once only: the card stays in the page while it fades, and a second click must not run its action again (it started fights twice)
    var fired = false, done = function () { if (fired) return; fired = true; window.removeEventListener('keydown', key, true); K.audio.ui(); var cb = p.cb; nextPop(); if (cb) cb(); };
    var key = function (e) { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); done(); } };
    setTimeout(function () { window.addEventListener('keydown', key, true); }, 250);
    els.pop.querySelector('.go').onclick = done;
  }
  UI.popOpen = function () { return popOpen; };
  UI.keyHints = function (list) { return '<div class="kh">' + list.map(function (k) { return '<span><kbd>' + k[0] + '</kbd>' + esc(k[1]) + '</span>'; }).join('') + '</div>'; };

  /* ---------------------------------------------------------------- character creation */
  UI.creation = function (save, cb) {
    var el = h('div', 'lg-create', null, document.body);
    var sel = save && save.gender ? save.gender : 'm';
    el.innerHTML =
      '<div class="brand"><small>an oasis world</small><h1>The Land of the Gods</h1><p>Born of Indra. Devoted to Shiva. Destined for the Trishul.</p></div>' +
      (save && save.name ? '<div class="cont"><button class="btn hi" data-a="continue">Continue as ' + esc(save.name) + ' <small>' + esc(LG.p('King') === 'King' && save.gender === 'f' ? 'Queen' : save.gender === 'f' ? 'Queen' : 'King') + ' · ' + Math.round((save.progress || 0) * 100) + '%</small></button><button class="btn ghost" data-a="new">Begin a new life</button></div>' : '') +
      '<form class="who" ' + (save && save.name ? 'hidden' : '') + '><h2>Who will be born of Indra?</h2>' +
      '<label class="name"><span>Your name</span><input maxlength="18" placeholder="Type your name" autocomplete="off" spellcheck="false"></label>' +
      '<div class="pick"><button type="button" data-g="m" class="card"><b>The Great Demigod King</b><small>Son of Lord Indra and a mortal queen</small><p>Broad and thunder-strong, bare-chested under gold armour, a tall kirita crown and a cape of maroon silk.</p></button>' +
      '<button type="button" data-g="f" class="card"><b>The Great Demigod Queen</b><small>Daughter of Lord Indra and a mortal king</small><p>Swift and fierce, a gold breastplate over an emerald warrior saree, a jewelled tiara and a braid bound in gold.</p></button></div>' +
      '<p class="vow">Whichever you choose, you are the greatest devotee of Lord Shiva. Your story, your kingdom and your quest for the Trishul are the same.</p>' +
      '<button class="btn hi" type="submit">Begin <kbd>Enter</kbd></button><div class="err"></div></form>';
    var form = el.querySelector('form'), inp = el.querySelector('input');
    function pick(g) { sel = g; el.querySelectorAll('.card').forEach(function (c) { c.classList.toggle('on', c.dataset.g === g); }); if (cb.preview) cb.preview(g); K.audio.ui(); }
    el.querySelectorAll('.card').forEach(function (c) { c.addEventListener('click', function () { pick(c.dataset.g); }); });
    pick(sel);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      if (b.dataset.a === 'continue') { close(); cb.done({ cont: true }); }
      if (b.dataset.a === 'new') { el.querySelector('.cont').remove(); form.hidden = false; setTimeout(function () { inp.focus(); }, 50); if (cb.newLife) cb.newLife(); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = inp.value.trim().replace(/\s+/g, ' ');
      if (name.length < 2) { el.querySelector('.err').textContent = 'Please enter your name (at least two letters).'; inp.focus(); return; }
      close(); cb.done({ name: name.charAt(0).toUpperCase() + name.slice(1), gender: sel });
    });
    window.addEventListener('keydown', function kd(e) { if (!el.parentNode) { window.removeEventListener('keydown', kd); return; } if (e.target === inp) return; if (e.code === 'ArrowLeft') pick('m'); if (e.code === 'ArrowRight') pick('f'); });
    if (!(save && save.name)) setTimeout(function () { inp.focus(); }, 400);
    function close() { el.classList.add('out'); setTimeout(function () { el.remove(); }, 900); }
    requestAnimationFrame(function () { el.classList.add('on'); });
  };

  /* ---------------------------------------------------------------- panels: map, armoury, court, chronicle */
  UI.isOpen = function () { return openPanel; };
  UI.close = function () { if (!openPanel) return; openPanel = null; els.panel.classList.remove('on'); game.setUI(false, 'panel'); };
  UI.open = function (which) {
    if (openPanel === which) { UI.close(); return; }
    openPanel = which; game.setUI(true, 'panel');
    render(); els.panel.classList.add('on'); K.audio.ui();
  };
  UI.refresh = function () { if (openPanel) render(); };
  function tabs() { return '<nav>' + [['map', 'Map', 'M'], ['inv', 'Armoury', 'Tab'], ['court', 'Royal Court', 'H'], ['journal', 'Chronicle', 'J']].map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (openPanel === t[0] ? 'on' : '') + '">' + t[1] + ' <kbd>' + t[2] + '</kbd></button>'; }).join('') + '<button data-a="close" class="x">✕ <kbd>Esc</kbd></button></nav>'; }
  var mapSel = null, invSel = null, courtTab = 'family';
  function render() {
    var s = game.state, html = tabs();
    if (openPanel === 'map') html += mapHTML(s);
    else if (openPanel === 'inv') html += invHTML(s);
    else if (openPanel === 'court') html += courtHTML(s);
    else html += journalHTML(s);
    els.panel.innerHTML = '<div class="box ' + openPanel + '">' + html + '</div>';
    if (openPanel === 'map') drawMap();
  }

  // ---- map
  var mapCanvas = null;
  function bakeMap() {
    var N = 512, c = document.createElement('canvas'); c.width = c.height = N; var g = c.getContext('2d'), img = g.createImageData(N, N), H = LG.HALF;
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var x = -H + (i + 0.5) / N * H * 2, z = -H + (j + 0.5) / N * H * 2, y = LG.height(x, z), w = LG.water(x, z);
      var hx = LG.height(x + 6, z) - LG.height(x - 6, z), hz = LG.height(x, z + 6) - LG.height(x, z - 6), shade = LG.clamp(0.82 - (hx + hz) * 0.035, 0.45, 1.25);
      var r, gg, b;
      if (w > -999 && w > y) { var d = LG.clamp((w - y) / 12, 0, 1); r = 70 - d * 30; gg = 130 - d * 40; b = 150 - d * 30; }
      else if (y > 200) { r = gg = b = 236; }
      else { var des = LG.smooth(430, 640, x) * LG.smooth(120, 300, z); r = 120 + des * 90 + y * 0.4; gg = 140 + des * 40 + y * 0.25; b = 90 + des * 10 + y * 0.3; if (Math.hypot(x - 940, z + 350) < 300) { r = gg = b = 70; } }
      if (LG.roadDist(x, z) < 4) { r = 210; gg = 180; b = 130; }
      var k = (j * N + i) * 4; img.data[k] = r * shade; img.data[k + 1] = gg * shade; img.data[k + 2] = b * shade; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // parchment wash
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(255,235,200,0.55)'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over';
    mapCanvas = c;
  }
  function mapHTML(s) {
    var R = mapSel ? LG.region(mapSel) : null, info = '';
    if (R) {
      var st = game.regionStatus(R.id);
      info = '<div class="info"><small style="color:' + R.color + '">' + esc(st.label) + '</small><h3>' + esc(R.name) + '</h3><p>' + esc(R.sub) + '</p>' + (st.detail ? '<p class="d">' + st.detail + '</p>' : '') +
        (st.travel ? '<button class="btn hi" data-travel="' + R.id + '">Travel here</button>' : '<p class="muted">Discover or conquer it to travel here.</p>') + '</div>';
    } else info = '<div class="info"><small>the realm of bhumi</small><h3>Your world</h3><p>Click any place on the map to learn about it. Gold banners are yours, red are hostile, white are sacred places.</p><div class="legend"><span><i class="own"></i>your lands</span><span><i class="foe"></i>hostile</span><span><i class="holy"></i>sacred</span><span><i class="you"></i>you</span><span><i class="goal"></i>objective</span></div></div>';
    return '<div class="mapwrap"><canvas width="760" height="760"></canvas>' + info + '</div>';
  }
  function drawMap() {
    if (!mapCanvas) bakeMap();
    var cv = els.panel.querySelector('canvas'), g = cv.getContext('2d'), W = cv.width, H = LG.HALF, s = game.state;
    g.drawImage(mapCanvas, 0, 0, W, W);
    var toM = function (x, z) { return [(x + H) / (H * 2) * W, (z + H) / (H * 2) * W]; };
    // roads glow
    LG.REGIONS.forEach(function (R) {
      var p = toM(R.x, R.z), st = game.regionStatus(R.id), col = st.owned ? '#ffc95a' : st.hostile ? '#ff5a4a' : '#ffffff';
      g.beginPath(); g.arc(p[0], p[1], R.r / (H * 2) * W, 0, Math.PI * 2); g.fillStyle = col + (st.owned ? '22' : '14'); g.fill(); g.strokeStyle = col + 'aa'; g.setLineDash([4, 5]); g.lineWidth = 1.4; g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(p[0], p[1], mapSel === R.id ? 9 : 6, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.strokeStyle = '#1a1208'; g.lineWidth = 2; g.stroke();
      g.font = '600 13px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(20,12,4,0.75)'; g.strokeText(R.name, p[0], p[1] - 13); g.fillStyle = '#fff6e4'; g.fillText(R.name, p[0], p[1] - 13);
    });
    // raiders who hold a place: a red burning mark with its name
    (game.threats ? game.threats() : []).forEach(function (t) {
      var q = toM(t.x, t.z), pr = 10 + Math.sin(performance.now() / 200) * 2;
      g.beginPath(); g.arc(q[0], q[1], pr, 0, Math.PI * 2); g.fillStyle = 'rgba(255,60,40,0.28)'; g.fill(); g.strokeStyle = '#ff4a30'; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.moveTo(q[0], q[1] - 6); g.lineTo(q[0] + 4, q[1] + 4); g.lineTo(q[0] - 4, q[1] + 4); g.closePath(); g.fillStyle = '#ff6a3a'; g.fill();
      g.font = '700 12px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(30,6,4,0.85)'; g.strokeText(t.label, q[0], q[1] + 22); g.fillStyle = '#ff9a7a'; g.fillText(t.label, q[0], q[1] + 22);
    });
    // objective
    var ob = game.objectivePos(); if (ob) { var q = toM(ob.x, ob.z); g.beginPath(); g.moveTo(q[0], q[1] - 14); g.lineTo(q[0] + 8, q[1] - 2); g.lineTo(q[0], q[1] + 2); g.lineTo(q[0] - 8, q[1] - 2); g.closePath(); g.fillStyle = '#7df9ff'; g.fill(); }
    // player arrow
    var pp = toM(game.player.pos.x, game.player.pos.z), yaw = game.player.yaw;
    g.save(); g.translate(pp[0], pp[1]); g.rotate(-yaw + Math.PI); g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); g.restore();
    cv.onclick = function (e) {
      var r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, mz = (e.clientY - r.top) / r.height * W, best = null, bd = 30;
      LG.REGIONS.forEach(function (R) { var p = toM(R.x, R.z), d = Math.hypot(p[0] - mx, p[1] - mz); if (d < bd) { bd = d; best = R.id; } });
      mapSel = best; render();
    };
  }
  // ---- armoury
  function invHTML(s) {
    var owned = s.weapons, sel = invSel && owned.indexOf(invSel) >= 0 ? invSel : s.main;
    var groups = {}; LG.WEAPON_LIST.forEach(function (w) { (groups[w.god] = groups[w.god] || []).push(w); });
    var list = Object.keys(groups).map(function (god) {
      return '<div class="grp"><small>' + esc(god) + '</small><div class="row">' + groups[god].map(function (w) {
        var has = owned.indexOf(w.id) >= 0, eq = s.main === w.id || s.astra === w.id || s.slots.indexOf(w.id) >= 0;
        return '<button class="it ' + (has ? 'has' : 'lock') + (sel === w.id ? ' sel' : '') + (eq ? ' eq' : '') + '" data-w="' + w.id + '" style="--rc:' + LG.RARITY[w.rar].color + '" title="' + esc(w.name) + '"><img src="' + LG.weaponIcon(w.id) + '" alt="">' + (has ? '' : '<i>?</i>') + '</button>';
      }).join('') + '</div></div>';
    }).join('');
    var w = LG.WEAPONS[sel], has = owned.indexOf(sel) >= 0, cl = LG.CLASSES[w.cls];
    var det = '<div class="det" style="--rc:' + LG.RARITY[w.rar].color + '"><small>' + LG.RARITY[w.rar].name + ' · ' + esc(cl.name) + ' · ' + esc(w.god) + '</small><h3>' + (has ? esc(w.name) : 'Undiscovered') + '</h3>' +
      '<img class="big" src="' + LG.weaponIcon(sel) + '" alt=""><p>' + (has ? esc(w.desc) : 'You have not yet earned this weapon.') + '</p>' +
      '<p class="pow"><b>Power</b> ' + esc(w.power) + '</p>' + (w.cost ? '<p class="pow"><b>Cost</b> ' + w.cost + ' tejas</p>' : '') + '<p class="pow"><b>Where</b> ' + esc(w.where) + '</p>' +
      (has ? (cl.invoked ? '<button class="btn hi" data-equip="astra" data-id="' + sel + '">' + (s.astra === sel ? 'Ready on F' : 'Ready this astra (F)') + '</button>' : cl.tool ? '<p class="muted">Always ready: press G.</p>' : '<button class="btn hi" data-equip="main" data-id="' + sel + '">' + (s.main === sel ? 'In your hand' : 'Take in hand') + '</button><div class="slotset">' + [0, 1, 2, 3].map(function (i) { return '<button class="btn sm" data-slot="' + i + '" data-id="' + sel + '">Slot ' + (i + 1) + '</button>'; }).join('') + '</div>') : '') + '</div>';
    return '<div class="invwrap"><div class="list"><div class="count">' + owned.length + ' of ' + LG.WEAPON_LIST.length + ' divine weapons</div>' + list + '</div>' + det + '</div>';
  }
  // ---- court
  function courtHTML(s) {
    var t = '<div class="ctabs">' + [['family', 'Dynasty'], ['realm', 'Kingdom'], ['army', 'Army'], ['prison', 'Dungeon']].map(function (x) { return '<button data-ct="' + x[0] + '" class="' + (courtTab === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var body = '';
    if (courtTab === 'family') {
      var sp = s.spouses.map(function (p) { return '<div class="pc"><b>' + esc(p.name) + '</b><small>' + esc(p.title) + ' · of ' + esc(p.house) + '</small></div>'; }).join('') || '<p class="muted">You are not yet married. Alliances are offered after conquests, or seek one below.</p>';
      var kids = s.children.map(function (c, i) { var age = s.day - c.born; return '<div class="pc ' + (s.heir === c.id ? 'heir' : '') + '"><b>' + esc(c.name) + (s.heir === c.id ? ' · Heir' : '') + '</b><small>' + (c.g === 'f' ? 'Princess' : 'Prince') + ' · age ' + age + (c.gov ? ' · Governor of ' + esc(LG.region(c.gov).name) : '') + '</small><div class="acts">' + (s.heir !== c.id ? '<button class="btn sm" data-heir="' + c.id + '">Name heir</button>' : '') + (age >= 16 && !c.gov ? '<button class="btn sm" data-gov="' + c.id + '">Appoint governor</button>' : '') + '</div></div>'; }).join('') || '<p class="muted">No children yet. Rest in the palace (E at the royal chamber) to let the seasons turn.</p>';
      var offers = game.marriageOffers().map(function (o, i) { return '<div class="pc offer"><b>' + esc(o.name) + '</b><small>' + esc(o.title) + ' of ' + esc(o.house) + ' · ' + esc(o.gift) + '</small><button class="btn sm hi" data-wed="' + i + '">Accept alliance</button></div>'; }).join('');
      body = '<div class="cols"><div><h4>' + (LG.hero.gender === 'f' ? 'Consorts' : 'Queens') + '</h4>' + sp + (offers ? '<h4>Alliances offered</h4>' + offers : '') + '</div><div><h4>Children and heirs</h4>' + kids + '</div></div><p class="muted">The House of ' + esc(LG.hero.name) + ' · Year ' + s.day + ' of your reign</p>';
    } else if (courtTab === 'realm') {
      var terr = LG.REGIONS.filter(function (r) { return r.kind === 'territory'; }).map(function (r) { var st = game.regionStatus(r.id); return '<div class="pc ' + (st.owned ? 'own' : 'foe') + '"><b>' + esc(r.name) + '</b><small>' + esc(st.label) + (st.owned ? ' · +' + game.tributeOf(r.id) + ' suvarna a year' : ' · strength ' + r.power) + '</small></div>'; }).join('');
      var bld = Object.keys(game.BUILDINGS).map(function (k) { var b = game.BUILDINGS[k], lv = s.build[k], cost = b.cost * (lv + 1); return '<div class="pc"><b>' + esc(b.name) + ' · level ' + lv + '</b><small>' + esc(b.desc) + '</small>' + (lv < 5 ? '<button class="btn sm" data-build="' + k + '">Build up · ' + cost + ' suvarna</button>' : '<small>Complete</small>') + '</div>'; }).join('');
      body = '<div class="stats"><span><b>' + s.gold + '</b>suvarna</span><span><b>' + Math.round(s.prosperity) + '</b>prosperity</span><span><b>' + Math.round(s.dharma) + '</b>dharma</span><span><b>' + game.income() + '</b>a year</span></div><div class="cols"><div><h4>Territories</h4>' + terr + '</div><div><h4>Vajrapuri</h4>' + bld + '</div></div>';
    } else if (courtTab === 'army') {
      var cap = game.armyCap();
      body = '<div class="stats"><span><b>' + s.army + '</b>soldiers</span><span><b>' + cap + '</b>barracks hold</span><span><b>' + s.gold + '</b>suvarna</span></div>' +
        '<p>Soldiers march with you into every battle of conquest. They cost 1 suvarna each a year to keep.</p>' +
        '<div class="acts">' + [5, 10, 25].map(function (n) { return '<button class="btn" data-recruit="' + n + '">Recruit ' + n + ' · ' + n * 12 + ' suvarna</button>'; }).join('') + '</div>';
    } else {
      var pr = s.prisoners.map(function (p, i) { return '<div class="pc"><b>' + esc(p.name) + '</b><small>Held since year ' + p.day + (p.told ? ' · has spoken' : '') + '</small><div class="acts">' + (!p.told ? '<button class="btn sm" data-ask="' + i + '">Question</button>' : '') + '<button class="btn sm" data-free="' + i + '">Release</button></div></div>'; }).join('') || '<p class="muted">The dungeon below the palace is empty.</p>';
      body = '<h4>Prisoners</h4>' + pr;
    }
    return '<div class="court">' + t + body + '</div>';
  }
  // ---- chronicle
  function journalHTML(s) {
    var ch = game.chapters().map(function (c, i) {
      var cur = c.state === 'active';
      return '<div class="ch ' + c.state + '"><small>Chapter ' + (i + 1) + (c.optional ? ' · optional' : '') + '</small><b>' + esc(c.title) + '</b>' + (cur || c.state === 'done' ? '<p>' + esc(c.text) + '</p>' : '') + (cur ? '<p class="now">▸ ' + esc(c.step) + '</p>' : '') + '</div>';
    }).join('');
    return '<div class="journal"><div class="prog"><div><i style="width:' + Math.round(s.progress * 100) + '%"></i></div><span>Path to the Trishul · ' + Math.round(s.progress * 100) + '%</span></div>' + ch + '</div>';
  }
  function onPanelClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    var d = b.dataset; K.audio.ui();
    if (d.a === 'close') { UI.close(); return; }
    if (d.tab) { openPanel = d.tab; render(); return; }
    if (d.ct) { courtTab = d.ct; render(); return; }
    if (d.w) { invSel = d.w; render(); return; }
    if (d.equip) { game.equip(d.equip, d.id); render(); return; }
    if (d.slot != null && d.id) { game.setSlot(+d.slot, d.id); render(); return; }
    if (d.travel) { UI.close(); game.travel(d.travel); return; }
    if (d.heir) { game.state.heir = +d.heir; game.saveNow(); render(); return; }
    if (d.gov) { game.appointGovernor(+d.gov); render(); return; }
    if (d.wed != null) { game.wed(+d.wed); render(); return; }
    if (d.build) { game.buildUp(d.build); render(); return; }
    if (d.recruit) { game.recruit(+d.recruit); render(); return; }
    if (d.ask != null) { game.question(+d.ask); render(); return; }
    if (d.free != null) { game.release(+d.free); render(); return; }
  }
  UI.mapDirty = function () { mapCanvas = null; };
})();
