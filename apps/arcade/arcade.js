/* =====================================================================================
   OASIS ARCADE · the wall, the router (index.html#game-id) and the helpers every game gets.

   ARC.add({ id, name, line, cat, bg, ink, pop, art, play(root, A) })
     cat  one of ARC.cats · bg/ink/pop  the game's own colours · art  inner SVG, viewBox 0 0 120 80
     play builds the game inside root. Use A for everything that must stop when the player leaves:
       A.html(s)            fill root                  A.$(sel)             find inside root
       A.on(el, ev, fn)     listener, auto-removed     A.loop(fn(dt, t))    per frame, auto-stopped
       A.every(ms, fn) / A.after(ms, fn)               A.canvas(el)         crisp canvas that follows its box
       A.tone(hz, sec, type, vol)                      A.audio()            AudioContext, closed on leave
       A.load(k, def) / A.save(k, v)                   A.best(k, v, low)    keeps a record, true if new
       A.oc(amount, why, onceKey)                      A.say(text)          short pop-up
       A.quit(fn)           extra clean-up
   Credits: at most 40 OC per game per day and 200 OC per day in total; onceKey pays once ever.
   ===================================================================================== */
(function () {
  'use strict';
  const O = window.OASIS, esc = O.util.esc, games = [], $ = (s, r) => (r || document).querySelector(s);
  const wall = $('#wall'), stage = $('#game'), pops = $('#pops');
  const K = k => (O.account ? O.account.key('arcade.' + k) : 'arcade.' + k);
  let live = null, cat = 'All', lastFocus = null;
  const vol = () => (O.settings.get('sound') ? O.settings.get('volume') * O.settings.get('sfxVolume') : 0);
  const still = () => !!O.settings.get('reducedMotion');

  function say(t) { const d = document.createElement('div'); d.textContent = t; pops.appendChild(d); setTimeout(() => d.remove(), 3200); }

  function pay(game, amount, why, once) {
    const day = O.util.today(), led = O.store.get(K('led'), {}); if (led.day !== day) { led.day = day; led.g = {}; led.all = 0; }
    amount = Math.min(Math.round(amount), 40 - (led.g[game.id] || 0), 200 - led.all);
    if (amount < 1 || (once && O.wallet.has('arcade:' + game.id + ':' + once))) return 0;
    const n = led.all + amount;
    if (!O.wallet.earn(amount, 'OASIS Arcade: ' + game.name + (why ? ', ' + why : ''), 'oasis', once ? 'arcade:' + game.id + ':' + once : 'arcade:' + day + ':' + n)) return 0;
    led.g[game.id] = (led.g[game.id] || 0) + amount; led.all = n; O.store.set(K('led'), led);
    say('+' + amount + ' OC' + (why ? '  ' + why : '')); return amount;
  }

  function kit(game, root) {
    const off = []; let ac = null, dead = false;
    const A = {
      root, esc, still: still(),
      $: s => $(s, root), $$: s => [...root.querySelectorAll(s)],
      html(s) { root.innerHTML = s; return root; },
      on(el, evs, fn, o) { evs.split(' ').forEach(ev => { el.addEventListener(ev, fn, o); off.push(() => el.removeEventListener(ev, fn, o)); }); },
      loop(fn) { let on = true, last = performance.now(), t = 0; (function f(now) { if (!on) return; const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now; t += dt; if (dt || !t) fn(dt, t); requestAnimationFrame(f); })(last); const stop = () => { on = false; }; off.push(stop); return stop; },
      every(ms, fn) { const i = setInterval(fn, ms); off.push(() => clearInterval(i)); return () => clearInterval(i); },
      after(ms, fn) { const i = setTimeout(fn, ms); off.push(() => clearTimeout(i)); return () => clearTimeout(i); },
      canvas(c) {
        const v = { c, g: c.getContext('2d'), w: 0, h: 0, onsize: null };
        const fit = () => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; v.w = r.width; v.h = r.height; c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); v.g.setTransform(d, 0, 0, d, 0, 0); if (v.onsize) v.onsize(); };
        const ro = new ResizeObserver(fit); ro.observe(c); off.push(() => ro.disconnect()); fit(); return v;
      },
      at(e, el) { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; },
      audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); off.push(() => { try { ac.close(); } catch (e) {} }); } if (ac.state === 'suspended') ac.resume(); return ac; },
      vol,
      tone(hz, sec, type, v) {
        const k = vol() * (v == null ? .2 : v); if (k <= 0 || dead) return;
        try { const a = A.audio(), o = a.createOscillator(), n = a.createGain(), t = a.currentTime; o.type = type || 'sine'; o.frequency.value = hz; n.gain.setValueAtTime(0, t); n.gain.linearRampToValueAtTime(k, t + .008); n.gain.exponentialRampToValueAtTime(.0004, t + (sec || .15)); o.connect(n).connect(a.destination); o.start(t); o.stop(t + (sec || .15) + .02); } catch (e) {}
      },
      good() { [523, 659, 784].forEach((f, i) => A.after(i * 80, () => A.tone(f, .22, 'triangle', .22))); },
      bad() { A.tone(170, .22, 'square', .07); },
      load: (k, d) => O.store.get(K(game.id + '.' + k), d), save: (k, v) => O.store.set(K(game.id + '.' + k), v),
      best(k, v, low) { const b = A.load('best.' + k, null); if (b == null || (low ? v < b : v > b)) { A.save('best.' + k, v); return true; } return false; },
      getBest: k => A.load('best.' + k, null),
      oc: (n, why, once) => pay(game, n, why, once), say, quit: fn => off.push(fn),
      pick: a => a[Math.floor(Math.random() * a.length)],
      shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
      num: n => Math.round(n).toLocaleString('en-IN'),
      png(c, name) { const a = document.createElement('a'); a.download = name + '.png'; a.href = c.toDataURL('image/png'); a.click(); },
      script(src) { return new Promise((ok, no) => { if ($('script[data-s="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.dataset.s = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('missing ' + src)); }; document.head.appendChild(s); }); },
      get dead() { return dead; }, _end() { dead = true; off.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } }); }
    };
    return A;
  }

  const svg = g => '<svg viewBox="0 0 120 80" aria-hidden="true" preserveAspectRatio="xMidYMid slice">' + g.art + '</svg>';

  /* ---------------------------------------------------------------- the wall */
  const KIND = { Absurd: 'Pointless, on purpose', Draw: 'Pick up a pen', Wonder: 'Go somewhere big', Money: 'All pretend, sadly', Think: 'About you, and everybody else' };
  /* games that keep a record: [saved name, how to say it] */
  const REC = { 'true-round': ['Circle', v => v.toFixed(1) + '% circle'], 'seen-once': ['total', v => v + ' of 500'], 'quiet-stones': ['high', v => v + ' stones high'], 'humans-only': ['time', v => v + ' seconds'], 'earth-one-star': ['score', v => v + ' of 10'], 'going-twice': ['score', v => v + ' of 800'], 'buy-high': ['worth', v => '$' + v.toLocaleString('en-US')], 'line-up': ['run', v => v + ' in a row'] };
  const NEW = ['nearly-there', 'somewhere-else', 'day-versus-night', 'line-up'];   // the latest batch, marked until tried
  let find = '', padStop = null;
  const get = (k, d) => O.store.get(K(k), d), starred = () => get('stars', []), recent = () => get('recent', []).map(id => games.find(g => g.id === id)).filter(Boolean);
  const record = g => { if (g.id === 'the-everything-pot') { const l = get(g.id + '.got', null); return l && l.length > 4 ? l.length + ' cooked' : ''; } const r = REC[g.id], v = r && get(g.id + '.best.' + r[0], null); return v == null || !r ? '' : r[1](v); };
  const today = () => { const d = new Date(), n = Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); return games[(n * 17) % games.length]; };   // 17 shares no factor with the number of games, so every game gets a turn

  function card(g, seen) {
    const on = starred().includes(g.id), r = record(g);
    return '<div class="slot"><a class="cab" href="#' + g.id + '" style="--bg:' + g.bg + ';--ink:' + g.ink + ';--pop:' + g.pop + '">' + svg(g) + '<span class="n">' + esc(g.name) + '</span><span class="l">' + esc(g.line) + '</span>' + (r ? '<span class="r">Best: ' + esc(r) + '</span>' : NEW.includes(g.id) && !seen[g.id] ? '<span class="r">New</span>' : '') + '</a><button class="star" data-star="' + g.id + '" aria-pressed="' + on + '" aria-label="Favourite: ' + esc(g.name) + '" style="--ink:' + g.ink + ';--bg:' + g.bg + '"><svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg></button></div>';
  }
  /* widen just enough cards for every shelf to end on a full row */
  function fill() { wall.querySelectorAll('.grid').forEach(g => { const c = getComputedStyle(g).gridTemplateColumns.split(' ').length, l = [...g.children], x = l.length % c, w = l.length > c && x ? c - x : 0; l.forEach((e, i) => e.classList.toggle('wide-cab', i < w)); }); }
  window.addEventListener('resize', fill);
  function shelves() {
    const seen = get('seen', {}), box = $('#shelves'); if (!box) return;
    const shelf = (t, sub, l) => (l.length ? '<section class="shelf"><div class="sh"><h2>' + t + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="grid">' + l.map(g => card(g, seen)).join('') + '</div></section>' : '');
    const w = find.trim().toLowerCase();
    if (w) { const l = games.filter(g => (g.name + ' ' + g.line + ' ' + g.cat).toLowerCase().includes(w)); box.innerHTML = l.length ? shelf(l.length === 1 ? 'One match' : l.length + ' matches', '', l) : '<div class="none"><h2>Nothing called “' + esc(find.trim()) + '”</h2><p>Try a word like draw, space, money or door.</p></div>'; }
    else if (cat === 'Favourites') { const l = starred().map(id => games.find(g => g.id === id)).filter(Boolean); box.innerHTML = l.length ? shelf('Favourites', '', l) : '<div class="none"><h2>No favourites yet</h2><p>Press the star on any game to keep it here.</p></div>'; }
    else if (cat !== 'All') box.innerHTML = shelf(cat, KIND[cat], games.filter(g => g.cat === cat));
    else box.innerHTML = shelf('Pick up where you left off', '', recent().slice(0, 4)).replace('class="shelf"', 'class="shelf again"') + ARC.cats.map(c => shelf(c, KIND[c], games.filter(g => g.cat === c))).join('');
    fill();
  }
  function drawWall() {
    const seen = get('seen', {}), n = games.filter(g => seen[g.id]).length, t = today(), led = get('led', {}), oc = led.day === O.util.today() ? led.all : 0;
    wall.innerHTML =
      '<header class="top"><button class="home" data-home>Leave</button><span class="oc" title="OASIS Credits"><i></i>' + O.wallet.balance().toLocaleString('en-IN') + ' OC</span></header>' +
      '<div class="sign"><div class="say"><h1>oasis arcade</h1><p>' + games.length + ' small, strange games. ' + (n ? (n === games.length ? 'You’ve tried every one.' : 'You’ve tried ' + n + '.') : 'Pick any one and poke it.') + '</p>' +
      '<div class="act"><button class="dice" data-any>Surprise me</button><a class="today" href="#' + t.id + '" style="--bg:' + t.bg + ';--ink:' + t.ink + '">' + svg(t) + '<span>Today’s game<b>' + esc(t.name) + '</b></span></a></div></div>' +
      '<div class="pad"><canvas aria-hidden="true"></canvas><p id="pm">Draw a circle here</p></div></div>' +
      '<div class="tools"><nav class="cats" aria-label="Kinds of game">' + ['All'].concat(ARC.cats, 'Favourites').map(c => '<button data-cat="' + c + '" aria-pressed="' + (c === cat) + '">' + c + '</button>').join('') + '</nav><input id="find" type="search" placeholder="Find a game" aria-label="Find a game" value="' + esc(find) + '"></div>' +
      '<main id="shelves"></main><footer class="foot"><p>Games can pay up to 200 OC a day. ' + (oc ? 'You’ve won ' + oc + ' today.' : 'You haven’t won any yet today.') + '</p></footer>';
    shelves(); pad();
  }
  /* the sign is a toy: one stroke on it is scored like the game True Round */
  function pad() {
    if (padStop) padStop(); const c = $('.pad canvas', wall), m = $('#pm', wall), g = c.getContext('2d'), tr = games.find(x => x.id === 'true-round'); let p = null, L = [], raf = 0, t0 = performance.now(), idle = !still();
    const fit = () => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; c.width = r.width * d; c.height = r.height * d; g.setTransform(d, 0, 0, d, 0, 0); paint(); }, W = () => c.clientWidth, H = () => c.clientHeight;
    const stroke = (a, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash || []); g.beginPath(); a.forEach(q => g.lineTo(q[0], q[1])); g.stroke(); g.setLineDash([]); };
    let res = null; const ring = (k, r) => Array.from({ length: Math.max(2, Math.round(72 * k)) }, (_, i) => { const a = i / 71 * 6.2832 - 1.2; return [W() / 2 + Math.cos(a) * r, H() / 2 + Math.sin(a) * r]; });
    function paint() { g.clearRect(0, 0, W(), H()); if (res) stroke(Array.from({ length: 73 }, (_, i) => [res.cx + Math.cos(i / 72 * 6.2832) * res.sz, res.cy + Math.sin(i / 72 * 6.2832) * res.sz]), '#2b1d00', 2.5, [2, 9]); if (L.length > 1) stroke(L, '#e4492f', 9); else if (!p) stroke(ring(1, Math.min(W(), H()) * .33), 'rgba(43,29,0,.22)', 3, [3, 11]); }
    const hint = () => { raf = 0; if (!idle || p || L.length || !c.isConnected || wall.hidden) return; const k = ((performance.now() - t0) / 1000 % 5) / 1.6; paint(); if (k < 1.9) { const a = ring(Math.min(1, k), Math.min(W(), H()) * .33); g.globalAlpha = k > 1.3 ? Math.max(0, (1.9 - k) / .6) : 1; stroke(a, '#e4492f', 7); g.globalAlpha = 1; } raf = requestAnimationFrame(hint); };
    const at = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = e => { try { c.setPointerCapture(e.pointerId); } catch (_) {} p = L = [at(e)]; res = null; idle = false; m.textContent = ''; paint(); };
    c.onpointermove = e => { if (!p) return; const q = at(e), l = p[p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 2) { p.push(q); paint(); } };
    c.onpointerup = c.onpointercancel = () => {
      if (!p) return; const q = p; p = null; const r = q.length < 8 || !ARC.shapeScore ? { bad: 'That was a dot. Go round.' } : ARC.shapeScore(q, () => 1); if (r.bad) { m.textContent = r.bad; L = []; paint(); return; }
      res = r; paint(); const n = Math.round(r.score * 10) / 10, k = K('true-round.best.Circle'), b = O.store.get(k, null), nb = b == null || n > b; if (nb) O.store.set(k, n);
      m.innerHTML = '<b>' + n.toFixed(1) + '%</b> ' + (nb ? 'Your best yet. ' : 'Your best is ' + b.toFixed(1) + '%. ') + '<a href="#true-round">Try squares too</a>'; if (n > 90) pay(tr, n > 96 ? 15 : 8, 'Circle ' + n.toFixed(1) + '%');
    };
    const ro = new ResizeObserver(fit); ro.observe(c); fit(); if (idle) hint(); padStop = () => { ro.disconnect(); cancelAnimationFrame(raf); idle = false; padStop = null; };
  }

  function open(g) {
    if (!live) lastFocus = g.id;
    if (padStop) padStop(); end(); wall.hidden = true; stage.hidden = false; document.title = g.name + ' · OASIS Arcade';
    stage.style.cssText = '--bg:' + g.bg + ';--ink:' + g.ink + ';--pop:' + g.pop; stage.className = 'g-' + g.id;
    stage.innerHTML = '<div class="gbar"><button data-back>Back to the arcade</button><b>' + esc(g.name) + '</b><span class="gr"><button data-next>Another game</button><button data-mute aria-pressed="' + !O.settings.get('sound') + '">' + (O.settings.get('sound') ? 'Sound on' : 'Sound off') + '</button></span></div><div class="play" tabindex="-1"></div>';
    const root = $('.play', stage); live = kit(g, root);
    const seen = O.store.get(K('seen'), {}); if (!seen[g.id]) { seen[g.id] = 1; O.store.set(K('seen'), seen); }
    O.store.set(K('recent'), [g.id].concat(get('recent', []).filter(x => x !== g.id)).slice(0, 8));
    try { g.play(root, live); } catch (e) { console.error(e); root.innerHTML = '<div class="col"><h2>This game tripped over</h2><p>Go back to the arcade and open it again.</p></div>'; }
    root.focus({ preventScroll: true });
  }
  function end() { if (live) { live._end(); live = null; } stage.innerHTML = ''; }
  function route() {
    const g = games.find(x => x.id === location.hash.slice(1));
    if (g) return open(g);
    end(); stage.hidden = true; wall.hidden = false; document.title = 'OASIS Arcade'; drawWall();
    const a = lastFocus && $('a[href="#' + lastFocus + '"]', wall); if (a) { a.focus({ preventScroll: true }); a.scrollIntoView({ block: 'center' }); }
  }
  function leave() { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.href = '../../OASIS.html'; }

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('home' in d) leave();
    else if ('back' in d) location.hash = '';
    else if ('star' in d) { const l = starred(), i = l.indexOf(d.star); i < 0 ? l.push(d.star) : l.splice(i, 1); O.store.set(K('stars'), l); wall.querySelectorAll('[data-star="' + d.star + '"]').forEach(x => x.setAttribute('aria-pressed', i < 0)); if (cat === 'Favourites') { shelves(); const f = $('.star', wall) || $('[data-cat=Favourites]', wall); f.focus(); } }
    else if ('any' in d || 'next' in d) { const s = O.store.get(K('seen'), {}), o = games.filter(g => '#' + g.id !== location.hash), f = o.filter(g => !s[g.id]), l = f.length ? f : o; location.hash = l[Math.floor(Math.random() * l.length)].id; }
    else if ('cat' in d) { cat = d.cat; find = ''; $('#find').value = ''; lastFocus = null; wall.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', x === b)); shelves(); }
    else if ('mute' in d) { const on = !O.settings.get('sound'); O.settings.set('sound', on); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', !on); }
  });
  document.addEventListener('keydown', e => { if (e.key === '/' && !live && e.target.id !== 'find') { e.preventDefault(); $('#find').focus(); } if (e.key === 'Escape') { if (e.target.id === 'find') { find = e.target.value = ''; shelves(); return; } if (live) location.hash = ''; else leave(); } });
  document.addEventListener('input', e => { if (e.target.id === 'find') { find = e.target.value; shelves(); } });
  /* the chosen cabinet grows into the game, where the browser can do it */
  function go() {
    const id = location.hash.slice(1), cab = $('.cab[href="#' + (id || lastFocus) + '"]', wall); if (!document.startViewTransition || still() || document.hidden) return route();
    if (id && cab && !wall.hidden) cab.style.viewTransitionName = 'cab'; else if (!id && !stage.hidden) stage.style.viewTransitionName = 'cab';
    const t = document.startViewTransition(() => { if (cab) cab.style.viewTransitionName = ''; stage.style.viewTransitionName = ''; route(); const back = !id && lastFocus && $('.cab[href="#' + lastFocus + '"]', wall), el = id ? stage : back; if (el) el.style.viewTransitionName = 'cab'; });
    const clean = () => { stage.style.viewTransitionName = ''; wall.querySelectorAll('.cab').forEach(x => { x.style.viewTransitionName = ''; }); }; t.finished.then(clean, clean); t.ready.catch(() => {});
  }
  window.addEventListener('hashchange', go);
  window.addEventListener('pagehide', () => { if (live) live._end(); });
  window.addEventListener('pageshow', e => { if (e.persisted) route(); });

  window.ARC = { cats: ['Absurd', 'Draw', 'Wonder', 'Money', 'Think'], games, add: g => games.push(g), start: route };
})();
