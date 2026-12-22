/* =====================================================================================
   OASIS CALENDAR · month view with moon phases, per-account events and reminders that pop up
   anywhere in OASIS (home or inside a world), plus the living sky's sunrise / sunset times.
   EXPAND: add fixed-date observances to HOLIDAYS ('MM-DD': 'Name').
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS.shell, doc = document, esc = OASIS.util.esc, st = sh.store();
  var HOLIDAYS = { '01-01': 'New Year\'s Day', '01-26': 'Republic Day (India)', '08-15': 'Independence Day (India)', '10-02': 'Gandhi Jayanti', '12-25': 'Christmas Day', '12-31': 'New Year\'s Eve' };
  var COLORS = ['#6fd6ff', '#ff6ad5', '#7dffb2', '#ffd36e', '#9a7dff', '#ff8a5c'];
  function key(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function events() { return st.get('cal.events', {}); }
  function setEvents(e) { st.set('cal.events', e); }

  /* moon phase 0..1 (0 new, .5 full) from a reference new moon (6 Jan 2000 18:14 UTC) */
  function phase(d) { var days = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) - Date.UTC(2000, 0, 6, 18, 14)) / 864e5; return ((days / 29.530588853) % 1 + 1) % 1; }
  var PHN = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  function phaseName(p) { return PHN[Math.round(p * 8) % 8]; }
  function moonSVG(p, sz) {
    var r = 5, c = 6, k = Math.cos(2 * Math.PI * p), rx = Math.abs(k) * r, wax = p < 0.5;
    var d = 'M' + c + ' ' + (c - r) + ' A' + r + ' ' + r + ' 0 0 ' + (wax ? 1 : 0) + ' ' + c + ' ' + (c + r) + ' A' + rx + ' ' + r + ' 0 0 ' + (wax ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0)) + ' ' + c + ' ' + (c - r) + 'Z';
    return '<svg class="moon" viewBox="0 0 12 12" style="width:' + (sz || 10) + 'px;height:' + (sz || 10) + 'px"><circle cx="6" cy="6" r="5" fill="rgba(255,255,255,.12)"/><path d="' + d + '" fill="#f1efe6"/></svg>';
  }

  /* living-sky times (the OASIS sky uses 06:00 / 18:00 IST by design) */
  function istMinutes() { var d = new Date(); return ((d.getUTCHours() * 60 + d.getUTCMinutes()) + 330) % 1440; }
  function skyLine() {
    var m = istMinutes(), next, label;
    if (m < 360) { next = 360 - m; label = 'Sunrise'; } else if (m < 1080) { next = 1080 - m; label = 'Sunset'; } else { next = 1440 - m + 360; label = 'Sunrise'; }
    return label + ' in ' + Math.floor(next / 60) + 'h ' + (next % 60) + 'm';
  }

  /* reminders: checked 4x a second on every OASIS page */
  sh.tickers.push(function () {
    var now = new Date(), k = key(now), list = events()[k]; if (!list) return;
    var fired = st.get('cal.fired', {}), mins = now.getHours() * 60 + now.getMinutes(), changed = false;
    list.forEach(function (e) {
      if (!e.t || fired[e.id]) return;
      var p = e.t.split(':'), at = +p[0] * 60 + +p[1] - (e.rem || 0);
      if (mins >= at && mins <= at + 30) {
        fired[e.id] = 1; changed = true; sh.sfx.chime();
        sh.toast('📅 <b>' + esc(e.title) + '</b> · ' + (e.rem ? 'in ' + e.rem + ' min (' + e.t + ')' : 'now'), { life: 12, alarm: true, onClick: function () { sh.open('calendar'); } });
      }
    });
    if (changed) st.set('cal.fired', fired);
  });

  var view = new Date(), sel = new Date(), body, mon = st.get('cal.mon', false);
  sh.app('calendar', {
    title: 'Calendar', kind: 'win', w: 900, h: 600,
    build: function (b, el) {
      body = b; el.querySelector('.sub').textContent = 'Alt + C';
      b.innerHTML = '<div class="o-cal-wrap"><div class="o-month"><div class="nav"><h3 data-mh></h3><button class="o-btn" data-n="-1">‹</button><button class="o-btn" data-n="0">Today</button><button class="o-btn" data-n="1">›</button><div class="o-seg" data-ws><button data-v="0">Sun</button><button data-v="1">Mon</button></div></div><div class="o-days" data-g></div></div><div class="o-agenda o-scroll" data-a></div></div>';
      b.addEventListener('click', onClick);
      b.addEventListener('submit', function (e) { e.preventDefault(); add(e.target); });
      b.addEventListener('wheel', function (e) { if (e.target.closest('.o-days')) { e.preventDefault(); view.setMonth(view.getMonth() + (e.deltaY > 0 ? 1 : -1)); draw(); } }, { passive: false });
    },
    open: function () { view = new Date(); sel = new Date(); draw(); }
  });
  function onClick(e) {
    var n = e.target.closest('[data-n]'); if (n) { if (n.dataset.n === '0') { view = new Date(); sel = new Date(); } else view.setMonth(view.getMonth() + +n.dataset.n); draw(); sh.sfx.tick(); return; }
    var w = e.target.closest('[data-ws] button'); if (w) { mon = w.dataset.v === '1'; st.set('cal.mon', mon); draw(); return; }
    var d = e.target.closest('[data-d]'); if (d) { var p = d.dataset.d.split('-'); sel = new Date(+p[0], +p[1] - 1, +p[2]); if (sel.getMonth() !== view.getMonth()) view = new Date(sel); draw(); sh.sfx.tick(); return; }
    var c = e.target.closest('[data-col]'); if (c) { Array.prototype.forEach.call(c.parentNode.children, function (x) { x.classList.toggle('on', x === c); }); c.closest('form').dataset.col = c.dataset.col; return; }
    var del = e.target.closest('[data-del]'); if (del) { var ev = events(), k = key(sel); ev[k] = (ev[k] || []).filter(function (x) { return String(x.id) !== del.dataset.del; }); if (!ev[k].length) delete ev[k]; setEvents(ev); draw(); return; }
  }
  function add(form) {
    var title = form.title.value.trim(); if (!title) { form.title.focus(); return; }
    var ev = events(), k = key(sel);
    (ev[k] = ev[k] || []).push({ id: Date.now(), title: title, t: form.time.value || '', c: form.dataset.col || COLORS[0], rem: +form.rem.value || 0 });
    ev[k].sort(function (a, b) { return (a.t || '99').localeCompare(b.t || '99'); });
    setEvents(ev); sh.sfx.ok(); draw();
  }
  function draw() {
    if (!body) return;
    var y = view.getFullYear(), m = view.getMonth(), today = key(new Date()), sk = key(sel), ev = events();
    body.querySelector('[data-mh]').textContent = view.toLocaleDateString('en', { month: 'long', year: 'numeric' });
    Array.prototype.forEach.call(body.querySelectorAll('[data-ws] button'), function (b) { b.classList.toggle('on', (b.dataset.v === '1') === mon); });
    var first = new Date(y, m, 1), off = (first.getDay() - (mon ? 1 : 0) + 7) % 7, start = new Date(y, m, 1 - off);
    var dows = mon ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    var h = dows.map(function (d) { return '<div class="dow">' + d + '</div>'; }).join('');
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = key(d), p = phase(d), list = ev[k] || [], hol = HOLIDAYS[k.slice(5)];
      var notable = Math.abs(p - 0.5) < 0.017 || p < 0.017 || p > 0.983;
      h += '<button data-d="' + k + '" class="' + (d.getMonth() !== m ? 'out ' : '') + (k === today ? 'today ' : '') + (k === sk ? 'sel' : '') + '" title="' + phaseName(p) + (hol ? ' · ' + hol : '') + '">' + d.getDate() +
        (notable ? moonSVG(p) : '') + '<span class="dots">' + (hol ? '<i style="background:#ffd36e"></i>' : '') + list.slice(0, 4).map(function (e) { return '<i style="background:' + e.c + '"></i>'; }).join('') + '</span></button>';
    }
    body.querySelector('[data-g]').innerHTML = h;
    // agenda
    var list = ev[sk] || [], hol = HOLIDAYS[sk.slice(5)], p = phase(sel);
    var up = []; Object.keys(ev).sort().forEach(function (k) { if (k >= today) ev[k].forEach(function (e) { up.push({ k: k, e: e }); }); });
    body.querySelector('[data-a]').innerHTML =
      '<div class="day-h">' + sel.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }) + '<small>' + (sk === today ? 'Today · ' : '') + phaseName(p) + ' ' + moonSVG(p, 12) + (hol ? ' · ' + hol : '') + '</small></div>' +
      '<div class="o-sunline"><div>Sunrise<b>06:00</b></div><div>Sunset<b>18:00</b></div><div>OASIS sky<b style="font-size:12px;font-family:var(--o-font)">' + skyLine() + '</b></div></div>' +
      (list.length ? list.map(function (e) { return '<div class="o-ev" style="--c:' + e.c + '"><span class="tm">' + (e.t || 'all day') + '</span><span>' + esc(e.title) + (e.rem ? ' <small class="o-muted">· reminder ' + e.rem + ' min before</small>' : '') + '</span><button class="del" data-del="' + e.id + '" aria-label="Delete">×</button></div>'; }).join('') : '<p class="o-muted" style="margin:0">Nothing planned. Add something below.</p>') +
      '<form class="o-card" style="display:flex;flex-direction:column;gap:8px" data-col="' + COLORS[0] + '"><input class="o-in" name="title" placeholder="New event or reminder" maxlength="80"><div class="o-row"><input class="o-in" name="time" type="time" style="width:120px"><select class="o-sel" name="rem"><option value="0">Remind at time</option><option value="5">5 min before</option><option value="15">15 min before</option><option value="60">1 hour before</option></select></div>' +
      '<div class="o-row" style="justify-content:space-between"><div class="o-colors">' + COLORS.map(function (c, i) { return '<button type="button" data-col="' + c + '" class="' + (i ? '' : 'on') + '" style="background:' + c + '"></button>'; }).join('') + '</div><button class="o-btn pri" type="submit">Add</button></div></form>' +
      (up.length ? '<h3 style="margin:8px 0 0;font-size:12px;font-weight:600;color:var(--o-ink3)">Upcoming</h3>' + up.slice(0, 5).map(function (u) { var d = new Date(u.k + 'T00:00'); return '<div class="o-ev" style="--c:' + u.e.c + '"><span class="tm">' + d.toLocaleDateString('en', { day: 'numeric', month: 'short' }) + '</span><span>' + esc(u.e.title) + (u.e.t ? ' <small class="o-muted">' + u.e.t + '</small>' : '') + '</span></div>'; }).join('') : '');
  }
})(window.OASIS);
