/* OASIS ARCADE · drawing games */
(function () {
  'use strict';
  /* collects one pen stroke on a canvas: {start, move, end} callbacks get the list of points */
  function pen(A, v, h) {
    let p = null;
    A.on(v.c, 'pointerdown', e => { try { v.c.setPointerCapture(e.pointerId); } catch (_) {} p = [A.at(e, v.c)]; h.start && h.start(p); });
    A.on(v.c, 'pointermove', e => { if (!p) return; const q = A.at(e, v.c), l = p[p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 2) return; p.push(q); h.move && h.move(p); });
    A.on(v.c, 'pointerup pointercancel', () => { if (!p) return; const q = p; p = null; h.end && h.end(q); });
  }
  const line = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); };
  /* n points evenly spaced along a path */
  function even(p, n) {
    const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const T = L[L.length - 1] || 1, out = []; let j = 1;
    for (let i = 0; i < n; i++) { const d = T * i / n; while (j < p.length - 1 && L[j] < d) j++; const k = (d - L[j - 1]) / ((L[j] - L[j - 1]) || 1); out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * k, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * k]); }
    return out;
  }

  /* ---------------------------------------------------------------- TRUE ROUND */
  const poly = n => a => { const s = 2 * Math.PI / n, m = ((a % s) + s) % s - s / 2; return Math.cos(Math.PI / n) / Math.cos(m); };
  const SH = { Circle: () => 1, Square: poly(4), Triangle: poly(3) };
  function shapeScore(p, f) {
    const q = even(p, 180); let cx = 0, cy = 0; q.forEach(a => { cx += a[0]; cy += a[1]; }); cx /= 180; cy /= 180;
    const pol = q.map(a => [Math.atan2(a[1] - cy, a[0] - cx), Math.hypot(a[0] - cx, a[1] - cy)]), R = pol.reduce((s, a) => s + a[1], 0) / 180;
    let turn = 0; for (let i = 1; i < 180; i++) { let d = pol[i][0] - pol[i - 1][0]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn += d; }
    if (R < 40) return { bad: 'Bigger. That one is hiding.' }; if (Math.abs(turn) < 5.2) return { bad: 'Go all the way around.' }; if (Math.abs(turn) > 8) return { bad: 'Once around is plenty.' };
    let best = 9, rot = 0, sz = R;
    for (let i = 0; i < 120; i++) { const r = i / 120 * 2 * Math.PI, w = pol.map(a => f(a[0] + r)), k = pol.reduce((s, a, j) => s + a[1] * w[j], 0) / w.reduce((s, x) => s + x * x, 0), e = Math.sqrt(pol.reduce((s, a, j) => s + (a[1] - k * w[j]) ** 2, 0) / 180) / R; if (e < best) { best = e; rot = r; sz = k; } }
    const gap = Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) / R;
    return { score: Math.max(0, 100 - best * 330 - Math.max(0, gap - .12) * 22), cx, cy, rot, sz };
  }
  ARC.shapeScore = shapeScore;   // the sign on the front page uses it too
  ARC.add({
    id: 'true-round', name: 'True Round', line: 'One stroke. How perfect is your circle?', cat: 'Draw', bg: '#ffcf4a', ink: '#2b1d00', pop: '#e4492f',
    art: '<rect width="120" height="80" fill="#ffcf4a"/><path d="M60 14c17-1 28 11 27 26S75 67 59 66 33 55 33 40s10-24 24-27" fill="none" stroke="#e4492f" stroke-width="7" stroke-linecap="round"/><circle cx="60" cy="40" r="3" fill="#2b1d00"/>',
    play(root, A) {
      A.html('<canvas class="full"></canvas><div class="over t"><div class="row">' + Object.keys(SH).map((s, i) => '<button class="b q" data-s="' + s + '" aria-pressed="' + !i + '">' + s + '</button>').join('') + '</div></div><div class="over d"><div class="huge" id="n"></div><p id="m">Draw a circle in one go.</p></div>');
      const v = A.canvas(A.$('canvas')), g = v.g; let s = 'Circle';
      const msg = t => { A.$('#m').textContent = t; }, best = () => { const b = A.getBest(s); return b == null ? '' : ' Your best is ' + b.toFixed(1) + '%.'; };
      const wipe = () => { g.clearRect(0, 0, v.w, v.h); A.$('#n').textContent = ''; }; v.onsize = wipe;
      A.$$('[data-s]').forEach(b => A.on(b, 'click', () => { s = b.dataset.s; A.$$('[data-s]').forEach(x => x.setAttribute('aria-pressed', x === b)); wipe(); msg('Draw a ' + s.toLowerCase() + ' in one go.' + best()); }));
      const ink = () => { g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#e4492f'; };
      pen(A, v, {
        start: () => { wipe(); msg(''); },
        move: p => { ink(); g.beginPath(); g.moveTo(...p[p.length - 2]); g.lineTo(...p[p.length - 1]); g.stroke(); if (p.length % 5 === 0) A.tone(220 + p.length * 1.4, .05, 'sine', .05); },
        end: p => {
          const r = p.length < 8 ? { bad: 'That was a dot. A brave dot.' } : shapeScore(p, SH[s]); if (r.bad) { msg(r.bad); A.bad(); return; }
          g.save(); g.setLineDash([3, 9]); g.lineWidth = 3; g.strokeStyle = '#2b1d00'; g.beginPath(); for (let i = 0; i <= 180; i++) { const a = i / 180 * 2 * Math.PI, d = SH[s](a + r.rot) * r.sz; g.lineTo(r.cx + Math.cos(a) * d, r.cy + Math.sin(a) * d); } g.stroke(); g.restore();
          const n = Math.round(r.score * 10) / 10; A.$('#n').textContent = n.toFixed(1) + '%'; const nb = A.best(s, n);
          msg((nb ? 'New best. ' : '') + (n > 97 ? 'Are you a compass?' : n > 92 ? 'Wheel makers would like a word.' : n > 84 ? 'It would roll, mostly.' : n > 70 ? 'A confident potato.' : 'Art, though.') + (nb ? '' : best()));
          if (n > 90) { A.good(); A.oc(n > 96 ? 15 : 8, s + ' ' + n.toFixed(1) + '%'); } else A.tone(330, .2);
        }
      });
      if (A.getBest(s)) msg('Draw a circle in one go.' + best());
    }
  });

  /* ---------------------------------------------------------------- SEEN ONCE */
  const S = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const T = Math.PI * 2, EMB = [
    ['Lantern Moth', [S(40, t => [50 + 34 * Math.sin(t * T) * (1 + .35 * Math.cos(2 * t * T)), 46 + 26 * Math.sin(2 * t * T)]), [[50, 20], [50, 80]]]],
    ['Tidebell', [[[24, 66], [30, 60], [34, 34], [50, 20], [66, 34], [70, 60], [76, 66], [24, 66]], S(20, t => [50 + 7 * Math.cos(t * T), 74 + 7 * Math.sin(t * T)])]],
    ['Split Sun', [S(24, t => [46 + 26 * Math.cos(Math.PI / 2 + t * Math.PI), 50 + 26 * Math.sin(Math.PI / 2 + t * Math.PI)]), [[46, 24], [46, 76]], [[56, 34], [82, 24]], [[56, 50], [86, 50]], [[56, 66], [82, 76]]]],
    ['Stair Fish', [[[14, 50], [32, 30], [44, 30], [44, 40], [56, 40], [56, 50], [68, 50], [86, 32], [86, 68], [68, 50], [34, 70], [14, 50]], S(12, t => [28 + 3 * Math.cos(t * T), 46 + 3 * Math.sin(t * T)])]],
    ['Knot of Three', [S(90, t => [50 + 11 * (Math.sin(t * T) + 2 * Math.sin(2 * t * T)), 50 + 11 * (Math.cos(t * T) - 2 * Math.cos(2 * t * T))])]],
    ['Night Key', [S(24, t => [32 + 15 * Math.cos(t * T), 36 + 15 * Math.sin(t * T)]), [[42, 47], [78, 83]], [[66, 71], [74, 63]], [[74, 79], [82, 71]]]],
    ['Paper Crown', [[[18, 72], [14, 32], [34, 50], [50, 22], [66, 50], [86, 32], [82, 72], [18, 72]], [[22, 62], [78, 62]]]],
    ['Snail Post', [S(60, t => [54 + (4 + 24 * t) * Math.cos(t * T * 2.2), 46 + (4 + 24 * t) * Math.sin(t * T * 2.2)]), [[14, 76], [86, 76]], [[20, 76], [18, 52]]]]
  ];
  ARC.add({
    id: 'seen-once', name: 'Seen Once', line: 'Look at an emblem for three seconds, then draw it from memory.', cat: 'Draw', bg: '#f2f5f7', ink: '#1d2b3a', pop: '#5a8dee',
    art: '<rect width="120" height="80" fill="#dfe8f1"/><g fill="none" stroke="#1d2b3a" stroke-width="4" stroke-linejoin="round"><path d="M18 56l-3-29 13 13 11-20 11 20 13-13-3 29z"/><path d="M70 57l-1-25 14 9 8-19 9 21 13-12-5 27z" stroke="#5a8dee" stroke-dasharray="5 6"/></g>',
    play(root, A) {
      A.html('<div class="col mid"><h2 id="h"></h2><canvas style="width:min(92vw,58vh,460px);aspect-ratio:1;background:#fff;border-radius:18px;touch-action:none"></canvas><p id="m" style="margin-top:12px"></p><div class="row"><button class="b" id="go">Start</button><button class="b q" id="cl">Wipe the page</button></div></div>');
      const v = A.canvas(A.$('canvas')), g = v.g, H = A.$('#h'), M = A.$('#m'), go = A.$('#go'), cl = A.$('#cl'); let deck = A.shuffle(EMB), i = 0, mine = [], st = 'idle', tot = 0;
      const show = (paths, col, sc, w, dash) => { g.save(); g.setLineDash(dash || []); g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; paths.forEach(p => line(g, p.map(q => [q[0] * sc, q[1] * sc]))); g.restore(); };
      const k = () => v.w / 100, draw = () => { g.clearRect(0, 0, v.w, v.h); if (st === 'look' || st === 'done') show(deck[i][1], st === 'done' ? '#5a8dee' : '#1d2b3a', k(), st === 'done' ? 9 : 5); if (st !== 'look') show(mine, '#1d2b3a', k(), 4); }; v.onsize = draw;
      const dense = ps => ps.flatMap(p => { let L = 0; for (let j = 1; j < p.length; j++) L += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); return even(p, Math.max(2, Math.round(L / 2))); });
      const fit = q => { const xs = q.map(a => a[0]), ys = q.map(a => a[1]), x = Math.min(...xs), y = Math.min(...ys), s = Math.max(Math.max(...xs) - x, Math.max(...ys) - y) || 1; return q.map(a => [(a[0] - x) / s, (a[1] - y) / s]); };
      const miss = (a, b) => a.reduce((s, p) => s + Math.min(.3, Math.min(...b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))), 0) / a.length;
      const look = () => { st = 'look'; mine = []; H.textContent = deck[i][0]; M.textContent = 'Look closely.'; go.hidden = cl.hidden = true; draw(); A.tone(440, .1); A.after(3000, () => { st = 'draw'; draw(); H.textContent = 'Now draw the ' + deck[i][0]; M.textContent = 'As many strokes as you like.'; go.hidden = cl.hidden = false; go.textContent = 'Check it'; A.tone(660, .1); }); };
      H.textContent = 'Five emblems, three seconds each'; M.textContent = 'They belong to places that don’t exist, so you can’t have seen them before.'; cl.hidden = true;
      pen(A, v, { start: p => { if (st === 'draw') mine.push([]); }, move: p => { if (st !== 'draw') return; mine[mine.length - 1] = p.map(q => [q[0] / k(), q[1] / k()]); draw(); }, end: () => { mine = mine.filter(p => p.length > 1); } });
      A.on(cl, 'click', () => { mine = []; draw(); });
      A.on(go, 'click', () => {
        if (st === 'idle') return look();
        if (st === 'draw') {
          if (!mine.length) { M.textContent = 'The page is still empty.'; return; }
          const a = fit(dense(mine)), b = fit(dense(deck[i][1])), n = Math.max(0, Math.round(100 - (miss(a, b) + miss(b, a)) / 2 * 700)); tot += n; st = 'done'; draw(); H.textContent = n + ' out of 100'; M.textContent = n > 80 ? 'Photographic.' : n > 60 ? 'The real one is in blue. Very close.' : n > 35 ? 'The real one is in blue. You got the idea of it.' : 'The real one is in blue. Yours has more soul.'; go.textContent = i < 4 ? 'Next emblem' : 'See the total'; cl.hidden = true; n > 60 ? A.good() : A.tone(300, .2); return;
        }
        if (st === 'done' && i < 4) { i++; return look(); }
        if (st === 'done') { st = 'end'; const nb = A.best('total', tot); H.textContent = tot + ' out of 500'; M.textContent = nb ? 'Your best memory yet.' : 'Your best is ' + A.getBest('total') + '.'; go.textContent = 'Five more'; A.oc(tot / 25, tot + ' points'); return; }
        deck = A.shuffle(EMB); i = 0; tot = 0; look();
      });
    }
  });

  /* ---------------------------------------------------------------- DRAW AN ISLAND */
  ARC.add({
    id: 'draw-an-island', name: 'Draw an Island', line: 'Sketch a coastline and watch it grow mountains and towns.', cat: 'Draw', bg: '#1f7fa3', ink: '#f3fbff', pop: '#ffd98a',
    art: '<rect width="120" height="80" fill="#1f7fa3"/><path d="M26 46c-4-16 14-26 31-23s34 2 37 18-15 22-33 21-31 0-35-16z" fill="#ffe2a6"/><path d="M34 45c-2-11 12-17 25-15s25 2 27 12-12 15-26 14-24-1-26-11z" fill="#5fae5b"/><path d="M50 47l11-19 11 19z" fill="#7c6f66"/><path d="M57 35l4-7 4 7z" fill="#fff"/>',
    play(root, A) {
      A.html('<canvas class="full"></canvas><div class="over t"><h2 id="h" style="margin:0">Draw a coastline</h2><p id="m">One loop, any shape. The sea fills in the rest.</p></div><div class="over d"><div class="row"><button class="b" id="sv" hidden>Save the map</button><button class="b q" id="cl" hidden>Draw another</button></div></div>');
      const v = A.canvas(A.$('canvas')), g = v.g; let st = 'draw', anim = null;
      const sea = () => { g.fillStyle = '#1f7fa3'; g.fillRect(0, 0, v.w, v.h); g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 2; for (let y = 20; y < v.h; y += 34) for (let x = (y * 7) % 90; x < v.w; x += 120) { g.beginPath(); g.arc(x, y, 9, 3.5, 5.9); g.stroke(); } };
      const reset = () => { st = 'draw'; if (anim) anim(); sea(); A.$('#h').textContent = 'Draw a coastline'; A.$('#m').textContent = 'One loop, any shape. The sea fills in the rest.'; A.$('#sv').hidden = A.$('#cl').hidden = true; }; v.onsize = reset; reset();
      const name = () => { const a = ['Mar', 'Tol', 'Ves', 'Ka', 'Ori', 'Bel', 'Su', 'Pen', 'Ila', 'Dro', 'Nim', 'Quo'], b = ['ra', 'lo', 'mi', 'the', 'sa', 'ne', 'vo', 'ri'], c = ['n', 'th', 'sey', 'port', 'wick', 'na', 'mere', 'dale']; return A.pick(a) + (Math.random() < .5 ? A.pick(b) : '') + A.pick(c); };
      function grow(p) {
        const N = 5, W = Math.ceil(v.w / N), H = Math.ceil(v.h / N), m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d', { willReadFrequently: true }); mg.beginPath(); p.forEach(q => mg.lineTo(q[0] / N, q[1] / N)); mg.closePath(); mg.fill('nonzero');
        const px = mg.getImageData(0, 0, W, H).data, D = new Float32Array(W * H), s = Math.random() * 99, ns = (x, y) => Math.sin(x * .16 + s) * Math.cos(y * .19 - s) + .5 * Math.sin(x * .41 + y * .33 + s * 2) + .25 * Math.sin(x * .9 - y * .8);
        for (let i = 0; i < W * H; i++) D[i] = px[i * 4 + 3] > 100 ? 999 : 0;
        const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : D[y * W + x]);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (D[y * W + x]) D[y * W + x] = Math.min(D[y * W + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.41, at(x + 1, y - 1) + 1.41);
        let top = 0, land = 0; for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) if (D[y * W + x]) { const d = D[y * W + x] = Math.min(D[y * W + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.41, at(x - 1, y + 1) + 1.41); land++; if (d > top) top = d; }
        if (land < 260 || top < 5) { A.$('#m').textContent = 'That is a rock with ambition. Draw a bigger loop.'; A.after(1400, reset); return; }
        st = 'grow'; const cells = []; let peak = [0, 0, -9], spots = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = D[y * W + x]; if (!d) continue; const h = d / Math.max(top, 14) + ns(x, y) * .13, c = d < 2.6 ? '#ffe2a6' : h > .8 ? '#f4f7f8' : h > .62 ? '#8a7d74' : h > .5 ? '#a09a78' : h > .32 ? '#3f8a4c' : h > .2 ? '#5fae5b' : '#8fcb72'; cells.push([x, y, d, c, h]); if (h > peak[2]) peak = [x, y, h]; if (d > 3.5 && d < 7 && h < .4) spots.push([x, y]); }
        const towns = []; A.shuffle(spots).forEach(q => { if (towns.length < Math.min(5, 1 + land / 900) && towns.every(t => Math.hypot(t[0] - q[0], t[1] - q[1]) > 20)) towns.push(q); });
        sea(); const isl = name(); let shown = 0; const all = top + 3;
        anim = A.loop(dt => {
          const was = shown; shown += dt * all / (A.still ? .01 : 1.7); cells.forEach(c => { if (c[2] > was && c[2] <= shown) { g.fillStyle = c[3]; g.fillRect(c[0] * N, c[1] * N, N + .5, N + .5); } });
          if (Math.floor(shown / 3) !== Math.floor(was / 3)) A.tone(200 + shown * 14, .09, 'sine', .07);
          if (shown < all) return; anim(); st = 'done';
          cells.forEach(c => { if (c[4] > .32 && c[4] < .5 && Math.random() < .13) { g.fillStyle = '#2c6b3b'; g.beginPath(); g.moveTo(c[0] * N - 4, c[1] * N + 3); g.lineTo(c[0] * N, c[1] * N - 7); g.lineTo(c[0] * N + 4, c[1] * N + 3); g.fill(); } });
          g.textAlign = 'center'; const lab = (t, x, y, f) => { g.font = f; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,45,60,.85)'; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); };
          towns.forEach((t, i) => { const x = t[0] * N, y = t[1] * N; g.fillStyle = '#c9402f'; for (let j = 0; j < 4 + (i ? 0 : 4); j++) g.fillRect(x - 10 + (j % 4) * 6, y - 4 + (j > 3) * 6, 4, 4); lab(name(), x, y - 9, '500 13px "Space Grotesk"'); });
          lab('Mount ' + name(), peak[0] * N, peak[1] * N - 8, '600 14px "Space Grotesk"');
          A.$('#h').textContent = 'The island of ' + isl; A.$('#m').textContent = A.num(land * .21) + ' km², ' + A.num(land * towns.length * 3.7 + 12) + ' people, highest point ' + A.num(top * 61 + 90) + ' m.'; A.$('#sv').hidden = A.$('#cl').hidden = false; A.good(); A.oc(6, 'discovered ' + isl);
        });
      }
      pen(A, v, { start: () => { if (st === 'draw') sea(); }, move: p => { if (st !== 'draw') return; g.strokeStyle = '#ffd98a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...p[p.length - 2]); g.lineTo(...p[p.length - 1]); g.stroke(); }, end: p => { if (st === 'draw' && p.length > 10) grow(p); } });
      A.on(A.$('#cl'), 'click', reset); A.on(A.$('#sv'), 'click', () => A.png(v.c, 'my-island'));
    }
  });

  /* ---------------------------------------------------------------- PASTA PAINTER */
  const PASTA = {
    Elbow: g => { g.lineWidth = 8; g.beginPath(); g.arc(0, 4, 9, Math.PI, 0); g.stroke(); g.save(); g.strokeStyle = 'rgba(120,70,10,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 4, 9, Math.PI, 0); g.stroke(); g.restore(); },
    Bow: g => { g.beginPath(); g.moveTo(-14, -9); g.lineTo(0, -3); g.lineTo(14, -9); g.lineTo(14, 9); g.lineTo(0, 3); g.lineTo(-14, 9); g.closePath(); g.fill(); g.save(); g.strokeStyle = 'rgba(120,70,10,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-3, -2); g.lineTo(-3, 2); g.moveTo(3, -2); g.lineTo(3, 2); g.stroke(); g.restore(); },
    Tube: g => { g.beginPath(); g.moveTo(-13, -5); g.lineTo(9, -5); g.lineTo(14, 5); g.lineTo(-8, 5); g.closePath(); g.fill(); g.save(); g.strokeStyle = 'rgba(120,70,10,.35)'; g.lineWidth = 1.2; [-2, 1, 4].forEach(y => { g.beginPath(); g.moveTo(-10, y); g.lineTo(11, y); g.stroke(); }); g.restore(); },
    Star: g => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); },
    Shell: g => { g.beginPath(); g.arc(0, 0, 10, Math.PI, 0); g.quadraticCurveTo(7, 9, 0, 9); g.quadraticCurveTo(-7, 9, -10, 0); g.fill(); g.save(); g.strokeStyle = 'rgba(120,70,10,.4)'; g.lineWidth = 1.3; [-6, -2, 2, 6].forEach(x => { g.beginPath(); g.moveTo(x, -7); g.lineTo(x * .4, 8); g.stroke(); }); g.restore(); },
    Noodle: g => { g.lineWidth = 3; g.beginPath(); g.moveTo(-18, 0); g.bezierCurveTo(-8, -9, 6, 9, 18, 0); g.stroke(); }
  };
  ARC.add({
    id: 'pasta-painter', name: 'Pasta Painter', line: 'Fine art, but the paint is dried pasta.', cat: 'Draw', bg: '#c9553d', ink: '#fff6e6', pop: '#f6c667',
    art: '<rect width="120" height="80" fill="#c9553d"/><rect x="22" y="10" width="76" height="60" fill="#fffaf0"/><g fill="#eeb64f" stroke="#b9791f" stroke-width="1"><path d="M40 28l10 4 10-4v12l-10-4-10 4zM66 50l10 4 10-4v12l-10-4-10 4z"/><path d="M34 56l14-3 3 6-14 3zM70 24l14-3 3 6-14 3z"/></g>',
    play(root, A) {
      A.html('<div class="col wide" style="height:100%;display:flex;flex-direction:column;gap:12px;padding-bottom:20px"><div class="row" id="k">' + Object.keys(PASTA).map((n, i) => '<button class="b q" data-p="' + n + '" aria-pressed="' + !i + '">' + n + '</button>').join('') + '<select class="field" id="col" style="width:auto" aria-label="Pasta colour"><option value="#eeb64f">Plain</option><option value="#7ca04c">Spinach</option><option value="#d5532f">Tomato</option><option value="#8c3f6b">Beetroot</option><option value="#33312f">Squid ink</option></select></div><canvas style="flex:1;min-height:200px;width:100%;background:#fffaf0;border-radius:6px;touch-action:none"></canvas><div class="row"><button class="b q" id="un">Undo</button><button class="b q" id="cl">Start over</button><button class="b" id="sv">Hang it on the fridge</button><span id="m" class="dim">Drag to glue pasta down.</span></div></div>');
      const v = A.canvas(A.$('canvas')), g = v.g; let kind = 'Elbow', bits = [], d = 0, used = 0;
      const one = b => { g.save(); g.translate(b[0], b[1]); g.rotate(b[2]); g.shadowColor = 'rgba(80,40,0,.35)'; g.shadowBlur = 3; g.shadowOffsetY = 2; g.fillStyle = g.strokeStyle = b[4]; PASTA[b[3]](g); g.restore(); };
      const all = () => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, v.w, v.h); bits.forEach(s => s.forEach(one)); }; v.onsize = all; all();
      const put = q => { const b = [q[0] + Math.random() * 4 - 2, q[1] + Math.random() * 4 - 2, Math.random() * 6.3, kind, A.$('#col').value]; bits[bits.length - 1].push(b); one(b); used++; A.tone(900 + Math.random() * 500, .03, 'square', .025); A.$('#m').textContent = bits.reduce((n, s) => n + s.length, 0) + ' pieces. About ' + (bits.reduce((n, s) => n + s.length, 0) / 90).toFixed(1) + ' servings.'; };
      pen(A, v, { start: p => { bits.push([]); put(p[0]); d = 0; }, move: p => { const a = p[p.length - 2], b = p[p.length - 1]; d += Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 19) { d = 0; put(b); } } });
      A.$$('[data-p]').forEach(b => A.on(b, 'click', () => { kind = b.dataset.p; A.$$('[data-p]').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
      A.on(A.$('#un'), 'click', () => { bits.pop(); all(); }); A.on(A.$('#cl'), 'click', () => { bits = []; all(); });
      A.on(A.$('#sv'), 'click', () => { if (!bits.length) return A.say('The page is empty. So is the pot.'); A.png(v.c, 'pasta-art'); if (used > 40) A.oc(8, 'fridge-worthy'); used = 0; });
    }
  });

  /* ---------------------------------------------------------------- NEW CONSTELLATIONS */
  ARC.add({
    id: 'new-constellations', name: 'New Constellations', line: 'Join the stars, and the sky will explain what you made.', cat: 'Draw', bg: '#14213f', ink: '#eef3ff', pop: '#ffe08a',
    art: '<rect width="120" height="80" fill="#14213f"/><g fill="#fff"><circle cx="12" cy="18" r="1"/><circle cx="104" cy="62" r="1.2"/><circle cx="96" cy="14" r="1"/><circle cx="20" cy="66" r="1.3"/><circle cx="70" cy="70" r="1"/></g><path d="M28 48l18-22 20 9 22-12-7 28-22 6z" fill="none" stroke="#ffe08a" stroke-width="1.6"/><g fill="#ffe08a"><circle cx="28" cy="48" r="3.4"/><circle cx="46" cy="26" r="4"/><circle cx="66" cy="35" r="3"/><circle cx="88" cy="23" r="4.2"/><circle cx="81" cy="51" r="3"/><circle cx="59" cy="57" r="3.4"/></g>',
    play(root, A) {
      A.html('<canvas class="full"></canvas><div class="over t"><p id="m">Click a star, then another, to join them.</p></div><div class="over d"><div class="row"><button class="b" id="ok" disabled>Name it</button><button class="b q" id="un">Undo</button><button class="b q" id="nw">New sky</button><button class="b q" id="sv">Save picture</button></div></div>');
      const v = A.canvas(A.$('canvas')), g = v.g; let S = [], L = [], cur = -1, hov = -1, tale = null;
      const sky = () => { S = []; L = []; cur = -1; tale = null; for (let i = 0; i < 400 && S.length < 85; i++) { const x = 20 + Math.random() * (v.w - 40), y = 70 + Math.random() * (v.h - 170); if (S.every(s => Math.hypot(s[0] - x, s[1] - y) > 30)) S.push([x, y, 1 + Math.random() ** 3 * 3.4, Math.random() * 6]); } A.$('#ok').disabled = true; }; v.onsize = sky; sky();
      const near = q => { let b = -1, d = 28; S.forEach((s, i) => { const k = Math.hypot(s[0] - q[0], s[1] - q[1]); if (k < d) { d = k; b = i; } }); return b; };
      A.on(v.c, 'pointermove', e => { hov = near(A.at(e, v.c)); });
      A.on(v.c, 'pointerdown', e => { const i = near(A.at(e, v.c)); if (tale) return; if (i < 0 || i === cur) { cur = -1; return; } if (cur >= 0 && !L.some(l => (l[0] === cur && l[1] === i) || (l[1] === cur && l[0] === i))) L.push([cur, i]); cur = i; A.tone(400 + (v.h - S[i][1]) * 1.1, .5, 'sine', .13); A.$('#ok').disabled = L.length < 2; });
      A.on(A.$('#un'), 'click', () => { if (tale) tale = null; else { L.pop(); cur = -1; } A.$('#ok').disabled = L.length < 2; }); A.on(A.$('#nw'), 'click', () => { sky(); A.$('#m').textContent = 'A fresh sky.'; });
      A.on(A.$('#sv'), 'click', () => A.png(v.c, 'constellation'));
      A.on(A.$('#ok'), 'click', () => {
        const xs = L.flat().map(i => S[i][0]), ys = L.flat().map(i => S[i][1]), wide = Math.max(...xs) - Math.min(...xs) > (Math.max(...ys) - Math.min(...ys)) * 1.3, n = new Set(L.flat()).size, loop = L.length >= n;
        const who = A.pick(loop ? ['Kettle', 'Sleeping Badger', 'Lost Umbrella', 'Round Table', 'Heavy Crown', 'Unpaid Bill'] : wide ? ['Long Goat', 'Late Train', 'Patient Eel', 'Fallen Ladder', 'Borrowed Spoon'] : ['Tall Aunt', 'Nervous Giraffe', 'Bent Fork', 'Last Candle', 'Lone Goalkeeper']);
        const did = A.pick(['once argued with the moon for a whole winter', 'was put in the sky for returning a library book on time', 'walked across the sea because nobody said it couldn’t', 'tricked the night into lasting one hour longer', 'guarded the last biscuit from three hungry kings', 'fell asleep mid-sentence and was never woken']);
        const sign = A.pick(['Born under it, you always know which queue is faster.', 'Sailors follow it home, then apologise for being late.', 'When it rises, somebody somewhere finds their keys.', 'Farmers plant beans by it. The beans don’t mind.', 'Those born under it are good at parking.']);
        tale = 'The ' + who; A.$('#m').innerHTML = '<b style="font-size:24px">The ' + who + '</b><br>It ' + did + '. ' + sign; A.good(); if (n > 4) A.oc(5, 'charted the ' + who);
      });
      A.loop((dt, t) => {
        g.fillStyle = '#14213f'; g.fillRect(0, 0, v.w, v.h); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,224,138,.8)'; L.forEach(l => line(g, [S[l[0]], S[l[1]]])); if (cur >= 0 && hov >= 0 && hov !== cur && !tale) { g.globalAlpha = .35; line(g, [S[cur], S[hov]]); g.globalAlpha = 1; }
        const on = new Set(L.flat()); S.forEach((s, i) => { const k = A.still ? 1 : .82 + .18 * Math.sin(t * 1.6 + s[3]); g.globalAlpha = on.has(i) || i === cur ? 1 : k * .85; g.fillStyle = on.has(i) || i === cur ? '#ffe08a' : '#fff'; g.beginPath(); g.arc(s[0], s[1], s[2] + (i === hov ? 2 : 0) + (on.has(i) ? 1.4 : 0), 0, 7); g.fill(); }); g.globalAlpha = 1;
      });
    }
  });

  /* ---------------------------------------------------------------- QUIET STONES */
  ARC.add({
    id: 'quiet-stones', name: 'Quiet Stones', line: 'Balance river stones as high as they will go.', cat: 'Draw', bg: '#b9c7bd', ink: '#22302a', pop: '#e9efe9',
    art: '<rect width="120" height="80" fill="#b9c7bd"/><rect y="66" width="120" height="14" fill="#7f9488"/><ellipse cx="60" cy="58" rx="30" ry="9" fill="#5d6a66"/><ellipse cx="57" cy="42" rx="20" ry="8" fill="#8c8379"/><ellipse cx="62" cy="28" rx="14" ry="7" fill="#46524f"/><ellipse cx="59" cy="16" rx="8" ry="5" fill="#a39a8c"/>',
    play(root, A) {
      A.html('<canvas class="full"></canvas><div class="over t"><p id="m">Fetching stones…</p></div><div class="over d"><div class="row"><button class="b" id="mo">More stones</button><button class="b q" id="cl">Clear the bank</button></div></div>');
      const v = A.canvas(A.$('canvas')), g = v.g;
      A.script('vendor/matter.min.js').then(() => {
        if (A.dead) return; const M = window.Matter, E = M.Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 }), W = E.world; let ground, rocks = [], grab = null, top = 0, calm = 0;
        const G = () => v.h - 110, floor = () => { if (ground) M.Composite.remove(W, ground); ground = M.Bodies.rectangle(v.w / 2, G() + 100, v.w * 4, 200, { isStatic: true, friction: 1 }); M.Composite.add(W, ground); rocks.forEach(b => M.Sleeping.set(b, false)); }; v.onsize = floor; floor();
        const add = n => { for (let i = 0; i < n && rocks.length < 26; i++) { const r = 22 + Math.random() * 34, sq = .5 + Math.random() * .35, k = 9, p = Array.from({ length: k }, (_, j) => { const a = j / k * 6.283 + Math.random() * .3, d = r * (.86 + Math.random() * .22); return { x: Math.cos(a) * d, y: Math.sin(a) * d * sq }; }); const b = M.Bodies.fromVertices(v.w * (.1 + Math.random() * .8), G() - 60 - i * 34, [p], { friction: .95, frictionStatic: 2.2, restitution: 0, density: .002, sleepThreshold: 45 }); b.tint = A.pick(['#5d6a66', '#8c8379', '#46524f', '#a39a8c', '#6f7b82', '#99887a']); rocks.push(b); M.Composite.add(W, b); } }; add(9); A.$('#m').textContent = 'Drag a stone. Scroll or press Q and E to turn it.';
        A.on(v.c, 'pointerdown', e => { const q = A.at(e, v.c), b = M.Query.point(rocks, { x: q[0], y: q[1] })[0]; if (!b) return; v.c.setPointerCapture(e.pointerId); rocks.forEach(r => M.Sleeping.set(r, false)); grab = M.Constraint.create({ pointA: { x: q[0], y: q[1] }, bodyB: b, pointB: { x: q[0] - b.position.x, y: q[1] - b.position.y }, stiffness: .12, damping: .15, length: 0 }); M.Composite.add(W, grab); });
        A.on(v.c, 'pointermove', e => { if (grab) { const q = A.at(e, v.c); grab.pointA = { x: q[0], y: Math.min(q[1], G()) }; } });
        A.on(v.c, 'pointerup pointercancel', () => { if (grab) { M.Composite.remove(W, grab); A.tone(130, .12, 'sine', .3); grab = null; calm = 0; } });
        const turn = d => { if (grab) M.Body.setAngularVelocity(grab.bodyB, d * .06); }; A.on(v.c, 'wheel', e => { e.preventDefault(); turn(Math.sign(e.deltaY)); }, { passive: false }); A.on(document, 'keydown', e => { if (e.key === 'q') turn(-1); if (e.key === 'e') turn(1); });
        A.on(A.$('#mo'), 'click', () => add(4)); A.on(A.$('#cl'), 'click', () => { rocks.forEach(b => M.Composite.remove(W, b)); rocks = []; add(9); }); let acc = 0;
        A.loop(dt => {
          acc += dt; while (acc > 1 / 60) { if (grab) M.Body.setAngularVelocity(grab.bodyB, grab.bodyB.angularVelocity * .92); M.Engine.update(E, 1000 / 60); acc -= 1 / 60; }
          rocks.forEach(b => { if (b.position.y > v.h + 300 || b.position.x < -60 || b.position.x > v.w + 60) { M.Body.setPosition(b, { x: v.w / 2, y: 80 }); M.Body.setVelocity(b, { x: 0, y: 0 }); } });
          g.fillStyle = '#b9c7bd'; g.fillRect(0, 0, v.w, v.h); g.fillStyle = '#c9d5cb'; g.beginPath(); g.arc(v.w * .74, v.h * .34, 70, 0, 7); g.fill(); g.fillStyle = '#a5b6aa'; g.beginPath(); g.moveTo(0, G()); for (let x = 0; x <= v.w; x += 30) g.lineTo(x, G() - 90 - Math.sin(x * .006) * 50 - Math.sin(x * .017) * 14); g.lineTo(v.w, G()); g.fill(); g.fillStyle = '#7f9488'; g.fillRect(0, G(), v.w, 200);
          rocks.forEach(b => { g.beginPath(); const q = b.vertices, n = q.length; for (let i = 0; i < n; i++) { const a = q[i], c = q[(i + 1) % n]; const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2; i ? g.quadraticCurveTo(a.x, a.y, mx, my) : g.moveTo(mx, my); } const a0 = q[0], c0 = q[1]; g.quadraticCurveTo(a0.x, a0.y, (a0.x + c0.x) / 2, (a0.y + c0.y) / 2); g.fillStyle = b.tint; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.ellipse(b.position.x - 6, b.bounds.min.y, 40, 9, 0, 0, 7); g.fill(); g.restore(); });
          // height of the tallest pile, counted only once everything has settled
          const moving = grab || rocks.some(b => b.speed > .25); calm = moving ? 0 : calm + dt;
          if (calm > 1 && calm - dt <= 1) { const lv = {}; const under = b => { if (lv[b.id]) return lv[b.id]; lv[b.id] = 1; let m = 0; rocks.forEach(o => { if (o !== b && o.position.y > b.position.y + 3 && M.Collision.collides(b, o)) m = Math.max(m, under(o)); }); return (lv[b.id] = m + 1); }; const h = Math.max(...rocks.map(under)); if (h > 1 && h !== top) { top = h; A.$('#m').textContent = h + ' stones high.' + (A.best('high', h) ? ' Your tallest yet.' : ' Your tallest is ' + A.getBest('high') + '.'); A.tone(260 + h * 60, .8, 'sine', .2); if (h >= 4) A.oc(h * 2, h + ' stones', 'high' + h); } else if (h < 2) top = 0; }
        });
      }).catch(() => { A.$('#m').textContent = 'The physics file is missing. Copy the whole apps/arcade folder again.'; });
    }
  });
})();
