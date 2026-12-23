/* O-WORK HOME · the start screen, the frame around every editor (title, saving, export, versions) and the way back to OASIS */
(function (OASIS, OW) {
  'use strict';
  var doc = document, app = doc.getElementById('app'), esc = OW.esc, embedded = window.parent !== window, view = 'home', query = '', only = '', cur = null, moving = 0;
  function toOasis(what) { if (embedded) parent.postMessage({ owork: what }, '*'); }
  function clear() { app.replaceChildren(); doc.documentElement.dataset.view = view; OW.look.view(view); }
  var arrived = false;
  function greet() { var h = new Date().getHours(), w = OASIS.account.current(); return (h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + (w.guest ? '' : ', ' + w.name); }
  function today() { var d = new Date(); return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: !OASIS.settings.get('clock24') }); }
  OW.accent = { write: 'var(--a-write)', sheets: 'var(--a-sheets)', present: 'var(--a-present)', canvas: 'var(--a-canvas)' };   // look.js fills these in

  /* ---------------------------------------------------------------- start screen */
  var ART = {
    write: '<div class="a-page"><s></s><div><b></b><i style="--w:92%"></i><i style="--w:84%"></i><i style="--w:95%"></i><i style="--w:88%"></i><i style="--w:52%"></i><u></u></div></div>',
    sheets: '<div class="a-grid"><div>' + '<i></i>'.repeat(24) + '</div><span><em style="--h:34%"></em><em style="--h:58%"></em><em style="--h:46%"></em><em style="--h:86%"></em></span></div>',
    present: '<div class="a-deck"><span><i></i><i></i></span><span><em></em><em></em><em></em></span><span><b></b><i></i></span></div>',
    canvas: '<div class="a-paint"><svg viewBox="0 0 220 150" fill="none" stroke-linecap="round"><path pathLength="1" d="M24 112C52 40 92 42 100 80s46 42 96-32" stroke="#f2795b" stroke-width="17"/><path pathLength="1" d="M30 128c40-16 82-8 104-22s40-30 60-24" stroke="#35b5d0" stroke-width="11" opacity=".9"/><path pathLength="1" d="M44 60c22-22 50-32 78-24" stroke="#ffd34d" stroke-width="8"/></svg><q></q><q></q><q></q></div>'
  };
  function home() {
    view = 'home'; cur = null; clear(); doc.title = 'O-Work';
    var who = OASIS.account.current();
    var n = OW.el('<main class="home' + (arrived ? '' : ' arrive') + '"><header class="top"><div class="mark"><img src="../../assets/brand/mobius-mark.webp" alt=""><h1>O-Work</h1></div><label class="seek">' + OW.icon('find') + '<input type="search" placeholder="Search your files" aria-label="Search your files" value="' + esc(query) + '"></label><button type="button" class="b word" data-h="open" aria-label="Open a file">' + OW.icon('open') + '<span>Open a file</span></button><button type="button" class="b word" data-h="look" aria-label="Personalise">' + OW.icon('look') + '<span>Personalise</span></button>' + (embedded ? '<button type="button" class="t" data-h="close" aria-label="Back to OASIS" title="Back to OASIS (Esc)">' + OW.icon('x') + '</button>' : '') + '</header>' +
      '<section class="hello"><h2></h2><p></p><div class="last"></div></section>' +
      '<section class="tiles" aria-label="Start something new">' + OW.order.map(function (id) { var a = OW.apps[id]; return '<div class="tile" style="--c:' + OW.accent[id] + '"><button type="button" class="big" data-new="' + id + '"><span class="art" aria-hidden="true">' + ART[id] + '</span><span class="nm">' + a.name + '</span><span class="ln">' + a.line + '</span></button><div class="tpl">' + a.templates.slice(1).map(function (t, i) { return '<button type="button" data-new="' + id + '" data-t="' + (i + 1) + '">' + esc(t.name) + '</button>'; }).join('') + '</div></div>'; }).join('') + '</section>' +
      '<section class="files sheet"><div class="fh"><h2>Your files</h2><div class="tabs"></div></div><div class="moved"></div><div class="list"></div><p class="where">Files are saved on this computer for ' + (who.guest ? 'the guest profile' : '@' + esc(who.handle)) + '. To use one on another computer, choose “Save a copy” there and “Open a file” here.</p></section></main>');
    n.querySelector('.where').textContent = 'Files are saved on this computer for ' + (who.guest ? 'the guest profile' : '@' + who.handle) + '. To take one to another computer, use “Save a copy” in its menu, then “Open a file” on the other one.';
    arrived = true; n.querySelector('.hello h2').textContent = greet(); n.querySelector('.hello p').textContent = OW.look.get('line') || today();
    app.appendChild(n); list();
    n.querySelector('input').addEventListener('input', function () { query = this.value; list(); });
    n.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
      if (d.new) create(d.new, +d.t || 0); else if (d.h === 'close') toOasis('close'); else if (d.h === 'open') importFile(); else if (d.h === 'look') OW.look.open(b); else if (d.only != null) { only = d.only; list(); }
      else if (d.more) cardMenu(d.more, b); else if (d.open) open(d.open); else if (d.h === 'adopt') adopt(); else if (d.h === 'empty') emptyTrash();
    });
    /* the cards lean with the pointer, and the water lights up under the one you're on */
    var tiles = n.querySelector('.tiles'); n.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && OW.look.get('motion')) { tiles.style.setProperty('--mx', (e.clientX / innerWidth * 2 - 1).toFixed(3)); tiles.style.setProperty('--my', (e.clientY / innerHeight * 2 - 1).toFixed(3)); } });
    function lit(e) { var t = e.target.closest && e.target.closest('.tile'); if (t) OW.scene.light(t, getComputedStyle(t.querySelector('.nm')).getPropertyValue('--c').trim()); else OW.scene.light(); }
    tiles.addEventListener('pointerover', lit); tiles.addEventListener('focusin', lit); ['pointerleave', 'focusout'].forEach(function (k) { tiles.addEventListener(k, function () { OW.scene.light(); }); });
    n.addEventListener('contextmenu', function (e) { var c = e.target.closest('.file'); if (c) { e.preventDefault(); cardMenu(c.dataset.id, { x: e.clientX, y: e.clientY }); } });
  }
  var files = [], asked = false;
  function list() {
    return OW.db.list().then(function (l) {
      files = l; var box = app.querySelector('.home .list'); if (!box) return;
      var q = query.trim().toLowerCase(), live = l.filter(function (f) { return !f.gone; }), bin = l.filter(function (f) { return f.gone; }); if (only === 'bin' && !bin.length) only = '';
      app.querySelector('.tabs').innerHTML = live.length || bin.length ? [['', 'All']].concat(OW.order.filter(function (id) { return live.some(function (f) { return f.app === id; }); }).map(function (id) { return [id, OW.apps[id].plural]; }), bin.length ? [['bin', 'Trash']] : []).map(function (t) { return '<button type="button" data-only="' + t[0] + '"' + (only === t[0] ? ' class="on" aria-pressed="true"' : '') + '>' + t[1] + '</button>'; }).join('') + (only === 'bin' ? '<button type="button" class="bad" data-h="empty">Empty trash</button>' : '') : '';
      var L = live[0], go = app.querySelector('.last'); go.innerHTML = L && OW.apps[L.app] ? '<button type="button" class="go" data-open="' + L.id + '">' + OW.icon(L.app) + '<span>Continue ' + esc(L.title) + '</span></button>' : '';
      var show = (only === 'bin' ? bin : live).filter(function (f) { return (!only || only === 'bin' || f.app === only) && (!q || f.title.toLowerCase().indexOf(q) >= 0); });
      box.innerHTML = ''; if (!show.length) box.innerHTML = '<p class="none">' + (q ? 'No file is called “' + esc(query) + '”.' : 'Nothing here yet. Pick an app above and your work will show up here, saved as you go.') + '</p>';
      show.forEach(function (f) {
        var a = OW.apps[f.app]; if (!a) return; var c = OW.el('<div class="file f-' + f.app + '" data-id="' + f.id + '" style="--c:' + OW.accent[f.app] + '"><button type="button" class="face" data-open="' + f.id + '"' + (f.gone ? ' disabled' : '') + ' aria-label="' + esc(f.title) + ', ' + a.name + '"><span class="th"></span></button><div class="cap"><span class="ic">' + OW.icon(f.app) + '</span><span class="tt"><b>' + esc(f.title) + '</b><small>' + OW.ago(f.at) + '</small></span><button type="button" class="t" data-more="' + f.id + '" aria-label="More for ' + esc(f.title) + '">' + OW.icon('more') + '</button></div></div>');
        try { var t = f.thumb && a.thumb(f.thumb); if (t) c.querySelector('.th').appendChild(t); } catch (e) {} box.appendChild(c);
      });
      if (!OASIS.account.isGuest()) OW.db.list('guest').then(function (g) { g = g.filter(function (f) { return !f.gone; }); moving = g; var m = app.querySelector('.moved'); if (m) m.innerHTML = g.length ? '<p>' + g.length + (g.length === 1 ? ' file was' : ' files were') + ' made on this computer before you signed in. <button type="button" class="b" data-h="adopt">Move to my O-Account</button></p>' : ''; });
    }, function () { var b = app.querySelector('.home .list'); if (b) b.innerHTML = '<p class="none">This browser isn’t letting O-Work save files. Private windows and blocked storage cause this. You can still work, but use Export before you leave.</p>'; });
  }
  function adopt() { OW.db.adopt(moving.map(function (f) { return f.id; })).then(list); }
  function emptyTrash() { var bin = files.filter(function (f) { return f.gone; }); OW.ask({ title: 'Delete ' + bin.length + (bin.length === 1 ? ' file' : ' files') + ' for good?', text: 'This can’t be undone.', ok: 'Delete', danger: true }).then(function (y) { if (y) Promise.all(bin.map(function (f) { return OW.db.remove(f.id); })).then(function () { only = ''; list(); }); }); }
  function cardMenu(id, at) {
    var f = files.find(function (x) { return x.id === id; });
    OW.menu(at, f.gone ? [{ icon: 'undo', label: 'Put back', run: function () { OW.db.meta(id, { gone: false }).then(list); } }, { icon: 'trash', label: 'Delete for good', danger: true, run: function () { OW.ask({ title: 'Delete “' + f.title + '” for good?', text: 'This can’t be undone.', ok: 'Delete', danger: true }).then(function (y) { if (y) OW.db.remove(id).then(list); }); } }]
      : [{ icon: 'open', label: 'Open', run: function () { open(id); } }, { icon: 'pen', label: 'Rename', run: function () { OW.ask({ title: 'Rename file', field: f.title, ok: 'Rename' }).then(function (v) { if (v && v.trim()) OW.db.meta(id, { title: v.trim().slice(0, 120), rev: f.rev + 1 }).then(list); }); } }, { icon: 'copy', label: 'Duplicate', run: function () { duplicate(id).then(list); } }, { icon: 'save', label: 'Save a copy', note: 'To move it to another computer', run: function () { OW.db.get(id).then(function (r) { backup(r.meta, r.data); }); } }, '|', { icon: 'trash', label: 'Move to trash', danger: true, run: function () { OW.db.meta(id, { gone: true }).then(list); OW.toast('Moved to trash', { label: 'Undo', run: function () { OW.db.meta(id, { gone: false }).then(list); } }); } }], { right: true });
  }
  function duplicate(id) { return OW.db.get(id).then(function (r) { return OW.db.save({ id: OW.uid(), app: r.meta.app, title: r.meta.title + ' copy', thumb: r.meta.thumb }, r.data); }); }
  function backup(meta, data) { OW.download(new Blob([JSON.stringify({ owork: 1, app: meta.app, title: meta.title, data: data })], { type: 'application/json' }), meta.title + '.owork'); }

  /* ---------------------------------------------------------------- opening files from the computer */
  function importFile() { OW.pick('.owork,.docx,.txt,.md,.html,.htm,.xlsx,.csv,.tsv,.png,.jpg,.jpeg,.webp').then(function (f) { if (f[0]) take(f[0]); }); }
  function take(file) {
    var ext = (file.name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase(), title = file.name.replace(/\.[a-z0-9]+$/i, '');
    if (file.size > 150e6) return OW.toast('That file is too big to open here. The limit is 150 MB.');
    var p; if (ext === 'owork') p = file.text().then(function (t) { var o = JSON.parse(t); if (!o || o.owork !== 1 || !Object.prototype.hasOwnProperty.call(OW.apps, o.app)) throw 0; title = String(o.title || title); return [o.app, o.data]; });
    else { var id = OW.order.find(function (x) { return OW.apps[x].opens.indexOf(ext) >= 0; }); if (!id) return OW.toast('O-Work can’t open .' + ext + ' files yet.'); p = Promise.resolve(OW.apps[id].from(file, ext)).then(function (d) { return [id, d]; }); }
    OW.toast('Opening ' + file.name); return p.then(function (r) { var t = doc.querySelector('.toast'); if (t) t.remove(); return edit({ id: OW.uid(), app: r[0], title: title.slice(0, 120) }, OW.apps[r[0]].fix(r[1]), true); }).catch(function (e) { console.warn('[o-work]', e); OW.toast(file.name + ' couldn’t be read. It may be damaged or protected with a password.'); });
  }
  addEventListener('dragover', function (e) { if (view === 'home' && e.dataTransfer.types.indexOf('Files') >= 0) e.preventDefault(); });
  addEventListener('drop', function (e) { if (view === 'home' && e.dataTransfer.files[0]) { e.preventDefault(); take(e.dataTransfer.files[0]); } });

  /* ---------------------------------------------------------------- editor frame */
  function create(id, t) { var a = OW.apps[id], T = a.templates[t]; Promise.resolve(T.ask ? T.ask() : {}).then(function (o) { if (o) edit({ id: OW.uid(), app: id, title: t ? T.name : a.blank }, a.fix(T.make(o))); }); }
  function open(id) { return OW.db.get(id).then(function (r) { return edit(r.meta, OW.apps[r.meta.app].fix(r.data)); }).catch(function (e) { console.warn(e); OW.toast(e.message || 'That file couldn’t be opened.'); list(); }); }
  function edit(meta, data, fresh) {
    OW.closePop(); view = 'edit'; clear(); var a = OW.apps[meta.app], me = { meta: meta, timer: 0, dirty: !!fresh, busy: null, stop: false }; cur = me;
    var n = OW.el('<div class="ed ed-' + a.id + '" style="--c:' + OW.accent[a.id] + '"><header class="eh"><button type="button" class="t" data-e="back" aria-label="All files" title="All files">' + OW.icon('back') + '</button><span class="ic">' + OW.icon(a.id) + '</span><input class="ti" aria-label="File name" spellcheck="false" maxlength="120" value="' + esc(meta.title) + '"><span class="st" role="status"></span><span class="sp"></span><button type="button" class="t" data-e="undo" aria-label="Undo" title="Undo (' + OW.key('Ctrl+Z') + ')">' + OW.icon('undo') + '</button><button type="button" class="t" data-e="redo" aria-label="Redo" title="Redo (' + OW.key('Ctrl+Y') + ')">' + OW.icon('redo') + '</button><span class="own"></span><button type="button" class="b" data-e="export" aria-haspopup="true">Export</button><button type="button" class="t" data-e="more" aria-label="File menu" title="File menu" aria-haspopup="true">' + OW.icon('more') + '</button>' + (embedded ? '<button type="button" class="t" data-e="close" aria-label="Back to OASIS" title="Back to OASIS">' + OW.icon('x') + '</button>' : '') + '</header><div class="eb"></div></div>');
    app.appendChild(n); doc.title = meta.title; var st = n.querySelector('.st'), ti = n.querySelector('.ti');
    function size() { ti.style.width = Math.min(38, Math.max(8, ti.value.length + 1)) + 'ch'; } size();
    function say(t, bad) { st.textContent = t; st.classList.toggle('bad', !!bad); }
    var ctx = {
      head: n.querySelector('.own'), meta: meta, title: function () { return me.meta.title; },
      changed: function () { if (me.stop) return; me.dirty = true; say('Saving'); clearTimeout(me.timer); me.timer = setTimeout(me.save, a.wait || 700); hist(); },
      hist: hist
    };
    function hist() { var c = me.ed && me.ed.history ? me.ed.history.can() : [false, false]; n.querySelector('[data-e="undo"]').disabled = !c[0]; n.querySelector('[data-e="redo"]').disabled = !c[1]; }
    me.save = function (force) {
      clearTimeout(me.timer); if (me.busy) return me.busy.then(function () { return me.dirty ? me.save() : null; }); if (!me.dirty && force !== true || me.stop) return Promise.resolve();
      me.dirty = false; var g; try { g = Promise.resolve(me.ed.get()); } catch (e) { g = Promise.reject(e); }
      return me.busy = g.then(function (d) { me.meta.thumb = me.ed.thumb(); return OW.db.save(me.meta, d, force === true); }).then(function (m) { me.busy = null; me.meta = Object.assign(m, { title: me.meta.title }); if (!me.dirty) say('Saved on this computer'); }, function (e) {
        me.busy = null; me.dirty = true;
        if (e.code === 'stale') { me.stop = true; OW.ask({ title: 'This file changed in another window', text: 'Keep what you have here, or load the other version? The one you don’t keep stays in version history.', ok: 'Keep this one', no: 'Load the other' }).then(function (y) { me.stop = false; if (y) me.save(true); else { me.dirty = false; me.ed.destroy(); open(me.meta.id); } }); return; }
        console.warn('[o-work] save', e); say(/quota/i.test(e.name + e.message) ? 'Not saved: this computer’s storage is full' : 'Not saved. Use Export to keep your work', true);
      });
    };
    ti.addEventListener('input', size); ti.addEventListener('change', function () { me.meta.title = ti.value.trim() || a.blank; ti.value = me.meta.title; size(); doc.title = me.meta.title; ctx.changed(); }); ti.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === 'Escape') { ti.blur(); e.stopPropagation(); } });
    n.querySelector('.eh').addEventListener('click', function (e) {
      var b = e.target.closest('[data-e]'); if (!b) return; var k = b.dataset.e;
      if (k === 'back') leave().then(home); else if (k === 'close') { leave(true); toOasis('close'); } else if (k === 'undo' || k === 'redo') { me.ed.history[k](); ctx.changed(); }
      else if (k === 'export') OW.menu(b, me.ed.menu().concat(['|', { icon: 'save', label: 'O-Work copy', note: 'Opens in O-Work on another computer', run: function () { Promise.resolve(me.ed.get()).then(function (d) { backup(me.meta, d); }); } }]), { right: true });
      else if (k === 'more') OW.menu(b, [{ icon: 'copy', label: 'Duplicate', run: function () { me.dirty = true; me.save().then(function () { return duplicate(me.meta.id); }).then(function (m) { return leave().then(function () { return open(m.id); }); }); } }, { icon: 'clock', label: 'Version history', run: history }, { icon: 'look', label: 'Personalise', run: function () { OW.look.open(b); } }, { icon: 'full', label: doc.fullscreenElement ? 'Leave full screen' : 'Full screen', run: function () { if (doc.fullscreenElement) doc.exitFullscreen(); else doc.documentElement.requestFullscreen().catch(function () {}); } }, '|', { icon: 'trash', label: 'Move to trash', danger: true, run: function () { me.dirty = true; me.save().then(function () { return OW.db.meta(me.meta.id, { gone: true }); }).then(function () { return leave(); }).then(home); } }], { right: true });
    });
    function history() {
      OW.db.versions(me.meta.id).then(function (v) {
        if (!v.length) return OW.ask({ title: 'Version history', text: 'No earlier versions yet. O-Work keeps one every five minutes while you work.', only: true, ok: 'Close' });
        var pick = 0, box = OW.el('<div class="vers" role="radiogroup">' + v.map(function (x, i) { return '<label><input type="radio" name="ver" value="' + i + '"' + (i ? '' : ' checked') + '><span>' + OW.ago(x.at) + '<small>' + new Date(x.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</small></span></label>'; }).join('') + '</div>'); box.addEventListener('change', function (e) { pick = +e.target.value; });
        OW.ask({ title: 'Version history', text: 'Going back keeps today’s version in this list too.', node: box, ok: 'Go back to this one' }).then(function (y) { if (!y) return; me.dirty = true; me.save().then(function () { me.stop = true; me.meta.kept = 0; return OW.db.meta(me.meta.id, { kept: 0 }); }).then(function () { me.ed.destroy(); edit(me.meta, a.fix(v[pick].data), true); cur.save(true); }); });
      });
    }
    me.ed = a.mount(n.querySelector('.eb'), data, ctx); if (me.ed.history) me.ed.history.on = hist; hist(); if (fresh || !meta.rev) { me.dirty = true; me.save(); } else say('Saved on this computer');
  }
  /* stay: the editor remains open behind OASIS, only saved */
  function leave(stay) { var me = cur; if (!me || !me.ed) return Promise.resolve(); OW.closePop(); if (doc.activeElement && doc.activeElement.classList.contains('ti')) doc.activeElement.blur(); return me.save().then(function () { if (!stay) { if (me.dirty) { return OW.ask({ title: 'This file isn’t saved', text: 'O-Work couldn’t save it on this computer. Leave anyway and lose the changes?', ok: 'Leave anyway', no: 'Stay', danger: true }).then(function (y) { if (!y) throw new Error('stay'); me.ed.destroy(); }); } me.ed.destroy(); } }); }

  addEventListener('keydown', function (e) {
    if (OW.mod(e) && e.key.toLowerCase() === 's') { e.preventDefault(); if (cur) { cur.save(); OW.toast('O-Work saves as you go. This file is safe.'); } return; }
    if (OW.mod(e) && cur && cur.ed && !e.altKey && !(e.target.tagName === 'INPUT' && !e.target.closest('.eb'))) {
      var k = e.key.toLowerCase(), which = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' ? 'redo' : ''; if (which && (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.hasAttribute('data-app-undo'))) { e.preventDefault(); cur.ed.history[which](); cur.dirty = true; app.querySelector('.st').textContent = 'Saving'; clearTimeout(cur.timer); cur.timer = setTimeout(cur.save, 700); return; }
      if (k === 'p' && cur.ed.print) { e.preventDefault(); cur.ed.print(); return; }
    }
    if (e.key === 'Escape') { if (OW.closePop() || OW.look.close()) { e.preventDefault(); return; } if (view === 'home') toOasis('close'); }
  });
  addEventListener('visibilitychange', function () { if (doc.hidden && cur && cur.dirty) cur.save(); }); addEventListener('pagehide', function () { if (cur && cur.dirty) cur.save(); });
  addEventListener('beforeunload', function (e) { if (cur && cur.dirty) { cur.save(); e.preventDefault(); } });
  addEventListener('message', function (e) { if (e.source !== parent || !e.data) return; if (e.data.owork === 'shown') { OW.look.awake(true); if (view === 'home') list(); window.focus(); } if (e.data.owork === 'hidden') { OW.look.awake(false); if (cur) cur.save(); } if (e.data.owork === 'new' && OW.apps[e.data.app] && (asked = true)) leave().then(function () { create(e.data.app, 0); }); });
  try { navigator.storage.persist(); } catch (e) {}
  OW.nav = { home: home, hello: function () { var h = app.querySelector('.hello'); if (h) { h.querySelector('h2').textContent = greet(); h.querySelector('p').textContent = OW.look.get('line') || today(); } }, open: open, create: create, take: take, current: function () { return cur; }, leave: leave };
  if (OASIS.account.locked()) app.innerHTML = '<main class="home"><p class="none">Your O-Account is locked. Go back to OASIS, enter your PIN, then open O-Work again.</p></main>'; else { home(); if (OW.look.get('start') === 'last') OW.db.list().then(function (l) { l = l.filter(function (f) { return !f.gone && OW.apps[f.app]; })[0]; if (l && !asked && view === 'home') open(l.id); }, function () {}); }
  setInterval(function () { if (view === 'home' && !doc.hidden) OW.nav.hello(); }, 20000);
  toOasis('ready');
})(window.OASIS, window.OW);
