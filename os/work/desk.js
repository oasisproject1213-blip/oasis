/* O-WORK DESK · finding and keeping things, for every app
     OW.desk.find()        quick find (Ctrl+K): files by name or by words inside them, new files, commands, small sums
     OW.desk.search(q)     -> Promise<{ id: the words around the match }>
     OW.desk.backup()      every file of this O-Account in one .owork file (a zip)      OW.desk.restore(file)
   Restoring merges: a file that is newer here stays, and whatever is replaced goes into its version history. */
(function (OASIS, OW) {
  'use strict';
  var doc = document, esc = OW.esc, known = new Map();
  function strip(h) { return new DOMParser().parseFromString(String(h).replace(/<(?:\/(?:p|h\d|li|td|th|div|blockquote|pre)|br[^>]*)>/gi, ' $&'), 'text/html').body.textContent.replace(/\s+/g, ' '); }
  function words(f) {
    var k = known.get(f.id), a = OW.apps[f.app]; if (k && k.rev === f.rev) return Promise.resolve(k.t); if (!a || !a.text) return Promise.resolve('');
    return OW.db.get(f.id).then(function (r) { var t = ''; try { t = a.text(r.data || {}); } catch (e) {} t = String(t || '').replace(/\s+/g, ' ').slice(0, 400000); known.set(f.id, { rev: f.rev, t: t }); return t; }, function () { return ''; });
  }
  function search(q) {
    q = q.trim().toLowerCase(); var out = {}; if (q.length < 2) return Promise.resolve(out);
    return OW.db.list().then(function (l) { return l.filter(function (f) { return !f.gone; }).reduce(function (p, f) { return p.then(function () { return words(f); }).then(function (t) { var i = t.toLowerCase().indexOf(q); if (i >= 0) out[f.id] = (i > 24 ? '…' : '') + t.slice(Math.max(0, i - 24), i + q.length + 50).trim(); }); }, Promise.resolve()); }).then(function () { return out; });
  }

  /* ---------------------------------------------------------------- quick find */
  var box = null;
  function sum(q) { q = q.trim().replace(/×/g, '*').replace(/÷/g, '/'); if (!/^=./.test(q) && !(/^[\d\s.,()+\-*\/^%]+$/.test(q) && /\d\s*[+\-*\/^%]\s*[\d(.]|%$/.test(q))) return null; if (q[0] !== '=') q = '=' + q.replace(/,/g, ''); try { var v = OW.calc({ sheets: [{ name: 'S', cells: { A1: { i: q } } }] }).value(0, 0, 0); return typeof v === 'number' && isFinite(v) ? +v.toPrecision(12) : typeof v === 'string' && v && v !== q && q[0] === '=' ? v : null; } catch (e) { return null; } }
  function commands() {
    var N = OW.nav, me = N.current(), l = []; OW.order.forEach(function (id) { var a = OW.apps[id]; a.templates.forEach(function (t, i) { l.push({ icon: id, label: i ? t.name : 'New ' + a.name + ' file', note: i ? a.name : '', words: 'new ' + a.name + ' ' + a.plural + ' ' + a.line, run: function () { N.leave().then(function () { N.create(id, i); }); } }); }); });
    if (me) l.push({ icon: 'back', label: 'All files', words: 'home start page', run: function () { N.leave().then(N.home); } }); (N.extra || []).forEach(function (x) { l.push(x); });
    l.push({ icon: 'open', label: 'Open a file from this computer', words: 'import word excel powerpoint picture', run: function () { N.leave().then(N.pick); } }, { icon: 'look', label: 'Personalise', words: 'theme view colours background settings', run: function () { OW.look.open(); } }, { icon: 'save', label: 'Back up everything', words: 'copy export download all files', run: backup }); return l;
  }
  function score(s, q) { s = s.toLowerCase(); var i = s.indexOf(q); if (i === 0) return 4; if (i > 0) return /\W/.test(s[i - 1]) ? 3 : 2; return q.split(/\s+/).every(function (w) { return s.indexOf(w) >= 0; }) ? 1 : 0; }
  function find() {
    if (box) return shut(); if (doc.querySelector('.veil') || OASIS.account.locked()) return; OW.closePop(); var was = doc.activeElement, sel = 0, rows = [], files = [], seq = 0, timer = 0;
    var n = OW.el('<div class="qf"><div class="qf-b" role="dialog" aria-modal="true" aria-label="Quick find"><label>' + OW.icon('find') + '<input type="text" role="combobox" aria-expanded="true" aria-controls="qf-l" autocomplete="off" spellcheck="false" placeholder="Find a file, start something, or type a sum" data-app-undo></label><div class="qf-l" id="qf-l" role="listbox"></div></div></div>'), inp = n.querySelector('input'), list = n.querySelector('.qf-l'); doc.body.appendChild(n); inp.focus();
    box = function () { n.remove(); box = null; clearTimeout(timer); if (was && was.isConnected) was.focus({ preventScroll: true }); };
    function row(f, note) { return { icon: f.app, app: f.app, label: f.title, note: note || (f.folder ? f.folder + ', ' : '') + OW.ago(f.at), run: function () { OW.nav.leave().then(function () { OW.nav.open(f.id); }); } }; }
    function fill(inside) {
      var q = inp.value.trim().toLowerCase(), G = [], me = OW.nav.current(), F = files.filter(function (f) { return !me || f.id !== me.meta.id; });
      if (!q) { G.push(['Lately', F.slice(0, 6).map(function (f) { return row(f); })], ['Start', commands().filter(function (c) { return !c.note && /^New/.test(c.label); })]); }
      else { var s = sum(q); if (s !== null) G.push(['Sum', [{ icon: 'sum', label: typeof s === 'number' ? s.toLocaleString('en-IN', { maximumFractionDigits: 10 }) : s, note: 'Enter copies it', run: function () { navigator.clipboard.writeText(String(s)).then(function () { OW.toast('Copied ' + s); }, function () {}); } }]]);
        var hit = F.map(function (f) { return [score(f.title, q) * 2 || (f.folder && score(f.folder, q) ? 1 : 0), f]; }).filter(function (x) { return x[0]; }).sort(function (a, b) { return b[0] - a[0] || b[1].at - a[1].at; }).slice(0, 8).map(function (x) { return x[1]; }); G.push(['Files', hit.map(function (f) { return row(f); })]);
        if (inside) G.push(['Inside your files', F.filter(function (f) { return inside[f.id] && hit.indexOf(f) < 0; }).slice(0, 8).map(function (f) { return row(f, inside[f.id]); })]);
        G.push(['Start or do', commands().map(function (c) { return [score(c.label, q) * 2 || score(c.label + ' ' + c.words, q), c]; }).filter(function (x) { return x[0]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 7).map(function (x) { return x[1]; })]); }
      rows = []; list.innerHTML = G.filter(function (g) { return g[1].length; }).map(function (g) { return '<h6>' + g[0] + '</h6>' + g[1].map(function (r) { var i = rows.push(r) - 1; return '<button type="button" role="option" tabindex="-1" id="qf-' + i + '" data-i="' + i + '" style="--c:' + (OW.accent[r.icon] || 'var(--ink2)') + '">' + OW.icon(r.icon) + '<span>' + esc(r.label) + '</span>' + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</button>'; }).join(''); }).join('') || '<p>Nothing found for “' + esc(inp.value) + '”.</p>'; sel = Math.min(sel, Math.max(0, rows.length - 1)); mark();
    }
    function mark() { list.querySelectorAll('button').forEach(function (b, i) { var y = i === sel; b.classList.toggle('on', y); b.setAttribute('aria-selected', y); if (y) { b.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', b.id); } }); if (sel === 0) list.scrollTop = 0; }
    function go(i) { var r = rows[i]; if (!r) return; shut(); r.run(); }
    inp.addEventListener('blur', function () { setTimeout(function () { if (box && doc.hasFocus() && doc.activeElement !== inp) inp.focus(); }, 0); });      // an editor that is still opening may want the keyboard
    inp.addEventListener('input', function () { sel = 0; fill(); clearTimeout(timer); var q = inp.value, my = ++seq; if (q.trim().length > 1) timer = setTimeout(function () { search(q).then(function (o) { if (box && my === seq) fill(o); }); }, 160); });
    n.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || OW.mod(e) && e.key.toLowerCase() === 'k') { e.preventDefault(); shut(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); } } else if (e.key === 'Enter') { e.preventDefault(); go(sel); } else if (e.key === 'Tab') e.preventDefault(); });
    list.addEventListener('pointermove', function (e) { var b = e.target.closest('[data-i]'); if (b && +b.dataset.i !== sel && (e.movementX || e.movementY)) { sel = +b.dataset.i; mark(); } }); n.addEventListener('mousedown', function (e) { if (e.target === n) { e.preventDefault(); shut(); } else if (!e.target.closest('input')) e.preventDefault(); }); list.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i); });
    fill(); OW.db.list().then(function (l) { files = l.filter(function (f) { return !f.gone && OW.apps[f.app]; }); if (box) fill(); }, function () {});
  }
  function shut() { if (!box) return false; box(); return true; }
  addEventListener('keydown', function (e) { if (OW.mod(e) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !(e.target.closest && e.target.closest('.wr'))) { e.preventDefault(); find(); } });

  /* ---------------------------------------------------------------- one file with everything in it */
  function backup() {
    var me = OW.nav.current(), F; return (me ? me.save() : Promise.resolve()).then(function () { return OW.db.list(); }).then(function (l) {
      F = l.filter(function (f) { return !f.gone; }); if (!F.length) { OW.toast('There’s nothing to back up yet.'); return; } OW.toast('Packing ' + F.length + (F.length === 1 ? ' file' : ' files')); var z = {};
      return F.reduce(function (p, f, i) { return p.then(function () { return OW.db.get(f.id); }).then(function (r) { z['files/' + i + '.json'] = JSON.stringify(r.data); }); }, Promise.resolve()).then(function () { z['o-work.json'] = JSON.stringify({ owork: 2, made: Date.now(), folders: OW.folders(), files: F.map(function (f, i) { return { n: i, id: f.id, app: f.app, title: f.title, at: f.at, made: f.made, star: !!f.star, folder: f.folder || '', thumb: f.thumb }; }) }); return OW.zip(z); })
        .then(function (b) { var d = new Date(); OW.download(new Blob([b], { type: 'application/zip' }), 'O-Work backup ' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '.owork'); });
    }).catch(function (e) { console.warn('[o-work] backup', e); OW.toast('The backup couldn’t be made. This computer may be low on memory.'); });
  }
  function restore(file) {
    var got = { put: 0, kept: 0, bad: 0 }; return OW.unzip(file).then(function (z) { return z.text('o-work.json').then(function (t) {
      var m = JSON.parse(t); if (!m || m.owork !== 2 || !Array.isArray(m.files)) throw new Error('not a backup'); if (Array.isArray(m.folders)) OW.folders(OW.folders().concat(m.folders.map(String)));
      return m.files.slice(0, 20000).reduce(function (p, f) { return p.then(function () {
        if (!f || !Object.prototype.hasOwnProperty.call(OW.apps, f.app)) { got.bad++; return; } return z.text('files/' + (f.n | 0) + '.json').then(function (d) { var a = OW.apps[f.app], now = Date.now(), at = +f.at > 0 && +f.at < now ? +f.at : now, th = f.thumb; try { if (th == null || !a.thumb(th)) th = null; } catch (e) { th = null; } return OW.db.bring({ id: typeof f.id === 'string' && /^[a-z0-9]{6,40}$/i.test(f.id) ? f.id : OW.uid(), app: f.app, title: String(f.title || a.blank).slice(0, 120), at: at, made: +f.made > 0 && +f.made < now ? +f.made : at, star: !!f.star, folder: String(f.folder || '').slice(0, 40), thumb: th }, a.fix(JSON.parse(d))); }).then(function (y) { got[y ? 'put' : 'kept']++; }, function (e) { console.warn('[o-work] restore', e); got.bad++; }); }); }, Promise.resolve());
    }); }).then(function () { return got; });
  }
  OW.desk = { find: find, close: shut, search: search, strip: strip, backup: backup, restore: restore };
})(window.OASIS, window.OW);
