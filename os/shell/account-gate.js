/* =====================================================================================
   O-ACCOUNT GATE · the sign-in screen of OASIS, and the face of os/js/account-sync.js
   You need an O-Account to use OASIS. It opens over the home screen when nobody is signed in, and closes once
   your account's progress is here. It never locks anybody out by accident:
   - signed in before and offline now: OASIS opens as usual and saves to the account when the internet is back
   - never signed in and offline, or inside the shared web preview (which can't reach any server): it says so and lets
     you in, with progress kept in that browser
   Load after account-ui.js. API: OASIS.gate.open({add, up}) · saved() · needed()
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var A = OASIS.account, sh = OASIS.shell, ui = OASIS.accountUI, C = OASIS.cloud, Y = OASIS.sync, esc = OASIS.util.esc, doc = document;
  if (!A || !C || !Y || !ui) return;
  var PREVIEW = /(^|\.)claude(usercontent)?\.(ai|com)$/i.test(location.hostname), box = null, isOpen = false, busy = false, back = null, shut = null;

  var css = doc.createElement('style');
  css.textContent = [
    '.og{position:fixed;inset:0;z-index:91;display:grid;place-items:center;padding:20px;overflow:auto;background:radial-gradient(ellipse at 50% 40%,rgba(6,8,14,.5),rgba(3,4,8,.86));opacity:0;transition:opacity .5s var(--o-ease);font:400 14px/1.5 var(--o-font);color:var(--o-ink)}.og.on{opacity:1}',
    '.og-card{position:relative;box-sizing:border-box;width:min(432px,100%);padding:32px;border-radius:20px;background:rgba(14,16,22,.975);border:1px solid var(--o-line2);box-shadow:var(--o-shadow);transform:translateY(14px);transition:transform .5s var(--o-ease)}.og.on .og-card{transform:none}.og-card.wide{width:min(620px,100%)}',
    '.og-mark{display:block;height:46px;margin:0 auto 16px}.og h2{font:600 24px/1.25 var(--o-font);letter-spacing:-.01em;text-align:center;margin:0 0 6px;text-wrap:balance}.og .sub{text-align:center;color:var(--o-ink2);margin:0 0 22px;text-wrap:pretty}',
    '.og-tabs{display:grid;grid-template-columns:1fr 1fr;padding:3px;gap:3px;border-radius:12px;background:rgba(255,255,255,.06);margin-bottom:20px}.og-tabs button{border:0;border-radius:9px;height:38px;background:none;color:var(--o-ink2);font:500 14px var(--o-font);cursor:pointer}.og-tabs button[aria-selected=true]{background:rgba(255,255,255,.14);color:var(--o-ink)}',
    '.og label.f{display:block;font-size:13px;color:var(--o-ink2);margin-bottom:14px}.og label.f .o-in{display:block;box-sizing:border-box;width:100%;height:44px;margin-top:6px;font-size:16px}.og .pw{position:relative;display:block}.og .pw .o-in{padding-right:64px}.og .pw button{position:absolute;right:6px;bottom:6px;height:32px;padding:0 10px;border:0;border-radius:7px;background:none;color:var(--o-ink2);font:500 13px var(--o-font);cursor:pointer}',
    '.og small.n{display:block;margin-top:6px;font-size:12.5px;color:var(--o-ink3);min-height:18px}.og small.n.good{color:#8fe3b4}.og small.n.bad,.og .err{color:#ffa3b1}.og .err{font-size:13.5px;min-height:20px;margin:2px 0 10px}',
    '.og .go{width:100%;height:48px}.og .alt{display:flex;justify-content:center;gap:18px;margin-top:16px}.og .ln{border:0;background:none;padding:6px;color:var(--o-ink2);font:500 13.5px var(--o-font);cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--o-line2)}.og .ln:hover{color:var(--o-ink)}',
    '.og button:focus-visible,.og input:focus-visible{outline:2px solid var(--o-acc);outline-offset:2px}.og .oa-hues{margin:8px 0 16px}',
    '.og .code{display:block;text-align:center;font:600 20px/1.5 ui-monospace,Consolas,monospace;letter-spacing:.04em;padding:18px 10px;border-radius:12px;background:rgba(255,255,255,.07);border:1px solid var(--o-line2);user-select:all;overflow-wrap:anywhere}.og .two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0 18px}',
    '.og .ck{display:flex;gap:10px;align-items:flex-start;margin:0 0 18px;cursor:pointer}.og .ck input{width:18px;height:18px;margin:2px 0 0;accent-color:#fff;flex:none}',
    '.og .bar{height:3px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;margin:26px 0 6px}.og .bar i{display:block;height:100%;width:36%;border-radius:3px;background:#fff;animation:og-run 1.5s var(--o-ease) infinite}@keyframes og-run{from{transform:translateX(-110%)}to{transform:translateX(300%)}}',
    '.og .w{padding:16px 0;border-top:1px solid var(--o-line)}.og .w h3{font:600 15px var(--o-font);margin:0 0 10px}.og .pick{display:grid;grid-template-columns:1fr 1fr;gap:10px}.og .pick button{text-align:left;padding:12px 14px;border-radius:12px;border:1px solid var(--o-line2);background:rgba(255,255,255,.04);color:var(--o-ink);font:500 14px/1.4 var(--o-font);cursor:pointer}.og .pick button small{display:block;font-weight:400;font-size:12.5px;color:var(--o-ink2)}.og .pick button[aria-pressed=true]{border-color:#fff;background:rgba(255,255,255,.13);box-shadow:inset 0 0 0 1px #fff}',
    '.og .scroll{max-height:min(46vh,420px);overflow:auto;margin:0 -8px 20px;padding:0 8px}.og .row{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:11px 0;border-top:1px solid var(--o-line)}.og .row span{min-width:0}.og .row small{display:block;color:var(--o-ink3)}.og .o-x{position:absolute;top:14px;right:14px}',
    '@media(max-width:480px){.og-card{padding:24px 18px}.og .pick{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){.og,.og-card{transition:none}.og .bar i{animation-duration:4s}}'
  ].join('\n');
  doc.head.appendChild(css);

  /* ---------------------------------------------------------------- the window */
  function show(html, o) {
    o = o || {}; if (!box) { box = doc.createElement('div'); box.className = 'og'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'O-Account'); box.innerHTML = '<div class="og-card"></div>'; doc.body.appendChild(box); box.getBoundingClientRect(); }
    var c = box.firstChild; c.className = 'og-card' + (o.wide ? ' wide' : ''); c.innerHTML = (o.close ? '<button class="o-x" data-close aria-label="Close">' + sh.glyph.x + '</button>' : '') + html; shut = o.close || null;
    box.classList.add('on'); if (!isOpen) { isOpen = true; OASIS.emit('shell-modal', true); }
    var cl = c.querySelector('[data-close]'); if (cl) cl.onclick = function () { shut && shut(); };
    var f = c.querySelector('form input') || c.querySelector('.go:not([disabled]),input'); if (f) setTimeout(function () { f.focus(); }, 60); return c;
  }
  function hide() { if (!box) return; var b = box; box = null; isOpen = false; b.classList.remove('on'); setTimeout(function () { b.remove(); }, 500); OASIS.emit('shell-modal', false); }
  /* the home screen behind listens for keys: nothing typed here may reach it */
  ['keydown', 'keyup', 'keypress'].forEach(function (t) {
    window.addEventListener(t, function (e) {
      if (!isOpen || /^F1?\d$/.test(e.key)) return; if (t === 'keydown' && e.key === 'Escape' && shut && !busy) shut();
      if (t === 'keydown' && e.key === 'Tab') { var l = Array.prototype.filter.call(box.querySelectorAll('button,input'), function (n) { return n.offsetParent && !n.disabled; }), i = l.indexOf(doc.activeElement); if (l.length && (i < 0 || (e.shiftKey ? i === 0 : i === l.length - 1))) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); } }
      e.stopImmediatePropagation();
    }, true);
  });
  var MARK = '<img class="og-mark" src="assets/brand/mobius-mark.webp" alt="">';
  function $(s) { return box && box.querySelector(s); }
  function reload() { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.reload(); }
  function when(t) { var d = new Date(t), n = new Date(), h = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? 'today, ' + h : new Date(n - 864e5).toDateString() === d.toDateString() ? 'yesterday, ' + h : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); }
  var NAMES = { universe: 'Your traveller', avatar: 'Your avatar', arcade: 'OASIS Arcade', settings: 'Settings', profile: 'Name and colour', shell: 'Toolbox and calendar', 'o-work': 'O-Work preferences', misc: 'Other', 'neon-city': 'OASIS CITY' };
  function name(s) { if (NAMES[s]) return NAMES[s]; var w = OASIS.worlds && OASIS.worlds.get && OASIS.worlds.get(s); return w && w.name || s.replace(/-/g, ' ').toUpperCase(); }
  function oc(n) { return Math.round(n).toLocaleString('en-IN') + ' OASIS Credits'; }

  /* can this page reach the server at all? */
  function reach() {
    if (PREVIEW) return Promise.resolve(false); var t; return Promise.race([fetch(C.url() + '/auth/v1/health', { mode: 'no-cors', cache: 'no-store' }).then(function () { return true; }, function () { return false; }), new Promise(function (r) { t = setTimeout(r, 7000, false); })]).then(function (v) { clearTimeout(t); return v; });
  }
  function hasSession() { try { return !!localStorage.getItem('oasis.u.' + A.current().id + '.cloud.session'); } catch (e) { return false; } }
  function needed() { return !PREVIEW && C.configured() && !(!A.isGuest() && C.link() && hasSession()); }

  /* ---------------------------------------------------------------- sign in, create, recover */
  var keep = {};
  function form(mode, o) {
    o = o || {}; var cur = A.current(), mine = !cur.guest && !o.add ? cur : null, link = mine && C.link(), up = mode === 'up', fix = mode === 'fix', hue = keep.hue != null ? keep.hue : mine ? mine.hue : Math.floor(Math.random() * 7);
    var title = up ? 'Create your O-Account' : fix ? 'Get back in' : link ? 'Welcome back' : 'Sign in to OASIS';
    var sub = up ? (mine ? 'Choose a password for @' + esc(mine.handle) + '. Everything on this computer stays with it.' : 'Your credits, worlds, avatar and files are saved to it, on any computer.') : fix ? 'Use the recovery code you got when you made your account.' : 'Everything you saved comes back with you.';
    show((up ? '' : MARK) + '<h2>' + title + '</h2><p class="sub">' + sub + '</p>' +
      (fix ? '' : '<div class="og-tabs" role="tablist"><button type="button" role="tab" data-t="in" aria-selected="' + !up + '">Sign in</button><button type="button" role="tab" data-t="up" aria-selected="' + up + '">New account</button></div>') +
      '<form novalidate>' + (up ? '<label class="f">Your name<input class="o-in" name="nm" maxlength="20" autocomplete="nickname" value="' + esc(keep.name || (mine ? mine.name : '')) + '"></label>' : '') +
      '<label class="f">O-Account name<input class="o-in" name="h" maxlength="17" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(keep.handle || (mine ? (link ? link.handle : mine.handle) : '')) + '">' + (up ? '<small class="n" data-n>3 to 16 letters, numbers or _. You sign in with this.</small>' : '') + '</label>' +
      (fix ? '<label class="f">Recovery code<input class="o-in" name="code" autocomplete="off" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"></label>' : '') +
      '<label class="f">' + (fix ? 'New password' : 'Password') + '<span class="pw"><input class="o-in" name="pw" type="password" maxlength="72" autocomplete="' + (up || fix ? 'new-password' : 'current-password') + '"><button type="button" data-eye aria-label="Show password">Show</button></span>' + (up || fix ? '<small class="n">At least 8 characters.</small>' : '') + '</label>' +
      (up ? '<div style="font-size:13px;color:var(--o-ink2)">Colour<div class="oa-hues">' + A.HUES.map(function (c, i) { return '<button type="button" data-hue="' + i + '" class="' + (i === hue ? 'on' : '') + '" style="background:' + c + '" aria-label="Colour ' + (i + 1) + '"></button>'; }).join('') + '</div></div>' : '') +
      '<div class="err" role="alert">' + esc(o.err || '') + '</div><button class="o-btn pri big go" type="submit">' + (up ? 'Create O-Account' : fix ? 'Set password and sign in' : 'Sign in') + '</button></form>' +
      '<div class="alt">' + (fix ? '<button class="ln" data-t="in">Back to sign in</button>' : up ? '' : '<button class="ln" data-t="fix">Forgot your password?</button>') + (mine && !o.add ? '<button class="ln" data-other>Use another account</button>' : '') + '</div>', { close: o.add ? cancel : null });
    var f = $('form'), err = $('.err'), n = $('[data-n]'), timer = 0, seq = 0;
    function clean() { return f.h.value.trim().toLowerCase().replace(/^@/, ''); }
    function hold() { keep.handle = clean(); if (f.nm) keep.name = f.nm.value; keep.hue = hue; }
    if (f.h.value && !up) f.pw.focus();
    if (mine && !up && !link && !keep.handle) f.h.value = mine.handle;
    if (n) {
      var typed = !!f.h.value, check = function () {
        clearTimeout(timer); var h = clean(), my = ++seq; n.className = 'n'; if (!h) { n.textContent = '3 to 16 letters, numbers or _. You sign in with this.'; return; }
        if (!A.validHandle(h)) { n.className = 'n bad'; n.textContent = 'Use 3 to 16 letters, numbers or _'; return; } n.textContent = 'Checking…';
        timer = setTimeout(function () { C.nameFree(h).then(function (ok) { if (my !== seq) return; n.className = 'n ' + (ok ? 'good' : 'bad'); n.textContent = ok ? '@' + h + ' is free' : '@' + h + ' is taken. If it’s yours, use Sign in.'; }, function () { if (my === seq) n.textContent = ''; }); }, 350);
      };
      f.nm.addEventListener('input', function () { if (!typed) { f.h.value = f.nm.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16); check(); } }); f.h.addEventListener('input', function () { typed = true; check(); }); if (f.h.value) check();
    }
    box.firstChild.onclick = function (e) {
      if (busy) return; var t = e.target.closest('[data-t]'), h = e.target.closest('[data-hue]');
      if (t) { hold(); form(t.dataset.t, { add: o.add }); } else if (h) { hue = +h.dataset.hue; Array.prototype.forEach.call(box.querySelectorAll('[data-hue]'), function (x) { x.classList.toggle('on', x === h); }); }
      else if (e.target.closest('[data-eye]')) { var on = f.pw.type === 'password'; f.pw.type = on ? 'text' : 'password'; e.target.textContent = on ? 'Hide' : 'Show'; e.target.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); f.pw.focus(); }
      else if (e.target.closest('[data-other]')) { A.signOut(); keep = {}; form('in'); }
    };
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (busy) return; hold(); var h = keep.handle; err.textContent = '';
      if (!A.validHandle(h)) { err.textContent = 'Type your O-Account name: 3 to 16 letters, numbers or _.'; f.h.focus(); return; }
      if (!f.pw.value) { err.textContent = 'Type your password.'; f.pw.focus(); return; }
      if (fix && !f.code.value.trim()) { err.textContent = 'Type your recovery code.'; f.code.focus(); return; }
      var x = { handle: h, password: f.pw.value, code: f.code && f.code.value, name: (f.nm && f.nm.value.trim()) || undefined, hue: hue }, was = !o.add && !link ? Y.loose() : null;
      /* an account made on this computer under the same name simply goes online. Anything else found here is offered first */
      if (was && !was.guest && (up || was.handle === h)) return enter(mode, x, o, 'stay'); if (up && was) return enter(mode, x, o, 'bring');
      if (was) return offer(was, h, function (yes) { enter(mode, x, o, yes ? (was.guest ? 'bring' : 'stay') : 'leave'); }, function () { form(mode, o); });
      enter(mode, x, o, link && link.handle === h ? 'stay' : '');
    });
  }
  function offer(was, h, done, undo) {
    show('<h2>Add this computer’s progress to @' + esc(h) + '?</h2><p class="sub">There is progress here that isn’t in an online account yet' + (was.guest ? '' : ' (@' + esc(was.handle) + ')') + ', with ' + oc(was.balance) + '.</p><button class="o-btn pri big go" data-y>Yes, it’s mine</button><div class="alt"><button class="ln" data-no>No, leave it on this computer</button><button class="ln" data-b>Back</button></div>');
    box.firstChild.onclick = function (e) { if (e.target.closest('[data-y]')) done(true); else if (e.target.closest('[data-no]')) done(false); else if (e.target.closest('[data-b]')) undo(); };
  }
  function wait(t, s) { show(MARK + '<h2>' + t + '</h2><p class="sub">' + s + '</p><div class="bar"><i></i></div>'); box.firstChild.onclick = null; }

  function enter(mode, x, o, how) {
    var before = A.current().id, open = null; try { open = sessionStorage.getItem('oasis.unlocked'); } catch (e) {}
    busy = true; wait(mode === 'up' ? 'Creating @' + esc(x.handle) : 'Signing in', 'One moment.');
    if (how !== 'stay' && !A.isGuest()) A.signOut();                                           // the account that was open here stays on this computer, untouched
    (mode === 'up' ? C.signUp(x) : mode === 'fix' ? C.recover(x) : C.signIn(x)).then(function (r) {
      var c = A.current(); if (c.handle !== x.handle) { c.handle = x.handle; A.update({}); }
      if (how === 'bring') Y.adopt(c.id); else if (how === 'leave') try { localStorage.setItem('oasis.u.' + c.id + '.cloud.asked', 'true'); } catch (e) {}
      Y.swap(); x.password = null; keep = {}; if (r && r.recovery) return code(r.recovery).then(fetchAll); return fetchAll();
    }, function (e) {
      busy = false; if (e.recovery) return code(e.recovery).then(function () { form('in', { add: o.add, err: 'Your account is ready. Sign in with your new password.' }); });
      if (A.current().id !== before) { A.switchTo(before); if (open) try { sessionStorage.setItem('oasis.unlocked', open); } catch (e2) {} }
      form(mode, { add: o.add, err: e.message });
    }).catch(function (e) { console.error(e); busy = false; reload(); });
  }
  function code(c) {
    busy = false; return new Promise(function (ok) {
      show('<h2>Keep this recovery code</h2><p class="sub">It’s the only way back in if you forget your password. OASIS can’t show it again.</p><b class="code">' + esc(c) + '</b><div class="two"><button class="o-btn" data-c>Copy</button><button class="o-btn" data-d>Save as a file</button></div><label class="ck"><input type="checkbox">I’ve kept it somewhere safe</label><button class="o-btn pri big go" disabled>Continue</button>');
      var go = $('.go'); $('.ck input').onchange = function () { go.disabled = !this.checked; };
      box.firstChild.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.c != null) { var said = function (t) { b.textContent = t; }, hand = function () { var r = doc.createRange(); r.selectNodeContents($('.code')); var s = getSelection(); s.removeAllRanges(); s.addRange(r); said(doc.execCommand && doc.execCommand('copy') ? 'Copied' : 'Press Ctrl+C'); }; if (navigator.clipboard) navigator.clipboard.writeText(c).then(function () { said('Copied'); }, hand); else hand(); }
        if (b.dataset.d != null) { var a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob(['OASIS recovery code for @' + A.current().handle + '\r\n\r\n' + c + '\r\n\r\nUse it on the sign-in screen, under "Forgot your password?".\r\n'], { type: 'text/plain' })); a.download = 'OASIS recovery code.txt'; a.click(); b.textContent = 'Saved'; }
        if (b === go) ok();
      };
    });
  }
  function fetchAll() {
    busy = true; wait('Bringing your OASIS back', 'Credits, worlds, avatar and files.');
    return Y.now({ full: true, ask: function (l) { return clash(l).then(function (p) { wait('Bringing your OASIS back', 'Almost there.'); return p; }); } }).then(function (r) {
      if (r.state === 'saved' && !Object.keys(r.trouble || {}).length) return reload();
      busy = false; show('<h2>You’re signed in</h2><p class="sub">Some of your progress couldn’t be copied just now. Nothing is lost, and OASIS tries again every time you open it.</p><button class="o-btn pri big go">Continue</button>'); $('.go').onclick = reload;
    });
  }

  /* ---------------------------------------------------------------- two different saves of the same thing */
  function clash(list) {
    return new Promise(function (ok) {
      busy = false; var pick = {}; list.forEach(function (c) { pick[c.slot] = null; });
      function kb(n) { return n < 1024 ? 'under 1 KB' : Math.round(n / 1024) + ' KB'; }
      var c = show('<h2>Which save do you want to use?</h2><p class="sub">These were played on two computers. The one you don’t pick is kept under Saved data, so you can go back to it.</p>' + (list.length > 1 ? '<div class="two" style="margin-top:0"><button class="o-btn" data-all="here">This computer for all</button><button class="o-btn" data-all="account">My account for all</button></div>' : '') + '<div class="scroll">' + list.map(function (w) {
        return '<div class="w" data-w="' + esc(w.slot) + '"><h3>' + esc(name(w.slot)) + '</h3><div class="pick"><button data-p="here" aria-pressed="false">This computer<small>' + (w.played ? 'Earned here ' + when(w.played) : 'Saved here') + '<br>' + kb(w.here) + '</small></button><button data-p="account" aria-pressed="false">My account<small>Saved ' + when(w.at) + '<br>' + esc(w.device) + ', ' + kb(w.size) + '</small></button></div></div>';
      }).join('') + '</div><button class="o-btn pri big go" disabled>Use these saves</button><div class="alt"><button class="ln" data-later>Decide later</button></div>', { wide: true });
      function draw() { Array.prototype.forEach.call(c.querySelectorAll('[data-w]'), function (w) { Array.prototype.forEach.call(w.querySelectorAll('[data-p]'), function (b) { b.setAttribute('aria-pressed', pick[w.dataset.w] === b.dataset.p); }); }); $('.go').disabled = list.some(function (x) { return !pick[x.slot]; }); }
      c.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return; if (b.dataset.all) { list.forEach(function (x) { pick[x.slot] = b.dataset.all; }); draw(); }
        else if (b.dataset.p) { pick[b.closest('[data-w]').dataset.w] = b.dataset.p; draw(); } else if (b.dataset.later != null) { c.onclick = null; ok(null); } else if (b.classList.contains('go')) { c.onclick = null; ok(pick); }
      };
    });
  }

  /* ---------------------------------------------------------------- saved data: what is in the account, and earlier copies */
  function saved() {
    wait('Saved data', 'Asking your account.'); shut = hide;
    Y.now({}).then(function () { return Y.history(); }).then(function (r) {
      var it = r.items.filter(function (i) { return !i.gone; }), files = it.filter(function (i) { return !i.slot.indexOf('f:') && i.slot !== 'f:~photo'; }).length, rows = it.filter(function (i) { return i.slot.indexOf('f:'); }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      var c = show('<h2>Saved data</h2><p class="sub">In your O-Account, @' + esc(C.link().handle) + '</p><div class="scroll">' + '<div class="row"><span>OASIS Credits<small>' + oc(OASIS.wallet.balance()) + '</small></span></div>' + (files ? '<div class="row"><span>O-Work<small>' + files + (files === 1 ? ' file' : ' files') + '</small></span></div>' : '') +
        rows.map(function (i) { var old = r.old.filter(function (o) { return o.slot === i.slot; }); return '<div class="row"><span>' + esc(name(i.slot)) + '<small>Saved ' + when(i.at) + ' on ' + esc(i.device) + '</small></span>' + (old.length ? '<button class="o-btn" data-old="' + esc(i.slot) + '">Earlier copies</button>' : '') + '</div>'; }).join('') +
        '</div><label class="f">Name of this computer<input class="o-in" data-dev maxlength="40" value="' + esc(Y.device().name) + '"></label><button class="o-btn pri big go">Done</button>', { wide: true, close: hide });
      $('[data-dev]').onchange = function () { Y.device(this.value); };
      c.onclick = function (e) {
        if (e.target.closest('.go')) return hide(); var b = e.target.closest('[data-old]'); if (!b) return; var s = b.dataset.old;
        show('<h2>' + esc(name(s)) + '</h2><p class="sub">Going back keeps today’s save as an earlier copy too.</p><div class="scroll">' + r.old.filter(function (o) { return o.slot === s; }).map(function (o) { return '<div class="row"><span>' + when(o.at) + '<small>' + esc(o.device) + '</small></span><button class="o-btn" data-id="' + o.id + '">Use this save</button></div>'; }).join('') + '</div><div class="alt"><button class="ln" data-b>Back</button></div>', { wide: true, close: hide });
        box.firstChild.onclick = function (e2) { if (e2.target.closest('[data-b]')) return saved(); var u = e2.target.closest('[data-id]'); if (!u) return; wait('Going back', 'Swapping the saves.'); Y.restore(+u.dataset.id, s).then(reload, function () { show('<h2>That didn’t work</h2><p class="sub">Your save is unchanged. Check your internet connection and try again.</p><button class="o-btn pri big go">Close</button>', { close: hide }); $('.go').onclick = hide; }); };
      };
    }).catch(function () { show('<h2>Can’t reach your account</h2><p class="sub">Your progress is safe on this computer and is saved to your account when you’re back online.</p><button class="o-btn pri big go">Close</button>', { close: hide }); $('.go').onclick = hide; });
  }

  /* ---------------------------------------------------------------- when OASIS opens */
  function cancel() { if (!busy) { hide(); if (back) { var f = back; back = null; f(); } } }
  function open(o) { o = o || {}; keep = {}; form(o.up ? 'up' : 'in', { add: o.add }); }
  function stay(title, text, btn) { return new Promise(function (ok) { show(MARK + '<h2>' + title + '</h2><p class="sub">' + text + '</p><button class="o-btn pri big go">' + btn + '</button>'); $('.go').onclick = function () { hide(); ok(); }; }); }
  function start(greet) {
    if (!C.configured()) return greet();
    if (PREVIEW) {
      var seen = false; try { seen = sessionStorage.getItem('oasis.preview.told'); sessionStorage.setItem('oasis.preview.told', '1'); } catch (e) {}
      if (seen) return greet(); return stay('Welcome to OASIS', 'This is the web preview. O-Accounts can’t connect here, so what you do stays in this browser. In OASIS on your own computer, it’s saved to your account.', 'Enter OASIS');
    }
    if (!needed()) return greet();
    return reach().then(function (ok) {
      if (ok) return open({ up: false, first: true });
      return stay('You’re offline', 'Signing in needs the internet. You can go in now. Your progress stays on this computer, and you can add it to your O-Account next time.', 'Continue offline');
    });
  }
  var first = ui.afterBoot, greeted = false;
  ui.afterBoot = function () {
    if (A.locked()) return ui.lock(function () { background(); start(function () {}); });
    start(function () { if (!greeted) { greeted = true; first(); } });
  };
  OASIS.gate = { open: function (o) { if (o && o.add) back = null; open(o); }, saved: saved, needed: needed, isOpen: function () { return isOpen; } };

  /* ---------------------------------------------------------------- signed in: fetch what other computers saved, then keep sending */
  function idle() { return new Promise(function (ok) { (function look() { if (isOpen || (OASIS.ui && OASIS.ui.modalOpen()) || doc.querySelector('iframe')) return setTimeout(look, 1500); ok(); })(); }); }
  function background() {
    if (PREVIEW || needed() || A.locked()) return;
    Y.now({ full: true, idle: idle, ask: function (l) { return new Promise(function (ok) { (function look() { if (!doc.body.classList.contains('shell-on') || isOpen) return setTimeout(look, 600); setTimeout(function () { clash(l).then(function (p) { wait('Getting your saves', 'One moment.'); ok(p); }); }, 2200); })(); }); } })
      .then(function (r) { if (r.changed) return reload(); if (isOpen) hide(); });
  }
  background();
  setInterval(function () { if (!doc.hidden && !needed() && !A.locked()) Y.now(); }, 60000);
  doc.addEventListener('visibilitychange', function () { if (doc.hidden && !needed() && !A.locked()) Y.now(); });
  window.addEventListener('online', function () { if (!needed() && !A.locked()) Y.now(); });
  /* the server ended this sign-in (a new password, or "sign out everywhere"): ask again. Nothing on this computer is touched */
  var ended = false;
  OASIS.on('sync', function (s) { if (s.state !== 'out' || ended || busy || !hasSession()) return; ended = true; idle().then(function () { if (!hasSession()) return; try { localStorage.removeItem('oasis.u.' + A.current().id + '.cloud.session'); } catch (e) {} reload(); }); });
  OASIS.on('sync', function (s) { var el = doc.querySelector('[data-sync-line]'); if (el) el.textContent = line(s); });
  function line(s) { var t = s.trouble || {}, k = Object.keys(t); return s.state === 'saving' ? 'Saving to your account…' : s.state === 'offline' ? 'Offline. Saved here, and sent when you’re back online' : k.some(function (x) { return t[x] === 'full'; }) ? 'Your account is full. Delete some O-Work files' : k.some(function (x) { return t[x] === 'too_big'; }) ? 'Saved, except for files over 25 MB' : s.state === 'trouble' || k.length ? 'Couldn’t save everything. Trying again shortly' : s.at ? 'Everything is saved, ' + when(s.at) : 'Your progress follows you to any computer'; }
  OASIS.gate.line = function () { return line(Y.status()); };
})(window.OASIS);
