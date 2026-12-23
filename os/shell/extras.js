/* =====================================================================================
   OASIS EXTRAS · small tools and shortcuts on top of the Toolbox. Optional: load it after
   os/shell/tools.js and it adds itself; leave it out and nothing else changes.
   Tools:  QR code, Sketch pad, Sound lab, Beat maker, Sand box, Dice and picks, Picture resizer, To-do list
   Home:   Quick find (Ctrl + K): worlds, tools, apps, actions, quick sums, and + text for a to-do.
           Recent picks come first. It also opens the list of keyboard shortcuts.
   EXPAND quick find: (OASIS.FINDS = OASIS.FINDS || []).push(function () { return [['Name', 'Game', 'extra search words', function () { open it }]]; });
   Its libraries (lib/extras, all MIT) load only when their tool is opened.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS.shell, TOOLS = OASIS.TOOLS, doc = document, esc = OASIS.util.esc;
  if (!sh || !TOOLS) return;
  var st = sh.store();
  function g(p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; }
  function save(url, name) { var a = doc.createElement('a'); a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); }
  function rnd(n) {   // fair 0..n-1
    var b = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
    do { crypto.getRandomValues(b); } while (b[0] >= lim); return b[0] % n;
  }
  var libs = {};
  function lib(file, name, pane, ok) {   // load once, and only draw if the tool is still on screen
    function go() { if (pane.isConnected) ok(window[name]); }
    if (window[name]) return go();
    libs[file] = libs[file] || new Promise(function (res, rej) {
      var s = doc.createElement('script'); s.src = sh.base + 'lib/extras/' + file; s.onload = res;
      s.onerror = function () { libs[file] = null; s.remove(); rej(); }; doc.head.appendChild(s);
    });
    libs[file].then(go, function () { if (pane.isConnected) pane.insertAdjacentHTML('beforeend', '<div class="o-card">This tool\'s file is missing (lib/extras/' + file + ').</div>'); });
  }
  function seg(attr, list, on) { return '<div class="o-seg">' + list.map(function (x) { return '<button data-' + attr + '="' + x[0] + '"' + (x[0] === on ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  function pick(p, attr, b) { Array.prototype.forEach.call(p.querySelectorAll('[data-' + attr + ']'), function (x) { x.classList.toggle('on', x === b); }); }

  /* =============================================================== QR CODE */
  var qr = {
    id: 'qr', name: 'QR code', glyph: g('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM20 14v6h-6"/>'),
    render: function (p) {
      p.innerHTML = '<h3>QR code</h3><p class="o-muted" style="margin:0">Type a link or text and scan it with a phone. It is made on this computer, nothing is sent.</p>' +
        '<textarea class="o-ta" rows="2" data-t placeholder="https://" aria-label="Link or text"></textarea>' +
        '<canvas data-c style="width:240px;height:240px;border-radius:12px;align-self:center;background:#fff"></canvas>' +
        '<div class="o-muted" data-m role="status" style="text-align:center"></div><div class="o-row c"><button class="o-btn big pri" data-a="save">Save PNG</button></div>';
      var t = p.querySelector('[data-t]'), c = p.querySelector('[data-c]'), m = p.querySelector('[data-m]'), b = p.querySelector('[data-a]');
      t.value = st.get('qr', '');
      lib('qrcode.js', 'qrcode', p, function (make) {
        make.stringToBytes = make.stringToBytesFuncs['UTF-8'];
        function draw() {
          var text = t.value.trim(), x = c.getContext('2d'); st.set('qr', text.slice(0, 2000)); b.disabled = true; m.textContent = '';
          c.width = c.height = 240; if (!text) { m.textContent = 'Your code appears here'; return; }
          var q; try { q = make(0, 'M'); q.addData(text); q.make(); } catch (e) { m.textContent = 'That is too long for one code. Try a shorter text.'; return; }
          var n = q.getModuleCount(), s = Math.max(4, Math.floor(960 / (n + 8)));
          c.width = c.height = (n + 8) * s; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#0b0c10';
          for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + 4) * s, (r + 4) * s, s, s);
          b.disabled = false;
        }
        t.addEventListener('input', draw); draw();
        b.addEventListener('click', function () { save(c.toDataURL('image/png'), 'oasis-qr.png'); sh.sfx.ok(); });
      });
    }
  };

  /* =============================================================== SKETCH PAD (kept until OASIS is closed or left) */
  var SK = { strokes: [], col: '#ffffff', size: 8 };
  var INKS = ['#ffffff', '#ff8fa3', '#ffd36e', '#7dffb2', '#6fd6ff', '#b49aff'];
  var sketch = {
    id: 'sketch', name: 'Sketch pad', glyph: g('<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Sketch pad</h3><div class="o-row">' + INKS.map(function (c, i) { return '<button data-ink="' + c + '" aria-label="Ink ' + (i + 1) + '" style="width:28px;height:28px;border-radius:50%;cursor:pointer;border:2px solid rgba(10,11,16,.9);background:' + c + '"></button>'; }).join('') +
        seg('size', [['4', 'Fine'], ['8', 'Medium'], ['20', 'Brush']], String(SK.size)) + '</div>' +
        '<canvas data-c aria-label="Drawing area" style="width:100%;flex:1;min-height:260px;border-radius:12px;background:#12131a;border:1px solid var(--o-line2);touch-action:none;cursor:crosshair"></canvas>' +
        '<div class="o-row c"><button class="o-btn" data-a="undo">Undo</button><button class="o-btn" data-a="clear">Clear</button><button class="o-btn pri" data-a="save">Save PNG</button></div>' +
        '<p class="o-muted" style="margin:0;font-size:12px">Save it as a picture to keep it: the pad empties when you leave this page.</p>';
      var c = p.querySelector('[data-c]'), x = c.getContext('2d'), cur = null;
      function ring() { Array.prototype.forEach.call(p.querySelectorAll('[data-ink]'), function (b) { b.style.boxShadow = b.dataset.ink === SK.col ? '0 0 0 2px var(--o-acc)' : 'none'; }); }
      ring();
      lib('perfect-freehand.js', 'PerfectFreehand', p, function (PF) {
        var W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr;
        function stroke(s) {
          var o = PF.getStroke(s.pts, { size: s.size, thinning: 0.55, smoothing: 0.6, streamline: 0.45, simulatePressure: s.sim }); if (!o.length) return;
          x.fillStyle = s.col; x.beginPath(); x.moveTo(o[0][0], o[0][1]);
          for (var i = 1; i < o.length; i++) { var a = o[i], b = o[(i + 1) % o.length]; x.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
          x.fill();
        }
        var done = doc.createElement('canvas'); done.width = c.width; done.height = c.height;
        function all() { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#12131a'; x.fillRect(0, 0, c.width, c.height); x.setTransform(dpr, 0, 0, dpr, 0, 0); SK.strokes.forEach(stroke); done.getContext('2d').drawImage(c, 0, 0); }
        function live() { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(done, 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0); if (cur) stroke(cur); }
        function pt(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pressure || 0.5]; }
        function end() { if (!cur) return; SK.strokes.push(cur); live(); done.getContext('2d').drawImage(c, 0, 0); cur = null; }
        c.addEventListener('pointerdown', function (e) { if (e.button) return; try { c.setPointerCapture(e.pointerId); } catch (_) {} cur = { pts: [pt(e)], col: SK.col, size: SK.size, sim: e.pointerType !== 'pen' }; live(); });
        c.addEventListener('pointermove', function (e) { if (!cur) return; (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (v) { cur.pts.push(pt(v)); }); live(); });
        c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
        function act(a) {
          if (a === 'undo') { SK.strokes.pop(); all(); } if (a === 'clear') { SK.strokes = []; all(); }
          if (a === 'save') { save(c.toDataURL('image/png'), 'oasis-sketch.png'); sh.sfx.ok(); }
        }
        p._sk = act; all();
        sketch.key = function (e) { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { act('undo'); return true; } };
      });
      own(p, function (b) {
        if (b.dataset.ink) { SK.col = b.dataset.ink; ring(); }
        if (b.dataset.size) { SK.size = +b.dataset.size; pick(p, 'size', b); }
        if (b.dataset.a && p._sk) p._sk(b.dataset.a);
      });
    }
  };
  function own(p, fn) { Array.prototype.forEach.call(p.children, function (el) { el.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) fn(b); }); }); }

  /* =============================================================== SOUND LAB (ZzFX) */
  // volume, randomness, frequency, attack, sustain, release, shape, curve, slide, dSlide, jump, jumpTime, repeat, noise, modulation, crush, delay, sustainVol, decay, tremolo
  function r(a, b) { return a + Math.random() * (b - a); }
  function any() { return arguments[Math.floor(Math.random() * arguments.length)]; }
  var KINDS = {
    Coin: function () { return [1, 0, r(900, 1700), 0, r(.04, .08), r(.2, .4), 1, 1.6, 0, 0, r(300, 800), r(.04, .07)]; },
    Laser: function () { return [1, 0, r(500, 1300), 0, r(.02, .06), r(.1, .25), any(0, 1, 2), r(1, 2), r(-14, -4), r(0, .6)]; },
    Jump: function () { return [1, 0, r(180, 380), .01, r(.03, .08), r(.1, .2), any(0, 1), 1.5, r(3, 9)]; },
    Blast: function () { return [1.3, 0, r(40, 120), .01, r(.1, .25), r(.4, .9), 4, r(1.5, 3), r(-1, .5), 0, 0, 0, 0, r(.4, 1), 0, r(0, .5)]; },
    Power: function () { return [1, 0, r(250, 500), .03, r(.15, .3), r(.25, .5), any(0, 1), 1.4, 0, 0, r(120, 260), r(.05, .09), 0, 0, 0, 0, r(0, .1), .7]; },
    Hit: function () { return [1, 0, r(150, 400), 0, .02, r(.06, .15), any(2, 4), 1.8, r(-6, -1), 0, 0, 0, 0, r(0, .8)]; },
    Alien: function () { return [1, 0, r(100, 900), r(0, .1), r(.15, .4), r(.2, .5), any(0, 1, 3), 1.2, r(-2, 2), 0, r(-200, 200), r(.05, .15), r(.05, .2), 0, r(0, 60), 0, r(0, .1), .8, 0, r(0, .5)]; }
  };
  var SL = { kind: 'Coin', snd: null, buf: null };
  var lab = {
    id: 'sound', name: 'Sound lab', glyph: g('<path d="M4 12h2.5M9 7v10M12.5 4v16M16 8v8M19.5 10.5v3"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Sound lab</h3><p class="o-muted" style="margin:0">Pick a kind of sound. Every press invents a new one, and you can keep the ones you like for videos or games.</p>' +
        '<div class="o-row c">' + Object.keys(KINDS).map(function (k) { return '<button class="o-btn big" data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>' +
        '<canvas data-c height="180" style="width:100%;height:120px;border-radius:12px;background:rgba(255,255,255,.04)"></canvas>' +
        '<div class="o-row c"><button class="o-btn" data-a="again">Play again</button><button class="o-btn" data-a="tweak">Change it a little</button><button class="o-btn pri" data-a="save">Save WAV</button></div>';
      var c = p.querySelector('[data-c]'), Z = null;
      function wave() {
        var x = c.getContext('2d'), W = c.width = c.clientWidth * 2, H = c.height; x.clearRect(0, 0, W, H); if (!SL.buf) return;
        x.fillStyle = getComputedStyle(doc.documentElement).getPropertyValue('--o-acc') || '#8cb8ff';
        for (var i = 0, n = Math.floor(W / 6), step = SL.buf.length / n; i < n; i++) { var m = 0; for (var j = Math.floor(i * step); j < (i + 1) * step; j += 4) m = Math.max(m, Math.abs(SL.buf[j] || 0)); var h = Math.max(3, Math.min(1, m) * H * .86); x.fillRect(i * 6, (H - h) / 2, 4, h); }
      }
      function play() {
        if (!Z || !SL.buf) return; if (Z.audioContext.state === 'suspended') Z.audioContext.resume();
        if (OASIS.settings.get('sound') === false) { sh.toast('Sound is off in Settings', { life: 2.5 }); return; }
        Z.volume = .3 * (OASIS.settings.get('volume') == null ? .7 : OASIS.settings.get('volume')); Z.playSamples([SL.buf]);
      }
      function build() { SL.buf = Z.buildSamples.apply(Z, SL.snd); wave(); play(); }
      lib('zzfx.js', 'ZZFX', p, function (z) { Z = z; wave(); });
      own(p, function (b) {
        if (!Z) return;
        if (b.dataset.k) { SL.kind = b.dataset.k; SL.snd = KINDS[SL.kind](); build(); }
        if (!SL.snd) { if (b.dataset.a) sh.toast('Pick a kind of sound first', { life: 2.5 }); return; }
        if (b.dataset.a === 'again') play();
        if (b.dataset.a === 'tweak') { SL.snd = SL.snd.map(function (v, i) { return i === 0 || i === 6 ? v : v * r(.85, 1.15); }); build(); }
        if (b.dataset.a === 'save') { var u = Z.wavURL([SL.buf]); save(u, 'oasis-' + SL.kind.toLowerCase() + '.wav'); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); }
      });
    }
  };

  /* =============================================================== SAND BOX (only runs while it is on screen) */
  var GW = 180, GH = 110, SB = { cell: new Uint8Array(GW * GH), life: new Uint8Array(GW * GH), el: 1, big: 3 };
  var EL = [['1', 'Sand'], ['2', 'Water'], ['3', 'Stone'], ['4', 'Seed'], ['5', 'Fire'], ['0', 'Erase']];
  var RGB = [[14, 15, 21], [232, 196, 128], [84, 158, 226], [126, 132, 146], [96, 190, 112], [255, 148, 62]];
  function sandStep() {
    var c = SB.cell, L = SB.life, x, y, i, k, d, n, dir = Math.random() < .5;
    function move(a, b) { var t = c[b], u = L[b]; c[b] = c[a]; L[b] = L[a]; c[a] = t; L[a] = u; }
    for (y = GH - 1; y >= 0; y--) for (k = 0; k < GW; k++) {
      x = dir ? k : GW - 1 - k; i = y * GW + x; var t = c[i]; if (!t || t === 3) continue;
      if (t === 1 || t === 2) {
        if (y < GH - 1) {
          var b = i + GW; if (!c[b] || (t === 1 && c[b] === 2)) { move(i, b); continue; }
          d = Math.random() < .5 ? 1 : -1;
          if (x + d >= 0 && x + d < GW && (!c[b + d] || (t === 1 && c[b + d] === 2))) { move(i, b + d); continue; }
        }
        if (t === 2) { d = Math.random() < .5 ? 1 : -1; for (n = 0; n < 3 && x + d >= 0 && x + d < GW && !c[i + d]; n++) { move(i, i + d); i += d; x += d; } }
      } else if (t === 4) {             // seeds fall, then drink water next to them and grow
        if (y < GH - 1 && !c[i + GW] && L[i] === 0) { move(i, i + GW); continue; }
        if (Math.random() < .12) { d = [1, -1, GW, -GW][Math.floor(Math.random() * 4)]; n = i + d;
          if (n >= 0 && n < c.length && Math.abs(n % GW - x) < 2 && c[n] === 2) { var up = i - GW + Math.floor(Math.random() * 3) - 1; if (up >= 0 && Math.abs(up % GW - x) < 2 && (!c[up] || c[up] === 2)) { c[n] = 0; L[n] = 0; c[up] = 4; L[up] = 1; } else { c[n] = 4; L[n] = 1; } } }
      } else if (t === 5) {             // fire climbs, burns plants, dies in water
        if (L[i] < 2) { c[i] = 0; L[i] = 0; continue; } L[i] -= 2;
        for (n = 0; n < 4; n++) { d = i + [1, -1, GW, -GW][n]; if (d < 0 || d >= c.length || Math.abs(d % GW - x) > 1) continue;
          if (c[d] === 4 && Math.random() < .25) { c[d] = 5; L[d] = 70; } else if (c[d] === 2) { c[i] = 0; L[i] = 0; break; } }
        if (c[i] && y > 0 && Math.random() < .6) { d = i - GW + Math.floor(Math.random() * 3) - 1; if (d >= 0 && Math.abs(d % GW - x) < 2 && !c[d]) move(i, d); }
      }
    }
  }
  var sand = {
    id: 'sand', name: 'Sand box', glyph: g('<path d="M3 20h18L14.5 9.5 11 15l-2.5-3z"/><path d="M12 3v.01M15 5.5v.01M9.5 6v.01"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Sand box</h3><div class="o-row">' + seg('el', EL, String(SB.el)) + '</div>' +
        '<canvas data-c width="' + GW + '" height="' + GH + '" aria-label="Sand box" style="width:100%;aspect-ratio:' + GW + '/' + GH + ';border-radius:12px;image-rendering:pixelated;touch-action:none;cursor:crosshair;border:1px solid var(--o-line2);background:#0e0f15"></canvas>' +
        '<div class="o-row" style="justify-content:space-between"><span class="o-muted">Seeds grow when they touch water. Fire burns them.</span><button class="o-btn" data-a="clear">Clear</button></div>';
      var c = p.querySelector('[data-c]'), x = c.getContext('2d'), im = x.createImageData(GW, GH), px = im.data, at = null, last = null, acc = 0, prev = 0;
      function pos(e) { var q = c.getBoundingClientRect(); return [(e.clientX - q.left) / q.width * GW, (e.clientY - q.top) / q.height * GH]; }
      function pour(a, b) {
        var n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))), R = SB.big, solid = SB.el === 3 || SB.el === 0;
        for (var s = 0; s <= n; s++) for (var j = -R; j <= R; j++) for (var k = -R; k <= R; k++) {
          var X = Math.round(a[0] + (b[0] - a[0]) * s / n) + k, Y = Math.round(a[1] + (b[1] - a[1]) * s / n) + j;
          if (X < 0 || Y < 0 || X >= GW || Y >= GH || j * j + k * k > R * R || (!solid && Math.random() > .22)) continue;
          var i = Y * GW + X; if (!solid && SB.cell[i]) continue; SB.cell[i] = SB.el; SB.life[i] = SB.el === 5 ? 90 : 0;
        }
      }
      c.addEventListener('pointerdown', function (e) { try { c.setPointerCapture(e.pointerId); } catch (_) {} at = last = pos(e); });
      c.addEventListener('pointermove', function (e) { if (at) at = pos(e); });
      ['pointerup', 'pointercancel'].forEach(function (v) { c.addEventListener(v, function () { if (at) pour(last, at); at = null; }); });
      this.frame = function (now) {
        acc = Math.min(50, acc + (prev ? now - prev : 16)); prev = now; if (acc < 15) return;
        if (at) { pour(last, at); last = at; }
        while (acc >= 15) { sandStep(); acc -= 16; }
        for (var i = 0, o = 0; i < SB.cell.length; i++, o += 4) { var t = SB.cell[i], q = RGB[t], v = t === 5 ? .55 + SB.life[i] / 200 + Math.random() * .2 : t ? .9 + ((i * 7919) % 13) / 90 : 1; px[o] = q[0] * v; px[o + 1] = q[1] * v; px[o + 2] = q[2] * v; px[o + 3] = 255; }
        x.putImageData(im, 0, 0);
      };
      own(p, function (b) { if (b.dataset.el) { SB.el = +b.dataset.el; pick(p, 'el', b); } if (b.dataset.a) { SB.cell.fill(0); SB.life.fill(0); } });
    }
  };

  /* =============================================================== DICE AND PICKS */
  var DC = { n: 2, out: '' };
  var dice = {
    id: 'dice', name: 'Dice and picks', glyph: g('<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/><circle class="f" cx="9" cy="9" r="1.3"/><circle class="f" cx="15" cy="15" r="1.3"/><circle class="f" cx="12" cy="12" r="1.3"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Dice and picks</h3><div class="o-big-num" data-o role="status">' + (DC.out || '·') + '</div><div class="o-muted" data-d style="text-align:center;min-height:21px"></div>' +
        '<div class="o-row c">' + seg('n', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], String(DC.n)) + '<span class="o-muted">dice</span></div>' +
        '<div class="o-row c">' + [4, 6, 8, 10, 12, 20, 100].map(function (s) { return '<button class="o-btn" data-s="' + s + '">d' + s + '</button>'; }).join('') + '<button class="o-btn" data-a="coin">Flip a coin</button></div>' +
        '<textarea class="o-ta" rows="4" data-l aria-label="Choices, one per line" placeholder="Can\'t decide? One choice per line"></textarea>' +
        '<div class="o-row c"><button class="o-btn pri" data-a="pick">Pick one for me</button></div>';
      var o = p.querySelector('[data-o]'), d = p.querySelector('[data-d]'), l = p.querySelector('[data-l]');
      l.value = st.get('picks', ''); l.addEventListener('input', function () { st.set('picks', l.value.slice(0, 4000)); });
      function show(big, small) { DC.out = esc(big); o.innerHTML = DC.out; o.style.fontSize = String(big).length > 8 ? '32px' : ''; d.textContent = small || ''; if (o.animate && !OASIS.settings.get('reducedMotion')) o.animate([{ transform: 'translateY(-10px) scale(1.12)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.4,.4,1)' }); sh.sfx.tap(); }
      own(p, function (b) {
        if (b.dataset.n) { DC.n = +b.dataset.n; pick(p, 'n', b); }
        if (b.dataset.s) { var a = [], sum = 0; for (var i = 0; i < DC.n; i++) { a.push(1 + rnd(+b.dataset.s)); sum += a[i]; } show(sum, DC.n > 1 ? a.join(' + ') : ''); }
        if (b.dataset.a === 'coin') show(rnd(2) ? 'Heads' : 'Tails');
        if (b.dataset.a === 'pick') { var c = l.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); if (c.length < 2) { d.textContent = 'Write at least two choices first'; return; } show(c[rnd(c.length)], 'out of ' + c.length); }
      });
    }
  };

  /* =============================================================== BEAT MAKER (16 steps, plays while the toolbox is open) */
  var ROWS = ['Kick', 'Snare', 'Clap', 'Hat', 'Bass', 'Bell'];
  var BEATS = {
    House: ['x...x...x...x...', '................', '....x.......x...', '..x...x...x...x.', '..x..x....x..x..', 'x.....x.....x...'],
    'Hip hop': ['x.....x...x.....', '....x.......x...', '................', 'x.x.x.x.x.x.x.xx', 'x.....x...x.....', '..........x...x.'],
    Drift: ['x.....x...x..x..', '....x.......x...', '............x...', 'xxxxxxxxxxxxxxxx', 'x..x..x.x..x..x.', '....x..x....x..x'],
    Empty: ['................', '................', '................', '................', '................', '................']
  };
  function grid(b) { return b.map(function (row) { return row.split('').map(function (c) { return c === 'x' ? 1 : 0; }); }); }
  var BT = st.get('beat', null) || { bpm: 112, g: grid(BEATS.House) }, BA = null;
  function hit(row, t, step, out) {
    var c = BA, v = c.createGain(); v.connect(out);
    function env(a, d) { v.gain.setValueAtTime(a, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d); }
    function osc(type, f, to, d) { var o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d * .5); o.connect(v); o.start(t); o.stop(t + d + .02); }
    function noise(type, f, d) { var s = c.createBufferSource(), q = c.createBiquadFilter(); s.buffer = BA._noise; q.type = type; q.frequency.value = f; s.connect(q); q.connect(v); s.start(t, Math.random() * .5); s.stop(t + d + .02); }
    if (row === 0) { env(.9, .32); osc('sine', 150, 42, .32); }
    if (row === 1) { env(.45, .18); noise('highpass', 1400, .18); osc('triangle', 210, 120, .14); }
    if (row === 2) { env(.45, .16); noise('bandpass', 1700, .16); }
    if (row === 3) { env(.16, .05); noise('highpass', 7500, .05); }
    if (row === 4) { env(.35, .24); osc('triangle', [55, 55, 65.4, 73.4][step >> 2], 0, .24); }
    if (row === 5) { env(.12, .5); osc('sine', [440, 523.3, 659.3, 784][(step * 7 + (step >> 2)) % 4], 0, .5); }
  }
  var beat = {
    id: 'beat', name: 'Beat maker', glyph: g('<path d="M9 18V6l10-2v11.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>'),
    render: function (p) {
      p.innerHTML = '<div class="o-row" style="justify-content:space-between"><h3>Beat maker</h3><div class="o-row">' + Object.keys(BEATS).map(function (k) { return '<button class="o-btn" data-beat="' + k + '">' + k + '</button>'; }).join('') + '</div></div>' +
        '<div data-g style="display:grid;grid-template-columns:52px repeat(16,1fr);gap:4px;align-items:center">' + ROWS.map(function (n, y) {
          return '<span class="o-muted" style="font-size:13px">' + n + '</span>' + BT.g[y].map(function (v, x) { return '<button data-c="' + y + ',' + x + '" aria-label="' + n + ' step ' + (x + 1) + '" aria-pressed="false" style="height:36px;min-width:0;padding:0;border-radius:6px;cursor:pointer;border:1px solid var(--o-line2)"></button>'; }).join('');
        }).join('') + '</div>' +
        '<div class="o-row c"><button class="o-btn big pri" data-a="play">Play</button><label class="o-row"><span class="o-muted">Speed</span><input class="o-range" type="range" min="60" max="180" data-bpm><b data-v style="min-width:32px"></b></label></div>' +
        '<p class="o-muted" style="margin:0;font-size:12px;text-align:center">Click the squares to add hits. <span class="o-kbd">Space</span> plays and stops. Your beat is saved.</p>';
      var cells = Array.prototype.slice.call(p.querySelectorAll('[data-c]')), sp = p.querySelector('[data-bpm]'), v = p.querySelector('[data-v]'), go = p.querySelector('[data-a]'), on = false, step = 0, next = 0, timer = 0, bus = null, q = [], lit = -1;
      function paint(x) { cells.forEach(function (b) { var c = b.dataset.c.split(','), s = +c[1]; if (x != null && s !== x) return; var full = BT.g[+c[0]][s]; b.setAttribute('aria-pressed', !!full); b.style.background = full ? 'var(--o-acc)' : s % 8 < 4 ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.04)'; b.style.filter = s === lit ? 'brightness(1.6)' : ''; }); }
      function keep() { st.set('beat', BT); }
      function tempo() { v.textContent = BT.bpm; sp.style.setProperty('--p', (BT.bpm - 60) / 1.2 + '%'); }
      function stop() { on = false; clearTimeout(timer); if (bus) { bus.gain.setTargetAtTime(0, BA.currentTime, .02); bus = null; } var o = lit; lit = -1; q = []; if (o >= 0) paint(o); go.textContent = 'Play'; }
      function run() {   // looks a little ahead, so a busy frame never makes the beat stumble
        if (!on) return; if (!p.isConnected || sh.current() !== 'tools') return stop();
        if (next < BA.currentTime) next = BA.currentTime + .05;
        while (next < BA.currentTime + .18) { for (var y = 0; y < 6; y++) if (BT.g[y][step]) hit(y, next, step, bus); q.push([next, step]); next += 15 / BT.bpm; step = (step + 1) % 16; }
        timer = setTimeout(run, 50);
      }
      function toggle() {
        if (on) return stop();
        if (OASIS.settings.get('sound') === false) { sh.toast('Sound is off in Settings', { life: 2.5 }); return; }
        if (!BA) { BA = new (window.AudioContext || window.webkitAudioContext)(); var b = BA._noise = BA.createBuffer(1, BA.sampleRate, BA.sampleRate), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        BA.resume(); bus = BA.createGain(); bus.gain.value = .8 * (OASIS.settings.get('volume') == null ? .7 : OASIS.settings.get('volume')); bus.connect(BA.destination);
        on = true; step = 0; next = BA.currentTime + .06; go.textContent = 'Stop'; run();
      }
      this.key = function (e) { if (e.code === 'Space' && !e.repeat) { toggle(); return true; } };
      this.frame = function () { if (!on) return; var s = -1; while (q.length && q[0][0] <= BA.currentTime) s = q.shift()[1]; if (s >= 0 && s !== lit) { var o = lit; lit = s; if (o >= 0) paint(o); paint(s); } };
      sp.value = BT.bpm; tempo(); paint();
      sp.addEventListener('input', function () { BT.bpm = +sp.value; tempo(); }); sp.addEventListener('change', keep);
      own(p, function (b) {
        if (b.dataset.c) { var c = b.dataset.c.split(','); BT.g[+c[0]][+c[1]] ^= 1; paint(+c[1]); keep(); }
        if (b.dataset.beat) { BT.g = grid(BEATS[b.dataset.beat]); paint(); keep(); }
        if (b.dataset.a) toggle();
      });
    }
  };

  /* =============================================================== PICTURE RESIZER (nothing leaves the computer) */
  var picture = {
    id: 'picture', name: 'Picture resizer', glyph: g('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M4 16l4.5-4.5 4 4 2.5-2.5 5 5"/><circle class="f" cx="15.5" cy="9.5" r="1.3"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Picture resizer</h3><p class="o-muted" style="margin:0">Make a picture smaller or change its type. It stays on this computer.</p>' +
        '<label data-drop style="display:grid;place-items:center;min-height:200px;border:1px dashed var(--o-line2);border-radius:12px;cursor:pointer;overflow:hidden;text-align:center"><input type="file" accept="image/*" data-f style="position:absolute;opacity:0;width:1px;height:1px"><span data-h>Drop a picture here, or click to choose one</span><canvas data-c hidden style="max-width:100%;max-height:220px"></canvas></label>' +
        '<div class="o-row c">' + seg('max', [['640', 'Small'], ['1280', 'Medium'], ['1920', 'Full HD'], ['0', 'Original size']], '1280') + seg('type', [['jpeg', 'JPG'], ['webp', 'WebP'], ['png', 'PNG']], 'jpeg') + '</div>' +
        '<div class="o-muted" data-m role="status" style="text-align:center;min-height:21px"></div><div class="o-row c"><button class="o-btn big pri" data-a="save" disabled>Save picture</button></div>';
      var f = p.querySelector('[data-f]'), c = p.querySelector('[data-c]'), h = p.querySelector('[data-h]'), m = p.querySelector('[data-m]'), b = p.querySelector('[data-a]'), drop = p.querySelector('[data-drop]'), img = null, name = '', size = 0, max = 1280, type = 'jpeg', out = null, job = 0;
      function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
      function draw() {
        if (!img) return; var k = max ? Math.min(1, max / Math.max(img.width, img.height)) : 1, x = c.getContext('2d'), my = ++job; b.disabled = true;
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.hidden = false; h.hidden = true;
        if (type === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (o) { if (my !== job) return; out = o; if (!o) { m.textContent = 'This picture is too big to convert here'; return; } b.disabled = false; m.textContent = img.width + ' × ' + img.height + ', ' + kb(size) + ' → ' + c.width + ' × ' + c.height + ', ' + kb(o.size); }, 'image/' + type, .86);
      }
      function take(file) {
        if (!file) return; m.textContent = 'Opening…';
        createImageBitmap(file).then(function (i) { if (img) img.close(); img = i; name = file.name.replace(/\.[^.]+$/, ''); size = file.size; draw(); }, function () { m.textContent = 'That file could not be opened as a picture'; });
      }
      f.addEventListener('change', function () { take(f.files[0]); f.value = ''; });
      ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.borderColor = ev === 'dragenter' || ev === 'dragover' ? 'var(--o-acc)' : ''; if (ev === 'drop') take(e.dataTransfer.files[0]); }); });
      own(p, function (n) {
        if (n.dataset.max) { max = +n.dataset.max; pick(p, 'max', n); draw(); }
        if (n.dataset.type) { type = n.dataset.type; pick(p, 'type', n); draw(); }
        if (n.dataset.a && out) { var u = URL.createObjectURL(out); save(u, name + '-' + c.width + 'x' + c.height + '.' + (type === 'jpeg' ? 'jpg' : type)); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); sh.sfx.ok(); }
      });
    }
  };

  /* =============================================================== TO-DO LIST */
  function todos() { return st.get('todo', null) || []; }
  function addTodo(t) { t = t.trim().slice(0, 200); if (!t) return false; var a = todos(); a.push({ id: Date.now() + Math.random(), t: t, d: 0 }); st.set('todo', a); return true; }
  var todoN = null;
  var todo = {
    id: 'todo', name: 'To-do list', glyph: g('<path d="M4 7l1.5 1.5L8.5 5.5M4 16l1.5 1.5 3-3M12 7h8M12 16h8"/>'),
    live: function () { if (todoN == null) todoN = todos().filter(function (x) { return !x.d; }).length; return todoN ? String(todoN) : ''; },
    render: function (p) {
      p.innerHTML = '<h3>To-do list</h3><form class="o-row" style="flex-wrap:nowrap"><input class="o-in" data-i maxlength="200" placeholder="What needs doing?" aria-label="New to-do" autocomplete="off" style="flex:1;min-width:0"><button class="o-btn pri" type="submit">Add</button></form>' +
        '<ul class="o-scroll" data-l style="list-style:none;margin:0;padding:0;flex:1;min-height:160px"></ul><div class="o-row" style="justify-content:space-between"><span class="o-muted" data-n role="status"></span><button class="o-btn" data-a="tidy">Remove finished</button></div>' +
        '<p class="o-muted" style="margin:0;font-size:12px">From the home screen: <span class="o-kbd">Ctrl</span> <span class="o-kbd">K</span>, then <b>+ buy milk</b> adds it here.</p>';
      var l = p.querySelector('[data-l]'), i = p.querySelector('[data-i]'), n = p.querySelector('[data-n]');
      function draw() {
        var a = todos(), left = a.filter(function (x) { return !x.d; }).length; todoN = left;
        l.innerHTML = a.slice().sort(function (x, y) { return x.d - y.d; }).map(function (x) {
          return '<li style="display:flex;gap:12px;align-items:center;padding:8px 4px;border-bottom:1px solid var(--o-line)"><label style="flex:1;min-width:0;display:flex;gap:12px;align-items:center;cursor:pointer;overflow-wrap:anywhere;' + (x.d ? 'text-decoration:line-through;color:var(--o-ink3)' : '') + '"><input type="checkbox" data-k="' + x.id + '"' + (x.d ? ' checked' : '') + ' style="width:18px;height:18px;flex:none;accent-color:var(--o-acc)">' + esc(x.t) + '</label><button class="o-btn" data-x="' + x.id + '" aria-label="Remove ' + esc(x.t) + '" style="height:28px;padding:0 10px">×</button></li>';
        }).join('') || '<li class="o-muted" style="padding:12px 4px">Nothing to do. Add something above.</li>';
        n.textContent = a.length ? left + ' left' : '';
      }
      p.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); if (addTodo(i.value)) { i.value = ''; draw(); sh.sfx.tick(); } i.focus(); });
      l.addEventListener('change', function (e) { var k = e.target.dataset.k; if (!k) return; st.set('todo', todos().map(function (x) { if (String(x.id) === k) x.d = x.d ? 0 : 1; return x; })); draw(); sh.sfx.ok(); });
      own(p, function (b) { if (b.dataset.x) st.set('todo', todos().filter(function (x) { return String(x.id) !== b.dataset.x; })); if (b.dataset.a) st.set('todo', todos().filter(function (x) { return !x.d; })); if (b.dataset.x || b.dataset.a) draw(); });
      draw();
    }
  };

  TOOLS.push(qr, sketch, lab, beat, sand, dice, picture, todo);

  // Every tool gets a fresh box each time it opens. The toolbox reuses one pane, so without this the listeners of
  // earlier visits stay alive: on a second visit to the Stopwatch, one press on Start would start it and stop it again.
  TOOLS.forEach(function (t) {
    var draw = t.render;
    t.render = function (pane, T) { var box = doc.createElement('div'); box.style.display = 'contents'; pane.appendChild(box); return draw.call(this, box, T); };
  });

  /* =============================================================== QUICK FIND (home screen only) */
  if (!sh.home) return;
  var FINDS = OASIS.FINDS = OASIS.FINDS || [];
  var css = doc.createElement('style');
  css.textContent = '.o-win.o-find{right:auto;left:50%;bottom:auto;top:16vh;height:auto;max-height:64vh;transform:translate(-50%,8px)}.o-win.o-find.open{transform:translate(-50%,0)}' +
    '.o-find .o-body{flex-direction:column;padding:0 16px 16px;gap:8px}.o-find .o-in{width:100%;box-sizing:border-box;min-height:44px;font-size:16px}' +
    '.o-find ul{list-style:none;margin:0;padding:0;max-height:44vh}.o-find li{display:flex;gap:12px;align-items:baseline;padding:10px 12px;border-radius:8px;cursor:pointer;color:var(--o-ink2)}' +
    '.o-find li.on{background:rgba(255,255,255,.1);color:var(--o-ink)}.o-find li b{font-weight:500}.o-find li span{margin-left:auto;font-size:13px;color:var(--o-ink3);white-space:nowrap}';
  css.textContent += '@media(max-width:480px){#find-btn{display:none}}';
  doc.head.appendChild(css);
  var awake = null;
  function keepAwake() {
    if (awake) { awake.release(); awake = null; sh.toast('The screen can sleep again', { life: 2.5 }); return; }
    navigator.wakeLock.request('screen').then(function (w) { awake = w; w.addEventListener('release', function () { if (awake === w) awake = null; }); sh.toast('The screen stays awake while OASIS is in front', { life: 3 }); }, function () { sh.toast('This browser did not allow it', { life: 2.5 }); });
  }
  sh.app('keys', { title: 'Keyboard shortcuts', kind: 'win', w: 460, h: 480, build: function (body) {
    body.innerHTML = '<ul class="o-list o-scroll" style="flex:1;margin:0;padding:0 24px 20px">' + [['Quick find', 'Ctrl K'], ['Browse worlds', '← →'], ['Open the world in front', 'Enter'], ['Toolbox', 'Alt T'], ['Calendar', 'Alt C'], ['Personalise', 'Alt P'], ['O-Store', 'Alt S'], ['Atlas', 'Alt A'], ['Huddle', 'Alt H'], ['Close or go back', 'Esc'], ['Full screen', 'F11']].map(function (k) { return '<li><span>' + k[0] + '</span><span>' + k[1].split(' ').map(function (x) { return '<span class="o-kbd">' + x + '</span>'; }).join(' ') + '</span></li>'; }).join('') + '</ul>';
  } });
  function items() {
    var S = OASIS.settings, a = [];
    OASIS.worlds.all().forEach(function (w) { a.push([w.name, w.status === 'playable' ? 'World' : 'Coming soon', w.genre || '', function () { if (OASIS.ui.reveal) OASIS.ui.reveal(w); if (w.status === 'playable') OASIS.ui.launch(w); }]); });
    TOOLS.forEach(function (t) { a.push([t.name, 'Tool', '', function () { sh.open('tools', t.id); }]); });
    [['O-Store', 'store', 'shop buy gear'], ['Calendar', 'calendar', 'events reminders'], ['Personalise', 'personalise', 'theme look colours']].forEach(function (x) { a.push([x[0], 'App', x[2], function () { sh.open(x[1]); }]); });
    if (OASIS.huddle && OASIS.huddle.toggle) a.push(['Huddle', 'App', 'chat call friends', function () { OASIS.huddle.toggle(); }]);
    a.push(['Settings', 'App', 'volume quality name', function () { doc.getElementById('settings-btn').click(); }]);
    a.push([S.get('sound') === false ? 'Turn sound on' : 'Turn sound off', 'Action', 'mute unmute', function () { S.set('sound', S.get('sound') === false); }]);
    [['auto', 'Sky follows the real time'], ['day', 'Make it day'], ['sunset', 'Make it sunset'], ['night', 'Make it night']].forEach(function (x) { if (S.get('skyMode') !== x[0]) a.push([x[1], 'Action', 'sky sun', function () { S.set('skyMode', x[0]); }]); });
    a.push(['Full screen', 'Action', 'f11', function () { doc.getElementById('fs-btn').click(); }]);
    a.push(['Surprise me', 'Action', 'random world any', function () { var w = OASIS.worlds.all().filter(function (x) { return x.status === 'playable'; }); if (w.length && OASIS.ui.reveal) OASIS.ui.reveal(w[rnd(w.length)]); }]);
    a.push(['Keyboard shortcuts', 'App', 'keys help hotkeys', function () { sh.open('keys'); }]);
    if (navigator.wakeLock) a.push([awake ? 'Let the screen sleep' : 'Keep the screen awake', 'Action', 'sleep lock display', keepAwake]);
    FINDS.forEach(function (f) { try { a = a.concat(f() || []); } catch (e) { console.error(e); } });
    return a;
  }
  function score(it, q) {   // name starts > word starts > contains > letters in order > keywords
    var n = it[0].toLowerCase(), i = n.indexOf(q); if (i === 0) return 5; if (i > 0) return /\W/.test(n[i - 1]) ? 4 : 3;
    if (it[2].toLowerCase().indexOf(q) >= 0) return 2;
    if (q.length > 2) { var k = 0; for (var j = 0; j < n.length && k < q.length; j++) if (n[j] === q[k]) k++; if (k === q.length) return 1; } return 0;
  }
  function sum(q) {   // digits and + - * / ( ) . only, so nothing but arithmetic can run
    if (!/^[\d\s+\-*\/().]+$/.test(q) || !/\d\s*[+\-*\/]/.test(q) || q.indexOf('//') >= 0) return null;
    try { var v = Function('"use strict";return (' + q + ')')(); return isFinite(v) ? String(+v.toPrecision(12)) : null; } catch (e) { return null; }
  }
  var inp, ul, rows = [], sel = 0;
  function mark() { Array.prototype.forEach.call(ul.children, function (li, i) { var on = i === sel; li.classList.toggle('on', on); li.setAttribute('aria-selected', on); if (on) { inp.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); } }); }
  function list() {
    var q = inp.value.trim().toLowerCase(), a = items(), v = sum(q);
    rows = q ? a.map(function (it, i) { return { it: it, s: score(it, q), i: i }; }).filter(function (x) { return x.s; }).sort(function (x, y) { return y.s - x.s || x.i - y.i; }).map(function (x) { return x.it; }) : a;
    if (!q) { var old = st.get('finds', []); rows = old.map(function (n) { return a.find(function (it) { return it[0] === n; }); }).filter(Boolean); rows = rows.concat(a.filter(function (it) { return rows.indexOf(it) < 0; })); }
    if (q[0] === '+' && q.length > 1) { var text = inp.value.trim().slice(1).trim(); rows = text ? [['Add to-do: ' + text, 'To-do list', '', function () { addTodo(text); todoN = null; sh.toast('Added to your to-do list', { life: 2.2 }); }]] : []; }
    if (v != null) rows = [['= ' + v, 'Copy', '', function () { if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { sh.toast('Copied <b>' + v + '</b>', { life: 2.2 }); }, function () {}); }]];
    sel = 0; inp.removeAttribute('aria-activedescendant');
    ul.innerHTML = rows.map(function (it, i) { return '<li role="option" id="o-find-' + i + '" data-i="' + i + '"><b>' + esc(it[0]) + '</b><span>' + it[1] + '</span></li>'; }).join('') || '<div class="o-muted" style="padding:10px 12px">Nothing by that name</div>'; mark();
  }
  function run(i) { var it = rows[i]; if (!it) return; if (it[1] !== 'Copy' && it[1] !== 'To-do list') st.set('finds', [it[0]].concat(st.get('finds', []).filter(function (n) { return n !== it[0]; })).slice(0, 5)); sh.close(); it[3](); }
  sh.app('find', {
    title: 'Quick find', kind: 'win', w: 560, h: 480,
    build: function (body, el) {
      el.classList.add('o-find'); el.querySelector('.sub').textContent = 'Ctrl + K';
      body.innerHTML = '<input class="o-in" role="combobox" aria-expanded="true" aria-controls="o-find-list" aria-label="Find a world, tool or action" placeholder="Find a world, tool or action, or type a sum" autocomplete="off" spellcheck="false"><ul class="o-scroll" role="listbox" id="o-find-list"></ul>';
      inp = body.querySelector('input'); ul = body.querySelector('ul');
      inp.addEventListener('input', list);
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % (rows.length || 1); mark(); e.preventDefault(); }
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); run(sel); }
      });
      ul.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) run(+li.dataset.i); });
    },
    open: function () { inp.value = ''; list(); setTimeout(function () { inp.focus(); }, 60); }
  });
  // a closed window must not keep the keyboard, or the arrow keys and Ctrl + K stay dead on the home screen
  OASIS.on('shell-modal', function (on) { var e = doc.activeElement; if (!on && e && e.closest && e.closest('.o-win, .o-sheet, .o-full')) e.blur(); });
  function booting() { var b = doc.getElementById('boot'); return !!b && getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility !== 'hidden' && +getComputedStyle(b).opacity > 0.05; }
  window.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.code !== 'KeyK') return;
    var mine = sh.current() === 'find';   // Huddle has its own Ctrl + K; typing, sign-in and a world's page keep the key too
    if (!mine && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '') || e.target.isContentEditable || (OASIS.huddle && OASIS.huddle.isOpen && OASIS.huddle.isOpen()) ||
      (OASIS.accountUI && OASIS.accountUI.isOpen()) || doc.querySelector('.reveal.open, .reveal.on') || booting())) return;
    e.preventDefault(); e.stopImmediatePropagation(); sh.toggle('find');
  }, true);
  var set = doc.getElementById('settings-btn');
  if (set) {
    var btn = doc.createElement('button'); btn.className = 'icon-btn'; btn.id = 'find-btn'; btn.title = 'Quick find (Ctrl + K)'; btn.setAttribute('aria-label', 'Quick find');
    btn.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>'; set.parentNode.insertBefore(btn, set);
    btn.addEventListener('click', function () { sh.toggle('find'); });
  }
})(window.OASIS);
