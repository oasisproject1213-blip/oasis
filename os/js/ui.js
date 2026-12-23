/* =====================================================================================
   OASIS SHELL UI  ·  top bar, focus info, full-screen reveals, wallet, settings, toasts
   Everything here is plain DOM on top of the 3D stage. Every visible control does something real.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = OASIS.util.esc;
  var openPanel = null, revealOpen = false, revealAt = 0;

  var ui = OASIS.ui = {
    modalOpen: function () { return revealOpen || !!openPanel || !!(OASIS.shell && OASIS.shell.isOpen()) || !!(OASIS.accountUI && OASIS.accountUI.isOpen()); }
  };

  /* ---------- toasts ---------- */
  ui.toast = function (html) {
    var t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    $('.toasts').appendChild(t); setTimeout(function () { t.remove(); }, 3600);
  };

  /* ---------- clock ---------- */
  function tickClock() {
    var d = new Date(), S = OASIS.settings;
    var t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: S.get('clockSeconds') ? '2-digit' : undefined, hour12: !S.get('clock24') });
    $('.clock').innerHTML = (S.get('clockDate') !== false ? esc(d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })) + '<i>·</i>' : '') + esc(t);
  }

  /* ---------- credits chip ---------- */
  function renderBalance(bump) {
    var a = $('.oc-amount'); a.textContent = Math.round(OASIS.wallet.balance()).toLocaleString('en-IN');
    if (bump) { a.classList.remove('bump'); void a.offsetWidth; a.classList.add('bump'); }
    if (openPanel === 'wallet') renderWallet();
  }

  /* ---------- profile ---------- */
  function renderProfile() {
    var A = OASIS.account, n = A ? A.current().name : (OASIS.settings.get('displayName') || 'Guest');
    $('.avatar').textContent = n.charAt(0).toUpperCase();
    if (A) $('.avatar').style.background = A.isGuest() ? '' : A.color();
    $('.who').textContent = n;
  }

  /* ---------- focus info ---------- */
  var worlds = [];
  ui.setWorlds = function (list) {
    worlds = list;
    $('.dots').innerHTML = list.map(function (w, i) { return '<i data-i="' + i + '" title="' + esc(w.name) + '"></i>'; }).join('');
  };
  ui.focus = function (i) {
    var w = worlds[i]; if (!w) return;
    var t = $('.info .title');
    t.textContent = w.name; t.style.setProperty('--accent', w.palette[1]);
    t.classList.remove('swap'); void t.offsetWidth; t.classList.add('swap');
    $('.info .tag').textContent = w.tagline;
    Array.prototype.forEach.call(document.querySelectorAll('.dots i'), function (d, k) { d.classList.toggle('on', k === i); });
  };

  /* ---------- full-screen reveal ---------- */
  ui.reveal = function (world, cardCanvas) {
    var r = $('.reveal');
    var playable = world.status === 'playable';
    r.querySelector('.bg').style.backgroundImage = cardCanvas ? 'url(' + cardCanvas.toDataURL('image/jpeg', 0.7) + ')' : 'none';
    r.querySelector('.world').innerHTML = '<span class="st' + (playable ? '' : ' soon') + '"></span>' + (playable ? 'Available now' : 'In development') + (world.genre ? ' · ' + esc(world.genre) : '');
    r.querySelector('.headline').textContent = world.name;
    r.querySelector('.sub').textContent = playable ? world.tagline : world.tagline + ' This world is still being built and will unlock here when it is ready.';
    r.querySelector('.meta').innerHTML = playable
      ? '<button class="btn" data-act="enter">Play</button>' + (world.classic ? '<button class="btn ghost" data-act="classic">Neon Drive Classic</button>' : '') + '<button class="btn ghost" data-act="close">Back</button>'
      : '<button class="btn ghost" data-act="close">Back</button>';
    r.dataset.world = world.id;
    r.classList.add('open'); revealOpen = true; revealAt = performance.now();
    OASIS.sound.discover();
    // first discovery of each world pays a small, once-only bonus into the shared wallet
    var tx = OASIS.wallet.earn(25, 'Discovered ' + world.name, world.id, 'discover:' + world.id);
    if (tx) setTimeout(function () { OASIS.sound.coin(); ui.toast('<span class="coin"></span>Discovery bonus <b>+25 OC</b>'); }, 900);
    setTimeout(function () { var b = r.querySelector('.meta .btn'); if (b) b.focus(); }, 650);
  };
  ui.closeReveal = function () {
    var r = $('.reveal'); if (!revealOpen) return;
    r.classList.remove('open'); revealOpen = false; OASIS.sound.close();
  };
  ui.launch = function (world) {
    var r = $('.reveal');
    r.querySelector('.headline').innerHTML = '<img class="loader-logo" src="assets/brand/mobius-logo.webp" alt="">';
    r.querySelector('.world').textContent = 'Loading';
    r.querySelector('.sub').textContent = 'Entering ' + world.name + '…';
    r.querySelector('.meta').innerHTML = '';
    try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {}
    setTimeout(function () { location.href = world.entry; }, 260);   // just long enough for the fade; no extra waiting
  };

  /* ---------- panels ---------- */
  function toggle(name) {
    var p = $('#panel-' + name);
    if (openPanel === name) { p.classList.remove('open'); openPanel = null; OASIS.sound.close(); return; }
    if (openPanel) $('#panel-' + openPanel).classList.remove('open');
    openPanel = name;
    if (name === 'wallet') renderWallet(); else renderSettings();
    p.classList.add('open'); OASIS.sound.tick(0);
  }
  ui.closePanels = function () { if (openPanel) { $('#panel-' + openPanel).classList.remove('open'); openPanel = null; } };

  function renderWallet() {
    var s = OASIS.wallet.summary();
    var list = OASIS.wallet.history(25).map(function (t) {
      var w = OASIS.worlds.get(t.world);
      return '<li><span>' + esc(String(t.reason).replace(/NEON CITY|CYBER CITY/g, 'OASIS CITY')) + '<small>' + esc(w ? w.name : 'OASIS') + ' · ' + new Date(t.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</small></span><span class="' + (t.amount > 0 ? 'plus' : 'minus') + '">' + (t.amount > 0 ? '+' : '') + t.amount.toLocaleString('en-IN') + '</span></li>';
    }).join('');
    $('#panel-wallet').innerHTML =
      '<h2>OASIS Credits</h2><p>One balance for every world.</p>' +
      '<div class="balance"><span class="coin"></span><b>' + Math.round(s.balance).toLocaleString('en-IN') + '</b><span class="oc-unit">OC</span></div>' +
      '<div class="stats"><div>Earned<b>' + s.earned.toLocaleString('en-IN') + '</b></div><div>Spent<b>' + s.spent.toLocaleString('en-IN') + '</b></div></div>' +
      '<h3>How to earn</h3><p>Daily check-in +50 · discover a world +25 (once each) · cash earned in OASIS CITY converts at $100 = 1 OC.</p>' +
      '<h3>Recent activity</h3><ul class="ledger">' + (list || '<li>No activity yet.</li>') + '</ul>' +
      '<div class="note">Credits are a sandbox currency with no cash value. They can\'t be bought, sold or withdrawn, and are saved on this computer.</div>';
  }

  function sw(key, label) {
    return '<div class="field"><label for="sw-' + key + '">' + label + '</label><button class="switch" id="sw-' + key + '" role="switch" aria-checked="' + !!OASIS.settings.get(key) + '" data-set="' + key + '"></button></div>';
  }
  var WALL_PREVIEW = {
    prism: 'linear-gradient(120deg,#000 20%,#3a2a5a 45%,#0d3a4a 60%,#000 85%)',
    space: 'radial-gradient(circle at 30% 40%,#3a1a5a,#05030c 70%)',
    rain: 'linear-gradient(180deg,#1a0620,#060214),radial-gradient(circle,#ff3fd2,transparent)',
    horizon: 'linear-gradient(180deg,#05010a 0%,#3a0a3a 45%,#ff4fa0 55%,#120018 56%)',
    aurora: 'linear-gradient(180deg,#00030a,#062a2a 50%,#2a1250)'
  };
  function renderSettings() {
    var cur = OASIS.settings.get('wallpaper');
    var walls = OASIS.WALLPAPERS.map(function (w) {
      var owned = w.price === 0 || OASIS.wallet.has('wall:' + w.id);
      return '<button data-wall="' + w.id + '" class="' + (cur === w.id ? 'on' : '') + '" style="background:' + WALL_PREVIEW[w.id] + '"><b>' + esc(w.name) + '</b><small>' + (owned ? (cur === w.id ? 'In use' : 'Owned') : 'Unlock · ' + w.price + ' OC') + '</small></button>';
    }).join('');
    $('#panel-settings').innerHTML =
      '<h2>Settings</h2><p style="font-size:12px;color:var(--ink-3)">' + esc(OASIS.build) + '</p>' +
      '<h3>O-Account</h3><div class="field"><label>' + esc(OASIS.account ? OASIS.account.current().name + ' · @' + OASIS.account.current().handle : 'Guest') + '</label><button class="btn-s" id="acct">Manage</button></div>' +
      '<div class="field"><label>Sky, Möbius, icons, colours and clock</label><button class="btn-s" id="pers">Personalise</button></div>' +
      '<h3>Wallpaper</h3><div class="walls">' + walls + '</div>' +
      '<h3>Sound & feel</h3>' + sw('sound', 'Sound effects') +
      '<div class="field"><label for="vol">Volume</label><input type="range" id="vol" min="0" max="1" step="0.05" value="' + OASIS.settings.get('volume') + '"></div>' +
      sw('haptics', 'Vibration (where supported)') +
      '<h3>Display</h3>' + sw('reducedMotion', 'Reduced motion (flattens the strip)') +
      '<div class="field"><label for="q">Graphics</label><select id="q">' + ['auto', 'high', 'balanced', 'low'].map(function (q) { return '<option value="' + q + '"' + (OASIS.settings.get('quality') === q ? ' selected' : '') + '>' + q.charAt(0).toUpperCase() + q.slice(1) + '</option>'; }).join('') + '</select></div>' +
      '<h3>Data</h3><div class="field"><label>Reset settings, credits and saves on this computer</label><button class="danger" id="reset">Reset</button></div>';
  }

  /* ---------- wiring ---------- */
  ui.init = function (dock, cardCanvases) {
    tickClock(); setInterval(tickClock, 1000);
    renderBalance(); renderProfile();
    OASIS.on('wallet', function () { renderBalance(true); });
    OASIS.on('settings', function (s) {
      if (s.key === 'displayName' || s.key === '*') renderProfile();
      if (/^clock/.test(s.key)) tickClock();
      if (s.key === 'uiScale' || s.key === '*') document.documentElement.style.setProperty('--ui-zoom', OASIS.settings.get('uiScale') || 1);
      document.documentElement.classList.toggle('reduced', !!OASIS.settings.get('reducedMotion'));
    });
    document.documentElement.classList.toggle('reduced', !!OASIS.settings.get('reducedMotion'));
    OASIS.on('focus', function (f) { ui.focus(f.index); });
    OASIS.on('activate', function (w) { ui.closePanels(); ui.reveal(w, cardCanvases[worlds.indexOf(w)]); });

    $('#oc-chip').addEventListener('click', function () { toggle('wallet'); });
    $('#settings-btn').addEventListener('click', function () { toggle('settings'); });
    $('#who-chip').addEventListener('click', function () { ui.closePanels(); if (OASIS.accountUI) OASIS.accountUI.open(); else toggle('settings'); });
    OASIS.on('account', renderProfile);
    document.documentElement.style.setProperty('--ui-zoom', OASIS.settings.get('uiScale') || 1);
    $('#fs-btn').addEventListener('click', function () {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(function () {});
      else document.exitFullscreen();
    });
    $('.prev').addEventListener('click', function () { dock.prev(); });
    $('.next').addEventListener('click', function () { dock.next(); });
    $('.dots').addEventListener('click', function (e) { var i = e.target.dataset.i; if (i != null) dock.goTo(+i); });

    // reveal buttons
    $('.reveal').addEventListener('click', function (e) {
      var act = e.target.dataset && e.target.dataset.act;
      if (act === 'enter') ui.launch(OASIS.worlds.get($('.reveal').dataset.world));
      else if (act === 'classic') { var cw = OASIS.worlds.get($('.reveal').dataset.world); ui.launch(Object.assign({}, cw, { entry: cw.classic, name: 'NEON DRIVE CLASSIC' })); }
      else if (act === 'close' || e.target.classList.contains('shade')) ui.closeReveal();
    });

    // settings controls
    var sp = $('#panel-settings');
    sp.addEventListener('click', function (e) {
      if (e.target.closest('#acct')) { ui.closePanels(); OASIS.accountUI && OASIS.accountUI.open(); return; }
      if (e.target.closest('#pers')) { ui.closePanels(); OASIS.shell && OASIS.shell.open('personalise'); return; }
      var t = e.target.closest('[data-set],[data-wall],#reset'); if (!t) return;
      if (t.dataset.set) { OASIS.settings.set(t.dataset.set, !OASIS.settings.get(t.dataset.set)); renderSettings(); OASIS.sound.tick(0); }
      else if (t.dataset.wall) {
        var w = OASIS.WALLPAPERS.find(function (x) { return x.id === t.dataset.wall; });
        var owned = w.price === 0 || OASIS.wallet.has('wall:' + w.id);
        if (!owned) {
          if (!OASIS.wallet.spend(w.price, 'Wallpaper: ' + w.name, 'oasis', 'wall:' + w.id)) { ui.toast('Not enough OC for ' + esc(w.name) + ' (' + w.price + ' OC)'); return; }
          OASIS.sound.coin(); ui.toast('Unlocked <b>' + esc(w.name) + '</b>');
        }
        OASIS.settings.set('wallpaper', w.id); OASIS.settings.set('skyMode', 'off'); renderSettings(); OASIS.sound.tick(2);
      } else if (t.id === 'reset') {
        if (t.dataset.armed) {
          try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('oasis.') === 0) localStorage.removeItem(k); }); } catch (e2) {}
          location.reload();
        } else { t.dataset.armed = '1'; t.textContent = 'Confirm reset'; }
      }
    });
    sp.addEventListener('input', function (e) {
      if (e.target.id === 'vol') OASIS.settings.set('volume', +e.target.value);
      if (e.target.id === 'q') OASIS.settings.set('quality', e.target.value);
      if (e.target.id === 'dn') OASIS.settings.set('displayName', e.target.value.trim() || 'Guest');
    });
    sp.addEventListener('change', function (e) { if (e.target.id === 'vol') OASIS.sound.tick(1); });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (revealOpen) ui.closeReveal(); else ui.closePanels(); }
      if (OASIS.shell && OASIS.shell.isOpen()) return;
      if (revealOpen && e.key === 'Enter' && !e.repeat && performance.now() - revealAt > 400 && $('.reveal [data-act=enter]') && document.activeElement === document.body) ui.launch(OASIS.worlds.get($('.reveal').dataset.world));
    });
    // click outside a panel closes it
    document.addEventListener('pointerdown', function (e) {
      if (openPanel && !e.target.closest('.panel') && !e.target.closest('.chip') && !e.target.closest('.icon-btn')) ui.closePanels();
    });
  };
})(window.OASIS);
