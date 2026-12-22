/* =====================================================================================
   PERSONALISE · every look-and-feel setting in OASIS, applied live as you change it.
   Each control maps to one OASIS.settings key (defaults live in os/js/core.js).
   EXPAND: add a section to SECTIONS: { id, name, icon: '<path…>', html: function () { return … } }
   using the helpers sw(), slider(), seg(), tiles().
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS.shell, S = OASIS.settings, esc = OASIS.util.esc, doc = document;

  function sw(k, label, desc) { return '<div class="o-field"><div><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</div><button class="o-sw" data-sw="' + k + '" aria-checked="' + !!S.get(k) + '"></button></div>'; }
  function slider(k, label, min, max, step, fmt, desc) {
    var v = S.get(k); if (v == null) v = 1;
    return '<div class="o-field"><div><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</div><div class="o-row"><input type="range" class="o-range" data-rg="' + k + '" data-fmt="' + (fmt || '') + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" style="--p:' + ((v - min) / (max - min) * 100) + '%"><span class="val">' + fv(v, fmt) + '</span></div></div>';
  }
  function fv(v, f) { return f === '%' ? Math.round(v * 100) + '%' : f === 'x' ? (+v).toFixed(2) + '×' : f === '°' ? Math.round(v) + '°' : (+v).toFixed(2).replace(/\.?0+$/, ''); }
  function seg(k, label, opts, desc) {
    var v = String(S.get(k));
    return '<div class="o-field"><div><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</div><div class="o-seg">' + opts.map(function (o) { return '<button data-seg="' + k + '" data-v="' + o[0] + '" class="' + (String(o[0]) === v ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
  }
  function tiles(k, opts) {
    var v = String(S.get(k));
    return '<div class="o-tiles">' + opts.map(function (o) { return '<button class="o-tile' + (String(o[0]) === v ? ' on' : '') + '" data-tile="' + k + '" data-v="' + o[0] + '" style="background:' + o[3] + '">' + (o[4] ? '<span class="lock">' + o[4] + '</span>' : '') + '<b>' + o[1] + '</b><small>' + (o[2] || '') + '</small></button>'; }).join('') + '</div>';
  }

  var SKY_TILES = [
    ['auto', 'Live', 'Follows the real time', 'linear-gradient(180deg,#0a1b48 0%,#ff9a5a 48%,#1c3c78 50%,#030614 100%)'],
    ['day', 'Bright day', 'Sunshine & clouds', 'linear-gradient(180deg,#2a6fd6 0%,#8fc4f5 46%,#3a7cc0 50%,#0d3a6a 100%)'],
    ['sunrise', 'Sunrise', '06:00 golden light', 'linear-gradient(180deg,#2b2a66 0%,#ff9a4a 44%,#ffd27a 47%,#3a2a4a 52%,#120a1a 100%)'],
    ['sunset', 'Sunset', '18:00 pink & amber', 'linear-gradient(180deg,#1d1640 0%,#e0507a 36%,#ff8a3c 46%,#2a1530 52%,#0a0510 100%)'],
    ['night', 'Majestic night', 'Milky way & moon', 'radial-gradient(circle at 70% 22%,#f4f1e6 0 5%,rgba(160,180,255,.4) 6%,transparent 16%),linear-gradient(160deg,#02040e 20%,#2a1d55 45%,#0a1a33 60%,#010208 100%)'],
    ['off', 'Classic', 'Use a wallpaper', 'linear-gradient(120deg,#000 20%,#3a2a5a 45%,#0d3a4a 60%,#000 85%)']
  ];
  var WALL_PREVIEW = { prism: 'linear-gradient(120deg,#000 20%,#3a2a5a 45%,#0d3a4a 60%,#000 85%)', space: 'radial-gradient(circle at 30% 40%,#3a1a5a,#05030c 70%)', rain: 'linear-gradient(180deg,#1a0620,#060214)', horizon: 'linear-gradient(180deg,#05010a 0%,#3a0a3a 45%,#ff4fa0 55%,#120018 56%)', aurora: 'linear-gradient(180deg,#00030a,#062a2a 50%,#2a1250)' };
  var MOBIUS = [['cycle', 'Colour cycle', 'Like the loading screen', 'conic-gradient(from 0deg,#ff6ad5,#ffd36e,#7dffb2,#6fd6ff,#9a7dff,#ff6ad5)'], ['holo', 'Holographic', 'Thin-film rainbow', 'linear-gradient(120deg,#dfe6ff,#ffb6ec 30%,#b6fff0 55%,#c8b6ff 80%)'], ['silver', 'Liquid silver', 'Polished metal', 'linear-gradient(120deg,#6f747d,#f7f9fc 35%,#9aa0aa 55%,#e3e7ee 75%,#6f747d)'], ['gold', 'Gold', 'Warm & royal', 'linear-gradient(120deg,#6b4a12,#fff4cf 35%,#c99a3f 55%,#f2d184 75%,#6b4a12)'], ['accent', 'Accent', 'Your accent colour', 'var(--o-acc)']];
  var THEMES = [
    ['oasis', 'OASIS', { accent: '#8cb8ff', trayMetal: 'silver', mobiusColor: 'cycle' }, 'linear-gradient(135deg,#0b1430,#8cb8ff 120%)'],
    ['solar', 'Solar gold', { accent: '#ffc86b', trayMetal: 'gold', mobiusColor: 'gold' }, 'linear-gradient(135deg,#2a1a05,#ffc86b 120%)'],
    ['chrome', 'Midnight chrome', { accent: '#9a7dff', trayMetal: 'black', mobiusColor: 'silver' }, 'linear-gradient(135deg,#050508,#9a7dff 130%)'],
    ['sakura', 'Sakura', { accent: '#ff8fc8', trayMetal: 'rose', mobiusColor: 'holo' }, 'linear-gradient(135deg,#2a0a1c,#ff8fc8 120%)'],
    ['mint', 'Mint signal', { accent: '#7dffb2', trayMetal: 'silver', mobiusColor: 'accent' }, 'linear-gradient(135deg,#04140c,#7dffb2 130%)'],
    ['prism', 'Prism', { accent: '#ff6ad5', trayMetal: 'holo', mobiusColor: 'cycle' }, 'linear-gradient(120deg,#ff6ad5,#ffd36e,#7dffb2,#6fd6ff,#9a7dff)']
  ];
  var ACCENTS = ['#8cb8ff', '#6fd6ff', '#9a7dff', '#ff6ad5', '#ff8a5c', '#ffd36e', '#7dffb2', '#4fd8ff', '#e8ecf3'];
  var I = function (p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; };

  var SECTIONS = [
    { id: 'sky', name: 'Sky & scene', icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
      html: function () {
        var walls = OASIS.WALLPAPERS ? OASIS.WALLPAPERS.map(function (w) { var own = w.price === 0 || OASIS.wallet.has('wall:' + w.id); return [w.id, w.name, own ? 'Owned' : w.price + ' OC', WALL_PREVIEW[w.id] || '#111', own ? '' : 'UNLOCK']; }) : [];
        return '<p>The OASIS home sits on a living ocean. In Live mode the sun rises at 06:00 and sets at 18:00 IST, with golden hours either side and a majestic starry night.</p>' + tiles('skyMode', SKY_TILES) +
          seg('skyClock', 'Live sky follows', [['ist', 'India time (IST)'], ['local', 'This computer\'s clock']]) +
          sw('skyClouds', 'Clouds', 'Drifting clouds that glow at sunrise and sunset') + sw('skyStars', 'Stars & milky way') + sw('skyShooting', 'Shooting stars', 'Every few seconds at night') + sw('skyIslands', 'Distant islands on the horizon') +
          (walls.length ? '<h4 style="margin:18px 0 8px;font-size:12px;font-weight:600;color:var(--o-ink3)">Classic wallpapers (shown when the sky is set to Classic)</h4>' + tiles('wallpaper', walls) : '');
      } },
    { id: 'mobius', name: 'Möbius strip', icon: '<path d="M4 12c0-3 2-5 4.5-5S13 9 12 12s1 5 3.5 5S20 15 20 12s-2-5-4.5-5S11 9 12 12s-1 5-3.5 5S4 15 4 12z"/>',
      html: function () { return '<p>The ribbon at the heart of OASIS. Colour cycle matches the loading screens.</p>' + tiles('mobiusColor', MOBIUS) + slider('mobiusSpeed', 'Colour cycle speed', 0, 3, 0.05, 'x') + slider('mobiusGlow', 'Brightness & glow', 0.4, 1.8, 0.05, '%') + slider('mobiusWidth', 'Ribbon width', 0.6, 1.5, 0.05, '%') + slider('mobiusSpin', 'Idle drift', 0, 3, 0.1, 'x', 'Slow turning while you are not scrolling'); } },
    { id: 'tray', name: 'Tray & icons', icon: '<circle cx="6" cy="12" r="3"/><circle cx="13" cy="12" r="3"/><circle cx="19.5" cy="12" r="2"/>',
      html: function () {
        var cur = S.get('trayMetal');
        return '<p>The metal buttons in the corner. They are on every screen, including inside worlds.</p><div class="o-metals">' +
          [['silver', 'Silver'], ['gold', 'Gold'], ['black', 'Black chrome'], ['rose', 'Rose'], ['holo', 'Prism']].map(function (m) { return '<label data-metal-pick="' + m[0] + '" class="o-metal-scope' + (cur === m[0] ? ' on' : '') + '" data-metal="' + m[0] + '">' + OASIS.metalIcon('', sh.glyph.store, '', '', 0).replace('<button', '<span').replace('</button>', '</span>') + m[1] + '</label>'; }).join('') + '</div>' +
          slider('trayGlow', 'Glow strength', 0, 2, 0.05, '%') + slider('trayGlowSpeed', 'Glow speed', 0.2, 3, 0.05, 'x', 'How fast the light orbits the rim') + slider('traySize', 'Icon size', 0.75, 1.4, 0.05, '%') +
          seg('traySide', 'Tray position', [['right', 'Bottom right'], ['left', 'Bottom left']]) + sw('trayStartOpen', 'Start expanded on the home screen') + sw('trayInWorlds', 'Show the tray inside worlds', 'Collapsed to one button until you need it');
      } },
    { id: 'colour', name: 'Colour & glass', icon: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.6-2.1-.5-1.3.4-2.4 1.8-2.4h1.6a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/>',
      html: function () {
        var a = S.get('accent');
        return '<p>Themes set the accent, the metal and the ribbon together. Then fine-tune.</p>' + tiles('theme', THEMES.map(function (t) { return [t[0], t[1], '', t[3]]; })) +
          '<div class="o-field"><div><b>Accent colour</b><small>Highlights, sliders, today in the calendar</small></div><div class="o-accents">' + ACCENTS.map(function (c) { return '<button data-accent="' + c + '" class="' + (c === a ? 'on' : '') + '" style="background:' + c + ';color:' + c + '"></button>'; }).join('') + '<input type="color" data-accent-custom value="' + a + '"></div></div>' +
          slider('glass', 'Glass opacity', 0.3, 0.95, 0.01, '%', 'How see-through popups and panels are');
      } },
    { id: 'text', name: 'Text & clock', icon: '<path d="M5 6h14M12 6v13M8.5 19h7"/>',
      html: function () { return seg('uiFont', 'Interface font', [['grotesk', 'Space Grotesk'], ['pixel', 'Pixel'], ['system', 'System']]) + slider('uiScale', 'Interface size', 0.8, 1.3, 0.05, '%') + sw('clock24', '24-hour clock') + sw('clockSeconds', 'Show seconds') + sw('clockDate', 'Show the date in the top bar') + sw('greeting', 'Greeting on start', '"good evening, ' + esc(OASIS.account ? OASIS.account.current().name : 'Guest') + '"'); } },
    { id: 'motion', name: 'Motion & effects', icon: '<path d="M3 12c3-6 6 6 9 0s6 6 9 0"/>',
      html: function () { return sw('reducedMotion', 'Reduced motion', 'Calmer animations everywhere') + sw('particles', 'Sparkle particles', 'Bursts when the dock snaps and when you open a world') + sw('bloom', 'Bloom glow') + slider('bloomStrength', 'Bloom strength', 0, 2, 0.05, '%') + sw('cameraShake', 'Camera shake in worlds'); } },
    { id: 'sound', name: 'Sound', icon: '<path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
      html: function () { return sw('sound', 'Sound') + slider('volume', 'Master volume', 0, 1, 0.01, '%') + seg('soundTheme', 'Interface sounds', [['crystal', 'Crystal'], ['soft', 'Soft'], ['retro', 'Retro']]) + slider('sfxVolume', 'World effects', 0, 1, 0.01, '%') + slider('musicVolume', 'World music', 0, 1, 0.01, '%') + slider('ambienceVolume', 'World ambience (rain, city…)', 0, 1, 0.01, '%') + sw('haptics', 'Vibration (gamepads / phones)'); } },
    { id: 'display', name: 'Display & worlds', icon: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
      html: function () { return seg('quality', 'Graphics quality', [['auto', 'Auto'], ['high', 'High'], ['balanced', 'Balanced'], ['low', 'Low']]) + seg('renderScale', 'Render resolution', [['auto', 'Auto'], ['1', '100%'], ['0.85', '85%'], ['0.7', '70%'], ['0.5', '50%']], 'Auto keeps frames smooth') + sw('showFps', 'Show FPS counter in worlds') + slider('fov', 'Field of view (on foot)', 60, 100, 1, '°') + slider('mouseSens', 'Mouse sensitivity', 0.2, 3, 0.05, 'x') + sw('invertY', 'Invert vertical look') + sw('subtitles', 'Subtitles for characters'); } },
    { id: 'start', name: 'Start-up', icon: '<path d="M12 3v8M7 6.5a7 7 0 1 0 10 0"/>',
      html: function () { return seg('bootStyle', 'Start-up sequence', [['full', 'Full (tagline + logo)'], ['quick', 'Quick']]) + sw('greeting', 'Time-of-day greeting') + '<div class="o-field"><div><b>Reset personalisation</b><small>Puts every look-and-feel setting back to default. Your credits, account and saves are untouched.</small></div><button class="o-btn warn" data-reset>Reset</button></div>'; } }
  ];
  var PERSONAL_KEYS = ['skyMode', 'skyClock', 'skyClouds', 'skyStars', 'skyShooting', 'skyIslands', 'mobiusColor', 'mobiusSpeed', 'mobiusGlow', 'mobiusWidth', 'mobiusSpin', 'trayMetal', 'trayGlow', 'trayGlowSpeed', 'traySize', 'trayStartOpen', 'trayInWorlds', 'traySide', 'accent', 'theme', 'uiFont', 'glass', 'clockSeconds', 'clockDate', 'particles', 'bloom', 'bloomStrength', 'soundTheme', 'bootStyle', 'greeting', 'uiScale', 'clock24'];
  var DEFAULTS = { skyMode: 'auto', skyClock: 'ist', skyClouds: true, skyStars: true, skyShooting: true, skyIslands: true, mobiusColor: 'cycle', mobiusSpeed: 1, mobiusGlow: 1, mobiusWidth: 1, mobiusSpin: 1, trayMetal: 'silver', trayGlow: 1, trayGlowSpeed: 1, traySize: 1, trayStartOpen: true, trayInWorlds: true, traySide: 'right', accent: '#6fd6ff', theme: 'oasis', uiFont: 'grotesk', glass: 0.6, clockSeconds: false, clockDate: true, particles: true, bloom: true, bloomStrength: 1, soundTheme: 'crystal', bootStyle: 'full', greeting: true, uiScale: 1, clock24: false };

  var body, content, navEl, cur = 'sky';
  sh.app('personalise', {
    title: 'Personalise', kind: 'sheet',
    build: function (b, el) {
      body = b; el.querySelector('.sub').textContent = 'Alt + P · changes apply instantly';
      b.innerHTML = '<nav class="o-snav o-scroll">' + SECTIONS.map(function (s) { return '<button data-sec="' + s.id + '">' + I(s.icon) + '<span>' + s.name + '</span></button>'; }).join('') + '</nav><div class="o-scontent o-scroll"></div>';
      navEl = b.querySelector('nav'); content = b.querySelector('.o-scontent');
      navEl.addEventListener('click', function (e) { var n = e.target.closest('[data-sec]'); if (n) { cur = n.dataset.sec; render(true); sh.sfx.tick(); } });
      content.addEventListener('click', onClick); content.addEventListener('input', onInput); content.addEventListener('change', function () { sh.sfx.tick(); });
    },
    open: function (sec) { if (sec) cur = sec; render(true); },
    focus: function (sec) { if (sec) { cur = sec; render(true); } }
  });
  function render(scrollTop) {
    var s = SECTIONS.find(function (x) { return x.id === cur; }) || SECTIONS[0];
    Array.prototype.forEach.call(navEl.children, function (b) { b.classList.toggle('on', b.dataset.sec === s.id); });
    var y = content.scrollTop;
    content.innerHTML = '<div class="o-sec"><h3>' + s.name.toLowerCase() + '</h3>' + s.html() + '</div>';
    content.scrollTop = scrollTop ? 0 : y;
  }
  function set(k, v) { S.set(k, v); sh.sfx.tick(); }
  function onClick(e) {
    var t;
    if ((t = e.target.closest('[data-sw]'))) { set(t.dataset.sw, !S.get(t.dataset.sw)); t.setAttribute('aria-checked', !!S.get(t.dataset.sw)); return; }
    if ((t = e.target.closest('[data-seg]'))) { var v = t.dataset.v; if (/^[\d.]+$/.test(v) && t.dataset.seg !== 'renderScale') v = +v; set(t.dataset.seg, v); render(); return; }
    if ((t = e.target.closest('[data-tile]'))) {
      var k = t.dataset.tile, val = t.dataset.v;
      if (k === 'wallpaper') {
        var w = OASIS.WALLPAPERS.find(function (x) { return x.id === val; });
        if (w.price && !OASIS.wallet.has('wall:' + w.id)) { if (!OASIS.wallet.spend(w.price, 'Wallpaper: ' + w.name, 'oasis', 'wall:' + w.id)) { sh.toast('Not enough OC for <b>' + esc(w.name) + '</b> (' + w.price + ' OC)'); return; } sh.toast('Unlocked <b>' + esc(w.name) + '</b>'); }
        S.set('skyMode', 'off');
      }
      if (k === 'theme') { var th = THEMES.find(function (x) { return x[0] === val; }); Object.keys(th[2]).forEach(function (kk) { S.set(kk, th[2][kk]); }); }
      set(k, val); render(); return;
    }
    if ((t = e.target.closest('[data-metal-pick]'))) { set('trayMetal', t.dataset.metalPick); render(); return; }
    if ((t = e.target.closest('[data-accent]'))) { set('accent', t.dataset.accent); render(); return; }
    if (e.target.closest('[data-reset]')) { PERSONAL_KEYS.forEach(function (k) { S.set(k, DEFAULTS[k]); }); sh.toast('Personalisation reset'); render(); }
  }
  function onInput(e) {
    var t = e.target;
    if (t.dataset.rg) { var v = +t.value; S.set(t.dataset.rg, v); t.style.setProperty('--p', ((v - t.min) / (t.max - t.min) * 100) + '%'); t.nextElementSibling.textContent = fv(v, t.dataset.fmt); }
    if (t.dataset.accentCustom != null) S.set('accent', t.value);
  }
})(window.OASIS);
