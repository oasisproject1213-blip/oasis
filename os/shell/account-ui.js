/* =====================================================================================
   O-ACCOUNT screens: first-run "create your O-Account", the profile card (switch, add, edit,
   PIN, sign out, delete) and the PIN lock screen. Data and rules live in os/js/account.js.
   Signing in, making an online account and Saved data are in account-gate.js; the PIN is a lock for a shared PC.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var A = OASIS.account, sh = OASIS.shell, esc = OASIS.util.esc, doc = document;
  if (!A) return;
  var modal = doc.createElement('div'); modal.className = 'o-modal'; modal.innerHTML = '<div class="o-modal-card"></div>';
  var card = modal.firstChild, isOpen = false, onClose = null;
  function mount() { doc.body.appendChild(modal); }
  if (doc.body) mount(); else doc.addEventListener('DOMContentLoaded', mount);

  var css = doc.createElement('style');
  css.textContent = [
    '.oa-av{width:var(--z,64px);height:var(--z,64px);border-radius:50%;display:grid;place-items:center;font:600 calc(var(--z,64px)*.4)/1 var(--o-font);color:#0b0d12;flex:none;position:relative;',
    ' background:radial-gradient(circle at 32% 25%,rgba(255,255,255,.45),transparent 55%),var(--c);box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),0 4px 14px rgba(0,0,0,.35)}',
    '.oa-av::after{content:"";position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(from var(--o-a),transparent 0 70%,#fff 80%,transparent 90%);-webkit-mask:radial-gradient(circle,transparent 62%,#000 64%);mask:radial-gradient(circle,transparent 62%,#000 64%);display:none}',
    '.oa-h{font:600 24px/1.2 var(--o-font);letter-spacing:-.01em;margin:16px 0 6px;text-align:center}.oa-sub{text-align:center;color:var(--o-ink3);margin:0 0 18px}',
    '.oa-f{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;font-size:13px;color:var(--o-ink2)}.oa-err{color:#ff8fa3;font-size:12.5px;min-height:16px}',
    '.oa-hues{display:flex;gap:8px;flex-wrap:wrap}.oa-hues button{width:30px;height:30px;border-radius:50%;border:2px solid transparent;cursor:pointer;transition:transform .2s var(--o-spring)}.oa-hues button.on{border-color:#fff;transform:scale(1.12)}',
    '.oa-list{display:flex;flex-direction:column;gap:6px;margin:10px 0}.oa-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid var(--o-line);cursor:pointer;color:inherit;font:inherit;text-align:left;transition:background .2s}',
    '.oa-row:hover{background:rgba(255,255,255,.09)}.oa-row.on{border-color:var(--o-acc)}.oa-row small{display:block;color:var(--o-ink3)}.oa-row .r{margin-left:auto;color:var(--o-ink3);font-size:12px}',
    '.oa-pin{display:flex;justify-content:center;gap:12px;margin:18px 0}.oa-pin i{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.4);transition:all .2s var(--o-spring)}.oa-pin i.on{background:#fff;border-color:#fff;transform:scale(1.1)}',
    '.oa-pin.bad{animation:oa-shake .4s}@keyframes oa-shake{20%,60%{transform:translateX(-10px)}40%,80%{transform:translateX(10px)}}',
    '.oa-pad{display:grid;grid-template-columns:repeat(3,72px);gap:12px;justify-content:center}.oa-pad button{height:72px;border-radius:50%;border:1px solid var(--o-line2);background:rgba(255,255,255,.06);color:var(--o-ink);font:500 24px var(--o-font);cursor:pointer;transition:background .15s,transform .1s}.oa-pad button:hover{background:rgba(255,255,255,.14)}.oa-pad button:active{transform:scale(.92)}',
    '.oa-btns{display:flex;flex-direction:column;gap:8px;margin-top:16px}.oa-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}',
    '.oa-lock{position:fixed;inset:0;z-index:92;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 30%,rgba(20,24,50,.6),rgba(0,0,0,.92));backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);font:400 14px var(--o-font);color:var(--o-ink)}',
    '.oa-lock .t{font:500 72px/1 var(--o-font);text-align:center;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.oa-lock .d{text-align:center;color:var(--o-ink2);margin-bottom:30px}'
  ].join('\n');
  doc.head.appendChild(css);

  function av(a, z) { return '<div class="oa-av" style="--c:' + A.color(a) + ';--z:' + (z || 64) + 'px">' + esc(A.initial(a)) + '</div>'; }
  function open(html, closable) { card.innerHTML = (closable !== false ? '<button class="o-x" data-x style="position:absolute;top:16px;right:16px">' + sh.glyph.x + '</button>' : '') + html; modal.classList.add('open'); isOpen = true; OASIS.emit('shell-modal', true); var f = card.querySelector('input'); if (f) setTimeout(function () { f.focus(); }, 80); }
  function close() { modal.classList.remove('open'); isOpen = false; OASIS.emit('shell-modal', false); if (onClose) { var f = onClose; onClose = null; f(); } }
  function reloadTo() { try { sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} setTimeout(function () { location.reload(); }, 650); }
  modal.addEventListener('click', function (e) { if (e.target.closest('[data-x]') || e.target === modal && modal.dataset.closable !== 'no') close(); });
  window.addEventListener('keydown', function (e) { if (isOpen && e.key === 'Escape' && modal.dataset.closable !== 'no') { e.stopImmediatePropagation(); close(); } }, true);

  /* ---------------------------------------------------------------- create */
  function createScreen(first) {
    var hue = Math.floor(Math.random() * 7), guestHas = false;
    try { guestHas = !!localStorage.getItem('oasis.wallet.v1'); } catch (e) {}
    modal.dataset.closable = 'yes';
    open('<div style="display:grid;place-items:center" data-av>' + av({ name: '?', hue: hue }, 84) + '</div><h2 class="oa-h">' + (first ? 'Create your O-Account' : 'Add an O-Account') + '</h2><p class="oa-sub">One identity across every OASIS world. Your own credits, saves and characters who remember you.</p>' +
      '<form data-create><label class="oa-f">Display name<input class="o-in" name="name" maxlength="20" placeholder="What should people call you?" autocomplete="off"></label>' +
      '<label class="oa-f">Handle<input class="o-in" name="handle" maxlength="16" placeholder="your_handle" autocomplete="off"></label>' +
      '<div class="oa-f">Colour<div class="oa-hues">' + A.HUES.map(function (c, i) { return '<button type="button" data-hue="' + i + '" class="' + (i === hue ? 'on' : '') + '" style="background:' + c + '"></button>'; }).join('') + '</div></div>' +
      '<label class="oa-f">PIN (optional, 4 to 6 digits)<input class="o-in" name="pin" inputmode="numeric" maxlength="6" placeholder="Leave empty for no lock" autocomplete="off"></label>' +
      (first && A.isGuest() && guestHas ? '<label class="oa-f" style="flex-direction:row;align-items:center;gap:10px"><input type="checkbox" name="adopt" checked> Bring my guest credits and saves into this account</label>' : '') +
      '<div class="oa-err" data-err></div><div class="oa-btns"><button class="o-btn pri big" type="submit">Create O-Account</button>' + (first ? '<button class="o-btn" type="button" data-guest>Continue as guest</button>' : '') + '</div>' +
      '<p class="os-note" style="font-size:11.5px;color:var(--o-ink3);margin-top:14px">Stored on this computer. To use Huddle, open it and add a password to take your O-Account online.</p></form>');
    var f = card.querySelector('form'), err = card.querySelector('[data-err]'), touched = false;
    function preview() { card.querySelector('[data-av]').innerHTML = av({ name: f.name.value || f.handle.value || '?', hue: hue }, 84); }
    f.name.addEventListener('input', function () { if (!touched) f.handle.value = f.name.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16); preview(); check(); });
    f.handle.addEventListener('input', function () { touched = true; f.handle.value = f.handle.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); preview(); check(); });
    f.pin.addEventListener('input', function () { f.pin.value = f.pin.value.replace(/\D/g, ''); });
    function check() { var h = f.handle.value; err.textContent = !h ? '' : !A.validHandle(h) ? 'Handle: 3 to 16 letters, numbers or _' : A.handleTaken(h) ? '@' + h + ' is already on this computer' : ''; }
    card.onclick = function (e) {
      var b = e.target.closest('[data-hue]'); if (b) { hue = +b.dataset.hue; Array.prototype.forEach.call(card.querySelectorAll('[data-hue]'), function (x) { x.classList.toggle('on', x === b); }); preview(); }
      if (e.target.closest('[data-guest]')) { A.decline(); close(); }
    };
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = A.create({ handle: f.handle.value, name: f.name.value, hue: hue, pin: f.pin.value, adoptGuest: f.adopt && f.adopt.checked });
      if (typeof r === 'string') { err.textContent = r; sh.tone(220, 0.2, { vol: 0.06 }); return; }
      sh.sfx.chime();
      card.innerHTML = '<div style="display:grid;place-items:center;padding:20px 0">' + av(r, 110) + '<h2 class="oa-h">welcome, ' + esc(r.name.toLowerCase()) + '</h2><p class="oa-sub">@' + esc(r.handle) + ' is ready. Loading your OASIS…</p></div>';
      reloadTo();
    });
  }

  /* the online half of an O-Account (Huddle, friends). Its sign-in lives inside Huddle; this only shows where you stand */
  function onlineRow(c) {
    var cl = OASIS.cloud; if (!cl || !OASIS.huddle) return '';
    var link = cl.link(), t = !cl.configured() ? ['Not switched on yet', 'Huddle needs the OASIS server'] : link ? ['Online as @' + esc(link.handle), '<span data-sync-line>' + (OASIS.gate ? OASIS.gate.line() : 'Friends reach you in Huddle') + '</span>'] : ['Only on this computer', 'Add a password to use Huddle with friends'];
    return '<div class="o-card" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:12px"><span><b style="font-weight:600">' + t[0] + '</b><br><span class="o-muted">' + t[1] + '</span></span>' + (cl.configured() ? (link && OASIS.gate ? '<button class="o-btn" data-a="saved">Saved data</button>' : '<button class="o-btn" data-a="online">' + (link ? 'Open Huddle' : 'Take it online') + '</button>') : '') + '</div>';
  }

  /* ---------------------------------------------------------------- profile card */
  function profile() {
    var c = A.current(), others = A.list().filter(function (x) { return x.id !== c.id; }), bal = OASIS.wallet ? Math.round(OASIS.wallet.balance()).toLocaleString('en-IN') : '0';
    modal.dataset.closable = 'yes';
    open('<div style="display:flex;align-items:center;gap:16px">' + av(c, 72) + '<div><div style="font:600 22px var(--o-font)">' + esc(c.name) + '</div><div class="o-muted">@' + esc(c.handle) + '</div><div class="o-muted" style="font-size:12px">' + (c.guest ? 'Guest profile · progress is saved on this computer' : 'O-Account since ' + new Date(c.created).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) + (c.pin ? ' · PIN lock on' : '')) + '</div></div></div>' +
      '<div class="o-card" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center"><span class="o-muted">OASIS Credits</span><b style="font:600 22px var(--o-font)">' + bal + ' OC</b></div>' + onlineRow(c) +
      (c.guest ? '<div class="oa-btns"><button class="o-btn holo big" data-a="create">Create your O-Account</button></div>' :
        '<div class="oa-grid"><button class="o-btn" data-a="edit">Edit profile</button><button class="o-btn" data-a="pin">' + (c.pin ? 'Change or remove PIN' : 'Add a PIN lock') + '</button><button class="o-btn" data-a="signout">Sign out</button><button class="o-btn warn" data-a="delete">' + (OASIS.cloud && OASIS.cloud.link() ? 'Remove from this computer' : 'Delete account') + '</button></div>') +
      '<h3 style="margin:20px 0 4px;font-size:12px;font-weight:600;color:var(--o-ink3)">Switch account</h3><div class="oa-list">' +
      others.map(function (a) { return '<button class="oa-row" data-sw="' + a.id + '">' + av(a, 38) + '<div><b>' + esc(a.name) + '</b><small>@' + esc(a.handle) + '</small></div><span class="r">' + (a.pin ? '🔒' : '') + '</span></button>'; }).join('') +
      (c.guest || (OASIS.gate && c.id && OASIS.cloud && OASIS.cloud.link()) ? '' : '<button class="oa-row" data-sw="guest">' + av({ name: 'G', hue: 7 }, 38) + '<div><b>Guest</b><small>No account</small></div></button>') +
      '<button class="oa-row" data-a="add"><div class="oa-av" style="--c:rgba(255,255,255,.2);--z:38px">+</div><div><b>Add another O-Account</b><small>For family or friends on this computer</small></div></button></div>');
    card.onclick = function (e) {
      var s = e.target.closest('[data-sw]'); if (s) return switchTo(s.dataset.sw);
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'create' || a === 'add') { if (OASIS.gate && !/(^|\.)claude(usercontent)?\.(ai|com)$/i.test(location.hostname)) { close(); OASIS.gate.open({ up: a === 'create', add: true }); } else createScreen(a === 'create'); }
      if (a === 'saved') { close(); OASIS.gate.saved(); }
      if (a === 'online') { close(); OASIS.huddle.open(); }
      if (a === 'edit') edit();
      if (a === 'pin') pinSetup();
      if (a === 'signout') {
        b.disabled = true; b.textContent = 'Signing out…';          // end the online session too, and clear Huddle's copy of your chats
        (OASIS.sync ? Promise.race([OASIS.sync.now(), new Promise(function (r) { setTimeout(r, 6000); })]) : Promise.resolve()).then(function () { return OASIS.cloud && OASIS.cloud.link() ? OASIS.cloud.signOut() : null; }).then(function () { A.signOut(); card.innerHTML = '<h2 class="oa-h">Signed out</h2><p class="oa-sub">See you soon.</p>'; reloadTo(); });
      }
      if (a === 'delete') { if (b.dataset.armed) { b.disabled = true; (OASIS.cloud && OASIS.cloud.link() ? OASIS.cloud.signOut() : Promise.resolve()).then(function () { A.remove(c.id); card.innerHTML = '<h2 class="oa-h">done</h2>'; reloadTo(); }); } else { b.dataset.armed = 1; b.textContent = OASIS.cloud && OASIS.cloud.link() ? 'Click again to remove it here' : 'Click again: deletes credits & saves'; if (OASIS.cloud && OASIS.cloud.link()) sh.toast('Your online account and everything saved in it stay. To delete those too, use Huddle, Settings, Delete online account first.', { life: 8 }); } }
    };
  }
  function edit() {
    var c = A.current(), hue = c.hue;
    open('<h2 class="oa-h">edit profile</h2><div style="display:grid;place-items:center;margin-bottom:14px" data-av>' + av(c, 84) + '</div><label class="oa-f">Display name<input class="o-in" data-n maxlength="20" value="' + esc(c.name) + '"></label><div class="oa-f">Colour<div class="oa-hues">' + A.HUES.map(function (h, i) { return '<button type="button" data-hue="' + i + '" class="' + (i === hue ? 'on' : '') + '" style="background:' + h + '"></button>'; }).join('') + '</div></div><div class="oa-btns"><button class="o-btn pri big" data-save>Save</button></div>');
    card.onclick = function (e) {
      var b = e.target.closest('[data-hue]'); if (b) { hue = +b.dataset.hue; Array.prototype.forEach.call(card.querySelectorAll('[data-hue]'), function (x) { x.classList.toggle('on', x === b); }); card.querySelector('[data-av]').innerHTML = av({ name: card.querySelector('[data-n]').value || c.name, hue: hue }, 84); }
      if (e.target.closest('[data-save]')) { A.update({ name: card.querySelector('[data-n]').value, hue: hue }); OASIS.settings.set('displayName', A.current().name); sh.sfx.ok(); profile(); }
    };
  }
  function pinPad(title, sub, done, closable) {
    var v = '';
    modal.dataset.closable = closable === false ? 'no' : 'yes';
    open('<h2 class="oa-h">' + title + '</h2><p class="oa-sub">' + sub + '</p><div class="oa-pin">' + '<i></i><i></i><i></i><i></i><i></i><i></i>' + '</div><div class="oa-pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(function (k) { return '<button data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>', closable);
    var dots = card.querySelectorAll('.oa-pin i');
    function draw() { Array.prototype.forEach.call(dots, function (d, i) { d.classList.toggle('on', i < v.length); }); }
    function press(k) {
      if (k === '⌫') v = v.slice(0, -1); else if (k === '✓') { if (v.length >= 4) submit(); return; } else if (v.length < 6) v += k;
      draw(); sh.sfx.tick(); if (v.length === 6) submit();
    }
    function submit() { if (done(v) === false) { var p = card.querySelector('.oa-pin'); p.classList.remove('bad'); void p.offsetWidth; p.classList.add('bad'); sh.tone(200, 0.25, { vol: 0.06 }); v = ''; draw(); } }
    card.onclick = function (e) { var b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
    card.onkeydown = null;
    padKeys = function (e) { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); else if (e.key === 'Enter') press('✓'); };
  }
  var padKeys = null;
  window.addEventListener('keydown', function (e) { if (isOpen && padKeys && card.querySelector('.oa-pad')) padKeys(e); });
  function pinSetup() {
    var first = '';
    pinPad('new pin', 'Type 4 to 6 digits, then ✓. Leave empty and press ✓ to remove the PIN.', function (v) {
      if (!first) { first = v; card.querySelector('.oa-h').textContent = 'again'; card.querySelector('.oa-sub').textContent = 'Type the same PIN to confirm.'; return true; }
      if (v !== first) { first = ''; card.querySelector('.oa-h').textContent = 'new pin'; card.querySelector('.oa-sub').textContent = 'They didn\'t match. Try again.'; return false; }
      A.update({ pin: v }); sh.sfx.ok(); sh.toast('PIN lock is on'); profile(); return true;
    });
    var ok = card.querySelector('[data-k="✓"]'); ok.addEventListener('click', function () { if (!first && !card.querySelectorAll('.oa-pin i.on').length) { A.update({ pin: null }); sh.toast('PIN removed'); profile(); } });
  }
  function switchTo(id) {
    var a = id === 'guest' ? { pin: null, name: 'Guest' } : A.list().find(function (x) { return x.id === id; });
    if (!a.pin) { A.switchTo(id); card.innerHTML = '<div style="display:grid;place-items:center;padding:20px">' + av(id === 'guest' ? { name: 'G', hue: 7 } : a, 96) + '<h2 class="oa-h">hi, ' + esc(a.name.toLowerCase()) + '</h2></div>'; reloadTo(); return; }
    pinPad('hi, ' + esc(a.name.toLowerCase()), 'Enter your PIN', function (v) { if (!A.switchTo(id, v)) return false; card.innerHTML = '<div style="display:grid;place-items:center;padding:20px">' + av(a, 96) + '<h2 class="oa-h">unlocked</h2></div>'; reloadTo(); return true; });
  }

  /* ---------------------------------------------------------------- lock screen + greeting */
  function lockScreen(done) {
    var c = A.current();
    pinPad('', '', function (v) { if (!A.unlock(v)) return false; close(); done && done(); return true; }, false);
    card.insertAdjacentHTML('afterbegin', '<div style="display:grid;place-items:center">' + av(c, 96) + '</div><div class="oa-h" style="margin-top:12px">' + esc(c.name.toLowerCase()) + '</div><div class="oa-sub" style="margin:0">Enter your PIN · <a href="#" data-other style="color:var(--o-acc)">another account</a></div>');
    card.querySelector('h2.oa-h').remove();
    card.addEventListener('click', function (e) { if (e.target.closest('[data-other]')) { e.preventDefault(); A.signOut(); location.reload(); } });
  }
  function greet() {
    if (OASIS.settings.get('greeting') === false) return;
    var h = new Date().getHours(), p = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
    var sky = OASIS.skyInfo ? OASIS.skyInfo().phase : '', extra = sky === 'sunrise' ? ' · the sun is rising' : sky === 'sunset' ? ' · golden hour' : sky === 'night' ? ' · the stars are out' : '';
    sh.toast(p + ', <b>' + esc(A.current().name) + '</b>' + extra, { life: 5 });
  }

  OASIS.accountUI = {
    open: profile, create: createScreen, lock: lockScreen, isOpen: function () { return isOpen; },
    /* called by the boot sequence once the dock is up */
    afterBoot: function () {
      if (A.locked()) return lockScreen(greet);
      if (A.isGuest() && !A.declined()) { onClose = greet; return setTimeout(function () { createScreen(true); }, 700); }
      setTimeout(greet, 600);
    }
  };
})(window.OASIS);
