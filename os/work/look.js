/* =====================================================================================
   O-WORK PERSONALISE · how O-Work looks and starts, saved for each O-Account
     OW.look.open()      the panel; every change shows at once      OW.look.get(key)
     OW.look.view(v)     'home' or 'edit': the scene moves on the start page and holds still behind a file
   Saved values are checked against the lists below before they are used, so a damaged save can't break the page.
   ===================================================================================== */
(function (OASIS, OW) {
  'use strict';
  var root = document.documentElement, store = OASIS.account.store('o-work'), panel = null, back = null, view = 'home', awake = true, photo = null;
  var VIEWS = { live: 'Follow the day', crown: 'Ringed giant', aurora: 'Northern lights', rose: 'Rose dawn', day: 'Clear day', gold: 'Golden hour', moon: 'Moonlit lake', plain: 'Plain', photo: 'Your picture' };
  var HUES = { classic: ['Classic', '#8fb7ff', '#7fd6a4', '#ffb27a', '#d6a2f2', '#ffe08a', '#8fe3dc'], jewel: ['Jewel', '#5f8bff', '#23c7a4', '#ff6f7d', '#b06bff', '#ffc23d', '#38b6ff'], ember: ['Ember', '#ffd27a', '#ffa45c', '#ff7a59', '#ff5d86', '#ffe9a8', '#ff8f8f'], sea: ['Sea', '#9fd8ff', '#6fe0d2', '#7fb3ff', '#a8b8ff', '#c9e6ff', '#58c7d9'], bloom: ['Bloom', '#c8b6ff', '#b8e3c0', '#ffc2a8', '#ffb3d6', '#ffe3a3', '#a9dcec'], silver: ['Silver', '#dfe5ef', '#c7cedb', '#e9e2d8', '#d3d0e2', '#e6e0c4', '#c4dadb'] };
  /* desk, deep, lift, lift2, pop, dialog, stage, bench */
  var TONES = { graphite: ['Graphite', '#1b1e25', '#14161b', '#262a33', '#323743', '#2a2e38', '#23272f', '#22262e', '#3a3f4a'], midnight: ['Midnight', '#141a33', '#0d1126', '#1f2747', '#2c365e', '#222b4d', '#1b2341', '#19203c', '#323c63'], plum: ['Plum', '#251a2e', '#1a1221', '#33263e', '#443454', '#382b44', '#2d2137', '#2b2034', '#493a56'], pine: ['Pine', '#14231f', '#0d1916', '#1e322c', '#2a443c', '#223830', '#1b2e28', '#182a25', '#35504a'], cocoa: ['Cocoa', '#26201d', '#1b1614', '#352c28', '#473b36', '#3a302c', '#2e2623', '#2b2421', '#51453f'] };
  var LIST = { scene: Object.keys(VIEWS), hues: Object.keys(HUES).concat('own'), tone: Object.keys(TONES), glass: ['clear', 'frost', 'solid'], font: ['match', 'serif', 'pixel'], start: ['home', 'last'] };
  var BASE = { scene: 'crown', hues: 'classic', own: '#8fb7ff', tone: 'graphite', glass: 'frost', font: 'match', start: 'home', line: '', hello: true, motion: true, behind: true };
  function read() { var s = store.get('look', {}) || {}, o = Object.assign({}, BASE); Object.keys(BASE).forEach(function (k) { var v = s[k]; if (LIST[k] ? LIST[k].indexOf(v) >= 0 : typeof v === typeof BASE[k]) o[k] = v; }); if (!/^#[0-9a-f]{6}$/i.test(o.own)) o.own = BASE.own; o.line = o.line.slice(0, 80); return o; }
  var P = read();
  function byClock() { var d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h >= 5 && h < 8 ? 'rose' : h >= 8 && h < 16.5 ? 'day' : h >= 16.5 && h < 19 ? 'gold' : h >= 19 && h < 22.5 ? 'crown' : h >= 22.5 || h < 1.5 ? 'moon' : 'aurora'; }
  function run() { root.classList.toggle('still', !P.motion); OW.scene.run(awake && view === 'home' && P.motion); }
  function scene(now) {
    if (P.scene === 'photo') { if (photo) OW.scene.set({ photo: photo }); else OW.db.photo().then(function (u) { if (P.scene !== 'photo') return; if (OW.SAFE_IMG.test(u || '')) { photo = u; OW.scene.set({ photo: u }); if (panel) fill(); } else OW.scene.set('crown', now); run(); }, function () { OW.scene.set('crown', now); run(); }); }
    else OW.scene.set(P.scene === 'live' ? byClock() : P.scene, now); run();
  }
  function hues() { return P.hues === 'own' ? [0, P.own, P.own, P.own, P.own, P.own, P.own] : HUES[P.hues]; }
  function apply(first) {
    var h = hues(), t = TONES[P.tone]; ['write', 'sheets', 'present', 'canvas', 'board', 'plan'].forEach(function (a, i) { root.style.setProperty('--a-' + a, h[i + 1]); });
    ['desk', 'deep', 'lift', 'lift2', 'pop', 'dlg', 'stage', 'bench'].forEach(function (k, i) { root.style.setProperty('--' + k, t[i + 1]); });
    var b = document.body.classList; ['clear', 'frost', 'solid'].forEach(function (g) { b.toggle('g-' + g, P.glass === g); }); ['match', 'serif', 'pixel'].forEach(function (g) { b.toggle('f-' + g, P.font === g); });
    root.style.setProperty('--hello', P.font === 'serif' ? "Georgia, 'Times New Roman', serif" : P.font === 'pixel' ? "'Pixelify Sans', var(--ui)" : 'var(--ui)'); b.toggle('no-hello', !P.hello); b.toggle('behind', P.behind && P.scene !== 'plain'); scene(first); if (!first && OW.nav) OW.nav.hello();
  }
  function set(k, v) { P[k] = v; store.set('look', P); apply(); }
  setInterval(function () { if (P.scene === 'live' && awake && view === 'home') scene(); }, 60000);

  function sky(n) { if (n === 'live') return 'conic-gradient(from 210deg, #ffc7bd, #4a8fcb 25%, #cfe6f2 40%, #ffc27a 55%, #33407f 72%, #050813 88%, #ffc7bd)'; if (n === 'plain') return 'var(--desk)'; if (n === 'photo') return photo ? 'url("' + photo + '")' : 'rgba(255,255,255,.09)'; var v = OW.scene.look[n], b = v.body, big = Math.max(9, b[2] * 130), ink = v.kind[0] ? v.glow : v.tint; return 'radial-gradient(circle at ' + (50 + b[0] * 56) + '% ' + (50 - b[1] * 100) + '%, ' + ink + ' ' + big * .42 + 'px, transparent ' + (big * .42 + 1.5) + 'px), linear-gradient(' + v.top + ', ' + v.mid + ' 28%, ' + (v.more[1] ? '#2fae86 34%, ' : '') + v.low + ' 50%, ' + v.hill + ' 51%, ' + v.mid + ' 60%, ' + v.top + ')'; }
  function on(y) { return '" aria-pressed="' + !!y + '"' + (y ? ' class="on"' : ''); }
  function seg(k, l) { return '<div class="seg">' + l.map(function (o) { return '<button type="button" data-k="' + k + '" data-v="' + o[0] + on(P[k] === o[0]) + '>' + o[1] + '</button>'; }).join('') + '</div>'; }
  function sw(k, t, note) { return '<label><span>' + t + (note ? '<br><small>' + note + '</small>' : '') + '</span><input type="checkbox" role="switch" data-s="' + k + '"' + (P[k] ? ' checked' : '') + '></label>'; }
  function fill() {
    var y = panel.scrollTop, f = document.activeElement, was = f && panel.contains(f) && f.dataset.k ? '[data-k="' + f.dataset.k + '"][data-v="' + f.dataset.v + '"]' : '';
    panel.innerHTML = '<header><h2>Personalise</h2><button type="button" class="t" data-x aria-label="Close">' + OW.icon('x') + '</button></header>' +
      '<h3>View</h3><div class="views">' + Object.keys(VIEWS).map(function (k) { return '<button type="button" data-k="scene" data-v="' + k + on(P.scene === k) + '><span data-sky="' + k + '">' + (k === 'photo' && !photo ? OW.icon('image') : '') + '</span>' + VIEWS[k] + '</button>'; }).join('') + '</div>' + (photo ? '<button type="button" class="b" data-p style="margin-top:12px">Choose another picture</button>' : '') +
      '<h3>App colours</h3><div class="hues">' + Object.keys(HUES).map(function (k) { return '<button type="button" aria-label="' + HUES[k][0] + '" title="' + HUES[k][0] + '" data-k="hues" data-v="' + k + on(P.hues === k) + '>' + HUES[k].slice(1).map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</button>'; }).join('') + '<label style="--v:' + P.own + '"' + (P.hues === 'own' ? ' class="on"' : '') + '>Your own<input type="color" aria-label="Your own colour" value="' + P.own + '"></label></div>' +
      '<h3>Toolbars and menus</h3>' + seg('tone', Object.keys(TONES).map(function (k) { return [k, TONES[k][0]]; })) + '<h3>App cards</h3>' + seg('glass', [['clear', 'Clear glass'], ['frost', 'Frosted'], ['solid', 'Solid']]) +
      '<h3>Greeting</h3>' + seg('font', [['match', 'Modern'], ['serif', 'Classic'], ['pixel', 'Pixel']]) + '<div class="sws" style="margin-top:8px">' + sw('hello', 'Show the greeting') + '</div><input class="line" type="text" maxlength="80" aria-label="Line under the greeting" placeholder="Your own line, instead of the date" value="' + OW.esc(P.line) + '">' +
      '<h3>When O-Work opens</h3>' + seg('start', [['home', 'Start page'], ['last', 'Your last file']]) + '<h3>Movement</h3><div class="sws">' + sw('motion', 'Moving view', 'Turn this off to save battery') + sw('behind', 'Show the view behind your files') + '</div><button type="button" class="b reset" data-r>Put everything back to normal</button>';
    panel.querySelectorAll('[data-sky]').forEach(function (n) { n.style.setProperty('--v', sky(n.dataset.sky)); }); panel.scrollTop = y; if (was) { var b = panel.querySelector(was); if (b) b.focus({ preventScroll: true }); }
  }
  function choose() { OW.pick('.png,.jpg,.jpeg,.webp').then(function (l) { if (!l[0]) return; return OW.picture(l[0], 2200).then(function (p) { photo = p.url; set('scene', 'photo'); if (panel) fill(); return OW.db.photo(p.url).catch(function () { OW.toast('This picture couldn’t be saved, so it will be gone next time. This computer’s storage may be full.'); }); }); }).catch(function (e) { OW.toast(e.message); }); }
  function open(from) {
    if (panel) { close(); return; } back = from; panel = OW.el('<aside class="look" role="dialog" aria-label="Personalise"></aside>'); document.body.appendChild(panel); fill(); panel.querySelector('[data-x]').focus(); if (!photo) OW.db.photo().then(function (u) { if (OW.SAFE_IMG.test(u || '')) { photo = u; if (panel) fill(); } }, function () {});
    panel.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) close(); else if ('p' in b.dataset) choose(); else if ('r' in b.dataset) { P = Object.assign({}, BASE); store.set('look', P); apply(); fill(); } else if (b.dataset.k) { if (b.dataset.v === 'photo' && !photo) return choose(); set(b.dataset.k, b.dataset.v); fill(); } });
    panel.addEventListener('change', function (e) { if (e.target.dataset.s) set(e.target.dataset.s, e.target.checked); });
    panel.addEventListener('input', function (e) { if (e.target.type === 'color') { P.own = e.target.value; set('hues', 'own'); e.target.parentNode.style.setProperty('--v', P.own); panel.querySelectorAll('.hues .on').forEach(function (n) { n.classList.remove('on'); }); e.target.parentNode.classList.add('on'); } else if (e.target.classList.contains('line')) set('line', e.target.value.trim()); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); e.preventDefault(); } e.stopPropagation(); });
  }
  function close() { if (!panel) return false; panel.remove(); panel = null; if (back && back.isConnected) back.focus({ preventScroll: true }); return true; }
  document.addEventListener('pointerdown', function (e) { if (panel && !panel.contains(e.target) && view === 'home' && !e.target.closest('[data-h="look"]')) close(); });
  OW.look = { open: open, close: close, get: function (k) { return P[k]; }, view: function (v) { view = v; run(); }, awake: function (y) { awake = y; run(); } };
  apply(true); OASIS.on('settings', run);
})(window.OASIS, window.OW);
