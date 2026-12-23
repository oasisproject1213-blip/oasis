/* =====================================================================================
   O-WORK KIT · what the apps share
     OW.db        files in IndexedDB, one set per O-Account: list, get, save, versions, trash
     OW.el/esc    make elements            OW.icon(name)   line icons
     OW.menu/pop  menus and popovers       OW.ask/tell     dialogs        OW.toast
     OW.colour    colour picker            OW.bar          toolbars from a list
     OW.clean     makes foreign HTML safe  OW.History      undo and redo
     OW.app(id, def) registers an app: { name, make(), mount(host, data, ctx) -> editor, thumb(t) }
       editor = { get() -> data, thumb() -> small data, menu() -> export items, undo, redo, title, destroy }
   Anything that came from a file, the clipboard or a backup is untrusted and goes through OW.clean.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var OW = window.OW = { apps: {}, order: [] }, doc = document;
  var esc = OW.esc = OASIS.util.esc;
  OW.app = function (id, def) { def.id = id; OW.apps[id] = def; OW.order.push(id); };
  OW.el = function (html) { var t = doc.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  OW.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); };
  OW.clamp = OASIS.util.clamp;
  OW.mac = /Mac|iP/.test(navigator.platform);
  OW.mod = function (e) { return OW.mac ? e.metaKey : e.ctrlKey; };
  OW.key = function (k) { return OW.mac ? k.replace('Ctrl+', '⌘').replace('Shift+', '⇧') : k; };

  /* ---------------------------------------------------------------- icons: 24 px, 1.7 px line */
  var P = {
    back: 'M14.5 5.5L8 12l6.5 6.5', x: 'M6 6l12 12M18 6L6 18', more: 'M5.4 12h.2M11.9 12h.2M18.4 12h.2', down: 'M7 10l5 5 5-5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
    undo: 'M8.5 5L4.5 9l4 4M5 9h9a5 5 0 0 1 0 10h-3', redo: 'M15.5 5l4 4-4 4M19 9h-9a5 5 0 0 0 0 10h3', trash: 'M5 7h14M9.5 7V5h5v2M7 7l.8 12h8.4L17 7M10.3 10.5v5M13.7 10.5v5', copy: 'M9 9h10v11H9zM15 9V5H5v10h4', clock: 'M12 7.5V12l3 2M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
    save: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14', open: 'M12 15.5V5M7.5 9L12 4.5 16.5 9M5 19.5h14', print: 'M7 9V4.5h10V9M7 17H4.5V9h15v8H17M7 14h10v5.5H7z', find: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20', full: 'M5 9V5h4M19 9V5h-4M5 15v4h4M19 15v4h-4', pen: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5z',
    bold: 'M7.5 5h5a3.4 3.4 0 0 1 0 6.8h-5zM7.5 11.8h6a3.6 3.6 0 0 1 0 7.2h-6z', italic: 'M10 5h7M7 19h7M14 5l-4 14', under: 'M7 5v6a5 5 0 0 0 10 0V5M6 20h12', strike: 'M5 12h14M16 8a4 3 0 0 0-4-3c-2.500 0-4 1.300-4 3 0 1.200.7 2 1.800 2.600M8 16a4 3 0 0 0 4 3c2.500 0 4-1.200 4-3 0-.7-.2-1.300-.7-1.800',
    left: 'M5 6h14M5 10h9M5 14h14M5 18h9', centre: 'M5 6h14M7.500 10h9M5 14h14M7.500 18h9', right: 'M5 6h14M10 10h9M5 14h14M10 18h9', just: 'M5 6h14M5 10h14M5 14h14M5 18h14', ul: 'M9.500 6.500h10M9.500 12h10M9.500 17.500h10M5 6.500h.01M5 12h.01M5 17.500h.01', ol: 'M10 6.500h9.500M10 12h9.500M10 17.500h9.500M4.500 5.500L6 5v4M4.500 14.500c1-1 2.200-.4 1.800.6L4.500 18h2.200', todo: 'M4.500 5h4v4h-4zM5 16.500l1.500 1.500L9 15M12 7h7.500M12 16.500h7.500', in: 'M5 6h14M11 10h8M11 14h8M5 18h14M5 10l3 2-3 2', out: 'M5 6h14M11 10h8M11 14h8M5 18h14M8 10l-3 2 3 2',
    pause: 'M9 6v12M15 6v12', speak: 'M4.500 10v4h3l4.500 4V6L7.500 10zM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10', smile: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9 10h.01M15 10h.01M8.500 13.500a4 4 0 0 0 7 0',
    link: 'M10 14l4-4M8.500 11.500l-2 2a3 3 0 0 0 4 4l2-2M15.500 12.500l2-2a3 3 0 0 0-4-4l-2 2', image: 'M4.500 5.500h15v13h-15zM4.500 15.500l4-4 4 4 2.500-2.500 4.500 4.500M15 9.500h.01', table: 'M4.500 5.500h15v13h-15zM4.500 10h15M4.500 14.300h15M9.500 5.500v13M14.500 5.500v13', line: 'M4.500 12h15', quote: 'M6 15.500c2.500 0 3.500-2 3.500-4.500V8H5.500v4h2.200M14 15.500c2.500 0 3.500-2 3.500-4.500V8h-4v4h2.200', side: 'M4.500 5.500h15v13h-15zM9.500 5.500v13', eye: 'M3.500 12S6.500 6.500 12 6.500 20.500 12 20.500 12 17.500 17.500 12 17.500 3.500 12 3.500 12zM12 9.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z', shut: 'M4 10c2 3 5 4.500 8 4.500s6-1.500 8-4.500M7 13.500L5.500 16M12 14.500V17.500M17 13.500l1.500 2.500', type: 'M5 7V5h14v2M12 5v14M9.500 19h5', fill: 'M11 4l7.500 7.500-6 6a1.500 1.500 0 0 1-2 0L5 12zM5 12h13M20 15.500c-1 1.500-1.300 2-1.300 2.700a1.300 1.300 0 0 0 2.600 0c0-.7-.3-1.200-1.300-2.700z', focus: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3.500v2M12 18.500v2M3.500 12h2M18.500 12h2',
    rules: 'M4.500 5.500h6v5h-6zM4.500 13.500h6v5h-6zM14 7h5.500M14 9.500h3.500M14 15h5.500M14 17.500h3.500', chart: 'M5 19.500h14M7.500 16v-5M12 16V6M16.500 16V9', sum: 'M17 7V5H7l6 7-6 7h10v-2', sort: 'M8 5v14M5 16l3 3 3-3M16 19V5M13 8l3-3 3 3', freeze: 'M4.500 5.500h15v13h-15zM4.500 10h15M9.500 5.500v13', border: 'M5 5h14v14H5zM12 5v14M5 12h14', wrap: 'M5 6h14M5 11h11a3 3 0 0 1 0 6h-3M15 15l-2 2 2 2M5 17h4',
    play: 'M8 5.500v13l10-6.500z', shape: 'M4.500 4.500h9v9h-9zM15 10.500a5 5 0 1 1-5 5', up: 'M12 19V6M6.500 11L12 5.500 17.500 11', dn: 'M12 5v13M6.500 13l5.500 5.500 5.500-5.500', layers: 'M12 4.500l8 4-8 4-8-4zM4.500 12.500l7.500 3.800 7.500-3.800M4.500 16.200l7.500 3.800 7.500-3.800', notes: 'M5.500 4.500h13v15h-13zM8.500 8.500h7M8.500 12h7M8.500 15.500h4',
    brush: 'M19.500 4.500c-4 2-8 5.500-9.500 8.500l1.500 1.500c3-1.500 6.500-5.500 8-10zM9.500 14c-2-.3-3.500 1-3.700 2.800-.1 1.200-.8 2-1.800 2.300 3 1 6.800.3 7-3.300z', eraser: 'M8.500 18.500L4.500 14.500a1 1 0 0 1 0-1.400l8.100-8.100a1 1 0 0 1 1.400 0l5 5a1 1 0 0 1 0 1.400l-7 7.100zM8.500 9.500l6 6M8 18.500h11.500', drop: 'M14.500 4.500a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3l-2.500 2.500-5-5zM13 8l-8 8-.500 3.500L8 19l8-8', hand: 'M8 12.500V7a1.300 1.300 0 0 1 2.600 0v4M10.600 11V5.300a1.300 1.300 0 0 1 2.600 0V11M13.200 11V6.300a1.300 1.300 0 0 1 2.600 0V13M8 12.500l-1.300-1.700a1.400 1.400 0 0 0-2.200 1.700l3.300 5a5 5 0 0 0 4.200 2.500h1.300a4.600 4.600 0 0 0 4.600-4.600V9.500a1.200 1.200 0 0 0-2.300 0', select: 'M5 8V5h3M11 5h2M16 5h3v3M19 11v2M19 16v3h-3M13 19h-2M8 19H5v-3M5 13v-2', move: 'M12 4v16M4 12h16M9.500 6.500L12 4l2.500 2.500M9.500 17.500L12 20l2.500-2.500M6.500 9.500L4 12l2.500 2.500M17.500 9.500L20 12l-2.500 2.500', rect: 'M5 6.500h14v11H5z', oval: 'M12 6c4.400 0 8 2.700 8 6s-3.600 6-8 6-8-2.700-8-6 3.600-6 8-6z', slash: 'M5.500 18.500l13-13', arrow: 'M5.500 18.500l13-13M10.500 5.500h8v8', smudge: 'M6 19c0-5 3-6 5-9 1-1.600 1-3.500 3-5 .8 2 3 2.500 3 5.500 0 3.500-3 3.500-4 6-.5 1.200-.4 2-.4 2.500', mirror: 'M12 4v16M9 7.500L4 17h5zM15 7.500L20 17h-5z', star: 'M12 4.500l2.300 4.900 5.200.700-3.800 3.700.900 5.300L12 16.500l-4.600 2.600.9-5.300-3.800-3.700 5.200-.7z',
    grad: 'M5 5.500v13M8.500 5.500v13M12.500 5.500v3M12.500 10.500v3M12.500 15.500v3M16 7h.01M16 12h.01M16 17h.01M19.300 9.500h.01M19.300 14.500h.01', box: 'M4.500 8.500v-4h4M15.500 4.500h4v4M19.500 15.500v4h-4M8.500 19.500h-4v-4M11 4.500h2M11 19.500h2M4.500 11v2M19.500 11v2', lasso: 'M7.500 15.500c-2-1-3-2.500-3-4.300C4.500 7.700 8 5 12 5s7.500 2.700 7.500 6.200-3.500 6-7.500 6c-1 0-2-.1-2.800-.4M9.500 15a2 2 0 1 0-2.500 2.400c.4 1.200 0 2.300-1.300 3', noeye: 'M5 5l14 14M9.500 7A9 9 0 0 1 12 6.500c4 0 6.800 3 8 5.500a12 12 0 0 1-2.300 3M6.500 8.500A12 12 0 0 0 4 12c1.200 2.500 4 5.500 8 5.500 1 0 2-.2 2.800-.5', lock: 'M6.500 11h11v8.500h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', flip: 'M12 4.500v15M9 7.500L4.500 17H9zM15 7.500l4.500 9.500H15z',
    select2: 'M6 4.500l12.500 7.200-5.500 1.300-2.700 5.200z', note: 'M5 5h14v9l-5 5H5zM19 14h-5v5M8.500 9h7M8.500 12.500h3', frame: 'M8 4v16M16 4v16M4 8h16M4 16h16', cal: 'M5 6.500h14v12.500H5zM5 10.500h14M9 4.500v3.500M15 4.500v3.500', flag: 'M6.500 20V5h11l-2.500 4 2.500 4h-11', loop: 'M5 11.500a5 5 0 0 1 5-5h7M14.500 4L17 6.500 14.500 9M19 12.500a5 5 0 0 1-5 5H7M9.500 20L7 17.500 9.500 15', tag: 'M4.500 5h7l8 8-6.500 6.500-8-8zM8.500 9h.01', layers2: 'M4.500 5h4.500v14H4.500zM11 5h4v9h-4zM17 5h2.500v11H17z', fwd: 'M9.500 5.500L16 12l-6.500 6.500', folder: 'M4 6h5.500l2 2.500H20V18.500H4z',
    work: 'M12 4.500l7.500 4-7.500 4-7.500-4zM4.500 12.500l4 2.100M19.500 12.500l-7.500 4.200M12 20.200v-7.700M15.500 18h5M18 15.500v5',
    look: 'M5 8h7M16 8h3M14 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 16h3M12 16h7M10 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    board: 'M4.500 5h9v7h-9zM15.500 14.500h4v4.500h-4zM9 12v5h6.500M17.500 5.500v4M15.500 7.500h4', plan: 'M5 5h14v14H5zM8 9.500l1.200 1.200L11.500 8.500M13.500 9.700H16M8 14.800L9.200 16l2.300-2.300M13.500 15H16',
    write: 'M6.500 4.500h8l4 4v11h-12zM14 4.500v4.500h4.500M9.500 13h6M9.500 16h4', sheets: 'M4.500 5h15v14h-15zM4.500 9.500h15M4.500 14.200h15M10 5v14', present: 'M4 5h16v10.500H4zM12 15.500V19M8.500 20l3.500-2.500 3.500 2.500', canvas: 'M12 4.500a7.500 7.500 0 1 0 0 15c1.500 0 2-.9 1.700-2-.4-1.500.6-2.500 2-2.500h1.800a2 2 0 0 0 2-2.200C19.200 8.300 16 4.500 12 4.500zM8.500 10h.01M12 8h.01M15.500 10h.01M8 13.800h.01'
  };
  OW.icon = function (n) { return '<svg class="i' + (n === 'more' ? ' fat' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (P[n] || '') + '"/></svg>'; };

  /* ---------------------------------------------------------------- toolbars: [{ id, icon|text, tip, key, run, html, on }] , '|' is a divider */
  OW.btn = function (b) {
    var tip = b.tip + (b.key ? ' (' + OW.key(b.key) + ')' : '');
    return '<button type="button" class="t' + (b.text ? ' tx' : '') + (b.cls ? ' ' + b.cls : '') + '" data-do="' + b.id + '" title="' + esc(tip) + '" aria-label="' + esc(b.tip) + '"' + (b.menu ? ' aria-haspopup="true"' : '') + '>' + (b.icon ? OW.icon(b.icon) : '') + (b.text ? '<span>' + esc(b.text) + '</span>' : '') + (b.extra || '') + (b.menu ? '<svg class="i dn" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>' : '') + '</button>';
  };
  OW.bar = function (items, run) {
    var n = OW.el('<div class="bar" role="toolbar"></div>');
    n.innerHTML = '<div class="g">' + items.map(function (b) { return b === '|' ? '</div><div class="g">' : b.html ? b.html : OW.btn(b); }).join('') + '</div>';
    n.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });      // keep the caret where it is
    n.addEventListener('click', function (e) { var b = e.target.closest('[data-do]'); if (b && !b.disabled) run(b.dataset.do, b, e); });
    n.addEventListener('keydown', function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' || /INPUT|SELECT/.test(e.target.tagName)) return; var all = Array.from(n.querySelectorAll('button:not(:disabled),select,input')), i = all.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : -1); if (all[i]) { all[i].focus(); e.preventDefault(); } });
    n.set = function (id, on) { var b = n.querySelector('[data-do="' + id + '"]'); if (b) { b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', !!on); } };
    return n;
  };

  /* ---------------------------------------------------------------- popovers, menus, dialogs, toasts */
  var pop = null;
  OW.closePop = function () { if (!pop) return false; var p = pop; pop = null; p.n.remove(); if (p.anchor && p.anchor.setAttribute && p.focus && p.anchor.isConnected) p.anchor.focus({ preventScroll: true }); if (p.done) p.done(); return true; };
  /* anchor: an element, or { x, y } */
  OW.pop = function (anchor, node, o) {
    o = o || {}; var same = pop && pop.anchor === anchor; OW.closePop(); if (same && !o.stay) return null;
    var n = OW.el('<div class="pop"></div>'); n.appendChild(node); doc.body.appendChild(n);
    var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y }, w = n.offsetWidth, h = n.offsetHeight;
    n.style.left = OW.clamp(o.right ? r.right - w : r.left, 8, Math.max(8, innerWidth - w - 8)) + 'px';
    var below = r.bottom + 6; n.style.top = Math.max(8, below + h > innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : Math.min(below, innerHeight - h - 8)) + 'px';
    pop = { n: n, anchor: anchor, done: o.done, focus: !!o.focus }; return n;
  };
  doc.addEventListener('pointerdown', function (e) { if (pop && !pop.n.contains(e.target) && !(pop.anchor.contains && pop.anchor.contains(e.target))) OW.closePop(); }, true);
  /* items: { icon, label, key, note, on, danger, off, run } or '|' or 'A heading' */
  OW.menu = function (anchor, items, o) {
    items = items.filter(Boolean); var m = OW.el('<div class="menu" role="menu"></div>');
    m.innerHTML = items.map(function (it, i) { return it === '|' ? '<hr>' : typeof it === 'string' ? '<h6>' + esc(it) + '</h6>' : '<button type="button" role="' + (it.on == null ? 'menuitem' : 'menuitemradio" aria-checked="' + !!it.on) + '" data-i="' + i + '"' + (it.off ? ' disabled' : '') + ' class="' + (it.danger ? 'bad' : '') + (it.on ? ' on' : '') + '"' + (it.css ? ' style="' + esc(it.css) + '"' : '') + '>' + (it.icon ? OW.icon(it.icon) : it.on != null ? OW.icon(it.on ? 'check' : '') : '') + '<span>' + esc(it.label) + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span>' + (it.key ? '<kbd>' + esc(OW.key(it.key)) + '</kbd>' : '') + '</button>'; }).join('');
    var n = OW.pop(anchor, m, Object.assign({ focus: true }, o)); if (!n) return;
    m.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (!b) return; var it = items[b.dataset.i]; OW.closePop(); it.run(); });
    m.addEventListener('mousedown', function (e) { e.preventDefault(); });
    n.addEventListener('keydown', function (e) { var a = Array.from(m.querySelectorAll('button:not(:disabled)')), i = a.indexOf(doc.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: a.length - 1 }[e.key]; if (to != null) { a[(to + a.length) % a.length].focus(); e.preventDefault(); } });
    var f = m.querySelector('button.on') || m.querySelector('button:not(:disabled)'); if (f && !(o && o.nofocus)) f.focus({ preventScroll: true });
  };
  /* OW.ask({ title, text, field: 'start value', label, ok, danger, node }) -> value, true or null */
  OW.ask = function (o) {
    return new Promise(function (done) {
      var was = doc.activeElement, d = OW.el('<div class="veil"><form class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h3 id="dlg-t">' + esc(o.title) + '</h3>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.field != null ? '<label>' + (o.label ? '<span>' + esc(o.label) + '</span>' : '') + '<input value="' + esc(o.field) + '" autocomplete="off" spellcheck="false"' + (o.hint ? ' placeholder="' + esc(o.hint) + '"' : '') + '></label>' : '') + '<div class="slot"></div><div class="row">' + (o.only ? '' : '<button type="button" class="b" data-no>' + esc(o.no || 'Cancel') + '</button>') + '<button class="b pri' + (o.danger ? ' bad' : '') + '">' + esc(o.ok || 'OK') + '</button></div></form></div>');
      if (o.node) d.querySelector('.slot').appendChild(o.node); if (o.wide) d.firstElementChild.style.width = o.wide;
      function end(v) { d.remove(); if (was && was.isConnected) was.focus({ preventScroll: true }); done(v); }
      d.addEventListener('submit', function (e) { e.preventDefault(); var i = d.querySelector('label input'); end(o.field != null ? i.value : o.read ? o.read() : true); });
      d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-no]')) end(null); });
      d.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); end(null); } if (e.key === 'Tab') { var a = Array.from(d.querySelectorAll('input,button,select,textarea,a')).filter(function (x) { return x.offsetParent && !x.disabled; }), i = a.indexOf(doc.activeElement); if (e.shiftKey ? i <= 0 : i === a.length - 1) { a[e.shiftKey ? a.length - 1 : 0].focus(); e.preventDefault(); } } });
      d.end = end; doc.body.appendChild(d); var f = d.querySelector('input,textarea,select') || d.querySelector('.pri'); f.focus(); if (f.select) f.select();
    });
  };
  OW.toast = function (text, act) {
    var old = doc.querySelector('.toast'); if (old) old.remove();
    var t = OW.el('<div class="toast" role="status"><span>' + esc(text) + '</span>' + (act ? '<button type="button" class="b">' + esc(act.label) + '</button>' : '') + '</div>');
    if (act) t.lastElementChild.onclick = function () { t.remove(); act.run(); }; doc.body.appendChild(t); setTimeout(function () { t.remove(); }, act ? 8000 : 4200);
  };

  /* ---------------------------------------------------------------- colours */
  OW.SWATCH = ['#14171d', '#434a57', '#7b8494', '#b4bbc7', '#e4e7ec', '#ffffff', '#b3261e', '#e5484d', '#f2795b', '#f5a524', '#ffd34d', '#fff1b8', '#1b6e4a', '#30a46c', '#7fd6a4', '#0f7c8f', '#35b5d0', '#b9e6f2', '#1d4ed8', '#4d8bff', '#b7d0ff', '#5b3cc4', '#9a7dff', '#e7a6e0'];
  OW.colour = function (anchor, now, pick, o) {
    o = o || {}; var n = OW.el('<div class="cols"><div class="sw">' + OW.SWATCH.map(function (c) { return '<button type="button" style="--c:' + c + '" data-c="' + c + '" aria-label="' + c + '"' + (c === now ? ' class="on"' : '') + '></button>'; }).join('') + '</div><div class="row">' + (o.none ? '<button type="button" class="b" data-c="">' + esc(o.none) + '</button>' : '') + '<label class="b">Custom<input type="color" value="' + (/^#[0-9a-f]{6}$/i.test(now) ? now : '#4d8bff') + '"></label></div></div>');
    n.addEventListener('mousedown', function (e) { if (!e.target.closest('label')) e.preventDefault(); });
    n.addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) { OW.closePop(); pick(b.dataset.c); } });
    n.querySelector('input').addEventListener('input', function () { pick(this.value, true); }); n.querySelector('input').addEventListener('change', function () { pick(this.value); });
    OW.pop(anchor, n);
  };

  /* ---------------------------------------------------------------- files in and out */
  /* the shared web preview of OASIS blocks downloads and printing without a word, so say it */
  function preview(what) { if (!/(^|\.)claude(usercontent)?\.(ai|com)$/i.test(location.hostname)) return false; OW.toast('This web preview can’t ' + what + '. It works in OASIS on your own computer.'); return true; }
  OW.download = function (blob, name) { if (preview('save files to your computer')) return; var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim() || 'file'; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); };
  OW.pick = function (accept, many) { return new Promise(function (ok) { var i = doc.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!many; i.style.display = 'none'; doc.body.appendChild(i); i.onchange = function () { ok(Array.from(i.files)); i.remove(); }; i.oncancel = function () { ok([]); i.remove(); }; i.click(); }); };
  /* a picture file -> { url: data URL, w, h }, made smaller when it is huge. Everything is redrawn, so nothing but pixels comes in */
  OW.picture = function (blob, max) {
    max = max || 2000; var u = URL.createObjectURL(blob);
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('That file isn’t a picture this browser can read.')); }; im.src = u; }).then(function (im) {
      var w = im.naturalWidth || 600, h = im.naturalHeight || 400, k = Math.min(1, max / Math.max(w, h)), c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      var see = /png|webp|gif|svg/.test(blob.type) && x.getImageData(0, 0, c.width, c.height).data.some(function (v, i) { return i % 4 === 3 && v < 250; });
      return { url: c.toDataURL(see ? 'image/png' : 'image/jpeg', .88), w: c.width, h: c.height };
    }, function (e) { URL.revokeObjectURL(u); throw e; });
  };
  OW.bytes = function (dataUrl) { var s = atob(dataUrl.split(',')[1]), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  OW.SAFE_IMG = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+\/=]+$/i;

  /* ---------------------------------------------------------------- safe HTML. Only these tags, attributes and styles survive */
  var TAGS = { P: 1, H1: 1, H2: 1, H3: 1, H4: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, PRE: 1, CODE: 1, A: 1, IMG: 1, TABLE: 1, TBODY: 1, THEAD: 1, TR: 1, TD: 1, TH: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, DEL: 1, SPAN: 1, BR: 1, HR: 1, DIV: 1, SUB: 1, SUP: 1, MARK: 1, FONT: 1, SECTION: 1, ARTICLE: 1, MAIN: 1, COLGROUP: 1, COL: 1 };
  var DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH|LINK|META|TITLE|HEAD|NOSCRIPT|FORM|INPUT|BUTTON|SELECT|TEXTAREA|VIDEO|AUDIO|CANVAS)$/i;
  var CSSOK = { color: 1, 'background-color': 1, 'font-family': 1, 'font-size': 1, 'text-align': 1, 'font-weight': 1, 'font-style': 1, 'text-decoration': 1, 'text-decoration-line': 1, 'margin-left': 1, width: 1, float: 1 };
  /* asset(dataUrl) -> id keeps pictures; foreign: from outside O-Work, so its line breaks and runs of spaces mean nothing */
  OW.clean = function (html, asset, foreign) {
    var d = new DOMParser().parseFromString('<body>' + html, 'text/html'), out = doc.createElement('div');
    function kids(from, to) { Array.from(from.childNodes).forEach(function (n) { one(n, to); }); }
    function one(n, to) {
      if (n.nodeType === 3) { var s = foreign && !n.parentNode.closest('pre') ? n.data.replace(/[ \t\r\n]+/g, ' ') : n.data; if (!(foreign && s === ' ' && /^(BODY|UL|OL|TABLE|TBODY|THEAD|TR)$/.test(n.parentNode.tagName))) to.appendChild(doc.createTextNode(s)); return; } if (n.nodeType !== 1 || DROP.test(n.tagName)) return;
      if (!TAGS[n.tagName] || /^(SECTION|ARTICLE|MAIN)$/.test(n.tagName)) return kids(n, to);
      var e = doc.createElement(n.tagName);
      if (n.tagName === 'IMG') { var src = n.getAttribute('src') || '', id = n.getAttribute('data-a'); if (id && /^[a-z0-9]{4,40}$/i.test(id)) e.setAttribute('data-a', id); else if (OW.SAFE_IMG.test(src) && asset) e.setAttribute('data-a', asset(src)); else return; e.alt = n.getAttribute('alt') || ''; }
      if (n.tagName === 'A') { var h = (n.getAttribute('href') || '').trim(); if (/^(https?:|mailto:)/i.test(h)) { e.setAttribute('href', h); e.rel = 'noopener noreferrer'; e.target = '_blank'; } else return kids(n, to); }
      ['colspan', 'rowspan'].forEach(function (a) { var v = parseInt(n.getAttribute(a), 10); if (v > 1 && v < 100) e.setAttribute(a, v); });
      if (/^(true|false)$/.test(n.getAttribute('data-on') || '')) e.setAttribute('data-on', n.getAttribute('data-on'));
      if (/^(check|break|lead)$/.test(n.className)) e.className = n.className;
      for (var i = 0; i < n.style.length; i++) { var k = n.style[i], v = n.style.getPropertyValue(k); if (CSSOK[k] && !/url|expression|var\(|[<>{}]/i.test(v)) e.style.setProperty(k, v); }
      kids(n, e); to.appendChild(e);
    }
    kids(d.body, out); return out.innerHTML;
  };

  /* ---------------------------------------------------------------- undo: whole states, newest last. take() reads the state, put() restores it */
  OW.History = function (take, put, max) {
    var past = [], ahead = [], tag = '', at = 0, h = {
      /* call before a change. The same tag within a second counts as one step (typing, dragging) */
      mark: function (t) { var now = Date.now(); if (t && t === tag && now - at < 1000) { at = now; return; } tag = t || ''; at = now; past.push(take()); if (past.length > (max || 150)) past.shift(); ahead = []; h.on && h.on(); },
      undo: function () { if (!past.length) return; ahead.push(take()); put(past.pop()); tag = ''; h.on && h.on(); }, redo: function () { if (!ahead.length) return; past.push(take()); put(ahead.pop()); tag = ''; h.on && h.on(); },
      drop: function () { past.pop(); h.on && h.on(); }, can: function () { return [past.length > 0, ahead.length > 0]; }
    }; return h;
  };

  /* ---------------------------------------------------------------- the file store */
  var dbP = null, owner = function () { return OASIS.account.current().id; };
  function open() {
    return dbP = dbP || new Promise(function (ok, no) {
      var q = indexedDB.open('oasis-work', 1);
      q.onupgradeneeded = function () { var d = q.result; d.createObjectStore('meta', { keyPath: 'id' }).createIndex('owner', 'owner'); d.createObjectStore('data', { keyPath: 'id' }); d.createObjectStore('old', { keyPath: 'n', autoIncrement: true }).createIndex('id', 'id'); };
      q.onsuccess = function () { q.result.onversionchange = function () { q.result.close(); dbP = null; }; ok(q.result); }; q.onerror = function () { dbP = null; no(q.error); };
    });
  }
  function tx(stores, mode, fn) { return open().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction(stores, mode), out; t.oncomplete = function () { ok(out && 'result' in out ? out.result : out && out.v); }; t.onerror = t.onabort = function () { no(t.error || new Error('storage')); }; out = fn.apply(null, stores.map(function (s) { return t.objectStore(s); })); }); }); }
  var KEEP_MS = 5 * 60000;
  OW.db = {
    list: function (who) { return tx(['meta'], 'readonly', function (m) { return m.index('owner').getAll(who || owner()); }).then(function (l) { return l.sort(function (a, b) { return b.at - a.at; }); }); },
    get: function (id) { return tx(['meta', 'data'], 'readonly', function (m, d) { var o = { v: {} }; m.get(id).onsuccess = function (e) { o.v.meta = e.target.result; }; d.get(id).onsuccess = function (e) { o.v.data = e.target.result && e.target.result.data; }; return o; }).then(function (r) { if (!r.meta || r.meta.owner !== owner()) throw new Error('That file isn’t here any more.'); return r; }); },
    /* rev guards against two windows saving over each other: a stale save is refused with code 'stale' */
    save: function (meta, data, force) {
      return tx(['meta', 'data', 'old'], 'readwrite', function (m, d, o) {
        var out = {}; m.get(meta.id).onsuccess = function (e) {
          var was = e.target.result; if (was && was.rev !== meta.rev && !force) { out.v = 'stale'; return; }
          var now = Date.now(), rec = Object.assign({}, meta, { owner: owner(), at: now, made: meta.made || now, rev: (was ? was.rev : 0) + 1 }); if (was) { rec.star = was.star; rec.folder = was.folder; }
          if (was && now - (was.kept || 0) > KEEP_MS) { rec.kept = now; d.get(meta.id).onsuccess = function (e2) { if (e2.target.result) o.add({ id: meta.id, at: was.at, data: e2.target.result.data }); trim(o, meta.id, meta.app === 'canvas' ? 6 : 25); }; } else rec.kept = was ? was.kept : now;
          m.put(rec); d.put({ id: meta.id, data: data }); out.v = rec;
        }; return out;
      }).then(function (r) { if (r === 'stale') { var e = new Error('stale'); e.code = 'stale'; throw e; } return r; });
    },
    /* a file from a backup: false when the one here is newer. What it replaces is kept as a version */
    bring: function (meta, data) {
      return tx(['meta', 'data', 'old'], 'readwrite', function (m, d, o) { var out = {}; m.get(meta.id).onsuccess = function (e) { var was = e.target.result, me = owner(); if (was && was.owner !== me) { was = null; meta.id = OW.uid(); } if (was && !was.gone && was.at >= meta.at) { out.v = false; return; } if (was) d.get(meta.id).onsuccess = function (e2) { if (e2.target.result) o.add({ id: meta.id, at: was.at, data: e2.target.result.data }); d.put({ id: meta.id, data: data }); }; else d.put({ id: meta.id, data: data }); m.put(Object.assign(meta, { owner: me, rev: (was ? was.rev : 0) + 1, kept: Date.now() })); out.v = true; }; return out; });
    },
    meta: function (id, patch) { return tx(['meta'], 'readwrite', function (m) { var o = {}; m.get(id).onsuccess = function (e) { o.v = Object.assign(e.target.result, patch); m.put(o.v); }; return o; }); },
    versions: function (id) { return tx(['old'], 'readonly', function (o) { return o.index('id').getAll(id); }).then(function (l) { return l.sort(function (a, b) { return b.at - a.at; }); }); },
    remove: function (id) { return tx(['meta', 'data', 'old'], 'readwrite', function (m, d, o) { m.delete(id); d.delete(id); o.index('id').openKeyCursor(IDBKeyRange.only(id)).onsuccess = function (e) { var c = e.target.result; if (c) { o.delete(c.primaryKey); c.continue(); } }; }); },
    /* one picture for the start page, kept per account beside the files but never listed as one */
    photo: function (v) { var id = '~photo.' + owner(); return v === undefined ? tx(['data'], 'readonly', function (d) { return d.get(id); }).then(function (r) { return r && r.data; }) : tx(['data'], 'readwrite', function (d) { if (v) d.put({ id: id, data: v }); else d.delete(id); }); },
    adopt: function (ids) { return tx(['meta'], 'readwrite', function (m) { ids.forEach(function (id) { m.get(id).onsuccess = function (e) { var r = e.target.result; if (r && r.owner === 'guest') { r.owner = owner(); m.put(r); } }; }); }); }
  };
  function trim(o, id, keep) { o.index('id').getAllKeys(id).onsuccess = function (e) { var k = e.target.result; k.slice(0, Math.max(0, k.length - keep)).forEach(function (x) { o.delete(x); }); }; }

  /* ---------------------------------------------------------------- small things */
  OW.ago = function (t) { var s = (Date.now() - t) / 1000, d = new Date(t); if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (d.toDateString() === new Date().toDateString()) return 'Today, ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); if (s < 172800 && new Date(Date.now() - 864e5).toDateString() === d.toDateString()) return 'Yesterday'; return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  /* print one element: it becomes the only thing on paper */
  OW.print = function (node, css) { if (preview('print')) return; var h = OW.el('<div id="paper"></div>'), s = doc.createElement('style'); s.textContent = css || ''; h.appendChild(node); doc.body.appendChild(h); doc.head.appendChild(s); doc.documentElement.classList.add('printing'); var end = function () { doc.documentElement.classList.remove('printing'); h.remove(); s.remove(); removeEventListener('afterprint', end); }; addEventListener('afterprint', end); Promise.all(Array.from(h.querySelectorAll('img')).map(function (i) { return i.decode().catch(function () {}); })).then(function () { window.print(); }); };
  function look() { var S = OASIS.settings, r = doc.documentElement, f = S.get('uiFont'); r.style.setProperty('--ui', f === 'pixel' ? "'Pixelify Sans', monospace" : f === 'system' ? "system-ui, 'Segoe UI', sans-serif" : "'Space Grotesk', 'Segoe UI', system-ui, sans-serif"); r.classList.toggle('calm', !!S.get('reducedMotion')); }
  look();
})(window.OASIS);
