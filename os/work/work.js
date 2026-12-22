/* =====================================================================================
   WORK · a tray icon and a sidebar for OASIS's work apps.
   Today it holds two apps that are announced but not built: O-Write and O-Present. They say so
   and do nothing else. No editor is hidden behind them.

   TO SWITCH AN APP ON LATER, register it again (same id) from its own file, loaded after this one:
     OASIS.work.register({ id: 'o-write', status: 'ready', open: function () { OASIS.shell.open('o-write'); } });
   The card then becomes a normal button that calls open(). To add a new app, give it all fields:
     { id, name, line, more, art, status: 'soon' | 'ready', open }
   Loaded by OASIS.html only (after the shell). Styles: work.css.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS && OASIS.shell; if (!sh || !sh.home) return;
  var doc = document, esc = OASIS.util.esc, apps = [], body = null, shown = null;
  var css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = sh.base + 'os/work/work.css'; doc.head.appendChild(css);

  var ICON = '<svg viewBox="0 0 24 24"><path d="M13.5 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5"/><path d="M18.6 3.6a1.7 1.7 0 0 1 2.4 2.4l-7.5 7.5-3.2.8.8-3.2zM8.5 17h5"/></svg>';   // a page and a pencil (the toolbox next door is already a case)

  function register(app) {
    var was = apps.filter(function (a) { return a.id === app.id; })[0];
    if (was) Object.assign(was, app); else apps.push(Object.assign({ status: 'soon', line: '', more: '', art: '' }, app));
    draw();
  }

  /* small drawings of what each app will be. They move only while pointed at or focused */
  register({
    id: 'o-write', name: 'O-Write', line: 'Documents, notes and stories',
    more: 'A calm page to write on, alone or with friends. It’s planned, not built yet, so there’s nothing to open today.',
    art: '<div class="wk-page"><b></b><i style="--w:92%"></i><i style="--w:84%"></i><i style="--w:95%"></i><i style="--w:58%"></i><u></u></div>'
  });
  register({
    id: 'o-present', name: 'O-Present', line: 'Slides and presentations',
    more: 'Slides you can shape quickly and show anywhere. It’s planned, not built yet, so there’s nothing to open today.',
    art: '<div class="wk-deck"><span><i></i><i></i></span><span><em></em><em></em><em></em></span><span><b></b><i></i></span></div>'
  });

  function card(a) {
    var soon = a.status !== 'ready', open = soon && shown === a.id;
    return '<button class="wk-card wk-' + esc(a.id) + (open ? ' open' : '') + '" data-work="' + esc(a.id) + '"' + (soon ? ' aria-expanded="' + open + '"' : '') + '>' +
      '<span class="wk-art" aria-hidden="true">' + a.art + '</span><span class="wk-t"><span class="wk-n">' + esc(a.name) + (soon ? '<span class="wk-soon">Coming soon</span>' : '') + '</span><span class="wk-l">' + esc(a.line) + '</span>' +
      (soon ? '<span class="wk-more"><span>' + esc(a.more) + '</span></span>' : '') + '</span></button>';
  }
  function draw() { if (body) body.innerHTML = '<div class="wk"><p class="wk-lead">A quiet corner for getting things done.</p>' + apps.map(card).join('') + '</div>'; }

  sh.app('work', {
    title: 'Work', kind: 'sheet',
    build: function (el, sheet) {
      body = el; sheet.classList.add('wk-sheet'); draw();
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-work]'); if (!b) return; var a = apps.filter(function (x) { return x.id === b.dataset.work; })[0];
        if (a.status === 'ready' && a.open) { a.open(); return; }
        shown = shown === a.id ? null : a.id; sh.sfx.tick();        // say what it will be, and that it isn't here yet
        Array.prototype.forEach.call(el.querySelectorAll('[data-work]'), function (x) { var on = x.dataset.work === shown; x.classList.toggle('open', on); x.setAttribute('aria-expanded', on); });
        if (shown) setTimeout(function () { b.scrollIntoView({ block: 'nearest', behavior: OASIS.settings.get('reducedMotion') ? 'auto' : 'smooth' }); }, 320);
      });
    },
    open: function () { shown = null; draw(); setTimeout(function () { var x = body.querySelector('.wk-card'); if (x) x.focus({ preventScroll: true }); }, 60); },
    close: function () { var t = doc.querySelector('#o-tray [data-app="work"]'); if (t && doc.activeElement && body.contains(doc.activeElement)) t.focus({ preventScroll: true }); }
  });

  /* the tray icon: same silver as its neighbours, before the small Personalise button */
  function addIcon() {
    var rail = doc.querySelector('#o-tray .o-rail'); if (!rail || rail.querySelector('[data-app="work"]')) return !!rail;
    var w = doc.createElement('div'); w.innerHTML = OASIS.metalIcon('o-big', ICON, 'Work', 'work', 1.5);
    rail.insertBefore(w.firstChild, rail.querySelector('[data-app="personalise"]')); return true;
  }
  if (!addIcon()) { var n = 0, t = setInterval(function () { if (addIcon() || ++n > 40) clearInterval(t); }, 250); }

  OASIS.work = { register: register, apps: function () { return apps.map(function (a) { return { id: a.id, name: a.name, status: a.status }; }); }, open: function () { sh.open('work'); } };
})(window.OASIS);
