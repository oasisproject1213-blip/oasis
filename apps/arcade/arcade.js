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

  function drawWall() {
    const seen = O.store.get(K('seen'), {}), list = games.filter(g => cat === 'All' || g.cat === cat), n = games.filter(g => seen[g.id]).length;
    wall.innerHTML =
      '<header class="top"><button class="home" data-home>Leave</button><span class="oc" title="OASIS Credits"><i></i>' + O.wallet.balance().toLocaleString('en-IN') + ' OC</span></header>' +
      '<div class="sign"><h1>oasis arcade</h1><p>' + games.length + ' small, strange games. ' + (n ? (n === games.length ? 'You have tried every one.' : 'You have tried ' + n + '.') : 'Pick any one and poke it.') + '</p><button class="dice" data-any>Surprise me</button></div>' +
      '<nav class="cats" aria-label="Kinds of game">' + ['All'].concat(ARC.cats).map(c => '<button data-cat="' + c + '" aria-pressed="' + (c === cat) + '">' + c + '</button>').join('') + '</nav>' +
      '<main class="grid">' + list.map(g => '<a class="cab" href="#' + g.id + '" style="--bg:' + g.bg + ';--ink:' + g.ink + ';--pop:' + g.pop + '">' + svg(g) + '<span class="n">' + esc(g.name) + '</span><span class="l">' + esc(g.line) + '</span></a>').join('') + '</main>';
  }

  function open(g) {
    if (!live) lastFocus = g.id;
    end(); wall.hidden = true; stage.hidden = false; document.title = g.name + ' · OASIS Arcade';
    stage.style.cssText = '--bg:' + g.bg + ';--ink:' + g.ink + ';--pop:' + g.pop; stage.className = 'g-' + g.id;
    stage.innerHTML = '<div class="gbar"><button data-back>Back to the arcade</button><b>' + esc(g.name) + '</b><button data-mute aria-pressed="' + !O.settings.get('sound') + '">' + (O.settings.get('sound') ? 'Sound on' : 'Sound off') + '</button></div><div class="play" tabindex="-1"></div>';
    const root = $('.play', stage); live = kit(g, root);
    const seen = O.store.get(K('seen'), {}); if (!seen[g.id]) { seen[g.id] = 1; O.store.set(K('seen'), seen); }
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
    else if ('any' in d) { const s = O.store.get(K('seen'), {}), f = games.filter(g => !s[g.id]), l = f.length ? f : games; location.hash = l[Math.floor(Math.random() * l.length)].id; }
    else if ('cat' in d) { cat = d.cat; lastFocus = null; drawWall(); $('[data-cat="' + cat + '"]', wall).focus(); }
    else if ('mute' in d) { const on = !O.settings.get('sound'); O.settings.set('sound', on); b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', !on); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (live) location.hash = ''; else leave(); } });
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', () => { if (live) live._end(); });
  window.addEventListener('pageshow', e => { if (e.persisted) route(); });

  window.ARC = { cats: ['Absurd', 'Draw', 'Wonder', 'Money', 'Think'], games, add: g => games.push(g), start: route };
})();
