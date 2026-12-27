/* =====================================================================================
   OASIS CITY · bank: the city's cash, cars, houses and land belong to your O-Account and the server decides.
   - What you earn while playing is sent as numbered moves; a move counts once, so nothing is paid or charged twice.
   - Buying and selling happen on the server in one step. The game shows a thing as yours only because the server said so.
     A car bought at a dealer is handed over at once and its papers follow within a second; if the server says no,
     the car goes back and the cash returns.
   - Without a connection the city stays playable: earnings wait on this computer. Houses and land need the server.
   Server side: city_* functions (migration oasis_city). Loaded after everything the game loads.
   API: OC.bank.state 'off' | 'offline' | 'on', .lots {item: {look, mine, paid, who}}, buy(item, price), sell(item), style(item, look), refresh(), on(fn)
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var C = window.OC; if (!C || !OASIS || !OASIS.account || typeof OWN === 'undefined') return;
  var A = OASIS.account, base = '../../os/js/', KEY = 'oasis.u.' + A.current().id + '.cloud.city';   // stays on this computer: it says what this computer has sent
  var SAY = { no_cash: 'You don’t have enough city cash for that.', taken: 'Somebody else bought this lot a moment ago.', already_yours: 'That is already yours.', lot_limit: 'Six lots is the most one person can own.', price_changed: 'The price has changed. Have another look.', not_yours: 'That isn’t yours.',
    slow_down: 'That was a lot at once. Try again in a few minutes.', not_signed_in: 'Sign in with your O-Account on the OASIS home screen first.', off: 'Sign in with your O-Account on the OASIS home screen first.', offline: 'The OASIS server can’t be reached right now.', preview: 'Houses and land need the OASIS server, which this web preview can’t reach. They work in OASIS on your computer.' };
  var R = read(), fns = [], chain = Promise.resolve(), add0 = OWN.add, booted = false, lastCash = cash, tries = 0, sentAt = 0;
  var bank = C.bank = { state: 'off', lots: {}, cars: {}, on: function (f) { fns.push(f); }, say: function (e) { return SAY[e && e.code || e] || 'The OASIS server didn’t answer. Nothing was changed. Try again in a moment.'; } };
  function tell() { fns.forEach(function (f) { try { f(bank); } catch (e) { (C.log = C.log || []).push('bank: ' + e.message); } }); }
  function read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch (e) {} }
  function id() { var a = crypto.getRandomValues(new Uint8Array(12)), s = ''; for (var i = 0; i < 12; i++) s += (a[i] % 36).toString(36); return s; }
  function fail(c) { var e = new Error(c); e.code = c; return e; }
  function script(f) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = base + f; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function call(fn, args) {
    return Promise.race([OASIS.cloud.client().rpc(fn, args || {}), new Promise(function (ok, no) { setTimeout(function () { no(fail('offline')); }, 15000); })]).then(function (r) {
      if (r.error) { var c = String(r.error.message || '').trim(); throw fail(SAY[c] || /^[a-z_]+$/.test(c) ? c : 'offline'); } return r.data; }, function (e) { throw e.code ? e : fail('offline'); });
  }
  /* one request at a time, in order */
  function queue(f) { var p = chain.then(f); chain = p.catch(function () {}); return p; }
  function owed() { return R.cars.reduce(function (s, q) { return s + q.p; }, 0); }
  function settle() { if (R && cash !== lastCash) { R.cash += cash - lastCash; lastCash = cash; keep(); } }   // R.cash: this computer's own count, so a save brought in from elsewhere can't be counted twice
  function show(n) { R.cash = cash = lastCash = Math.max(0, n); keep(); }
  function play() { settle(); return R.cash - R.base + owed(); }    // earned or spent in play since the server last answered
  function take(a, meant) { var more = play() - meant; R.base = a.cash; show(a.cash + more - owed()); }
  function lots(l) { bank.lots = {}; l.forEach(function (x) { bank.lots[x.item] = x; }); }
  function number(name) { for (var i = 0; i < CARS.length; i++) if (CARS[i][0] === name && PRICE(i) > 0) return i; return -1; }

  function send() {                                                 // first what was earned, then cars waiting for papers
    if (!R || bank.state === 'off') return Promise.resolve();
    if (!R.move) { var d = Math.round(play()); if (d) { R.move = { id: id(), d: d }; keep(); } }
    var p = R.move ? call('city_cash', { p_id: R.move.id, p_amount: R.move.d }).then(function (a) { var d = R.move.d; R.move = null; take(a, d); }) : Promise.resolve();
    return p.then(function next() {
      var q = R.cars[0]; if (!q) return;
      return call('city_buy', { p_id: q.id, p_item: 'car:' + q.n, p_price: q.p }).then(function (a) { var m = play(); R.cars.shift(); bank.cars[q.n] = 1; R.base = a.cash; show(a.cash + m - owed()); }, function (e) {
        if (e.code === 'offline' || e.code === 'slow_down') throw e;
        R.cars.shift(); if (e.code !== 'already_yours') { var i = number(q.n); OWN.delete(i); } else bank.cars[q.n] = 1; settle(); show(R.cash + q.p); try { save(); refreshMenu(); } catch (x) {} if (e.code !== 'already_yours') msg(q.n + ' went back to the dealer. ' + bank.say(e), '#ff7a1a');
      }).then(next);
    }).then(function () { if (bank.state !== 'on') { bank.state = 'on'; tell(); } sentAt = Date.now(); }, function (e) { if (e.code === 'offline' && bank.state === 'on') { bank.state = 'offline'; tell(); } throw e; });
  }

  /* every way the game hands over a car ends in OWN.add: a car that costs money needs papers */
  OWN.add = function (i) {
    var had = OWN.has(i), c = CARS[i]; add0.call(OWN, i); if (had || !R || !c || bank.cars[c[0]] || !(PRICE(i) > 0)) return OWN;
    var m = PRICE(i), p = lastCash - cash; if (!(p > m * 0.85 && p < m * 1.15)) return OWN; R.cars.push({ id: id(), n: c[0], p: Math.round(p) }); settle(); soon(300); return OWN;
  };
  var timer = 0; function soon(ms) { clearTimeout(timer); timer = setTimeout(function () { queue(send).catch(function () {}); }, ms); }
  function guard(f) { return bank.state === 'off' ? Promise.reject(fail(bank.why || 'off')) : queue(function () { return send().then(f); }); }
  bank.buy = function (item, price) { return guard(function () { var m = play(); return call('city_buy', { p_id: id(), p_item: item, p_price: price }).then(function (a) { bank.lots[item] = { item: item, look: {}, mine: true, paid: price }; take(a, m); try { save(); } catch (e) {} sfx('cash'); tell(); return a; }); }); };
  bank.sell = function (item) { return guard(function () { var m = play(); return call('city_sell', { p_id: id(), p_item: item }).then(function (a) {
    if (item.indexOf('car:') === 0) { var n = item.slice(4), i = number(n); delete bank.cars[n]; OWN.delete(i); GAR.list = GAR.list.filter(function (q) { return q.i !== i; }); } else delete bank.lots[item]; take(a, m); try { save(); refreshMenu(); } catch (e) {} sfx('cash'); tell(); return a; }); }); };
  bank.style = function (item, look) { return guard(function () { return call('city_style', { p_item: item, p_look: look }).then(function (a) { if (bank.lots[item]) bank.lots[item].look = a.look; tell(); return a; }); }); };
  bank.refresh = function () { return guard(function () { return call('city_lots').then(function (l) { lots(l); tell(); }); }); };

  function start() {
    var has = OASIS.cloud ? Promise.resolve() : (window.OASIS_CLOUD ? Promise.resolve() : script('cloud-config.js')).then(function () { return script('account-cloud.js'); });
    return has.then(function () { if (!OASIS.cloud.configured()) throw fail('off'); return OASIS.cloud.start(); }).then(function (s) {
      if (!s) throw fail('off'); settle(); var mine = [];
      for (var i = 0; i < CARS.length; i++) if (OWN.has(i) && PRICE(i) > 0) mine.push(CARS[i][0]);
      var first = !R; return call('city_open', { p_cash: Math.max(0, Math.round(cash)), p_cars: mine }).then(function (a) { a.first = first; return a; });
    }).then(function (a) {
      if (a.first) { R = { base: a.cash, cash: a.cash, cars: [], move: null }; show(a.cash); } else { var wait = play(); R.base = a.cash; show(a.cash + wait - owed()); } a.cars.forEach(function (n) { bank.cars[n] = 1; var i = number(n); if (i >= 0 && !OWN.has(i)) add0.call(OWN, i); });
      if (!a.fresh) { var out = []; for (var i = 0; i < CARS.length; i++) { var n = CARS[i][0]; if (OWN.has(i) && PRICE(i) > 0 && !bank.cars[n] && !R.cars.some(function (q) { return q.n === n; })) out.push(i); } out.forEach(function (i) { OWN.delete(i); }); bank.taken = out.length; }
      lots(a.lots); booted = true; bank.state = 'on'; try { save(); refreshMenu(); } catch (e) {} tell(); if (R.move || R.cars.length) soon(500);
    });
  }
  function boot() { start().catch(function (e) { bank.state = e.code === 'off' || e.code === 'not_signed_in' ? 'off' : 'offline'; if (e.code === 'locked' || e.code === 'not_configured') bank.state = 'off'; bank.why = location.protocol !== 'file:' && location.hostname.indexOf('localhost') < 0 && !/github\.io$/.test(location.hostname) ? 'preview' : bank.state; tell(); if (bank.state === 'offline' && ++tries < 40) setTimeout(boot, Math.min(120000, 8000 * tries)); }); }
  setInterval(function () { settle(); if (!booted) return; if (Date.now() - sentAt > 25000 && (Math.round(play()) || R.move || R.cars.length)) { sentAt = Date.now(); queue(send).catch(function () {}); } }, 1000);
  setInterval(function () { if (booted && bank.state === 'on' && !document.hidden) bank.refresh().catch(function () {}); }, 90000);
  window.addEventListener('pagehide', function () { settle(); });
  setTimeout(boot, 6000);
})(window.OASIS);
